/* Brand-name and config checks.
   Run: node tests/brand.test.js       (needs Python 3; builds in a temp copy, never touches dist/)

   a. the brand lives in one place: a temp copy with src/config/site.json "brand" set to "Zed Co"
      builds with no "Callback Crew" on any page in dist/marketing, dist/<sample client> or the
      sample monthly report, and "Zed Co" is in every marketing page's <title>
   b. every plan's stripe_link is checked, even a plan with live: false
   c. a config that fails the check stops the build before dist/marketing is touched
*/
"use strict";
const { spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const OLD = "Callback Crew", NEW = "Zed Co";
let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-brand-"));
const repo = path.join(tmp, "repo");
fs.mkdirSync(repo);
for (const e of ["build.py", "src", "clients", "tools"]) fs.cpSync(path.join(ROOT, e), path.join(repo, e), { recursive: true });
fs.rmSync(path.join(repo, "dist"), { recursive: true, force: true });
const cfgPath = path.join(repo, "src", "config", "site.json");
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const writeCfg = (c) => fs.writeFileSync(cfgPath, JSON.stringify(c, null, 2));
const build = () => spawnSync("python3", ["build.py"], { cwd: repo, encoding: "utf8" });
const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "clients", "_sample.json"), "utf8"));

try {
  // a. brand swap
  writeCfg(Object.assign(JSON.parse(JSON.stringify(cfg)), { brand: NEW }));
  const b = build();
  if (b.status !== 0) bad("temp build with brand Zed Co failed: " + b.stderr.trim());
  else {
    const report = path.join(tmp, "report.html");
    const r = spawnSync("python3", ["tools/report/build_report.py", "--client", "clients/_sample.json",
      "--csv", "tools/report/sample-2026-11.csv", "--month", "2026-11", "--out", report], { cwd: repo, encoding: "utf8" });
    if (r.status !== 0) bad("temp sample report failed: " + r.stderr.trim());
    const pages = [];
    for (const s of ["marketing", sample.slug]) {
      for (const f of fs.readdirSync(path.join(repo, "dist", s)).filter(f => f.endsWith(".html"))) {
        pages.push([`${s}/${f}`, fs.readFileSync(path.join(repo, "dist", s, f), "utf8")]);
      }
    }
    if (fs.existsSync(report)) pages.push(["report", fs.readFileSync(report, "utf8")]);
    // every other shipped text file too: PHP, JS, CSS, .htaccess (what goes into the upload zips)
    const others = [];
    const walk = (dir, rel) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, f.name), r = rel ? rel + "/" + f.name : f.name;
        if (f.isDirectory()) walk(full, r);
        else if (/\.(php|js|css|txt|json)$|^\.htaccess$/.test(f.name)) others.push([r, fs.readFileSync(full, "utf8")]);
      }
    };
    for (const s of ["marketing", sample.slug]) walk(path.join(repo, "dist", s), s);
    const otherLeaks = others.filter(([, t]) => t.includes(OLD) || t.includes(OLD.replace(/\s+/g, ""))).map(([n]) => n);
    !otherLeaks.length ? ok(`none of ${others.length} other shipped files (php, js, css, .htaccess) says "${OLD}"`) : bad(`"${OLD}" still in: ` + otherLeaks.join(", "));
    const leaks = pages.filter(([, t]) => t.includes(OLD)).map(([n, t]) => {
      const i = t.indexOf(OLD);
      return `${n}: ...${t.slice(Math.max(0, i - 40), i + 20).replace(/\s+/g, " ")}...`;
    });
    !leaks.length ? ok(`with brand "${NEW}", none of ${pages.length} built pages (marketing, ${sample.slug}, sample report) says "${OLD}"`)
      : bad(`"${OLD}" still on: ` + leaks.join(" | "));
    const noTitle = pages.filter(([n]) => n.startsWith("marketing/"))
      .filter(([, t]) => !((t.match(/<title>([^<]*)<\/title>/) || [])[1] || "").includes(NEW)).map(([n]) => n);
    !noTitle.length ? ok(`"${NEW}" is in the <title> of every marketing page`) : bad(`"${NEW}" missing from <title> on: ` + noTitle.join(", "));
    const where = [
      ["plan name on pricing.html", pages.find(([n]) => n === "marketing/pricing.html"), `The ${NEW} plan`],
      ["client footer", pages.find(([n]) => n === `${sample.slug}/index.html`), `Website by ${NEW}.`],
      ["report header", pages.find(([n]) => n === "report"), `${NEW} monthly report`],
    ].filter(([, p, want]) => !(p && p[1].includes(want))).map(([what]) => what);
    !where.length ? ok("the new brand shows in the plan name, the client site footer and the report header") : bad("new brand missing from: " + where.join(", "));
  }

  // b. stripe_link checked on every plan, live or not
  writeCfg(cfg);
  const good = build();
  good.status === 0 ? ok("temp build with the real config passes") : bad("temp build with the real config failed: " + good.stderr.trim());
  const before = fs.readdirSync(path.join(repo, "dist", "marketing")).sort().join(",");
  const off = JSON.parse(JSON.stringify(cfg));
  const offId = Object.keys(off.plans).find(k => !off.plans[k].live);
  if (!offId) bad("no plan with live: false to test");
  else {
    off.plans[offId].stripe_link = "https://example.com/pay";
    writeCfg(off);
    const e = build();
    e.status !== 0 && /buy\.stripe\.com/.test(e.stderr) && e.stderr.includes(`plans.${offId}.stripe_link`)
      ? ok(`a non-Stripe link on plans.${offId} (live: false) stops the build: "${e.stderr.trim()}"`) : bad(`plans.${offId} (live: false) bad link accepted: ${e.status} ${e.stderr}`);
    // c. the failed build left the earlier output alone
    const after = fs.readdirSync(path.join(repo, "dist", "marketing")).sort().join(",");
    after && after === before ? ok("after the failed build, dist/marketing still has every page from the last good build")
      : bad(`dist/marketing changed by a failed build: before [${before}] after [${after}]`);
    for (const v of ["", `[STRIPE_PAYMENT_LINK_${offId.toUpperCase()}]`, "https://buy.stripe.com/test_00000000"]) {
      off.plans[offId].stripe_link = v;
      writeCfg(off);
      const g = build();
      g.status === 0 ? ok(`plans.${offId}.stripe_link ${JSON.stringify(v)} is accepted`) : bad(`plans.${offId}.stripe_link ${JSON.stringify(v)} refused: ${g.stderr.trim()}`);
    }
  }

  // c. a bad client config also stops the build before anything is wiped
  writeCfg(cfg);
  build();
  const badClient = path.join(repo, "clients", "zz-bad.json");
  fs.writeFileSync(badClient, JSON.stringify(Object.assign({}, sample, { slug: "zz-bad", colors: { brand: "#f5d76e" } })));
  const c = build();
  const left = fs.readdirSync(path.join(repo, "dist", "marketing")).sort().join(",");
  c.status !== 0 && left === before ? ok("a bad client config stops the build and dist/marketing is left as it was")
    : bad(`bad client: status ${c.status}, dist/marketing [${left}]`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} check(s) failed` : "\nall brand and config checks passed");
process.exit(failures ? 1 : 0);
