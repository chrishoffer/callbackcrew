/* Phase 3 checks: lead capture, dry run, and the protected files.
   Run: python3 build.py marketing && node tests/phase3.js     (needs PHP 8 and Playwright)

   Runs against a throwaway copy of dist/marketing with a TEST .env one folder up
   (test inbox, DRY_RUN=1, HubSpot push switched on with fake IDs). Nothing is emailed
   and nothing goes to HubSpot: dry run writes both to leads/dry-run.log instead.

   1. a report card lead from the real page (browser) gets the "Got it" message, a CSV row and a logged email
   2. the logged HubSpot submission is there, and the HubSpot IDs are not written anywhere
   3. a contact form lead is saved to its own CSV
   4. spam guards: honeypot, under 3 seconds, and a second send within 30 seconds
   5. leads/, its files, config.php and .env return 403 (through tools/dev-router.php, which mirrors .htaccess)
   6. the .htaccess files that do this on SiteGround are in the build and the zip
*/
"use strict";
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const PORT = 8950 + Math.floor(Math.random() * 40);
const BASE = `http://127.0.0.1:${PORT}`;
const FAKE_PORTAL = "98765432", FAKE_FORM = "0f0f0f0f-1111-2222-3333-444444444444";

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function post(fields, ip) {
  const body = new URLSearchParams(fields);
  const r = await fetch(`${BASE}/send.php`, { method: "POST", body });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p3-"));
  const docroot = path.join(tmp, "site");
  fs.cpSync(path.join(ROOT, "dist", "marketing"), docroot, { recursive: true });
  fs.writeFileSync(path.join(tmp, ".env"), [
    "LEAD_INBOX=leads-test@example.com", "FROM_EMAIL=check@example.com", "DRY_RUN=1",
    "HUBSPOT_PUSH_ENABLED=1", `HUBSPOT_PORTAL_ID=${FAKE_PORTAL}`, `HUBSPOT_FORM_GRADER=${FAKE_FORM}`, "HUBSPOT_FORM_CONTACT=", ""].join("\n"));
  fs.writeFileSync(path.join(docroot, ".env"), "SHOULD_NEVER_BE_SERVED=1\n");   // to prove .env is blocked
  const php = spawn("php", ["-S", `127.0.0.1:${PORT}`, "-t", docroot, path.join(ROOT, "tools", "dev-router.php")], { stdio: "ignore" });
  await sleep(700);
  const leads = path.join(docroot, "leads");
  const read = (f) => fs.existsSync(path.join(leads, f)) ? fs.readFileSync(path.join(leads, f), "utf8") : "";
  const browser = await chromium.launch();
  try {
    // 1. report card lead through the real page
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.goto(`${BASE}/index.html`);
    await page.fill("#gName", "Sample Fix-It (fictional)");
    await page.fill("#gTown", "Delhi");
    await page.click("#gStartForm button[type=submit]");
    const C = await page.evaluate(() => Object.fromEntries(Object.entries(window.CCGrade.C).map(([k, c]) => [k, c.q])));
    for (const [k, label] of [["hasSite", "No"], ["gclaim", "Yes"], ["gmatch", "Yes"], ["gphotos", "No"], ["gposts", "No"], ["rating", "4.7 or higher"], ["count", "Under 10"], ["askrev", "Not really"], ["follow", "Nothing reliable"]])
      await page.locator(`.ask[aria-label="${C[k]}"] button`, { hasText: label }).first().click();
    const score = (await page.textContent("#dial .mid b")).trim();
    await page.fill("#lName", "Test Person");
    await page.fill("#lPhone", "513-555-0100");
    await page.fill("#lEmail", "test.person@example.com");
    await page.check("#lConsent");
    await sleep(3200);   // the form ignores anything sent in under 3 seconds
    await page.click("#lSend");
    await page.waitForSelector("#leadDone:not([hidden])", { timeout: 6000 }).catch(() => {});
    const done = await page.isVisible("#leadDone");
    done && !errs.length ? ok(`report card lead (score ${score}): visitor sees "${(await page.textContent("#leadDone h3")).trim()}"`) : bad(`report card lead: thank-you not shown ${errs.join(" ")} note="${await page.textContent("#formNote")}"`);
    await page.close();

    const csv = read("grader.csv").trim().split("\n");
    csv.length === 2 && /Sample Fix-It/.test(csv[1]) && new RegExp(`,${score},F,`).test(csv[1]) && /,text,yes,no$/.test(csv[1]) && /,site,score,/.test(csv[0]) && /,textOk,test_call$/.test(csv[0])
      ? ok(`leads/grader.csv: header + 1 row (${csv[1].slice(0, 90)}...)`) : bad("grader.csv: " + csv.join(" | "));
    const log = read("dry-run.log");
    /DRY RUN: email NOT sent/.test(log) && /To: leads-test@example\.com/.test(log) && /Subject: New report card lead: Sample Fix-It \(fictional\) \(grade F\)/.test(log) && /Reply-To: test\.person@example\.com/.test(log)
      ? ok("leads/dry-run.log has the would-be email: to the lead inbox, subject with the grade, reply-to the lead") : bad("dry-run email missing:\n" + log);

    // 2. HubSpot submission logged, IDs never written down
    const hs = log.match(/DRY RUN: HubSpot NOT sent, would POST to (.*?) ====\r?\n(\{.*\})/);
    let sub = null; try { sub = hs && JSON.parse(hs[2]); } catch (e) {}
    const f = sub ? Object.fromEntries(sub.fields.map(x => [x.name, x.value])) : {};
    sub && f.email === "test.person@example.com" && f.firstname === "Test" && f.lastname === "Person" && f.cc_texts_ok === "yes" && f.cc_report_grade === "F" && f.company === "Sample Fix-It (fictional)" && f.city === "Delhi"
      ? ok(`HubSpot submission logged for ${hs[1]}: ${Object.keys(f).join(", ")}`) : bad("HubSpot submission not logged as expected:\n" + log);
    const everything = fs.readdirSync(leads).map(read).join("\n");
    !everything.includes(FAKE_PORTAL) && !everything.includes(FAKE_FORM) ? ok("the HubSpot portal and form IDs are not written to any log") : bad("HubSpot IDs leaked into leads/");

    // 3. contact form, from a different visitor (rate limit is per visitor; wait it out)
    await sleep(100);
    // 4a. honeypot: bots get a quiet "ok" and nothing is saved
    const before = read("contact.csv");
    let r = await post({ form: "contact", elapsed: "9", website: "http://spam.example", name: "Bot", phone: "5135550100", prefer: "call" });
    r.json.ok && read("contact.csv") === before ? ok("honeypot filled: quiet ok, nothing saved") : bad("honeypot: " + JSON.stringify(r));
    // 4b. too fast
    r = await post({ form: "contact", elapsed: "1", website: "", name: "Fast", phone: "5135550100", prefer: "call" });
    r.json.ok && read("contact.csv") === before ? ok("sent in under 3 seconds: quiet ok, nothing saved") : bad("speed check: " + JSON.stringify(r));
    // 4c. rate limit: the browser lead above came from this same address seconds ago
    r = await post({ form: "contact", elapsed: "9", website: "", name: "Second Try", phone: "5135550100", prefer: "call" });
    r.status === 422 && /few seconds/.test(r.json.error) ? ok(`second send within 30 seconds refused: "${r.json.error}"`) : bad("rate limit: " + JSON.stringify(r));
    // 4d. validation still works
    r = await post({ form: "contact", elapsed: "9", website: "", name: "No Contact", prefer: "call" });
    r.status === 422 ? ok(`missing phone and email refused: "${r.json.error}"`) : bad("validation: " + JSON.stringify(r));

    // contact lead: clear the rate-limit stamp the way 30 seconds would
    for (const f of fs.readdirSync(os.tmpdir())) if (/^cc_[0-9a-f]{32}$/.test(f)) { try { fs.rmSync(path.join(os.tmpdir(), f)); } catch (e) {} }
    r = await post({ form: "contact", elapsed: "12", website: "", name: "Contact Tester", shop: "Example Handyman Co.", phone: "513-555-0111", email: "", message: "Line one\nLine two", prefer: "call", textOk: "0" });
    const ccsv = read("contact.csv").trim().split("\n");
    r.json.ok && ccsv.length === 2 && /Contact Tester/.test(ccsv[1]) && /Line one \/ Line two/.test(ccsv[1]) && /New contact: Contact Tester \(Example Handyman Co\.\)/.test(read("dry-run.log")) && /form ID for 'contact' not set/.test(read("dry-run.log"))
      ? ok("contact lead: own CSV (leads/contact.csv), email logged, multi-line message kept; log says its HubSpot form isn't set yet") : bad("contact lead: " + JSON.stringify(r) + " " + ccsv.join(" | "));

    // 3b. grader lead asking for the after-hours test call (site + test_call columns); a phone is required for it
    const clearStamps = () => { for (const f of fs.readdirSync(os.tmpdir())) if (/^cc_[0-9a-f]{32}$/.test(f)) { try { fs.rmSync(path.join(os.tmpdir(), f)); } catch (e) {} } };
    clearStamps();
    const tc = { form: "grader", elapsed: "12", website: "", shop: "Test Call Handyman (fictional)", town: "Norwood", site: "testcall.example", score: "61", grade: "C", sections: "5", name: "Tess Caller", test_call: "1" };
    r = await post({ ...tc, email: "tess@example.com", prefer: "email" });
    r.status === 422 && r.json.error === "Add a phone number so we can call." ? ok(`test call without a phone refused: "${r.json.error}"`) : bad("test call no phone: " + JSON.stringify(r));
    r = await post({ ...tc, phone: "513-555-0142", prefer: "call" });
    const gcsv = read("grader.csv").trim().split("\n");
    r.json.ok && gcsv.length === 3 && /,testcall\.example,61,C,/.test(gcsv[2]) && /,yes$/.test(gcsv[2])
      && /Subject: New report card lead: Test Call Handyman \(fictional\) \(grade C\) — test call requested/.test(read("dry-run.log"))
      && /Website checked:\s+testcall\.example/.test(read("dry-run.log")) && /Wants a free after-hours test call:\s+yes/.test(read("dry-run.log"))
      && /"name":"cc_test_call","value":"yes"/.test(read("dry-run.log"))
      ? ok(`test call lead: CSV row has site + test_call (${gcsv[2].slice(-60)}), subject says "test call requested", HubSpot gets cc_test_call=yes`)
      : bad("test call lead: " + JSON.stringify(r) + " " + gcsv.join(" | "));
    // 3c. an older grader.csv (header without the new columns) is set aside, never appended to under the wrong header
    fs.writeFileSync(path.join(leads, "grader.csv"), "when,shop,trade,town,score,grade,sections,answers,name,phone,email,prefer,textOk\n2026-12-01T10:00:00+00:00,Old Row (fictional),,,50,D,5,,Old,5135550100,,call,no\n");
    clearStamps();
    r = await post({ ...tc, phone: "513-555-0142", prefer: "call", test_call: "0" });
    const set = fs.readdirSync(leads).filter(f => /^grader-before-\d{4}-\d\d-\d\d-\d{6}\.csv$/.test(f));
    const fresh = read("grader.csv").trim().split("\n");
    r.json.ok && set.length === 1 && /Old Row/.test(read(set[0])) && fresh.length === 2 && /,test_call$/.test(fresh[0]) && /,no$/.test(fresh[1])
      ? ok(`old-format grader.csv set aside as leads/${set[0]}; new grader.csv starts with the new header`) : bad("csv rotation: " + fs.readdirSync(leads).join(",") + " | " + fresh.join(" | "));

    // 5. protected paths
    const paths = ["/config.php", "/.env", "/leads/", "/leads", "/leads/grader.csv", "/leads/contact.csv", "/leads/dry-run.log", "/.htaccess", "/leads/.htaccess"];
    const codes = [];
    for (const p of paths) { const res = await fetch(BASE + p); codes.push(`${p} ${res.status}`); if (res.status !== 403) bad(`${p} returned ${res.status}, expected 403`); }
    if (codes.every(c => / 403$/.test(c))) ok("403 for " + paths.join(", "));
    const home = await fetch(BASE + "/index.html");
    home.status === 200 ? ok("pages still load (index.html 200)") : bad("index.html " + home.status);
    const direct = await fetch(BASE + "/send.php");
    direct.status === 405 ? ok("send.php only answers form posts (GET gives 405)") : bad("GET send.php " + direct.status);
  } finally {
    await browser.close(); php.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  }

  // 6. .htaccess rules shipped
  const ht = fs.readFileSync(path.join(ROOT, "dist", "marketing", ".htaccess"), "utf8");
  const lht = fs.readFileSync(path.join(ROOT, "dist", "marketing", "leads", ".htaccess"), "utf8");
  const zipList = execFileSync("python3", ["-c", "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", path.join(ROOT, "dist", "marketing-upload.zip")], { encoding: "utf8" });
  /config\\\.php/.test(ht) && /\\\.env/.test(ht) && /csv\|log/.test(ht) && /Require all denied/.test(lht) && /leads\/\.htaccess/.test(zipList) && !/\.env|\.csv|\.log/.test(zipList.replace(/\.htaccess/g, ""))
    ? ok(".htaccess (config.php, .env, csv/log) and leads/.htaccess are in the build and zip; no .env, CSV or log in the zip")
    : bad(".htaccess rules or zip contents wrong");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 3 checks passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
