/* Report card scoring vs. the rubric in reference/grader/NOTES.md.
   Run: node tests/scoring.test.js   (Node only, no packages)
   Each expected total below is worked out by hand from the rubric, line by line. */
"use strict";
const path = require("path");
const G = require(path.join(__dirname, "..", "src", "assets", "grader-score.js"));

const cases = [
  { name: "Sample handyman (fictional): a basic site and some habits",
    // website 7+6+0+4+4=21 | booking form 10 | Google 8+0+3+0=11 | reviews 6+4+2=12 | missed same-day 7  => 61 C
    ans: { hasSite: true, tap: true, cta: true, text: false, hrs: true, https: true, book: "form",
           gclaim: true, gmatch: false, gphotos: true, gposts: false, rating: "b", count: "c", askrev: "some", follow: "same" },
    pct: 61, letter: "C", per: [21, 10, 11, 12, 7] },
  { name: "No website at all",
    // website 0 | booking 0 (needs a site) | Google 0 | reviews 0+1+0=1 | missed 0  => 1 F
    ans: { hasSite: false, gclaim: false, gmatch: false, gphotos: false, gposts: false, rating: "d", count: "d", askrev: false, follow: "none" },
    pct: 1, letter: "F", per: [0, 0, 0, 1, 0] },
  { name: "Sample results page, before (must show 40)",
    // website 7+0+0+4+4=15 | booking 0 | Google 8 | reviews 8+4+2=14 | missed later 3  => 40 D
    ans: { hasSite: true, tap: true, cta: false, text: false, hrs: true, https: true, book: "none",
           gclaim: true, gmatch: false, gphotos: false, gposts: false, rating: "a", count: "c", askrev: "some", follow: "later" },
    pct: 40, letter: "D", per: [15, 0, 8, 14, 3] },
  { name: "Sample results page, after (must show 96)",
    // website 25 | booking 20 | Google 20 | reviews 8+4+4=16 | missed auto 15  => 96 A
    ans: { hasSite: true, tap: true, cta: true, text: true, hrs: true, https: true, book: "sched",
           gclaim: true, gmatch: true, gphotos: true, gposts: true, rating: "a", count: "c", askrev: true, follow: "auto" },
    pct: 96, letter: "A", per: [25, 20, 20, 16, 15] },
  { name: "Home page example (Example Handyman Co.)",
    // website 15 | booking 10 | Google 8 | reviews 14 | missed 3  => 50 D
    ans: { hasSite: true, tap: true, cta: false, text: false, hrs: true, https: true, book: "form", gclaim: true, gmatch: false, gphotos: false, gposts: false, rating: "a", count: "c", askrev: "some", follow: "later" },
    pct: 50, letter: "D", per: [15, 10, 8, 14, 3] },
  { name: "Partly answered: only website (25/25) and booking form (10/20)",
    // 35 of 45 points in finished sections => 78 B, 2 of 5 sections done
    ans: { hasSite: true, tap: true, cta: true, text: true, hrs: true, https: true, book: "form" },
    pct: 78, letter: "B", done: 2 },
];

let fail = 0;
for (const c of cases) {
  const t = G.totals(c.ans), L = t.pct == null ? null : G.letter(t.pct);
  const problems = [];
  if (t.pct !== c.pct) problems.push(`score ${t.pct}, expected ${c.pct}`);
  if (L !== c.letter) problems.push(`grade ${L}, expected ${c.letter}`);
  if (c.per) t.per.forEach((s, i) => { if (s.pts !== c.per[i]) problems.push(`${G.CATS[i].name} ${s.pts}, expected ${c.per[i]}`); });
  if (c.done != null && t.done !== c.done) problems.push(`sections done ${t.done}, expected ${c.done}`);
  console.log((problems.length ? "FAIL " : "ok   ") + c.name + (problems.length ? ": " + problems.join("; ") : ` (${t.pct}, ${L})`));
  fail += problems.length ? 1 : 0;
}
// rubric totals
const max = G.CATS.reduce((a, c) => a + c.max, 0);
const sum = G.CATS.map(cat => cat.checks.reduce((a, k) => a + G.C[k].max, 0));
const want = { Website: 25, "Online booking": 20, "Google profile": 20, Reviews: 20, "Missed-call follow-up": 15 };
G.CATS.forEach((cat, i) => { if (sum[i] !== cat.max || want[cat.name] !== cat.max) { console.log(`FAIL rubric ${cat.name}: checks add to ${sum[i]}, section max ${cat.max}`); fail++; } });
if (max !== 100) { console.log("FAIL rubric adds to " + max); fail++; } else console.log("ok   rubric adds to 100 (25/20/20/20/15)");
process.exit(fail ? 1 : 0);
