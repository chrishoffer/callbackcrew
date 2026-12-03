/* report card: the scoring rules, with no page code in here.
   Ported from reference/grader/page.src.html. Runs in the browser (window.CCGrade)
   and in Node for tests (module.exports).

   100 points:
     Website 25        tap-to-call 7, call button up top 6, a way to text 4, hours 4, https 4 (no site = 0)
     Online booking 20 book online 20, contact form 10, neither 0 (no site = 0)
     Google profile 20 claimed 8, matches site 6, recent photos 3, recent post 3
     Reviews 20        rating up to 8, review count up to 8, asks after every job up to 4
     Missed calls 15   automatic text 15, voicemail + same-day call 7, call back later 3, nothing 0
   Grades: A 85+, B 70+, C 55+, D 40+, F below 40 (bands set Dec 3, 2026 after scoring 222 real local shops).
   While some sections are unanswered, the score is the percent of points earned in the
   sections that are fully answered. */
(function (root) {
  "use strict";
  var YN = [["Yes", true], ["No", false]];
  var YNU = [["Yes", true], ["No", false], ["Not sure", false]];

  var C = {
    hasSite: { label: "You have a website", q: "Do you have a website?", opts: YN, max: 0, gate: true },
    tap: { label: "Tap-to-call phone number", no: "No tap-to-call phone number", q: "Can a customer tap your number to call from your site?", opts: YN, max: 7,
      fix: ["Make your number tap-to-call", "A customer on a phone should be able to call you in one tap."] },
    cta: { label: "Call button up top", no: "No call button up top", q: "Is there a call button before any scrolling?", opts: YN, max: 6,
      fix: ["Put a call button at the top of every page", "Don't make someone on a phone scroll to find your number."] },
    text: { label: "A way to text you", no: "No way to text you", q: "Can customers text you from the site?", opts: YN, max: 4,
      fix: ["Add a way to text you", "Plenty of homeowners would rather text than call."] },
    hrs: { label: "Hours or after-hours info", no: "No hours or after-hours info", q: "Does the site list your hours or what happens after hours?", opts: YN, max: 4,
      fix: ["List your hours and after-hours plan", "So people know when to expect a call back."] },
    https: { label: "Secure site (https)", no: "Site isn't secure (no https)", q: "Does your web address start with https, with a padlock?", opts: YN, max: 4,
      fix: ["Turn on a secure connection", "Browsers mark sites without it as \"Not secure.\""] },
    book: { label: "Book or ask for an estimate online", q: "Can a customer book a time or ask for an estimate online?",
      opts: [["Book online", "sched"], ["A contact form", "form"], ["Neither", "none"]], pts: { sched: 20, form: 10, none: 0 }, max: 20,
      fix: ["Let customers book online", "A job lands on your calendar without phone tag, even at 10 at night."] },
    gclaim: { label: "Google profile claimed and verified", no: "Google profile not claimed and verified", q: "Have you claimed and verified your Google business profile?", opts: YNU, max: 8,
      fix: ["Claim your Google business profile", "It's free, and it's what shows up on Google Maps."] },
    gmatch: { label: "Google hours and phone match your site", no: "Google hours and phone may not match your site", q: "Do your hours and phone on Google match your website?", opts: YNU, max: 6,
      fix: ["Make Google match your website", "Same hours, same phone, same service area everywhere."] },
    gphotos: { label: "New photos in the last 3 months", no: "No new photos in the last 3 months", q: "Have you added photos to Google in the last 3 months?", opts: YN, max: 3,
      fix: ["Add a few real job photos to Google", "Fresh photos of real work make a listing feel alive."] },
    gposts: { label: "A Google post in the last month", no: "No Google post in the last month", q: "Have you posted an update on Google in the last month?", opts: YN, max: 3,
      fix: ["Post on Google once a month", "A recent job or a seasonal tip is plenty."] },
    rating: { label: "Google rating", q: "What's your Google rating?",
      opts: [["4.7 or higher", "a"], ["4.3 to 4.6", "b"], ["4.0 to 4.2", "c"], ["Under 4, or none", "d"]], pts: { a: 8, b: 6, c: 4, d: 0 }, max: 8,
      fix: ["Lift your rating", "Ask every customer the same friendly way, right after the job."] },
    count: { label: "Number of Google reviews", q: "About how many Google reviews do you have?",
      opts: [["100 or more", "a"], ["40 to 99", "b"], ["10 to 39", "c"], ["Under 10", "d"]], pts: { a: 8, b: 6, c: 4, d: 1 }, max: 8,
      fix: ["Get more reviews", "More recent reviews give a stranger more reason to pick you."] },
    askrev: { label: "A review request after every job", q: "Do you ask for a review after every job?",
      opts: [["Every job", true], ["Sometimes", "some"], ["Not really", false]], pts: { "true": 4, some: 2, "false": 0 }, max: 4,
      fix: ["Ask for a review after every job", "A friendly text the same day is easy to say yes to."] },
    follow: { label: "What happens when you miss a call", q: "When you can't pick up, what happens?",
      opts: [["A text goes out automatically", "auto"], ["Voicemail, I call back same day", "same"], ["I call back when I can", "later"], ["Nothing reliable", "none"]],
      pts: { auto: 15, same: 7, later: 3, none: 0 }, max: 15,
      fix: ["Text back every missed call", "An automatic text keeps the customer from calling the next business."] }
  };

  var CATS = [
    { k: "site", icon: "i-globe", name: "Website", sub: "Can a customer on a phone reach you fast?", max: 25, checks: ["hasSite", "tap", "cta", "text", "hrs", "https"] },
    { k: "book", icon: "i-calendar", name: "Online booking", sub: "Can they get on your schedule without a phone call?", max: 20, checks: ["book"] },
    { k: "gbp", icon: "i-map", name: "Google profile", sub: "What people see before they ever reach your site", max: 20, checks: ["gclaim", "gmatch", "gphotos", "gposts"] },
    { k: "rev", icon: "i-star", name: "Reviews", sub: "Whether strangers trust you on first look", max: 20, checks: ["rating", "count", "askrev"] },
    { k: "miss", icon: "i-voicemail", name: "Missed-call follow-up", sub: "What happens when you're on a ladder and the phone rings", max: 15, checks: ["follow"] }
  ];
  var SITE_KEYS = ["tap", "cta", "text", "hrs", "https", "book"];

  function ptsOf(ans, k) {
    var c = C[k], v = ans[k];
    if (c.gate) return 0;
    if (ans.hasSite === false && SITE_KEYS.indexOf(k) >= 0) return 0;
    if (v === undefined) return null;
    if (c.pts) return c.pts[String(v)] || 0;
    return v === true ? c.max : 0;
  }
  function needs(ans, k) {
    if (C[k].gate) return ans.hasSite === undefined;
    if (ans.hasSite === false && SITE_KEYS.indexOf(k) >= 0) return false;
    return ans[k] === undefined;
  }
  function catScore(ans, cat) {
    var s = 0, open = 0;
    cat.checks.forEach(function (k) { if (needs(ans, k)) open++; else s += ptsOf(ans, k) || 0; });
    return { pts: s, open: open };
  }
  function totals(ans) {
    var got = 0, max = 0, done = 0;
    var per = CATS.map(function (cat) { var s = catScore(ans, cat); if (!s.open) { got += s.pts; max += cat.max; done++; } return s; });
    return { per: per, done: done, pct: max ? Math.round(got / max * 100) : null, all: done === CATS.length, got: got };
  }
  function letter(p) { return p >= 85 ? "A" : p >= 70 ? "B" : p >= 55 ? "C" : p >= 40 ? "D" : "F"; }
  function verdict(p) {
    return p >= 85 ? "Easy to find, book and call back" : p >= 70 ? "In good shape, with a few leaks" : p >= 55 ? "Good work, but some calls are slipping through"
      : p >= 40 ? "Good work, but customers have to work to reach you" : "Good work, but customers can't easily reach you";
  }
  function fixes(ans) {
    var list = [];
    Object.keys(C).forEach(function (k) {
      var c = C[k]; if (!c.fix) return;
      if (ans.hasSite === false && SITE_KEYS.indexOf(k) >= 0) return;
      var p = ptsOf(ans, k); if (p == null || p >= c.max) return;
      list.push({ k: k, gain: c.max - p, fix: c.fix });
    });
    if (ans.hasSite === false) list.push({ k: "site", gain: 45, fix: ["Get a simple, fast website with booking", "A customer who looks you up should find a way to call or book. It's worth up to 45 points here."] });
    list.sort(function (a, b) { return b.gain - a.gain; });
    return list;
  }

  var api = { C: C, CATS: CATS, SITE_KEYS: SITE_KEYS, ptsOf: ptsOf, needs: needs, catScore: catScore, totals: totals, letter: letter, verdict: verdict, fixes: fixes };
  root.CCGrade = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
