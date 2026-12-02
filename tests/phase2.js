/* Phase 2 checks: the handyman client template.
   Run: node tests/phase2.js       (runs the build itself; needs Python 3, PHP 8 and Playwright)

   1. python3 build.py builds the sample site and its upload zip (index.html at the top level)
   2. swapping the config (tests/fixtures/alt-client.json) changes name, colors and services on every page,
      including each page's <title> and meta description, and the promised text-back time
   3. every page at 375 px: no console errors, no sideways scroll
   4. the sample site scores 90+ on our own report card rubric. Website and booking answers are read
      from the built pages; the rest (Google profile, reviews, missed calls) come from the sample's
      fictional _grader_profile, since a website can't show those.
   5. the build refuses a brand color too light for white text
*/
"use strict";
const { chromium } = require("playwright");
const { spawn, execFileSync, spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const G = require("../src/assets/grader-score.js");

const ROOT = path.join(__dirname, "..");
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, "clients", "_sample.json"), "utf8"));
const ALT = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "alt-client.json"), "utf8"));
const PAGES = ["index.html", "services.html", "service-area.html", "reviews.html", "book.html"];
const PORT = 8800 + Math.floor(Math.random() * 150);

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const site = (slug, f) => path.join(ROOT, "dist", slug, f);

(async () => {
  // 1. build
  const out = execFileSync("python3", ["build.py", "clients/_sample.json", "tests/fixtures/alt-client.json"], { cwd: ROOT, encoding: "utf8" });
  ok("python3 build.py built both sites:\n     " + out.trim().split("\n").filter(l => !/KB$/.test(l)).join("\n     "));
  const zip = site("", `${SAMPLE.slug}-upload.zip`);
  const list = execFileSync("python3", ["-c", "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", zip], { encoding: "utf8" }).trim().split("\n");
  const top = PAGES.every(p => list.includes(p));
  top && list.includes(".htaccess") ? ok(`zip has ${list.length} files, all 5 pages and .htaccess at the top level`) : bad("zip contents: " + list.join(", "));

  // 2. config swap
  const svcNames = (c) => c.services.map(s => s.name);
  let swapProblems = [];
  for (const p of PAGES) {
    const a = fs.readFileSync(site(ALT.slug, p), "utf8"), s = fs.readFileSync(site(SAMPLE.slug, p), "utf8");
    if (!a.includes(ALT.name)) swapProblems.push(`${p}: alt name missing`);
    if (a.includes(SAMPLE.name)) swapProblems.push(`${p}: sample name leaked into alt site`);
    if (!a.includes(`--brand:${ALT.colors.brand}`)) swapProblems.push(`${p}: alt brand color missing`);
    if (a.includes(SAMPLE.colors.brand)) swapProblems.push(`${p}: sample color leaked`);
    if (!s.includes(`--brand:${SAMPLE.colors.brand}`)) swapProblems.push(`${p}: sample brand color missing`);
    for (const n of svcNames(SAMPLE)) if (a.includes(n)) swapProblems.push(`${p}: sample service '${n}' in alt site`);
    if (!a.includes("Bricolage") && !a.includes("Fraunces")) swapProblems.push(`${p}: font pair not applied`);
  }
  // title and meta description of every alt page: alt name in, nothing from the sample
  const unesc = (t) => t.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const sampleBits = [SAMPLE.name, SAMPLE.phone, ...svcNames(SAMPLE), ...SAMPLE.regions.flatMap(r => r.towns)];
  for (const p of PAGES) {
    const a = fs.readFileSync(site(ALT.slug, p), "utf8");
    const title = unesc((a.match(/<title>([\s\S]*?)<\/title>/) || [, ""])[1]);
    const desc = unesc((a.match(/<meta name="description" content="([^"]*)"/) || [, ""])[1]);
    if (!title) swapProblems.push(`${p}: no <title>`);
    if (!desc) swapProblems.push(`${p}: no meta description`);
    for (const [label, t] of [["title", title], ["description", desc]]) {
      if (!t.includes(ALT.name)) swapProblems.push(`${p}: alt name missing from ${label}`);
      for (const b of sampleBits) if (new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t)) swapProblems.push(`${p}: sample '${b}' in ${label}`);
    }
  }
  // text-back time follows the config
  const altHome = fs.readFileSync(site(ALT.slug, "index.html"), "utf8"), sampleHome = fs.readFileSync(site(SAMPLE.slug, "index.html"), "utf8");
  const wantAlt = `within ${ALT.missed_call_minutes} minutes`;
  if (!altHome.includes(wantAlt)) swapProblems.push(`index.html: alt site should promise a text back '${wantAlt}'`);
  if (altHome.includes("within a minute")) swapProblems.push("index.html: alt site still says 'within a minute'");
  if (SAMPLE.missed_call_minutes === 1 && !sampleHome.includes("within a minute")) swapProblems.push("index.html: sample site should say 'within a minute'");
  const altServices = fs.readFileSync(site(ALT.slug, "services.html"), "utf8");
  for (const n of svcNames(ALT)) if (!altServices.includes(n)) swapProblems.push(`services.html: alt service '${n}' missing`);
  swapProblems.length ? bad("config swap: " + swapProblems.join("; ")) : ok(`config swap: name, colors, fonts, services, titles, meta descriptions and text-back time ('${wantAlt}') change on all ${PAGES.length} pages (${SAMPLE.name} -> ${ALT.name})`);

  // 3 + 4 in the browser
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p2-"));
  fs.cpSync(path.join(ROOT, "dist", SAMPLE.slug), tmp, { recursive: true });
  const php = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", tmp], { stdio: "ignore" });
  await new Promise(r => setTimeout(r, 700));
  const browser = await chromium.launch();
  try {
    for (const p of PAGES) {
      const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
      const errs = [];
      page.on("pageerror", e => errs.push(e.message));
      page.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errs.push(m.text()); });
      await page.goto(`http://127.0.0.1:${PORT}/${p}`, { waitUntil: "load" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (errs.length) bad(`${p}: console errors: ${errs.join(" | ")}`);
      else if (overflow > 0) bad(`${p}: scrolls sideways by ${overflow}px`);
      else ok(`${p} at 375 px: no console errors, no sideways scroll`);
      await page.close();
    }

    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    await page.goto(`http://127.0.0.1:${PORT}/index.html`);
    const found = await page.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const tels = Array.from(document.querySelectorAll('a[href^="tel:"]')).filter(vis);
      const aboveFold = tels.some(a => { const r = a.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      return {
        tap: tels.length > 0,
        cta: aboveFold,
        text: Array.from(document.querySelectorAll('a[href^="sms:"]')).some(vis),
        hrs: document.querySelectorAll("[data-hours] tbody tr").length === 7,
        bookLink: !!document.querySelector('a[href="book.html"]'),
      };
    });
    await page.goto(`http://127.0.0.1:${PORT}/book.html`);
    const bookingSlot = await page.evaluate(() => !!document.querySelector("[data-booking]"));
    const htaccess = fs.readFileSync(path.join(tmp, ".htaccess"), "utf8");
    const https = /RewriteCond %\{HTTPS\} off/.test(htaccess) && /https:\/\/%\{HTTP_HOST\}/.test(htaccess);
    await page.close();

    const ans = Object.assign({ hasSite: true, tap: found.tap, cta: found.cta, text: found.text, hrs: found.hrs, https: https,
      book: found.bookLink && bookingSlot ? "sched" : "none" }, SAMPLE._grader_profile);
    delete ans._note;
    const t = G.totals(ans);
    const per = G.CATS.map((c, i) => `${c.name} ${t.per[i].pts}/${c.max}`).join(", ");
    console.log("     read from the built site: " + JSON.stringify({ tap: found.tap, cta: found.cta, text: found.text, hrs: found.hrs, https, book: ans.book }));
    t.all && t.pct >= 90 ? ok(`sample scores ${t.pct} (${G.letter(t.pct)}) on the report card: ${per}`) : bad(`sample scores ${t.pct}: ${per}`);
    const siteOnly = t.per[0].pts + t.per[1].pts;
    siteOnly === 45 ? ok("the website itself earns all 45 points it can (website 25 + booking 20)") : bad(`website earns ${siteOnly} of 45`);
  } finally {
    await browser.close(); php.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 5. contrast guard
  const badCfg = path.join(os.tmpdir(), "cc-light-brand.json");
  fs.writeFileSync(badCfg, JSON.stringify(Object.assign({}, ALT, { slug: "light-brand-test", colors: { brand: "#f5d76e" } })));
  const r = spawnSync("python3", ["build.py", badCfg], { cwd: ROOT, encoding: "utf8" });
  fs.rmSync(badCfg);
  fs.rmSync(path.join(ROOT, "dist", "light-brand-test"), { recursive: true, force: true });
  r.status !== 0 && /too light/.test(r.stderr) ? ok("build refuses a brand color too light for white text: " + r.stderr.trim().replace(/^Build failed: /, "")) : bad("light brand color was not refused");

  // the test-only site never stays in dist
  fs.rmSync(path.join(ROOT, "dist", ALT.slug), { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, "dist", `${ALT.slug}-upload.zip`), { force: true });

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 2 checks passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
