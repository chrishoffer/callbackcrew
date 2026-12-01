/* Phase 4 checks: client intake form and onboarding.
   Run: python3 build.py && node tests/phase4.js       (needs Python 3, PHP 8 and Playwright)

   1. intake page at 375 px: no console errors, no sideways scroll, every field labeled,
      no password fields and no field that asks for a password
   2. an empty submit lists every required item and sends nothing
   3. a password typed into the notes is refused in the browser, and by send.php if posted directly
   4. send.php refuses missing required fields and badly formed hours
   5. a full intake from the browser shows the thank-you, writes leads/intake.csv and logs the email (dry run)
   6. tools/intake_to_client.py turns that row into a client config that builds, with private details kept apart
   7. docs/onboarding-checklist.md: every step has an owner (Chris, Claude or Customer), days 0 to 7
*/
"use strict";
const { chromium } = require("playwright");
const { spawn, execFileSync, spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = 9010 + Math.floor(Math.random() * 40);
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clearStamps = () => { for (const f of fs.readdirSync(os.tmpdir())) if (/^cc_[0-9a-f]{32}$/.test(f)) { try { fs.rmSync(path.join(os.tmpdir(), f)); } catch (e) {} } };
async function post(fields) {
  clearStamps();
  const r = await fetch(`${BASE}/send.php`, { method: "POST", body: new URLSearchParams(Object.assign({ form: "intake", elapsed: "60", website: "" }, fields)) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const GOOD = {
  shop: "Sample Fix-It (fictional)", owner: "Test Owner", phone: "513-555-0144", email: "owner@example.com",
  biz_phone: "513-555-0145", carrier: "verizon", services: "Doors and windows, Honey-do lists", towns: "West Side: Delhi, Westwood",
  hours: "mon=08:00-17:00; tue=08:00-17:00; wed=08:00-17:00; thu=08:00-17:00; fri=08:00-16:00; sat=closed; sun=closed", consent: "1",
};

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p4-"));
  const docroot = path.join(tmp, "site");
  fs.cpSync(path.join(ROOT, "dist", "marketing"), docroot, { recursive: true });
  fs.writeFileSync(path.join(tmp, ".env"), "LEAD_INBOX=leads-test@example.com\nFROM_EMAIL=check@example.com\nDRY_RUN=1\n");
  const php = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", docroot, path.join(ROOT, "tools", "dev-router.php")], { stdio: "ignore" });
  await sleep(700);
  const leads = path.join(docroot, "leads");
  const read = (f) => fs.existsSync(path.join(leads, f)) ? fs.readFileSync(path.join(leads, f), "utf8") : "";
  const browser = await chromium.launch();
  try {
    // 1. page basics
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errs.push(m.text()); });
    const posts = []; page.on("request", r => { if (r.url().endsWith("/send.php")) posts.push(r); });
    await page.goto(`${BASE}/intake.html`);
    const info = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      unlabeled: Array.from(document.querySelectorAll("#intakeForm input, #intakeForm select, #intakeForm textarea"))
        .filter(el => !el.closest(".hp") && !(el.labels && el.labels.length) && !el.getAttribute("aria-label") && !el.getAttribute("aria-describedby")).map(el => el.name),
      pwFields: document.querySelectorAll('input[type="password"]').length,
      asksPw: Array.from(document.querySelectorAll("#intakeForm label, #intakeForm legend, #intakeForm [placeholder]"))
        .map(el => (el.textContent || "") + " " + (el.getAttribute("placeholder") || "")).filter(t => /password|passcode|login details/i.test(t)),
      noindex: (document.querySelector('meta[name="robots"]') || {}).content || "",
      inNav: !!document.querySelector('#siteNav a[href="intake.html"]'),
      fields: document.querySelectorAll("#intakeForm input:not([type=hidden]), #intakeForm select, #intakeForm textarea").length,
    }));
    if (errs.length) bad("console errors: " + errs.join(" | "));
    else if (info.overflow > 0) bad(`sideways scroll ${info.overflow}px`);
    else if (info.unlabeled.length) bad("unlabeled fields: " + info.unlabeled.join(", "));
    else ok(`intake.html at 375 px: no console errors, no sideways scroll, all ${info.fields} fields labeled`);
    info.pwFields === 0 && info.asksPw.length === 0 ? ok("no password fields, and no label or placeholder asks for a password") : bad(`password fields: ${info.pwFields}; labels asking: ${info.asksPw.join(" / ")}`);
    /noindex/.test(info.noindex) && !info.inNav ? ok("page is kept out of search (noindex) and out of the main menu") : bad("noindex/menu: " + info.noindex + " " + info.inNav);

    // 2. empty submit
    await page.click("#iSend");
    const listed = await page.$$eval("#errList li", els => els.map(e => e.textContent));
    const need = [/business name/i, /your name/i, /cell/i, /email/i, /number customers call/i, /phone company/i, /service/i, /town/i, /tick the box/i];
    const missing = need.filter(rx => !listed.some(t => rx.test(t)));
    !missing.length && posts.length === 0 && await page.isVisible("#errBox")
      ? ok(`empty submit lists ${listed.length} things to fix, nothing sent`) : bad(`empty submit: listed [${listed.join(" | ")}], missing ${missing}, posts ${posts.length}`);

    // fill it in properly
    await page.fill("#iShop", "Sample Fix-It (fictional)");
    await page.fill("#iOwner", "Test Owner");
    await page.fill("#iPhone", "513-555-0144");
    await page.fill("#iEmail", "owner@example.com");
    await page.fill("#iBizPhone", "513-555-0145");
    await page.selectOption("#iCarrier", "tmobile");
    await page.selectOption("#iCallback", "30");
    await page.fill("#iSignoff", "Sample Fix-It");
    await page.check('input[name=svc][value="Doors and windows"]');
    await page.check('input[name=svc][value="Small plumbing fixes"]');
    await page.check('input[name=svc][value="Honey-do lists"]');
    await page.fill("#iSvcOther", "Pressure washing");
    await page.click('button[data-all="River towns"]');
    await page.check('input[name=town][value="Delhi"]');
    await page.check('input[name=town][value="Westwood"]');
    await page.check("input[name=closed_sat]"); // already closed; keep
    await page.uncheck("input[name=closed_sat]");
    await page.fill("input[name=open_sat]", "09:00");
    await page.fill("input[name=close_sat]", "12:00");
    await page.selectOption("#iIns", "yes");
    await page.fill("#iMin", "One-hour minimum");
    await page.fill("#iReview", "https://g.page/r/example-review-link");

    // 3. password guard (browser)
    await page.fill("#iNotes", "Google login password: hunter2");
    await page.check("#iConsent");
    await page.click("#iSend");
    const pwErr = await page.$$eval("#errList li", els => els.map(e => e.textContent).join(" "));
    /password/i.test(pwErr) && posts.length === 0 ? ok(`password in notes refused in the browser: "${pwErr}"`) : bad("browser password guard: " + pwErr);
    await page.fill("#iNotes", "Best to call after 4pm. Truck has our logo.");

    // 5. full submit
    await sleep(2500);
    await page.click("#iSend");
    await page.waitForSelector("#iDone:not([hidden])", { timeout: 6000 }).catch(() => {});
    (await page.isVisible("#iDone")) ? ok(`full intake: "${(await page.textContent("#iDone h2")).trim()}" shown`) : bad("thank-you not shown: " + await page.textContent("#iNote"));
    await page.close();
    const csv = read("intake.csv").trim().split("\n");
    const log = read("dry-run.log");
    csv.length === 2 && /Sample Fix-It/.test(csv[1]) && /tmobile/.test(csv[1]) && /River towns: Sayler Park, Addyston, North Bend, Cleves/.test(csv[1]) && /sat=09:00-12:00/.test(csv[1])
      ? ok("leads/intake.csv has the row: carrier, towns by area, hours as typed") : bad("intake.csv: " + csv.join(" | "));
    /Subject: New client intake: Sample Fix-It \(fictional\)/.test(log) && /DRY RUN: email NOT sent/.test(log)
      ? ok("intake email logged in dry run (not sent)") : bad("intake email not logged");

    // 3b + 4. server-side checks
    let r = await post(Object.assign({}, GOOD, { notes: "wifi pw: abc123" }));
    r.status === 422 && /passwords/i.test(r.json.error) ? ok(`send.php refuses a password even if posted directly: "${r.json.error}"`) : bad("server password guard: " + JSON.stringify(r));
    r = await post(Object.assign({}, GOOD, { carrier: "" }));
    r.status === 422 && /phone company/i.test(r.json.error) ? ok(`missing carrier refused: "${r.json.error}"`) : bad("missing carrier: " + JSON.stringify(r));
    r = await post(Object.assign({}, GOOD, { hours: "whenever" }));
    r.status === 422 && /hours/i.test(r.json.error) ? ok(`badly formed hours refused: "${r.json.error}"`) : bad("hours pattern: " + JSON.stringify(r));
    r = await post(Object.assign({}, GOOD, { consent: "0" }));
    r.status === 422 && /tick the box/i.test(r.json.error) ? ok("missing confirmation box refused") : bad("consent: " + JSON.stringify(r));
    r = await post(Object.assign({}, GOOD, { gbp_email: "not-an-email" }));
    r.status === 422 ? ok(`bad Google account email refused: "${r.json.error}"`) : bad("gbp email: " + JSON.stringify(r));

    // 6. intake -> client config -> build
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p4c-"));
    const csvCopy = path.join(work, "intake.csv"); fs.copyFileSync(path.join(leads, "intake.csv"), csvCopy);
    const out = path.join(ROOT, "clients", "zz-test-intake.json"), priv = out.replace(/\.json$/, ".private.json");
    try {
      const msg = execFileSync("python3", [path.join(ROOT, "tools", "intake_to_client.py"), csvCopy, "--out", out], { encoding: "utf8" });
      const cfg = JSON.parse(fs.readFileSync(out, "utf8")), pv = JSON.parse(fs.readFileSync(priv, "utf8"));
      const svcNames = cfg.services.map(s => s.name);
      const shape = cfg.name === "Sample Fix-It (fictional)" && cfg.hours.sat && cfg.hours.sat[0] === "09:00" && cfg.hours.sun === null
        && svcNames.includes("Doors and windows") && svcNames.includes("Pressure washing") && cfg.regions.some(x => x.name === "River towns" && x.towns.length === 4)
        && cfg.review_link === "https://g.page/r/example-review-link" && /Insured/.test(cfg.insured_line);
      const privateKept = !JSON.stringify(cfg).includes("owner@example.com") && !JSON.stringify(cfg).includes("513-555-0144") && pv.email === "owner@example.com" && pv.carrier === "tmobile";
      shape ? ok(`intake_to_client.py drafted ${path.relative(ROOT, out)}: ${svcNames.length} services, ${cfg.regions.length} areas, hours, review link`) : bad("converted config looks wrong: " + JSON.stringify(cfg).slice(0, 400));
      privateKept ? ok("owner's cell, email and notes go to the .private.json (ignored by git), not the site config") : bad("private details leaked into the site config");
      const gi = spawnSync("git", ["check-ignore", "-q", priv], { cwd: ROOT });
      gi.status === 0 ? ok("git ignores the .private.json") : bad("git does not ignore " + priv);
      const b = spawnSync("python3", ["build.py", out], { cwd: ROOT, encoding: "utf8" });
      b.status === 0 ? ok("the draft config builds: " + b.stdout.split("\n")[0]) : bad("draft config build failed: " + b.stderr);
      /Still to fill in/.test(msg) && /tagline/.test(msg) ? ok(`converter lists what's still open (${(msg.match(/^  - /gm) || []).length} items)`) : bad("converter didn't list open items");
      const again = spawnSync("python3", [path.join(ROOT, "tools", "intake_to_client.py"), csvCopy, "--out", out], { encoding: "utf8" });
      again.status !== 0 && /already exists/.test(again.stderr) ? ok("converter won't overwrite an existing config without --force") : bad("converter overwrote a config");
    } finally {
      for (const f of [out, priv]) fs.rmSync(f, { force: true });
      const slug = "sample-fix-it-fictional";
      fs.rmSync(path.join(ROOT, "dist", slug), { recursive: true, force: true });
      fs.rmSync(path.join(ROOT, "dist", slug + "-upload.zip"), { force: true });
      fs.rmSync(work, { recursive: true, force: true });
    }
  } finally {
    await browser.close(); php.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 7. checklist owners
  const md = fs.readFileSync(path.join(ROOT, "docs", "onboarding-checklist.md"), "utf8");
  const rows = md.split("\n").filter(l => /^\| \d+ \|/.test(l));
  const OWN = /^(Chris|Claude|Customer)( \+ (Chris|Claude|Customer))*$/;
  const badRows = rows.filter(l => { const c = l.split("|").map(x => x.trim()); return !OWN.test(c[3] || "") || !c[2] || !c[4]; });
  const days = new Set(rows.map(l => l.split("|")[1].trim()));
  const counts = {}; rows.forEach(l => l.split("|")[3].trim().split(" + ").forEach(o => counts[o] = (counts[o] || 0) + 1));
  rows.length && !badRows.length && [0, 1, 2, 3, 4, 5, 6, 7].every(d => days.has(String(d)))
    ? ok(`onboarding checklist: ${rows.length} steps over days 0–7, every one with an owner and a "done when" (${Object.entries(counts).map(([k, v]) => k + " " + v).join(", ")})`)
    : bad("checklist rows without a valid owner: " + badRows.join("\n"));
  /\*71/.test(md) && /\*\*61\*1/.test(md) && /\*92/.test(md) ? ok("call forwarding codes for Verizon, T-Mobile and AT&T landline are in the checklist, with sources") : bad("forwarding codes missing");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 4 checks passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
