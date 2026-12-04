/* Phase 7 checks: the upload zips work the way docs/deploy-siteground.md says.
   Run: python3 build.py && node tests/phase7.js        (needs PHP 8 and unzip; no internet)

   Each zip is extracted into a throwaway folder laid out like SiteGround, then served
   with PHP's built-in server behind tools/dev-router.php (which mirrors the .htaccess rules):

     Layout 1 "own website":  www/site/.env  +  www/site/public_html/<zip contents>
     Layout 2 "subdomain inside another site": public_html/check/<zip contents> + .env in check/,
               plus a decoy .env in public_html (another site's) that must never be read

   a  every zip has index.html, .htaccess and (marketing) send.php/check.php at the top level,
      and no .env, leads, logs, cache files, markdown or private client files
   b  every page and asset the pages link to loads (200)
   c  the .env is found in both places: a dry-run lead is logged to the inbox written in that .env
   d  config.php, .env, leads/*, check-cache/*, .htaccess and the dry-run log return 403
   e  the website check (check.php) answers from the extracted zip and reads a site
   f  the client zip ships the https redirect only when force_https is on, and no PHP
*/
"use strict";
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const ROUTER = path.join(ROOT, "tools", "dev-router.php");
const P0 = 9850 + Math.floor(Math.random() * 100);
let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const check = (cond, m) => (cond ? ok(m) : bad(m));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function serve(docroot, port, env = {}) {
  const p = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", docroot, ROUTER],
    { stdio: "ignore", env: { ...process.env, ...env } });
  return p;
}
const get = async (port, p) => { try { const r = await fetch(`http://127.0.0.1:${port}${p}`, { redirect: "manual" }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: String(e) }; } };
const zipList = (z) => execFileSync("unzip", ["-Z1", z], { encoding: "utf8" }).split("\n").filter(Boolean);

function linkedFiles(html) {
  const out = new Set();
  for (const m of html.matchAll(/(?:href|src)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:|tel:|data:|\/\/|#)/.test(u) || u === "") continue;
    out.add(u.replace(/^\.?\//, ""));
  }
  return [...out];
}

async function sendLead(port) {
  const body = new URLSearchParams({ form: "contact", name: "Phase 7 Test", email: "p7@example.com", phone: "513-555-0100",
    message: "Deploy kit test (fictional)", website: "", elapsed: "9" });
  const r = await fetch(`http://127.0.0.1:${port}/send.php`, { method: "POST", body });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

(async () => {
  const procs = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p7-"));
  try {
    // ---------------------------------------------------------------- a. zip contents
    const mz = path.join(DIST, "marketing-upload.zip");
    const cz = path.join(DIST, "sample-handyman-upload.zip");
    for (const z of [mz, cz]) check(fs.existsSync(z), `${path.basename(z)} exists`);
    const mlist = zipList(mz), clist = zipList(cz);
    for (const f of ["index.html", ".htaccess", "send.php", "check.php", "config.php", "leads/.htaccess", "check-cache/.htaccess"])
      check(mlist.includes(f), `marketing zip has ${f} at the right level`);
    for (const f of ["index.html", ".htaccess", "book.html"]) check(clist.includes(f), `client zip has ${f} at the top level`);
    const forbidden = (f) => /(^|\/)\.env/.test(f) || /\.(csv|log|md|count|tmp)$/.test(f) || /private/.test(f)
      || (/^(leads|check-cache)\//.test(f) && !f.endsWith(".htaccess")) || /^[^/]+\/index\.html$/.test(f) && !f.startsWith("assets/");
    for (const [n, l] of [["marketing", mlist], ["client", clist]]) {
      const badOnes = l.filter(forbidden);
      check(badOnes.length === 0, `${n} zip has nothing private or nested (${badOnes.join(", ") || "clean"})`);
    }

    // ---------------------------------------------------------------- layouts
    const L1 = path.join(tmp, "www", "site"), L1pub = path.join(L1, "public_html");
    const L2pub = path.join(tmp, "public_html"), L2 = path.join(L2pub, "check");
    fs.mkdirSync(L1pub, { recursive: true }); fs.mkdirSync(L2, { recursive: true });
    execFileSync("unzip", ["-q", mz, "-d", L1pub]);
    execFileSync("unzip", ["-q", mz, "-d", L2]);
    const env = (inbox) => ["LEAD_INBOX=" + inbox, "FROM_EMAIL=check@example.com", "FROM_NAME=Test", "DRY_RUN=1", "GOOGLE_PLACES_API_KEY=", ""].join("\n");
    fs.writeFileSync(path.join(L1, ".env"), env("layout1@example.com"));   // one folder above public_html
    fs.writeFileSync(path.join(L2, ".env"), env("layout2@example.com"));   // same folder (subdomain case)
    fs.writeFileSync(path.join(L2pub, ".env"), env("decoy@example.com"));  // another site's .env in the main public_html: must be ignored

    // fixture business site for the website check: the sample client site
    const CL = path.join(tmp, "client"); fs.mkdirSync(CL);
    execFileSync("unzip", ["-q", cz, "-d", CL]);
    const PC = P0 + 2; procs.push(serve(CL, PC));

    const P1 = P0, P2 = P0 + 1;
    procs.push(serve(L1pub, P1, { CC_CHECK_ALLOW_LOCAL: "1" }));
    procs.push(serve(L2pub, P2));
    await sleep(900);

    // ---------------------------------------------------------------- b. pages and assets
    const pages = mlist.filter(f => f.endsWith(".html"));
    const seen = new Set();
    let missing = [];
    for (const pg of pages) {
      const r = await get(P1, "/" + pg);
      if (r.status !== 200) { missing.push(pg + " " + r.status); continue; }
      for (const f of linkedFiles(r.text)) {
        if (seen.has(f)) continue; seen.add(f);
        const a = await get(P1, "/" + f);
        if (a.status !== 200) missing.push(`${f} (linked from ${pg}) ${a.status}`);
      }
    }
    check(missing.length === 0, `all ${pages.length} marketing pages and ${seen.size} linked files load${missing.length ? ": " + missing.join("; ") : ""}`);
    const r2 = await get(P2, "/check/index.html");
    check(r2.status === 200, "the same site works from a subfolder (subdomain layout)");
    const cpages = clist.filter(f => f.endsWith(".html"));
    let cmiss = [];
    for (const pg of cpages) {
      const r = await get(PC, "/" + pg);
      if (r.status !== 200) cmiss.push(pg);
      for (const f of linkedFiles(r.text)) { const a = await get(PC, "/" + f); if (a.status !== 200) cmiss.push(f); }
    }
    check(cmiss.length === 0, `all ${cpages.length} client pages and their files load${cmiss.length ? ": " + cmiss.join(", ") : ""}`);

    // ---------------------------------------------------------------- c. .env found in both places
    const s1 = await sendLead(P1);
    const log1 = fs.existsSync(path.join(L1pub, "leads", "dry-run.log")) ? fs.readFileSync(path.join(L1pub, "leads", "dry-run.log"), "utf8") : "";
    check(s1.json.ok === true && log1.includes("layout1@example.com"), ".env one folder above public_html is used (dry-run lead logged to its inbox)");
    const s2 = await fetch(`http://127.0.0.1:${P2}/check/send.php`, { method: "POST", body: new URLSearchParams({ form: "contact", name: "Phase 7 Test", email: "p7@example.com", phone: "513-555-0100", message: "Deploy kit test (fictional)", website: "", elapsed: "9" }) }).then(r => r.json()).catch(() => ({}));
    const log2 = fs.existsSync(path.join(L2, "leads", "dry-run.log")) ? fs.readFileSync(path.join(L2, "leads", "dry-run.log"), "utf8") : "";
    check(s2.ok === true && log2.includes("layout2@example.com") && !log2.includes("decoy@"), ".env in the site's own folder is used, and another site's .env in the public_html above is ignored (subdomain case)");

    // ---------------------------------------------------------------- d. protected files
    fs.writeFileSync(path.join(L1pub, "leads", "grader.csv"), "name,email\nFictional,f@example.com\n");
    fs.writeFileSync(path.join(L2, "leads", "grader.csv"), "name,email\nFictional,f@example.com\n");
    const blocked = ["/config.php", "/.env", "/.htaccess", "/leads/", "/leads/dry-run.log", "/leads/contact.csv", "/leads/grader.csv", "/leads/.htaccess", "/check-cache/", "/check-cache/check.log"];
    const notBlocked = [];
    for (const p of blocked) { const r = await get(P1, p); if (r.status !== 403) notBlocked.push(`${p} ${r.status}`); }
    for (const p of ["/check/.env", "/check/config.php", "/check/leads/dry-run.log", "/check/leads/grader.csv", "/.env"]) { const r = await get(P2, p); if (r.status !== 403) notBlocked.push(`${p} ${r.status}`); }
    check(notBlocked.length === 0, `settings, leads, logs and cache are blocked (403)${notBlocked.length ? ": " + notBlocked.join(", ") : ""}`);
    for (const r of [await get(P1, "/config.php"), await get(P2, "/check/.env")])
      check(!/LEAD_INBOX|layout\d@/.test(r.text), "no settings text is ever served");

    // ---------------------------------------------------------------- e. website check from the zip
    const cr = await fetch(`http://127.0.0.1:${P1}/check.php`, { method: "POST",
      body: new URLSearchParams({ url: `http://127.0.0.1:${PC}/`, website: "", elapsed: "5", name: "Dent Ridge Handyman", town: "Cincinnati" }) });
    const cj = await cr.json().catch(() => ({}));
    check(cr.status === 200 && cj.ok === true && cj.readable !== false, `check.php reads a website from the extracted zip (status ${cr.status})`);
    check(cj.google && cj.google.status === "off", `Google lookup stays off with a blank key (${cj.google && cj.google.status})`);
    const gr = await get(P1, "/check.php");
    check(gr.status === 405, "check.php refuses a plain visit (405)");

    // ---------------------------------------------------------------- f. client https rule
    const cht = fs.readFileSync(path.join(CL, ".htaccess"), "utf8");
    const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "clients", "_sample.json"), "utf8"));
    check(/RewriteRule \^ https:/.test(cht) === !!sample.force_https, `client .htaccess has the https redirect only when force_https is on (${sample.force_https})`);
    check(!clist.some(f => f.endsWith(".php")), "client zip has no PHP (nothing to configure on client sites)");
  } catch (e) {
    bad("test crashed: " + (e.stack || e));
  } finally {
    for (const p of procs) p.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 7 checks passed");
  process.exit(failures ? 1 : 0);
})();
