/* Report card website check: the front door reads a visitor's site and pre-fills answers.
   Run: python3 build.py marketing && node tests/autograde.test.js
   Needs: PHP 8 and Playwright (dev-only, like the other browser checks).

   check.php is STUBBED here (page.route), so nothing reads a real website. send.php is stubbed
   too, so no lead is written. States checked, each at 375 px with no console errors and no
   sideways scroll:
   a. readable: progress list while waiting, then website and booking show the stubbed answers
      with "Found on your site" chips, the score updates, the visitor lands on the first open
      question, the question count is right, and the lead form posts the checked site as 'site'
   b. readable:false: the reason is shown politely and the website questions are asked by hand
   c. HTTP 429: its error is shown and the questions are asked by hand
   d. "No website yet": no request at all, hasSite = false
   e. network failure: "We couldn't check your site just now", questions asked by hand
   f. ok:false (address refused): error shown at the form, visitor stays to fix it
   g. reduced motion: same result as (a), with no waiting animation
   Also saves a screenshot of state (a) at 390 px if SHOT_DIR is set.
*/
"use strict";
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "dist", "marketing");
const PORT = 9065 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOT_DIR = process.env.SHOT_DIR || "";

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const READABLE = {
  ok: true, readable: true, site: "sample-fixit.example", checked: "2026-12-04T15:00:00Z",
  pages: ["https://sample-fixit.example/", "https://sample-fixit.example/contact"],
  answers: { hasSite: true, tap: true, cta: false, text: true, hrs: true, https: true, book: "form" },
  found: { tap: "a tap-to-call link to (513) 555-0142", text: "a text link (sms:) on the contact page", hrs: "\"Mon to Fri 8 to 5\" on the home page",
    https: "the site loads over https", book: "a contact form on /contact", cta: "no call button near the top of the home page" }
};

async function startPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 375, height: 800 }, reducedMotion: opts.reduce ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errs = [], checks = [], sends = [];
  page.on("pageerror", e => errs.push(e.message));
  let answeredAt = 0;
  page.on("response", r => { if (/check\.php/.test(r.url())) answeredAt = Date.now(); });
  page.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text()) && !(opts.allowCheckFail && /Failed to load resource/.test(m.text()))) errs.push(m.text()); });
  page.on("requestfailed", r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url()) && !(opts.allowCheckFail && /check\.php/.test(r.url()))) errs.push("request failed: " + r.url()); });
  await page.route("**/check.php", async (route) => {
    checks.push(route.request().postData() || "");
    if (opts.check === "abort") { await sleep(300); return route.abort("failed"); }
    await sleep(opts.delay == null ? 700 : opts.delay);
    const [status, body] = opts.check;
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.route("**/send.php", (route) => { sends.push(route.request().postData() || ""); return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }); });
  await page.goto(`${BASE}/index.html`, { waitUntil: "load" });
  return { ctx, page, errs, checks, sends, answered: () => answeredAt };
}
async function startReport(page, site, noSite) {
  await page.fill("#gName", "Sample Fix-It (fictional)");
  await page.fill("#gTown", "Delhi");
  if (site) await page.fill("#gSite", site);
  if (noSite) await page.check("#gNoSite");
  await page.click("#gStartForm button[type=submit]");
}
const summary = (page) => page.evaluate(() => ({
  score: document.querySelector("#dial .mid b").textContent.trim(),
  letter: document.getElementById("sumLetter").textContent.trim(),
  bars: Array.from(document.querySelectorAll("#bars output")).map(e => e.textContent.trim()),
  note: document.getElementById("repNote").textContent.trim(),
  count: document.getElementById("grpYouN").textContent.trim(),
  siteHead: document.getElementById("grpSiteH").textContent.trim(),
  chips: Array.from(document.querySelectorAll("#catsSite .found")).map(e => e.textContent.trim()),
  askHasSite: !!document.querySelector('.ask[aria-label="Do you have a website?"]'),
  askTap: !!document.querySelector('.ask[aria-label="Can a customer tap your number to call from your site?"]'),
  answers: window.CCGraderUI.answers(),
  focusedQ: (document.activeElement && document.activeElement.closest(".ask") || {}).getAttribute ? document.activeElement.closest(".ask").getAttribute("aria-label") : null,
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  checkingShown: !document.getElementById("gCheck").hidden,
  startNote: document.getElementById("gStartNote").textContent.trim()
}));
function common(label, s, errs) {
  if (errs.length) bad(`${label}: console errors: ${errs.join(" | ")}`);
  else if (s.overflow > 0) bad(`${label}: scrolls sideways by ${s.overflow}px at 375 px`);
  else ok(`${label}: no console errors, no sideways scroll at 375 px`);
}

(async () => {
  if (!fs.existsSync(path.join(SITE, "index.html"))) { console.log("Run python3 build.py marketing first."); process.exit(1); }
  const php = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", SITE], { stdio: "ignore" });
  await sleep(700);
  const browser = await chromium.launch();
  try {
    // ---- a. readable
    {
      const { ctx, page, errs, checks, sends, answered } = await startPage(browser, { check: [200, READABLE] });
      await startReport(page, "https://www.Sample-Fixit.example/");
      await page.waitForSelector("#gCheck:not([hidden])", { timeout: 2000 }).catch(() => {});
      const mid = await page.evaluate(() => ({
        head: document.getElementById("gCheckH").textContent, items: document.querySelectorAll("#gCheckList li").length,
        busy: document.getElementById("sumCard").getAttribute("aria-busy"), live: document.getElementById("sumCard").getAttribute("aria-live"),
        dialHidden: document.querySelector(".sum-big").hidden }));
      /^Reading sample-fixit\.example/.test(mid.head) && mid.items === 6 && mid.busy === "true" && mid.live === "polite" && mid.dialHidden
        ? ok(`a. while checking: "${mid.head}" with ${mid.items} checks listed, aria-busy, in a polite live region`) : bad("a. progress state: " + JSON.stringify(mid));
      await page.waitForFunction(() => /What we found/.test(document.getElementById("grpSiteH").textContent), null, { timeout: 4000 }).catch(() => {});
      const after = Date.now() - answered();
      answered() && after <= 1200 ? ok(`a. report card ready ${after} ms after check.php answered (checks tick in, no long fake wait)`) : bad(`a. took ${after} ms after the response`);
      const body = checks[0] || "";
      checks.length === 1 && /name="url"\r\n\r\nhttps:\/\/www\.Sample-Fixit\.example\//.test(body) && /name="website"\r\n\r\n\r\n/.test(body) && /name="elapsed"/.test(body)
        ? ok("a. one POST to check.php with url, an empty website honeypot and elapsed") : bad("a. check.php request: " + checks.length + " " + body.slice(0, 300));
      await sleep(300);
      const s = await summary(page);
      // website: tap 7 + text 4 + hrs 4 + https 4 = 19 of 25; booking form = 10 of 20; 29 of 45 = 64
      const wantBars = ["19 / 25", "10 / 20", "4 to answer", "3 to answer", "1 to answer"];
      s.score === "64" && s.letter === "C" && JSON.stringify(s.bars) === JSON.stringify(wantBars)
        ? ok(`a. score updates from the stubbed answers: 64 (C), sections ${s.bars.join(", ")}`) : bad(`a. score ${s.score} ${s.letter} [${s.bars.join(", ")}]`);
      const wantChips = ["Found on your site: a tap-to-call link to (513) 555-0142", "Checked your site: no call button near the top of the home page",
        "Found on your site: a text link (sms:) on the contact page", "Found on your site: \"Mon to Fri 8 to 5\" on the home page",
        "Found on your site: the site loads over https", "Found on your site: a contact form on /contact"];
      JSON.stringify(s.chips) === JSON.stringify(wantChips) ? ok(`a. evidence chip under each of the 6 checks, e.g. "${s.chips[0]}"`) : bad("a. chips: " + JSON.stringify(s.chips));
      s.siteHead === "What we found on sample-fixit.example" && !s.askHasSite ? ok(`a. website group headed "${s.siteHead}", no "Do you have a website?" question`) : bad(`a. site heading "${s.siteHead}" askHasSite=${s.askHasSite}`);
      s.count === "8 quick questions" && /8 quick questions/.test(s.note) && /We read 2 pages on sample-fixit\.example/.test(s.note)
        ? ok(`a. "${s.count}" and the note: "${s.note}"`) : bad(`a. count "${s.count}", note "${s.note}"`);
      s.focusedQ === "Have you claimed and verified your Google business profile?" ? ok("a. focus lands on the first open question (Google profile claimed)") : bad("a. focus on: " + s.focusedQ);
      common("a. readable", s, errs);
      if (SHOT_DIR) {
        const p390 = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const pg = await p390.newPage();
        await pg.route("**/check.php", async (r) => { await sleep(200); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(READABLE) }); });
        await pg.goto(`${BASE}/index.html`);
        await startReport(pg, "sample-fixit.example");
        await pg.waitForFunction(() => /What we found/.test(document.getElementById("grpSiteH").textContent));
        await sleep(900);
        fs.mkdirSync(SHOT_DIR, { recursive: true });
        const top = await pg.evaluate(() => document.getElementById("sumCard").getBoundingClientRect().top + scrollY - 12);
        const end = await pg.evaluate(() => { const r = document.getElementById("grpYou").querySelector(".cat").getBoundingClientRect(); return r.top + scrollY + 260; });
        const out = path.join(SHOT_DIR, "readable-390.png");
        await pg.screenshot({ path: out, fullPage: true, clip: { x: 0, y: top, width: 390, height: end - top } });
        console.log("     screenshot: " + out);
        await p390.close();
      }
      // answers can still be changed; open count goes down as they answer
      await page.locator('.ask[aria-label="Is there a call button before any scrolling?"] button', { hasText: "Yes" }).click();
      await page.locator('.ask[aria-label="Have you claimed and verified your Google business profile?"] button', { hasText: "Yes" }).click();
      const s2 = await summary(page);
      s2.bars[0] === "25 / 25" && s2.count === "7 quick questions" && s2.answers.cta === true
        ? ok(`a. tapping still changes an auto answer (call button -> 25 / 25) and the count drops to "${s2.count}"`) : bad(`a. after taps: ${s2.bars[0]} "${s2.count}"`);
      // lead form posts score, answers and the checked site
      await page.fill("#lName", "Test Person");
      await page.fill("#lPhone", "513-555-0100");
      await page.check("#lConsent");
      await page.click("#lSend");
      await page.waitForSelector("#leadDone:not([hidden])", { timeout: 4000 }).catch(() => {});
      const lead = sends[0] || "";
      const field = (k) => { const m = lead.match(new RegExp(`name="${k}"\\r\\n\\r\\n([^\\r]*)`)); return m ? m[1] : null; };
      field("site") === "sample-fixit.example" && field("score") && /tap=true/.test(field("answers") || "") && /book=form/.test(field("answers") || "") && field("form") === "grader"
        ? ok(`a. lead form posts site=${field("site")}, score=${field("score")}, grade=${field("grade")}, answers=${field("answers")}`) : bad("a. lead post: " + lead.slice(0, 400));
      await ctx.close();
    }

    // ---- b. readable:false
    {
      const reason = "That address didn't answer when we tried it";
      const { ctx, page, errs, checks } = await startPage(browser, { check: [200, { ok: true, readable: false, site: "sample-fixit.example", reason }] });
      await startReport(page, "sample-fixit.example");
      await page.waitForFunction(() => /No problem/.test(document.getElementById("repNote").textContent), null, { timeout: 4000 }).catch(() => {});
      const s = await summary(page);
      s.note.startsWith(reason + ".") && /answer the website questions yourself/.test(s.note) && s.askHasSite && s.chips.length === 0 && !s.checkingShown && checks.length === 1
        ? ok(`b. not readable: "${s.note}"; website questions asked by hand, no chips`) : bad("b. " + JSON.stringify(s));
      s.focusedQ === "Do you have a website?" ? ok("b. focus lands on the first open question (Do you have a website?)") : bad("b. focus on: " + s.focusedQ);
      common("b. not readable", s, errs);
      await ctx.close();
    }

    // ---- c. 429
    {
      const error = "That's a lot of checks from one place. Try again in an hour, or answer the questions yourself.";
      const { ctx, page, errs } = await startPage(browser, { check: [429, { ok: false, error }], allowCheckFail: true });   // the browser logs any 429 itself
      await startReport(page, "sample-fixit.example");
      await page.waitForFunction(() => /No problem/.test(document.getElementById("repNote").textContent), null, { timeout: 4000 }).catch(() => {});
      const s = await summary(page);
      s.note.startsWith(error) && s.askHasSite && s.askTap ? ok(`c. 429: "${s.note}"`) : bad("c. " + JSON.stringify(s));
      common("c. too many checks", s, errs);
      await ctx.close();
    }

    // ---- d. no website yet
    {
      const { ctx, page, errs, checks } = await startPage(browser, { check: [200, READABLE] });
      await startReport(page, "", true);
      await sleep(400);
      const s = await summary(page);
      const disabled = await page.isDisabled("#gSite");
      checks.length === 0 && s.answers.hasSite === false && disabled && s.bars[0] === "0 / 25" && s.bars[1] === "0 / 20" && s.count === "8 quick questions"
        ? ok(`d. no website yet: no check.php request, hasSite=false, website field disabled, "${s.count}"`) : bad(`d. requests=${checks.length} ${JSON.stringify(s)}`);
      /No website yet is a fine place to start/.test(s.note) ? ok(`d. note: "${s.note}"`) : bad("d. note: " + s.note);
      common("d. no website yet", s, errs);
      await ctx.close();
    }

    // ---- e. network failure
    {
      const { ctx, page, errs } = await startPage(browser, { check: "abort", allowCheckFail: true });
      await startReport(page, "sample-fixit.example");
      await page.waitForFunction(() => /No problem/.test(document.getElementById("repNote").textContent), null, { timeout: 4000 }).catch(() => {});
      const s = await summary(page);
      s.note.startsWith("We couldn't check your site just now.") && s.askHasSite ? ok(`e. network failure: "${s.note}"`) : bad("e. " + JSON.stringify(s));
      common("e. network failure", s, errs);
      await ctx.close();
    }

    // ---- f. address refused (ok:false) and a bad address caught before sending
    {
      const error = "That doesn't look like a website address. Try something like yourbusiness.com.";
      const { ctx, page, errs, checks } = await startPage(browser, { check: [200, { ok: false, error }], delay: 200 });
      await startReport(page, "not a site");
      const s0 = await summary(page);
      checks.length === 0 && /doesn't look like a web address/.test(s0.startNote) ? ok(`f. "not a site" caught in the page, nothing sent: "${s0.startNote}"`) : bad(`f. local check: ${checks.length} "${s0.startNote}"`);
      await page.fill("#gSite", "sample-fixit.example");
      await page.click("#gStartForm button[type=submit]");
      await page.waitForFunction((e) => document.getElementById("gStartNote").textContent === e, error, { timeout: 4000 }).catch(() => {});
      const s = await summary(page);
      const focus = await page.evaluate(() => document.activeElement.id);
      s.startNote === error && focus === "gSite" && !s.checkingShown && s.score === "50"
        ? ok("f. server refusal shown at the form, focus back on the website box, summary restored") : bad(`f. ${focus} ${JSON.stringify(s)}`);
      common("f. address refused", s, errs);
      await ctx.close();
    }

    // ---- g. reduced motion
    {
      const { ctx, page, errs } = await startPage(browser, { check: [200, READABLE], reduce: true, delay: 300 });
      await startReport(page, "sample-fixit.example");
      const anim = await page.evaluate(() => { const d = document.querySelector("#gCheckList .st"); return d ? getComputedStyle(d).animationName : "none"; });
      await page.waitForFunction(() => /What we found/.test(document.getElementById("grpSiteH").textContent), null, { timeout: 3000 }).catch(() => {});
      const s = await summary(page);
      anim === "none" && s.score === "64" && s.chips.length === 6 ? ok("g. reduced motion: no waiting animation, same result (64, 6 chips)") : bad(`g. anim=${anim} ${s.score} ${s.chips.length}`);
      common("g. reduced motion", s, errs);
      await ctx.close();
    }
  } finally {
    await browser.close();
    php.kill();
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll website check (auto-grade) checks passed");
  process.exit(failures ? 1 : 0);
})();
