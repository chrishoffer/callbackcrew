/* Phase 1 checks, in a real browser against the PHP dev server.
   Run: python3 build.py && node tests/phase1.js
   Needs: PHP 8 and Playwright (Playwright is a dev-only tool for this check; the site itself has no packages).

   Checks:
   1. every page at 375 px wide: no console errors, no sideways scroll, every field has a label
   2. the report card scores a sample handyman correctly (61, grade C) by clicking through it
      (website box left blank, so nothing is checked and every question is answered by hand;
      the automatic website check has its own test: tests/autograde.test.js)
   3. the grader and contact forms say "not switched on yet" while .env has no inbox
*/
"use strict";
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "dist", "marketing");
const PORT = 8765 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const PAGES = ["index.html", "how-it-works.html", "what-you-get.html", "pricing.html", "sample-results.html", "about.html", "faq.html", "contact.html"];

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };

(async () => {
  if (!fs.existsSync(path.join(SITE, "index.html"))) { console.log("Run python3 build.py first."); process.exit(1); }
  // Serve a copy with NO .env anywhere near it, so the forms are guaranteed "not switched on".
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p1-"));
  const docroot = path.join(tmp, "site");
  fs.cpSync(SITE, docroot, { recursive: true });
  const php = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", docroot], { stdio: "ignore" });
  await new Promise(r => setTimeout(r, 700));

  const browser = await chromium.launch();
  try {
    // 1. every page at 375 px
    for (const p of PAGES) {
      const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
      const errs = [];
      page.on("pageerror", e => errs.push(e.message));
      page.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errs.push(m.text()); });
      page.on("requestfailed", r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) errs.push("request failed: " + r.url()); });
      await page.goto(`${BASE}/${p}`, { waitUntil: "load" });
      await page.waitForTimeout(300);
      // scroll through so counters/timelines run
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const unlabeled = await page.evaluate(() => Array.from(document.querySelectorAll("input, select, textarea"))
        .filter(el => !el.closest(".hp") && el.type !== "hidden")
        .filter(el => !(el.labels && el.labels.length) && !el.getAttribute("aria-label"))
        .map(el => el.id || el.name));
      const menuOk = await page.evaluate(() => { const b = document.querySelector(".nav-btn"); return !!b && getComputedStyle(b).display !== "none"; });
      if (errs.length) bad(`${p}: console errors: ${errs.join(" | ")}`);
      else if (overflow > 0) bad(`${p}: scrolls sideways by ${overflow}px at 375 px`);
      else if (unlabeled.length) bad(`${p}: fields without labels: ${unlabeled.join(", ")}`);
      else if (!menuOk) bad(`${p}: menu button not shown on a phone`);
      else ok(`${p} at 375 px: no console errors, no sideways scroll, all fields labeled`);
      await page.close();
    }

    // 2. grade a fictional sample handyman by clicking through the report card
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    await page.goto(`${BASE}/index.html`);
    const exampleScore = await page.textContent("#dial .mid b");
    exampleScore.trim() === "50" ? ok("example report card on load shows 50") : bad(`example shows ${exampleScore}, expected 50`);
    await page.fill("#gName", "Sample Fix-It (fictional)");
    await page.fill("#gTown", "Delhi");
    let siteChecks = 0;
    page.on("request", r => { if (/check\.php/.test(r.url())) siteChecks++; });
    await page.click("#gStartForm button[type=submit]");
    const pick = async (q, label) => {
      await page.locator(`.ask[aria-label="${q}"] button`, { hasText: label }).first().click();
    };
    const G = await page.evaluate(() => Object.fromEntries(Object.entries(window.CCGrade.C).map(([k, c]) => [k, c.q])));
    const answers = [["hasSite", "Yes"], ["tap", "Yes"], ["cta", "Yes"], ["text", "No"], ["hrs", "Yes"], ["https", "Yes"],
      ["book", "A contact form"], ["gclaim", "Yes"], ["gmatch", "Not sure"], ["gphotos", "Yes"], ["gposts", "No"],
      ["rating", "4.3 to 4.6"], ["count", "10 to 39"], ["askrev", "Sometimes"], ["follow", "Voicemail, I call back same day"]];
    for (const [k, label] of answers) await pick(G[k], label);
    const score = (await page.textContent("#dial .mid b")).trim(), letter = (await page.textContent("#sumLetter")).trim();
    const bars = await page.$$eval("#bars output", els => els.map(e => e.textContent.trim()));
    const wantBars = ["21 / 25", "10 / 20", "11 / 20", "12 / 20", "7 / 15"];
    if (score === "61" && letter === "C" && JSON.stringify(bars) === JSON.stringify(wantBars)) ok(`sample handyman graded 61 (C), sections ${bars.join(", ")}`);
    else bad(`sample handyman: got ${score} ${letter} [${bars.join(", ")}], expected 61 C [${wantBars.join(", ")}]`);
    siteChecks === 0 ? ok("blank website box: no website check sent, questions answered by hand") : bad(`blank website box still sent ${siteChecks} website check(s)`);
    const firstFix = (await page.textContent("#fixes li b")).trim();
    firstFix === "Let customers book online" ? ok("top fix is the biggest gain (online booking, +10)") : bad(`top fix: ${firstFix}`);

    // 3. lead form says "not switched on yet"
    await page.fill("#lName", "Test Person");
    await page.fill("#lPhone", "513-555-0100");
    await page.check("#lConsent");
    await page.click("#lSend");
    await page.waitForFunction(() => /switched on/.test(document.getElementById("formNote").textContent), null, { timeout: 5000 }).catch(() => {});
    const note = (await page.textContent("#formNote")).trim();
    /isn't switched on yet/.test(note) ? ok(`grader form: "${note}"`) : bad(`grader form said: "${note}"`);
    await page.close();

    const cp = await browser.newPage({ viewport: { width: 375, height: 800 } });
    await cp.goto(`${BASE}/contact.html`);
    await cp.fill("#cName", "Test Person");
    await cp.fill("#cPhone", "513-555-0100");
    await cp.click("#cSend");
    await cp.waitForFunction(() => /switched on/.test(document.getElementById("cNote").textContent), null, { timeout: 5000 }).catch(() => {});
    const cnote = (await cp.textContent("#cNote")).trim();
    /isn't switched on yet/.test(cnote) ? ok(`contact form: "${cnote}"`) : bad(`contact form said: "${cnote}"`);
    await cp.close();

    // no lead files written while switched off
    const leads = fs.readdirSync(path.join(docroot, "leads")).filter(f => f !== ".htaccess");
    leads.length ? bad("files written to leads/ while switched off: " + leads.join(", ")) : ok("nothing written to leads/ while switched off");
  } finally {
    await browser.close();
    php.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 1 checks passed");
  process.exit(failures ? 1 : 0);
})();
