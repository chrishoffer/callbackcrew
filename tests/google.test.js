/* Google lookup (check.php, optional) tests. Run: python3 build.py && node tests/google.test.js
   Needs PHP 8. No internet: Google is replaced by a local stub server (Node, below), reached through the
   test-only CC_PLACES_ENDPOINT switch, which check.php honours only under PHP's dev server (cli-server)
   and only for http://127.0.0.1:<port>/ addresses. The website being checked is dist/sample-handyman
   (fictional; its tap-to-call number is 513-555-0187).

   a  no key in .env -> google {"status":"off"}, and the stub gets NO request
   b  key + a matching place -> answers rating/count/gmatch + found strings; the key never appears in a
      response, the log, the cache or the usage counter
   c  no matching place -> "nomatch"
   d  stub errors (HTTP 500) or hangs past 6 s -> "error", and the website answers still come back
   e  monthly cap reached -> "off" with reason "monthly limit reached", and no stub request
   f  the same check again -> served from the 24-hour cache, no stub request
   g  the key reaches the stub only in the X-Goog-Api-Key header (never in a URL or the body)
   +  website unreadable -> lookup still runs (matched by name), gmatch left for the visitor; address refused as unsafe
      or a spam post -> no lookup at all; the usage counter equals the calls the stub saw
*/
"use strict";
const { spawn, execFileSync } = require("child_process");
const http = require("http");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "dist", "marketing");
const SAMPLE = path.join(ROOT, "dist", "sample-handyman");
const P0 = 9850 + Math.floor(Math.random() * 100);
const PORT = { A: P0, S: P0 + 1, N: P0 + 2, K: P0 + 3, K2: P0 + 4, CAP: P0 + 5, CAP0: P0 + 6 };
const url = (k, p = "/") => `http://127.0.0.1:${PORT[k]}${p}`;
const KEY = "AIzaTESTONLY-" + Math.random().toString(36).slice(2, 12) + "_notReal";
const FIELDS = "places.displayName,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.businessStatus,places.formattedAddress";

let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---- the Google stub: answers depend on the business name in textQuery
const seen = [];
const HOURS = { weekdayDescriptions: ["Monday: 8:00 AM - 6:00 PM"], periods: [{ open: { day: 1, hour: 8, minute: 0 } }] };
const stub = http.createServer((req, res) => {
  let body = "";
  req.on("data", d => body += d);
  req.on("end", () => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });
    let q = ""; try { q = JSON.parse(body).textQuery || ""; } catch (e) {}
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (/^Stub Error/.test(q)) return send(500, { error: { code: 500, message: "stub failure" } });
    if (/^Stub Slow/.test(q)) return setTimeout(() => send(200, { places: [] }), 9000);
    if (/^Stub Nobody/.test(q)) return send(200, { places: [
      { displayName: { text: "Completely Different Roofing" }, websiteUri: "https://different-roofing.example/", rating: 4.9, userRatingCount: 300 },
      { displayName: { text: "Another Plumbing Co" }, rating: 4.1, userRatingCount: 12 } ] });
    if (/^Stub Empty/.test(q)) return send(200, {});
    if (/^Riverbend Odd Jobs/.test(q)) return send(200, { places: [   // name match only, different phone
      { displayName: { text: "Unrelated Gutter Guys" }, rating: 3.2, userRatingCount: 5 },
      { displayName: { text: "Riverbend Odd Jobs LLC" }, rating: 4.4, userRatingCount: 41, nationalPhoneNumber: "(513) 555-0199", regularOpeningHours: HOURS } ] });
    // default: the second result's website is the checked site (proves website beats position)
    return send(200, { places: [
      { displayName: { text: "Sample Fix-It Somewhere Else" }, websiteUri: "https://elsewhere.example/", rating: 3.0, userRatingCount: 2 },
      { displayName: { text: "Westside Fix-It (fictional)" }, websiteUri: `http://127.0.0.1:${PORT.A}/?utm_source=gbp`, rating: 4.8, userRatingCount: 132,
        nationalPhoneNumber: "(513) 555-0187", internationalPhoneNumber: "+1 513-555-0187", regularOpeningHours: HOURS,
        businessStatus: "OPERATIONAL", formattedAddress: "Delhi Township, OH (fictional)" } ] });
  });
});
const stubCount = () => seen.length;

const procs = {}, logs = {};
function serve(name, args, extraEnv = {}) {
  const env = { ...process.env };
  delete env.CC_CHECK_ALLOW_LOCAL; delete env.CC_CHECK_NO_CURL; delete env.CC_PLACES_ENDPOINT;
  Object.assign(env, extraEnv);
  logs[name] = "";
  const p = spawn("php", args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", d => logs[name] += d); p.stderr.on("data", d => logs[name] += d);
  procs[name] = p;
}
async function check(server, fields) {
  const body = new URLSearchParams({ elapsed: "5", website: "", ...fields });
  const t0 = Date.now();
  const r = await fetch(url(server, "/check.php"), { method: "POST", body });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  return { status: r.status, json, text, ms: Date.now() - t0 };
}
function allFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...allFiles(p)); else out.push(p);
  }
  return out;
}

(async () => {
  for (const d of [SITE, SAMPLE]) if (!fs.existsSync(path.join(d, "index.html"))) { console.log("Run python3 build.py first."); process.exit(1); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-google-"));
  await new Promise(r => stub.listen(PORT.S, "127.0.0.1", r));
  const STUB = url("S", "/v1/places:searchText");
  const month = execFileSync("php", ["-r", "echo date('Y-m');"], { encoding: "utf8" }).trim();
  const roots = {};
  const envs = {
    N: ["LEAD_INBOX=", "DRY_RUN=1", "GOOGLE_PLACES_API_KEY=", "GOOGLE_PLACES_MONTHLY_CAP=900"],
    K: ["DRY_RUN=1", `GOOGLE_PLACES_API_KEY=${KEY}`],                 // no cap line: the default (900) applies
    K2: ["DRY_RUN=1", `GOOGLE_PLACES_API_KEY=${KEY}`, "GOOGLE_PLACES_MONTHLY_CAP=900"],
    CAP: ["DRY_RUN=1", `GOOGLE_PLACES_API_KEY=${KEY}`, "GOOGLE_PLACES_MONTHLY_CAP=3"],
    CAP0: ["DRY_RUN=1", `GOOGLE_PLACES_API_KEY="${KEY}"`, "GOOGLE_PLACES_MONTHLY_CAP=0"],
  };
  const router = path.join(ROOT, "tools", "dev-router.php");
  for (const k of Object.keys(envs)) {
    const base = path.join(tmp, k);
    roots[k] = path.join(base, "site"); fs.cpSync(SITE, roots[k], { recursive: true });
    fs.writeFileSync(path.join(base, ".env"), envs[k].join("\n") + "\n");   // one folder above the site, like SiteGround
    const t = path.join(base, "tmp"); fs.mkdirSync(t);                   // own rate-limit stamps
    serve(k, ["-d", `sys_temp_dir=${t}`, "-S", `127.0.0.1:${PORT[k]}`, "-t", roots[k], router], { CC_CHECK_ALLOW_LOCAL: "1", CC_PLACES_ENDPOINT: STUB });
  }
  // the cap server already used 3 calls this month
  fs.writeFileSync(path.join(roots.CAP, "check-cache", `places-${month}.count`), "3");
  serve("A", ["-S", `127.0.0.1:${PORT.A}`, "-t", SAMPLE]);
  await sleep(900);
  const responses = [];
  const keep = (r) => { responses.push(r.text); return r; };
  try {
    // ---- a. no key: off, nothing sent
    let n0 = stubCount();
    let r = keep(await check("N", { url: url("A"), name: "Sample Fix-It", town: "Delhi" }));
    let j = r.json || {};
    j.ok && j.readable && j.answers && j.answers.tap === true && JSON.stringify(j.google) === '{"status":"off"}' && stubCount() === n0
      ? ok(`a  no key: website answers as before, google ${JSON.stringify(j.google)}, stub saw 0 requests`) : bad("a  no key: " + r.text);
    const cntN = path.join(roots.N, "check-cache", `places-${month}.count`);
    !fs.existsSync(cntN) ? ok("a  no key: no usage counter written") : bad("a  counter written without a key");

    // ---- b. key + matching place (website host match beats position)
    n0 = stubCount();
    r = keep(await check("K", { url: url("A"), name: "Sample Fix-It", town: "Delhi" })); j = r.json || {};
    const g = j.google || {};
    const wantFound = { rating: "Google shows 4.8 stars", count: "132 Google reviews", gmatch: "Google's phone matches your website" };
    r.status === 200 && j.readable && j.answers.tap === true && j.answers.book === "none" && g.status === "ok" && g.name === "Westside Fix-It (fictional)"
      && g.rating === 4.8 && g.reviews === 132 && JSON.stringify(g.answers) === JSON.stringify({ rating: "a", count: "a", gmatch: true })
      && JSON.stringify(g.found) === JSON.stringify(wantFound) && stubCount() === n0 + 1 && !("_tels" in j) && !("tels" in j)
      ? ok(`b  match by website: google ${JSON.stringify(g)}`) : bad("b  match: " + r.text);
    const req = seen[seen.length - 1] || { headers: {}, body: "{}", url: "" };
    let sent = {}; try { sent = JSON.parse(req.body); } catch (e) {}
    req.method === "POST" && sent.textQuery === "Sample Fix-It Delhi OH" && sent.maxResultCount === 3 && sent.regionCode === "US"
      && req.headers["x-goog-fieldmask"] === FIELDS && /application\/json/.test(req.headers["content-type"] || "")
      ? ok(`b  request: POST ${req.url} ${req.body}; field mask without photos`) : bad("b  request shape: " + JSON.stringify(req));

    // ---- g. key only in the header
    seen.every(s => s.headers["x-goog-api-key"] === KEY) && seen.every(s => !s.url.includes(KEY) && !s.body.includes(KEY) && !decodeURIComponent(s.url).includes(KEY))
      ? ok("g  the stub received the key in X-Goog-Api-Key only (not in the URL or the body)") : bad("g  key placement: " + JSON.stringify(seen.map(s => [s.url, s.headers["x-goog-api-key"]])));

    // ---- f. cache: the same check again makes no request
    n0 = stubCount();
    r = keep(await check("K", { url: url("A"), name: "Sample Fix-It", town: "Delhi" })); j = r.json || {};
    j.google && JSON.stringify(j.google) === JSON.stringify(g) && stubCount() === n0
      ? ok("f  second identical check: same google answer from the 24-hour cache, stub saw 0 new requests") : bad("f  cache: " + r.text);

    // ---- b2. name match (no website on Google), different phone
    r = keep(await check("K", { url: url("A"), name: "Riverbend Odd Jobs", town: "Delhi" })); j = r.json || {};
    j.google && j.google.status === "ok" && j.google.name === "Riverbend Odd Jobs LLC"
      && JSON.stringify(j.google.answers) === JSON.stringify({ rating: "b", count: "b", gmatch: false }) && j.google.found.gmatch === "Google's phone doesn't match your website"
      ? ok(`b  match by name (first result skipped): ${JSON.stringify(j.google.answers)} "${j.google.found.rating}", "${j.google.found.count}", "${j.google.found.gmatch}"`) : bad("b  name match: " + r.text);

    // ---- c. no match
    r = keep(await check("K", { url: url("A"), name: "Stub Nobody Here", town: "Delhi" })); j = r.json || {};
    j.readable && JSON.stringify(j.google) === '{"status":"nomatch"}' ? ok(`c  no matching place: google ${JSON.stringify(j.google)}`) : bad("c  nomatch: " + r.text);
    r = keep(await check("K", { url: url("A"), name: "Stub Empty", town: "" })); j = r.json || {};
    JSON.stringify(j.google) === '{"status":"nomatch"}' && JSON.parse(seen[seen.length - 1].body).textQuery === "Stub Empty OH"
      ? ok("c  Google's empty answer ({}) is nomatch too; no town -> query \"Stub Empty OH\"") : bad("c  empty: " + r.text);

    // ---- d. errors
    r = keep(await check("K2", { url: url("A"), name: "Stub Error Handyman", town: "Delhi" })); j = r.json || {};
    j.ok && j.readable && j.answers.tap === true && j.found.tap && j.google.status === "error" && j.google.reason
      ? ok(`d  stub HTTP 500: website answers intact, google ${JSON.stringify(j.google)}`) : bad("d  500: " + r.text);
    r = keep(await check("K2", { url: url("A"), name: "Stub Slow Handyman", town: "Delhi" })); j = r.json || {};
    j.ok && j.readable && j.answers.tap === true && j.google.status === "error" && /timeout/.test(j.google.reason) && r.ms < 9000
      ? ok(`d  stub hangs: gave up after ${(r.ms / 1000).toFixed(1)} s, website answers intact, google ${JSON.stringify(j.google)}`) : bad("d  timeout: " + r.ms + " " + r.text);
    // errors aren't cached: the same failing check asks again
    n0 = stubCount();
    r = keep(await check("K2", { url: url("A"), name: "Stub Error Handyman", town: "Delhi" }));
    stubCount() === n0 + 1 && r.json.google.status === "error" ? ok("d  errors are not cached (asked again next time)") : bad("d  error cached");

    // ---- + unreadable site: lookup runs, gmatch left for the visitor
    r = keep(await check("K2", { url: "127.0.0.1:" + (P0 + 90), name: "Sample Fix-It", town: "Delhi" })); j = r.json || {};
    j.ok && j.readable === false && j.google.status === "ok" && !("gmatch" in j.google.answers) && !("gmatch" in j.google.found) && j.google.name === "Sample Fix-It Somewhere Else" && j.google.answers.rating === "d"
      ? ok(`+  website unreadable ("${j.reason}"): google ${JSON.stringify(j.google.answers)}, gmatch left for the visitor`) : bad("+ unreadable: " + r.text);

    // ---- + unsafe and spam: no lookup
    n0 = stubCount();
    r = keep(await check("K2", { url: "10.0.0.1", name: "Sample Fix-It", town: "Delhi" })); j = r.json || {};
    const unsafeOk = j.readable === false && JSON.stringify(j.google) === '{"status":"off","reason":"address refused"}';
    r = keep(await check("K2", { url: url("A"), name: "Sample Fix-It", town: "Delhi", website: "http://spam.example" }));
    const spamOk = r.json && r.json.ok === false && !("google" in r.json);
    r = keep(await check("K2", { url: url("A"), name: "Sample Fix-It", town: "Delhi", elapsed: "1" }));
    unsafeOk && spamOk && r.json.ok === false && stubCount() === n0
      ? ok("+  address refused as unsafe -> google off (\"address refused\"); honeypot and too-fast posts -> no lookup; stub saw 0 requests") : bad("+ unsafe/spam");

    // ---- e. cap
    n0 = stubCount();
    r = keep(await check("CAP", { url: url("A"), name: "Sample Fix-It", town: "Delhi" })); j = r.json || {};
    const capOk = j.readable && JSON.stringify(j.google) === '{"status":"off","reason":"monthly limit reached"}';
    r = keep(await check("CAP0", { url: url("A"), name: "Brand New Name", town: "Delhi" })); j = r.json || {};
    capOk && JSON.stringify(j.google) === '{"status":"off","reason":"monthly limit reached"}' && stubCount() === n0
      && fs.readFileSync(path.join(roots.CAP, "check-cache", `places-${month}.count`), "utf8") === "3"
      ? ok(`e  cap reached (3 of 3 used; and a cap of 0): google ${JSON.stringify(j.google)}, stub saw 0 requests, counter stays 3`) : bad("e  cap: " + r.text);

    // ---- counter = calls made
    const cnt = (k) => { const f = path.join(roots[k], "check-cache", `places-${month}.count`); return fs.existsSync(f) ? +fs.readFileSync(f, "utf8") : 0; };
    const stubByKey = seen.length;
    cnt("K") + cnt("K2") === stubByKey
      ? ok(`e  usage counters: K ${cnt("K")} + K2 ${cnt("K2")} = ${stubByKey} calls the stub saw (check-cache/places-${month}.count)`) : bad(`e  counter K ${cnt("K")} K2 ${cnt("K2")} stub ${stubByKey}`);

    // ---- b. the key is nowhere: responses, cache, counter, check.log, PHP server output
    const leaks = [];
    responses.forEach((t, i) => { if (t.includes(KEY)) leaks.push("response " + i); });
    for (const k of Object.keys(envs)) for (const f of allFiles(roots[k])) if (fs.readFileSync(f).includes(KEY)) leaks.push(f);
    for (const [k, l] of Object.entries(logs)) if (l.includes(KEY)) leaks.push("server output " + k);
    leaks.length === 0 ? ok(`b  the key is in no response (${responses.length}), no file under any site folder (cache, counter, check.log), no server output`) : bad("b  key leaked: " + leaks.join(", "));
    const cacheDir = path.join(roots.K, "check-cache");
    const log = fs.readFileSync(path.join(cacheDir, "check.log"), "utf8").trim();
    !/Riverbend|Sample Fix-It|Delhi/.test(log) && log.split("\n").every(l => l.split("\t").length <= 4)
      ? ok(`b  check.log has no business names or towns:\n       ${log.split("\n").join("\n       ")}`) : bad("b  log:\n" + log);
    const codes = [];
    for (const p of ["/check-cache/places-" + month + ".count", "/check-cache/check.log"]) codes.push((await fetch(url("K", p))).status);
    codes.every(c => c === 403) ? ok("b  check-cache/places-*.count and check.log return 403") : bad("b  counter reachable: " + codes);
  } finally {
    for (const p of Object.values(procs)) try { p.kill(); } catch (e) {}
    stub.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // shipped: blank key in .env.example, no counter in the zip
  const ex = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const zipList = execFileSync("python3", ["-c", "import zipfile,sys;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", path.join(ROOT, "dist", "marketing-upload.zip")], { encoding: "utf8" });
  /^GOOGLE_PLACES_API_KEY=$/m.test(ex) && /^GOOGLE_PLACES_MONTHLY_CAP=900$/m.test(ex) && !/\.count/.test(zipList)
    ? ok(".env.example: GOOGLE_PLACES_API_KEY blank, GOOGLE_PLACES_MONTHLY_CAP=900; no usage counter in the upload zip") : bad(".env.example or zip");

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Google lookup tests passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); for (const p of Object.values(procs)) try { p.kill(); } catch (x) {} try { stub.close(); } catch (x) {} process.exit(1); });
