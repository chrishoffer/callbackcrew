/* Website check (check.php) tests: detection, safety guards, spam guards, rate limit, cache.
   Run: python3 build.py && node tests/check.test.js        (needs PHP 8; no Playwright, no internet)

   Everything runs on this machine. Local fixture sites stand in for real businesses:
     A  dist/sample-handyman                 (the fictional sample client site)
     F  tests/fixtures/check-sites/          (scheduler page, contact-form page, a redirect to
                                              169.254.169.254, a JavaScript-only shell)
   check.php runs from throwaway copies of dist/marketing behind tools/dev-router.php:
     C  with CC_CHECK_ALLOW_LOCAL=1, the test-only switch that lets it read 127.0.0.1
        (honoured only by PHP's built-in dev server, read from the environment, never the request)
     D  without it, exactly like production: every local / private / trick address is refused
     E  with CC_CHECK_ALLOW_LOCAL=1 and CC_CHECK_NO_CURL=1, to prove the no-curl fallback
   The fixture servers' request logs prove that refused addresses were never fetched.

   a  the sample site: readable, tap/cta/text/hrs yes, https no, book "none", with evidence
      + book "sched" (housecallpro link) and book "form" (contact form on the inner page)
      + the answers match tools/check_site.py on the same pages (faithful port)
   b  127.0.0.1, localhost, 10.0.0.1, 169.254.169.254, [::1], 0x7f000001 and friends,
      user:pass@, port 8080, ftp://, javascript: are refused and never fetched;
      a redirect to 169.254.169.254 is refused at the hop; the escape hatch is ignored outside the dev server
   c  honeypot and too-fast posts are dropped quietly
   d  the 7th check in 10 minutes from one address gets 429
   e  a second check of the same site comes from the 24-hour cache (fixture server stopped)
   f  check-cache/ (cache files and check.log) returns 403; the log has no visitor details
   g  GET check.php returns 405
*/
"use strict";
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "dist", "marketing");
const SAMPLE = path.join(ROOT, "dist", "sample-handyman");
const FIX = path.join(__dirname, "fixtures", "check-sites");
const P0 = 9400 + Math.floor(Math.random() * 400);
const PORT = { A: P0, F: P0 + 1, C: P0 + 2, D: P0 + 3, E: P0 + 4 };
const url = (k, p = "/") => `http://127.0.0.1:${PORT[k]}${p}`;

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const procs = {}, logs = {};
function serve(name, args, extraEnv = {}) {
  const env = { ...process.env };
  delete env.CC_CHECK_ALLOW_LOCAL; delete env.CC_CHECK_NO_CURL;
  Object.assign(env, extraEnv);
  logs[name] = "";
  const p = spawn("php", args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", d => logs[name] += d); p.stderr.on("data", d => logs[name] += d);
  procs[name] = p;
}
const hits = (name) => (logs[name].match(/\]: (GET|POST|HEAD) \//g) || []).length;   // requests a fixture server answered

async function check(server, fields) {
  const body = new URLSearchParams({ elapsed: "5", website: "", ...fields });
  const r = await fetch(url(server, "/check.php"), { method: "POST", body });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  return { status: r.status, json, text };
}

function evidenceClean(j) {
  return Object.values(j.found || {}).every(v => typeof v === "string" && v.length <= 80 && !/[\x00-\x1f\x7f]/.test(v)) && !/<html|<body|<script/i.test(JSON.stringify(j));
}

(async () => {
  for (const d of [SITE, SAMPLE]) if (!fs.existsSync(path.join(d, "index.html"))) { console.log("Run python3 build.py first."); process.exit(1); }
  if (!fs.existsSync(path.join(SITE, "check.php"))) { console.log("dist/marketing/check.php missing: run python3 build.py"); process.exit(1); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-check-"));
  const roots = {}, temps = {};
  for (const k of ["C", "D", "E"]) {
    roots[k] = path.join(tmp, "site" + k); fs.cpSync(SITE, roots[k], { recursive: true });
    temps[k] = path.join(tmp, "tmp" + k); fs.mkdirSync(temps[k]);   // own temp folder = own rate-limit stamps
  }
  const router = path.join(ROOT, "tools", "dev-router.php");
  serve("A", ["-S", `127.0.0.1:${PORT.A}`, "-t", SAMPLE]);
  serve("F", ["-S", `127.0.0.1:${PORT.F}`, "-t", FIX]);
  serve("C", ["-d", `sys_temp_dir=${temps.C}`, "-S", `127.0.0.1:${PORT.C}`, "-t", roots.C, router], { CC_CHECK_ALLOW_LOCAL: "1" });
  serve("D", ["-d", `sys_temp_dir=${temps.D}`, "-S", `127.0.0.1:${PORT.D}`, "-t", roots.D, router]);
  serve("E", ["-d", `sys_temp_dir=${temps.E}`, "-S", `127.0.0.1:${PORT.E}`, "-t", roots.E, router], { CC_CHECK_ALLOW_LOCAL: "1", CC_CHECK_NO_CURL: "1" });
  await sleep(800);
  const results = {};
  try {
    // ---- a. detection on local fixture sites (server C; counts toward its rate limit: checks 1-5)
    let r = await check("C", { url: url("A") });
    let j = r.json || {}, a = j.answers || {};
    results.sample = j;
    r.status === 200 && j.ok && j.readable && a.hasSite && a.tap && a.cta && a.text && a.hrs && a.https === false && a.book === "none"
      && j.site === `127.0.0.1:${PORT.A}` && /^\d{4}-\d\d-\d\dT/.test(j.checked) && j.pages.length === 2 && evidenceClean(j)
      ? ok(`a  sample site readable: tap/cta/text/hrs yes, https no, book none; pages ${j.pages.map(p => new URL(p).pathname).join(" + ")}; found ${JSON.stringify(j.found)}`)
      : bad("a  sample site: " + r.text);
    r = await check("C", { url: url("F", "/sched/") }); j = r.json || {}; results.sched = j;
    j.readable && j.answers.book === "sched" && /housecallpro/.test(j.found.book) && evidenceClean(j)
      ? ok(`a  scheduler fixture: book "sched" (${j.found.book})`) : bad("a  scheduler fixture: " + r.text);
    r = await check("C", { url: url("F", "/form/") }); j = r.json || {}; results.form = j;
    j.readable && j.answers.book === "form" && j.pages.length === 2 && /contact\.html/.test(j.found.book) && j.answers.tap === false
      ? ok(`a  contact-form fixture: book "form" (${j.found.book}); search box not counted`) : bad("a  form fixture: " + r.text);
    r = await check("C", { url: url("F", "/js-only/") }); j = r.json || {};
    j.ok && j.readable === false && /JavaScript/.test(j.reason) ? ok(`a  JavaScript-only page: readable false, "${j.reason}"`) : bad("a  js-only: " + r.text);

    // ---- b. redirect to the metadata address is refused at the hop (check 5)
    const fBefore = hits("F");
    r = await check("C", { url: url("F", "/redirect-private/") }); j = r.json || {};
    await sleep(150);
    j.ok && j.readable === false && hits("F") === fBefore + 1 && !fs.readdirSync(roots.C).includes("never")
      ? ok(`b  redirect to 169.254.169.254 refused at the hop (one request to the fixture, nothing further): "${j.reason}"`)
      : bad("b  redirect-private: " + r.text);

    // ---- b. production rules (server D, no escape hatch): refused, never fetched
    const aHits = hits("A"), fHits = hits("F");
    const evil = [
      "127.0.0.1", "localhost", "10.0.0.1", "169.254.169.254", "http://[::1]/", "http://0x7f000001", "http://2130706433/",
      "http://127.1/", "http://0177.0.0.1/", "http://[::ffff:127.0.0.1]/", "http://100.64.0.1/", "http://192.168.1.1/",
      "http://metadata.google.internal/latest/", `http://user:pass@127.0.0.1:${PORT.F}/sched/`, "https://user:pass@example.com/",
      "http://example.com:8080/", `http://127.0.0.1:${PORT.F}/sched/`, `127.0.0.1:${PORT.A}`, "ftp://example.com/", "javascript:alert(1)",
      "file:///etc/passwd", "gopher://127.0.0.1:25/", `127.0.0.1:${PORT.D}`, "", "not a website",
    ];
    const refusedOut = [];
    for (const u of evil) {
      r = await check("D", { url: u }); j = r.json || {};
      const refused = r.status === 200 && j && (j.ok === false ? !!j.error : j.readable === false && !!j.reason);
      if (!refused) bad(`b  not refused: ${JSON.stringify(u)} -> ${r.text}`);
      refusedOut.push(`${JSON.stringify(u)} -> ${j.ok === false ? "ok:false" : "readable:false"}`);
    }
    await sleep(200);
    hits("A") === aHits && hits("F") === fHits
      ? ok(`b  ${evil.length} unsafe or invalid addresses refused, and the fixture servers saw no request:\n       ${refusedOut.join("\n       ")}`)
      : bad(`b  a refused address was fetched (A ${aHits}->${hits("A")}, F ${fHits}->${hits("F")})`);
    // the escape hatch is ignored outside the dev server (plain CLI with the env var set)
    const prep = path.join(tmp, "prep.php");
    fs.writeFileSync(prep, `<?php $_SERVER['REQUEST_METHOD']='POST'; $_SERVER['REMOTE_ADDR']='192.0.2.9'; $_POST=['url'=>'http://127.0.0.1:${PORT.F}/sched/','elapsed'=>'5','website'=>''];`);
    const cliOut = execFileSync("php", ["-d", `auto_prepend_file=${prep}`, "-d", `sys_temp_dir=${temps.D}`, path.join(roots.D, "check.php")],
      { env: { ...process.env, CC_CHECK_ALLOW_LOCAL: "1" }, encoding: "utf8" });
    await sleep(150);
    let cj = {}; try { cj = JSON.parse(cliOut); } catch (e) {}
    cj.ok === false && hits("F") === fHits ? ok(`b  CC_CHECK_ALLOW_LOCAL=1 is ignored outside PHP's dev server: ${cliOut.trim()}`) : bad("b  escape hatch honoured outside cli-server: " + cliOut);

    // ---- c. spam guards (do not count toward the rate limit)
    const before = hits("F");
    r = await check("C", { url: url("F", "/form/contact.html"), website: "http://spam.example" }); j = r.json || {};
    r.status === 200 && j.ok === false && j.error ? ok(`c  honeypot filled: dropped quietly ("${j.error}")`) : bad("c  honeypot: " + r.text);
    r = await check("C", { url: url("F", "/form/contact.html"), elapsed: "1" }); j = r.json || {};
    r.status === 200 && j.ok === false && j.error ? ok("c  sent within 2 seconds of loading: dropped quietly") : bad("c  too fast: " + r.text);
    await sleep(150);
    hits("F") === before ? ok("c  neither spam post fetched anything") : bad("c  spam post fetched the site");

    // ---- e. cache: stop the sample site, check it again (check 6)
    procs.A.kill(); await sleep(300);
    r = await check("C", { url: url("A") }); j = r.json || {};
    j.readable === true && JSON.stringify(j) === JSON.stringify(results.sample)
      ? ok("e  sample site checked again with its server stopped: same answer, served from the 24-hour cache") : bad("e  cache: " + r.text);
    // also the stream fallback (no curl) on server E
    r = await check("E", { url: url("F", "/sched/") }); j = r.json || {};
    const r2 = await check("E", { url: url("F", "/form/") }); const j2 = r2.json || {};
    const r3 = await check("E", { url: url("F", "/redirect-private/") }); const j3 = r3.json || {};
    j.readable && j.answers.book === "sched" && j2.readable && j2.answers.book === "form" && JSON.stringify(j2.answers) === JSON.stringify(results.form.answers) && j3.readable === false
      ? ok("e  without curl (stream fallback, pinned to the IP): same answers, metadata redirect still refused") : bad(`e  no-curl: ${r.text} | ${r2.text} | ${r3.text}`);

    // ---- d. rate limit: the 7th check from one address in 10 minutes
    const fBeforeRL = hits("F");
    r = await check("C", { url: url("F", "/form/contact.html") }); j = r.json || {};
    await sleep(150);
    r.status === 429 && j.ok === false && /few minutes/.test(j.error) && hits("F") === fBeforeRL
      ? ok(`d  7th check in 10 minutes: HTTP 429 "${j.error}", nothing fetched`) : bad(`d  rate limit: ${r.status} ${r.text}`);

    // ---- f. the cache folder is blocked; the log has no visitor details
    const cacheDir = path.join(roots.C, "check-cache");
    const files = fs.readdirSync(cacheDir);
    const json1 = files.find(f => f.endsWith(".json"));
    const blocked = ["/check-cache/", "/check-cache", "/check-cache/check.log", "/check-cache/.htaccess", "/check-cache/" + json1, "/CHECK-CACHE/check.log"];
    const codes = [];
    for (const p of blocked) { const res = await fetch(url("C", p)); codes.push(res.status); }
    codes.every(c => c === 403) ? ok(`f  403 for ${blocked.join(", ")}`) : bad(`f  ${blocked.map((p, i) => p + " " + codes[i]).join(", ")}`);
    const log = fs.readFileSync(path.join(cacheDir, "check.log"), "utf8");
    const lines = log.trim().split("\n");
    !/REMOTE|user|pass|192\.0\.2\.9/.test(log) && lines.every(l => l.split("\t").length <= 4) && /readable=yes\tcache/.test(log)
      ? ok(`f  check log (${lines.length} lines, time / site / outcome only):\n       ${lines.join("\n       ")}`) : bad("f  log:\n" + log);
    const dlog = fs.readFileSync(path.join(roots.D, "check-cache", "check.log"), "utf8");
    !/pass|alert|etc\/passwd/.test(dlog) ? ok("f  refusals are logged without what the visitor typed") : bad("f  D log has typed text:\n" + dlog);

    // ---- g. GET
    const g = await fetch(url("C", "/check.php"));
    g.status === 405 ? ok("g  GET check.php returns 405 (check.php itself is reachable)") : bad("g  GET " + g.status);

    // ---- a. parity with tools/check_site.py on the same pages
    serve("A", ["-S", `127.0.0.1:${PORT.A}`, "-t", SAMPLE]); await sleep(500);
    const py = execFileSync("python3", ["-c", `
import sys, json; sys.path.insert(0, sys.argv[1]); import check_site as c
print(json.dumps([{k: r.get(k) for k in ("answers", "found")} for r in (c.check("x", u, "", "") for u in sys.argv[2:])]))`,
      path.join(ROOT, "tools"), url("A"), url("F", "/sched/"), url("F", "/form/")],
      { env: { ...process.env, NO_PROXY: "*", no_proxy: "*" }, encoding: "utf8" });
    const pyr = JSON.parse(py);
    const same = [results.sample, results.sched, results.form].every((pj, i) => JSON.stringify(pj.answers) === JSON.stringify(pyr[i].answers) && JSON.stringify(pj.found) === JSON.stringify(pyr[i].found));
    same ? ok("a  answers and evidence match tools/check_site.py exactly on all three fixture sites") : bad("a  parity with check_site.py:\n" + py + "\n" + JSON.stringify([results.sample, results.sched, results.form]));
  } finally {
    for (const p of Object.values(procs)) try { p.kill(); } catch (e) {}
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // shipped: check.php and check-cache/.htaccess in the build and zip, no cache files
  const zipList = execFileSync("python3", ["-c", "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", path.join(ROOT, "dist", "marketing-upload.zip")], { encoding: "utf8" }).split("\n");
  zipList.includes("check.php") && zipList.includes("check-cache/.htaccess") && !zipList.some(f => /^check-cache\/.+\.(json|log|tmp)$/.test(f))
    && /Require all denied/.test(fs.readFileSync(path.join(SITE, "check-cache", ".htaccess"), "utf8"))
    ? ok("check.php and check-cache/.htaccess (Require all denied) are in the build and the upload zip; no cache files in the zip")
    : bad("zip/build contents wrong");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll website check tests passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); for (const p of Object.values(procs)) try { p.kill(); } catch (x) {} process.exit(1); });
