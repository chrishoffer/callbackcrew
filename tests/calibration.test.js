/* Report card calibration against real local shops (decided Dec 3, 2026).
   Run: node tests/calibration.test.js   (Node only, no packages)

   Uses the 222 real plumbing, HVAC, electrical and roofing shops checked Nov 10, 2026
   (reference/check-page/shops.json; public website checks only). Prints totals only,
   never business names. For the 28 shops with a public Google rating it estimates a full
   grade: website and booking from their real site, reviews from their real rating and
   count, and assumed answers for what a website can't show:
     middle:   Google profile claimed but not kept up (8), asks for reviews sometimes (2),
               voicemail and a same-day call back (7)
     generous: Google profile fully kept up (20), asks after every job (4), same-day call back (7)
   Chris's goal: a typical well-reviewed shop lands around C or D, a well-run one at B,
   and the wording never insults a good business. */
"use strict";
const path = require("path");
const G = require(path.join(__dirname, "..", "src", "assets", "grader-score.js"));
const shops = require(path.join(__dirname, "..", "reference", "check-page", "shops.json")).shops;

let fail = 0;
const ok = (m) => console.log("ok   " + m), bad = (m) => { console.log("FAIL " + m); fail++; };
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const count = (a) => a.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});

const rated = shops.filter(s => s.g && s.k !== "unread").map(s => {
  const ans = s.k === "nosite" ? { hasSite: false } : { hasSite: true, tap: !!s.c.tap, cta: !!s.c.cta, text: !!s.c.text, hrs: s.c.hrs !== "none", https: !!s.c.https, book: s.c.book || "none" };
  ans.rating = s.g[0] >= 4.7 ? "a" : s.g[0] >= 4.3 ? "b" : s.g[0] >= 4 ? "c" : "d";
  ans.count = s.g[1] >= 100 ? "a" : s.g[1] >= 40 ? "b" : s.g[1] >= 10 ? "c" : "d";
  const mid = G.totals(Object.assign({}, ans, { gclaim: true, gmatch: false, gphotos: false, gposts: false, askrev: "some", follow: "same" })).pct;
  const gen = G.totals(Object.assign({}, ans, { gclaim: true, gmatch: true, gphotos: true, gposts: true, askrev: true, follow: "same" })).pct;
  return { mid, gen };
});
rated.length === 28 ? ok("28 real shops with a public Google rating") : bad(`expected 28 rated shops, got ${rated.length}`);

const midL = rated.map(r => G.letter(r.mid)), genL = rated.map(r => G.letter(r.gen));
const mMid = G.letter(median(rated.map(r => r.mid))), mGen = G.letter(median(rated.map(r => r.gen)));
console.log("     middle answers:   median " + median(rated.map(r => r.mid)) + " (" + mMid + "), grades " + JSON.stringify(count(midL)));
console.log("     generous answers: median " + median(rated.map(r => r.gen)) + " (" + mGen + "), grades " + JSON.stringify(count(genL)));
["C", "D"].includes(mMid) ? ok(`typical well-reviewed shop lands at ${mMid} (C or D wanted)`) : bad(`typical shop lands at ${mMid}, wanted C or D`);
["B", "C"].includes(mGen) ? ok(`with a well-kept Google profile the middle shop lands at ${mGen} (B or C wanted)`) : bad(`generous median ${mGen}, wanted B or C`);
genL.includes("B") || genL.includes("A") ? ok("well-run shops can reach B or better") : bad("no shop reaches B even with generous answers");
const fMid = midL.filter(l => l === "F").length;
fMid <= 7 ? ok(`only ${fMid} of 28 get an F with middle answers (these have weak or no websites)`) : bad(`${fMid} of 28 get an F with middle answers`);

// wording: no verdict should insult a business that does good work
const verdicts = [0, 39, 40, 54, 55, 69, 70, 84, 85, 100].map(p => G.verdict(p));
const harsh = verdicts.filter(v => /hard to find|leaving calls|bad|poor|fail/i.test(v));
!harsh.length ? ok("verdicts are respectful: " + [...new Set(verdicts)].map(v => `"${v}"`).join(", ")) : bad("harsh verdict wording: " + harsh.join(" | "));
// bands
const want = [[100, "A"], [85, "A"], [84, "B"], [70, "B"], [69, "C"], [55, "C"], [54, "D"], [40, "D"], [39, "F"], [0, "F"]];
const wrong = want.filter(([p, l]) => G.letter(p) !== l);
!wrong.length ? ok("bands: A 85+, B 70+, C 55+, D 40+, F below 40") : bad("band edges wrong: " + JSON.stringify(wrong));
process.exit(fail ? 1 : 0);
