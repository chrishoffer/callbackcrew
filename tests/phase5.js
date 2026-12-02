/* Phase 5 checks: the monthly "calls we saved you" report.
   Run: node tests/phase5.js        (needs Python 3 and Playwright)

   1. builds from the fictional sample CSV (tools/report/sample-2026-11.csv)
   2. every number on the page traces to the CSV: this test recounts the CSV on its own
      (no shared code with the report) and compares every tile, chart label and sentence
   3. prints to exactly one Letter page
   4. a messy export (other column names, US dates, plain-English types, bad rows),
      a 5-week month and a long business name still give one page, and bad rows are reported
   5. a totals-only CSV works (charts that need dates say so), and an empty month doesn't break
*/
"use strict";
const { chromium } = require("playwright");
const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const PY = path.join(ROOT, "tools", "report", "build_report.py");
let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p5-"));

function build(args) {
  const r = spawnSync("python3", [PY, ...args], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
  return r.stdout;
}
function parseCsv(text) {   // small CSV reader: quotes, commas, newlines
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(f); f = ""; }
    else if (ch === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

(async () => {
  const browser = await chromium.launch();
  async function pdfPages(html) {
    const p = await browser.newPage();
    const errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto("file://" + html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.emulateMedia({ media: "print" });
    const buf = await p.pdf({ format: "Letter", printBackground: true, preferCSSPageSize: true });
    const shown = await p.evaluate(() => ({
      tiles: Array.from(document.querySelectorAll(".tile")).map(t => [t.querySelector(".l").textContent, +t.querySelector(".n").textContent, t.querySelector(".s").textContent]),
      chartVals: Array.from(document.querySelectorAll(".chart .val")).map(t => +t.textContent),
      say: Array.from(document.querySelectorAll(".say li")).map(l => l.textContent),
      nodata: document.querySelectorAll(".nodata").length,
      foot: document.querySelector(".foot").textContent,
    }));
    await p.close();
    return { pages: (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length, errs, shown };
  }
  try {
    // 1. sample
    const out = path.join(tmp, "sample.html");
    build(["--client", "clients/_sample.json", "--csv", "tools/report/sample-2026-11.csv", "--month", "2026-11", "--out", out]);
    const trace = JSON.parse(fs.readFileSync(out.replace(/\.html$/, ".trace.json"), "utf8"));
    ok(`built the November report for ${trace.client} from ${trace.source}`);

    // 2. independent recount
    const rows = parseCsv(fs.readFileSync(path.join(ROOT, "tools/report/sample-2026-11.csv"), "utf8"));
    const head = rows[0], di = head.indexOf("date"), ti = head.indexOf("type"), ci = head.indexOf("contact");
    const nov = rows.slice(1).map((r, i) => ({ line: i + 2, date: r[di], type: r[ti], contact: r[ci] })).filter(r => r.date && r.date.startsWith("2026-11"));
    const count = (t) => nov.filter(r => r.type === t).length;
    const mine = { missed_call: count("missed_call"), text_sent: count("text_sent"), reply: count("reply"), booking: count("booking"), review_request: count("review_request"), review_received: count("review_received") };
    const same = Object.keys(mine).every(k => mine[k] === trace.counts[k]);
    same ? ok("recounted the CSV separately: " + Object.entries(mine).map(([k, v]) => `${k} ${v}`).join(", ") + " (all match)") : bad("counts differ: mine " + JSON.stringify(mine) + " report " + JSON.stringify(trace.counts));
    // texted within a minute, recounted
    const t = (s) => new Date(s.replace(" ", "T")).getTime();
    const texts = nov.filter(r => r.type === "text_sent");
    const fast = nov.filter(r => r.type === "missed_call").filter(m => texts.some(x => x.contact === m.contact && t(x.date) - t(m.date) >= 0 && t(x.date) - t(m.date) <= 60000)).length;
    fast === trace.texted_within_a_minute ? ok(`"texted back within a minute" recounted: ${fast}`) : bad(`within a minute: mine ${fast}, report ${trace.texted_within_a_minute}`);
    // trace rows point at the right lines
    const lineOk = ["missed_call", "booking"].every(k => {
      const lines = nov.filter(r => r.type === k).map(r => r.line);
      const entry = trace.trace.find(e => e.rule.startsWith("rows with type " + k));
      const expanded = entry.rows.split(", ").flatMap(p => { const [a, b] = p.split("–").map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
      return JSON.stringify(expanded) === JSON.stringify(lines);
    });
    lineOk ? ok("the row numbers in the report point at exactly the right CSV lines") : bad("trace row numbers don't match the CSV lines");

    // 3. one page, and every number on the page is in the trace (or a % of two traced numbers)
    const s = await pdfPages(out);
    s.pages === 1 && !s.errs.length ? ok("prints to exactly 1 Letter page, no errors") : bad(`pages ${s.pages}, errors ${s.errs}`);
    const traced = new Set(trace.trace.map(e => e.value));
    const untraced = [...s.shown.tiles.map(x => x[1]), ...s.shown.chartVals].filter(v => !traced.has(v));
    untraced.length ? bad("numbers on the page not in the trace: " + untraced) : ok(`all ${s.shown.tiles.length} tiles and ${s.shown.chartVals.length} chart labels match a traced number`);
    const pctOk = /59%/.test(s.shown.tiles[2][2]) && Math.round(100 * mine.reply / mine.text_sent) === 59 && /29%/.test(s.shown.tiles[5][2]) && Math.round(100 * mine.review_received / mine.review_request) === 29;
    pctOk ? ok("percentages recomputed: 13 of 22 replied = 59%, 9 of 31 reviewed = 29%") : bad("percentages: " + JSON.stringify(s.shown.tiles));
    const sayNums = s.shown.say.join(" ").match(/\d+/g).map(Number);
    const whenSum = trace.when["Before or after hours"] + trace.when["On days you're closed"];
    const sayBad = sayNums.filter(n => !traced.has(n));
    if (!trace.trace.some(e => e.number === "Missed calls outside posted hours" && e.value === whenSum)) bad("outside-hours total has no trace line");
    sayBad.length ? bad("numbers in the plain-English summary not traced: " + sayBad) : ok(`every number in the plain-English summary traces (outside-hours ${whenSum} = ${trace.when["Before or after hours"]} + ${trace.when["On days you're closed"]})`);
    /2 row\(s\) from other months left out \(rows 2–3\)/.test(s.shown.foot) ? ok("rows from other months are listed as left out (rows 2–3)") : bad("skipped rows not reported: " + s.shown.foot);

    // 4. messy export, 5-week month, long name
    const longClient = path.join(tmp, "long.json");
    const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "clients/_sample.json"), "utf8"));
    fs.writeFileSync(longClient, JSON.stringify(Object.assign({}, sample, { slug: "long-test", name: "Westwood and Cheviot Home Repair and Handyman Services (test)" })));
    const lines = ["Date Created,Event,Phone,Notes"];
    let n = 0;
    for (let d = 1; d <= 31; d++) for (const h of [9, 14, 19]) {
      if ((d + h) % 3) continue;
      const mm = String(d).padStart(2, "0"), hh = ((h + 11) % 12) + 1, ap = h < 12 ? "AM" : "PM";
      lines.push(`05/${mm}/2026 ${hh}:05 ${ap},Missed Call,(513) 555-01${String(n).padStart(2, "0")},`);
      lines.push(`05/${mm}/2026 ${hh}:05 ${ap},SMS Sent,(513) 555-01${String(n).padStart(2, "0")},`);
      if (n % 2 === 0) lines.push(`05/${mm}/2026 ${hh}:30 ${ap},Text Reply,(513) 555-01${String(n).padStart(2, "0")},`);
      n++;
    }
    lines.push("not a date,Missed Call,x,"); lines.push("05/20/2026 10:00 AM,Coffee break,x,");
    for (let j = 0; j < 40; j++) lines.push(`05/${String(1 + j % 28).padStart(2, "0")}/2026 3:00 PM,Review Requested,r${j},`);
    for (let j = 0; j < 12; j++) lines.push(`05/${String(2 + j * 2).padStart(2, "0")}/2026 8:00 PM,New Review,r${j},`);
    const messy = path.join(tmp, "messy.csv"); fs.writeFileSync(messy, lines.join("\n") + "\n");
    const out2 = path.join(tmp, "messy.html");
    const msg = build(["--client", longClient, "--csv", messy, "--month", "2026-05", "--map", '{"date": "Date Created", "type": "Event", "contact": "Phone"}', "--out", out2]);
    const tr2 = JSON.parse(fs.readFileSync(out2.replace(/\.html$/, ".trace.json"), "utf8"));
    const s2 = await pdfPages(out2);
    tr2.counts.missed_call === n && tr2.counts.review_request === 40 && tr2.counts.review_received === 12 && tr2.weeks.length === 5
      ? ok(`messy export read: ${n} missed calls ("Missed Call"), "SMS Sent", "Text Reply", US dates, 5 weekly bars for May`) : bad("messy export counts: " + JSON.stringify(tr2.counts) + " weeks " + (tr2.weeks || []).length);
    /could(n't| not) be read/.test(msg) && /unknown type/.test(msg) ? ok("bad rows reported, not counted: " + msg.split("\n").filter(l => /note/.test(l)).map(l => l.trim().replace(/^note: /, "")).join("; ")) : bad("bad rows not reported: " + msg);
    s2.pages === 1 ? ok("messy, 5-week, long-name report still prints to 1 page") : bad(`messy report: ${s2.pages} pages`);

    // 5. totals-only and empty month
    const tally = path.join(tmp, "tally.csv");
    fs.writeFileSync(tally, "metric,count\nMissed calls,18\nTexts sent,18\nReplies,9\nBookings,4\nReview requests,25\nNew reviews,6\n");
    const out3 = path.join(tmp, "tally.html");
    build(["--client", "clients/_sample.json", "--csv", tally, "--month", "2026-12", "--out", out3]);
    const s3 = await pdfPages(out3);
    s3.pages === 1 && s3.shown.tiles[0][1] === 18 && s3.shown.nodata === 2 ? ok("totals-only CSV: tiles filled, the two date charts say they need dated rows, 1 page") : bad("tally: " + JSON.stringify(s3.shown.tiles) + " nodata " + s3.shown.nodata);
    const out4 = path.join(tmp, "empty.html");
    build(["--client", "clients/_sample.json", "--csv", "tools/report/sample-2026-11.csv", "--month", "2027-01", "--out", out4]);
    const s4 = await pdfPages(out4);
    s4.pages === 1 && !s4.errs.length && /quiet month/.test(s4.shown.say.join(" ")) && s4.shown.tiles[2][2].includes("–")
      ? ok("a month with no rows builds cleanly: zeros, \"–\" instead of a divide-by-zero, and a \"quiet month\" note") : bad("empty month: " + JSON.stringify(s4.shown));
  } finally {
    await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 5 checks passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
