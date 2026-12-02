/* Phase 6 checks: billing (option A: no public pay button; the Stripe Payment Link only on the private start page).
   Run: node tests/phase6.js       (builds first; needs Python 3, PHP 8 and Playwright)

   a. no card fields anywhere in src/ or dist/: no cc-* autocomplete, no field named like card/cvc/cvv/ccnum/expir,
      no Stripe.js or other payment script/iframe, in every built site (marketing, sample client, reports)
   b. every data-buy element in dist/marketing is a Stripe placeholder or an https://buy.stripe.com/ link;
      with the current config all are placeholders and none is clickable
   c. a temp copy with a test Payment Link builds start.html with a real link; handyman still "Coming later";
      a link that isn't a Stripe Payment Link stops the build
   d. start.html is noindex and not linked from any other built page; no public page links to Stripe
   e. start.html at 375 px: no console errors, no sideways scroll
   f. the price on start.html matches src/config/site.json
*/
"use strict";
const { chromium } = require("playwright");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const PORT = 9110 + Math.floor(Math.random() * 40);
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const ok = (m) => console.log("ok   " + m);
const bad = (m) => { console.log("FAIL " + m); failures++; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const PAY_HOSTS = /js\.stripe\.com|checkout\.stripe\.com|m\.stripe\.network|paypal(objects)?\.com|braintree(gateway)?\.com|squareup(sandbox)?\.com|square\.site|web\.squarecdn\.com|authorize\.net|checkout\.com|adyen\.com|recurly\.com|chargebee\.com|paddle\.com|gocardless\.com|pay\.google\.com|apple-pay/i;
const CARD_NAME = /card|cvc|cvv|ccnum|expir/i;
const STRIPE_PH = /^\[STRIPE_PAYMENT_LINK_[A-Z]+\]$/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(html|js|php|css|txt|json|svg)$/i.test(e.name) || e.name === ".htaccess") out.push(p);
  }
  return out;
}

// Static scan of one file's text for card fields and payment scripts.
function scanText(file) {
  const t = fs.readFileSync(file, "utf8"), probs = [];
  if (/autocomplete\s*[=:]\s*["']?cc-/i.test(t)) probs.push("cc-* autocomplete");
  for (const m of t.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
    for (const a of m[0].matchAll(/\b(name|id)\s*=\s*["']([^"']*)["']/gi)) if (CARD_NAME.test(a[2])) probs.push(`${m[1]} ${a[1]}="${a[2]}"`);
  }
  // fields made in JS or read in PHP
  for (const m of t.matchAll(/\.(name|id)\s*=\s*["']([^"']*)["']/g)) if (CARD_NAME.test(m[2]) && /\.js$/.test(file)) probs.push(`JS field ${m[1]}="${m[2]}"`);
  for (const m of t.matchAll(/\$_(POST|GET|REQUEST)\[\s*["']([^"']*)["']/g)) if (CARD_NAME.test(m[2])) probs.push(`PHP reads ${m[2]}`);
  for (const m of t.matchAll(/<(script|iframe)\b[^>]*\bsrc\s*=\s*["']([^"']*)["']/gi)) if (PAY_HOSTS.test(m[2])) probs.push(`${m[1]} from ${m[2]}`);
  if (/js\.stripe\.com|Stripe\s*\(\s*["']pk_/i.test(t)) probs.push("Stripe.js reference");
  return probs;
}

(async () => {
  const b = spawnSync("python3", ["build.py"], { cwd: ROOT, encoding: "utf8" });
  if (b.status !== 0) { console.log("FAIL build: " + b.stderr); process.exit(1); }
  ok("python3 build.py: " + b.stdout.split("\n").filter(l => /pages ->/.test(l)).join("; "));

  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "config", "site.json"), "utf8"));
  const sites = fs.readdirSync(DIST, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);

  // a. static scan of src/ and every built site
  const files = walk(path.join(ROOT, "src")).concat(...sites.map(s => walk(path.join(DIST, s))));
  const found = [];
  for (const f of files) for (const p of scanText(f)) found.push(`${path.relative(ROOT, f)}: ${p}`);
  found.length ? bad("card fields / payment scripts found:\n     " + found.join("\n     "))
    : ok(`no card fields, cc-* autocomplete or payment scripts in ${files.length} files under src/ and dist/ (${sites.join(", ")})`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-p6-"));
  const browser = await chromium.launch();
  const servers = [];
  const serve = async (docroot, port) => {
    const php = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", docroot, path.join(ROOT, "tools", "dev-router.php")], { stdio: "ignore" });
    servers.push(php); await sleep(600); return `http://127.0.0.1:${port}`;
  };
  try {
    // a (browser). every page of every built site, as rendered after scripts run
    const live = [];
    let pagesChecked = 0;
    for (const [i, s] of sites.entries()) {
      const htmls = fs.readdirSync(path.join(DIST, s)).filter(f => f.endsWith(".html"));
      if (!htmls.length) continue;
      const doc = path.join(tmp, "a-" + s); fs.cpSync(path.join(DIST, s), doc, { recursive: true });
      const base = await serve(doc, PORT + 50 + i);
      for (const f of htmls) {
        const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
        page.on("request", r => { if (PAY_HOSTS.test(r.url())) live.push(`${s}/${f} requested ${r.url()}`); });
        await page.goto(`${base}/${f}`, { waitUntil: "load" }).catch(() => {});
        const probs = await page.evaluate((src) => {
          const rx = new RegExp(src, "i"), out = [];
          for (const el of document.querySelectorAll("input, select, textarea")) {
            if (/^cc-/i.test(el.getAttribute("autocomplete") || "")) out.push(`${el.tagName} autocomplete=${el.getAttribute("autocomplete")}`);
            for (const a of ["name", "id"]) if (rx.test(el.getAttribute(a) || "")) out.push(`${el.tagName} ${a}=${el.getAttribute(a)}`);
          }
          for (const el of document.querySelectorAll("script[src], iframe[src]")) if (/stripe|paypal|braintree|square/i.test(el.src)) out.push(`${el.tagName} ${el.src}`);
          if (window.Stripe) out.push("window.Stripe loaded");
          return out;
        }, CARD_NAME.source);
        probs.forEach(p => live.push(`${s}/${f}: ${p}`));
        pagesChecked++;
        await page.close();
      }
    }
    live.length ? bad("in the browser: " + live.join(" | ")) : ok(`in the browser, ${pagesChecked} built pages have no card fields, no cc-* autocomplete and load nothing from a payment host`);

    // b. data-buy elements with the current config
    const mk = path.join(DIST, "marketing");
    const buys = [];
    for (const f of fs.readdirSync(mk).filter(f => f.endsWith(".html"))) {
      const t = fs.readFileSync(path.join(mk, f), "utf8");
      for (const m of t.matchAll(/<(\w+)\b[^>]*\bdata-buy="([^"]*)"[^>]*>/g)) {
        const href = (m[0].match(/\bhref="([^"]*)"/) || [])[1] || "";
        const ph = (m[0].match(/\bdata-placeholder="([^"]*)"/) || [])[1] || "";
        buys.push({ f, tag: m[1].toLowerCase(), plan: m[2], href, ph });
      }
    }
    const wrong = buys.filter(x => !(STRIPE_PH.test(x.ph) && !x.href) && !(x.tag === "a" && x.href.startsWith("https://buy.stripe.com/")));
    const clickable = buys.filter(x => x.tag === "a" || x.href);
    buys.length && !wrong.length ? ok(`${buys.length} buy button(s) in dist/marketing, each a Stripe placeholder or a buy.stripe.com link: ${buys.map(x => `${x.f}[${x.plan}] ${x.ph || x.href}`).join(", ")}`)
      : bad("buy buttons: " + JSON.stringify(wrong.length ? wrong : buys));
    !clickable.length && buys.every(x => x.ph === `[STRIPE_PAYMENT_LINK_${x.plan.toUpperCase()}]`)
      ? ok("with the current config every buy button is a placeholder and none is a clickable link") : bad("clickable buy buttons with placeholder config: " + JSON.stringify(clickable));

    // c. a temp copy with a test Payment Link
    const repo = path.join(tmp, "repo");
    fs.mkdirSync(repo);
    for (const e of ["build.py", "src", "clients"]) fs.cpSync(path.join(ROOT, e), path.join(repo, e), { recursive: true });
    const setLink = (link) => {
      const c = JSON.parse(JSON.stringify(cfg)); c.plans.standard.stripe_link = link;
      fs.writeFileSync(path.join(repo, "src", "config", "site.json"), JSON.stringify(c, null, 2));
    };
    const TEST = "https://buy.stripe.com/test_00000000";
    setLink(TEST);
    const tb = spawnSync("python3", ["build.py", "marketing"], { cwd: repo, encoding: "utf8" });
    if (tb.status !== 0) bad("temp build with a test link failed: " + tb.stderr);
    else {
      const st = fs.readFileSync(path.join(repo, "dist", "marketing", "start.html"), "utf8");
      const a = st.match(/<a\b[^>]*data-buy="standard"[^>]*>/);
      a && a[0].includes(`href="${TEST}"`) && /rel="noopener"/.test(a[0])
        ? ok(`with stripe_link set, start.html has ${a[0]}`) : bad("no real buy link in temp start.html: " + (a ? a[0] : "none"));
      /<span\b[^>]*data-buy="handyman"[^>]*>.*?Coming later/.test(st) && !/<a\b[^>]*data-buy="handyman"/.test(st)
        ? ok('handyman plan (live: false) still shows "Coming later", not a link') : bad("handyman button wrong in temp build");
      const others = fs.readdirSync(path.join(repo, "dist", "marketing")).filter(f => f.endsWith(".html") && f !== "start.html")
        .filter(f => /buy\.stripe\.com/.test(fs.readFileSync(path.join(repo, "dist", "marketing", f), "utf8")));
      !others.length ? ok("even with a live link, no public page carries it (only start.html)") : bad("Stripe link leaked to: " + others.join(", "));
    }
    setLink("https://example.com/pay");
    const eb = spawnSync("python3", ["build.py", "marketing"], { cwd: repo, encoding: "utf8" });
    eb.status !== 0 && /buy\.stripe\.com/.test(eb.stderr) ? ok(`a link that isn't a Stripe Payment Link stops the build: "${eb.stderr.trim()}"`) : bad("non-Stripe link was accepted");

    // d. start.html is private
    const allPages = [];
    for (const s of sites) for (const f of fs.readdirSync(path.join(DIST, s)).filter(f => f.endsWith(".html"))) allPages.push([s, f, fs.readFileSync(path.join(DIST, s, f), "utf8")]);
    const start = fs.readFileSync(path.join(mk, "start.html"), "utf8");
    /<meta name="robots" content="noindex, nofollow">/.test(start) ? ok("start.html is noindex, nofollow") : bad("start.html missing noindex");
    const linking = allPages.filter(([s, f, t]) => !(s === "marketing" && f === "start.html") && /href="[^"]*start\.html/.test(t)).map(([s, f]) => `${s}/${f}`);
    !linking.length ? ok(`no other built page links to start.html (${allPages.length - 1} pages checked, menu and footer included)`) : bad("start.html linked from: " + linking.join(", "));
    const stripeLinks = allPages.filter(([s, f, t]) => !(s === "marketing" && f === "start.html") && /href="[^"]*stripe\.com/i.test(t)).map(([s, f]) => `${s}/${f}`);
    !stripeLinks.length ? ok("no public page links to a Stripe URL") : bad("Stripe links on: " + stripeLinks.join(", "));
    const pricing = fs.readFileSync(path.join(mk, "pricing.html"), "utf8");
    /<a class="btn btn-pri" href="contact.html">Book a 15-minute call[^<]*<\/a>/.test(pricing) && !/data-buy/.test(pricing)
      ? ok('pricing page\'s main button is still "Book a 15-minute call", with no buy button') : bad("pricing page button changed");

    // e + f. start.html in the browser at 375 px
    const doc = path.join(tmp, "site"); fs.cpSync(mk, doc, { recursive: true });
    const base = await serve(doc, PORT);
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) errs.push(m.text()); });
    await page.goto(`${base}/start.html`);
    const info = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      price: document.querySelector('[data-price="standard"]').textContent.replace(/\s+/g, " ").trim(),
      terms: document.querySelector('[data-price="standard"]').nextElementSibling.textContent.replace(/\s+/g, " ").trim(),
      buy: (() => { const el = document.querySelector('[data-buy="standard"]'); return { tag: el.tagName, link: !!el.closest("a"), text: el.textContent.trim() }; })(),
      inNav: !!document.querySelector('#siteNav a[href="start.html"], .site-ft a[href="start.html"]'),
    }));
    errs.length ? bad("console errors on start.html: " + errs.join(" | ")) : info.overflow > 0 ? bad(`start.html sideways scroll ${info.overflow}px`)
      : ok("start.html at 375 px: no console errors, no sideways scroll");
    info.buy.tag !== "A" && !info.buy.link ? ok(`buy button shows "${info.buy.text}" and can't be clicked`) : bad("buy button is clickable: " + JSON.stringify(info.buy));
    const p = cfg.plans.standard;
    const want = `$${Number(p.price).toLocaleString("en-US")}/ month`;
    const setup = p.setup === 0 ? "No setup fee" : `$${Number(p.setup).toLocaleString("en-US")} setup`;
    info.price === want && info.terms.includes(setup) && info.terms.includes(`${p.min_months}-month minimum`)
      ? ok(`start.html shows "${info.price}", "${info.terms}", matching site.json (price ${p.price}, setup ${p.setup}, ${p.min_months} months)`)
      : bad(`price mismatch: page "${info.price}" / "${info.terms}", site.json ${JSON.stringify(p)}`);
    await page.close();
  } finally {
    await browser.close(); servers.forEach(s => s.kill()); fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll Phase 6 checks passed");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
