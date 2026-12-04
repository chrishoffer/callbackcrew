/* report card: page behavior.
   If the visitor gives a website, check.php reads its public pages (CC.check in site.js) and
   pre-sets the website and booking answers, with what it found shown under each one. When the
   Google lookup is switched on and finds the listing (google.status "ok"), it also pre-sets the
   rating, review count and phone-match answers. Anything else (lookup off, no match, error, or an
   older server with no "google" at all) asks those questions as usual and says nothing about
   Google. Everything else is self-graded. Any answer can still be changed by tapping.
   The after-hours test call under the missed-call question is a separate opt-in: it never
   changes the score and never counts as an answer.
   Needs grader-score.js (window.CCGrade) and site.js (window.CC). */
(function () {
  "use strict";
  var G = window.CCGrade, CC = window.CC || {};
  if (!G) return;
  var C = G.C, CATS = G.CATS, SITE_KEYS = G.SITE_KEYS;
  var reduce = !!CC.reduce;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(id) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg");
    s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true");
    var u = document.createElementNS(ns, "use"); u.setAttribute("href", "#" + id); s.appendChild(u); return s;
  }
  function tone(p) { return p >= 70 ? ["var(--ok)", "var(--ok-soft)"] : p >= 40 ? ["var(--warn)", "var(--warn-soft)"] : ["var(--fail)", "var(--fail-soft)"]; }
  function ring(pct, r, cls) {
    var v = pct == null ? "" : '<circle cx="60" cy="60" r="' + r + '" class="val" pathLength="100" stroke-dasharray="' + Math.max(0.01, pct) + ' 100" transform="rotate(-90 60 60)"/>';
    return '<svg viewBox="0 0 120 120" aria-hidden="true" class="' + cls + '"><circle cx="60" cy="60" r="' + r + '" class="trk"/>' + v + "</svg>";
  }

  var cur = null, ans = {}, ansLabel = {}, checking = false, testCall = false;
  var G_KEYS = ["rating", "count", "gmatch"];   // what a Google listing can answer
  var EXAMPLE = { source: "example", name: "Example Handyman Co.", trade: "Handyman", town: "Westwood",
    preset: { hasSite: true, tap: true, cta: false, text: false, hrs: true, https: true, book: "form", gclaim: true, gmatch: false, gphotos: false, gposts: false, rating: "a", count: "c", askrev: "some", follow: "later" } };

  // ---- render
  function renderSummary(t) {
    $("sumName").textContent = cur.name;
    $("sumMeta").textContent = cur.trade + (cur.town ? " · " + cur.town : "") + (cur.readable ? " · " + cur.site : "");
    $("gCheck").hidden = true; $("dial").parentNode.hidden = false; $("bars").hidden = false;
    var d = $("dial"), col = t.pct == null ? null : tone(t.pct);
    d.innerHTML = ring(t.pct, 52, "");
    d.style.setProperty("--c", col ? col[0] : "var(--pri)");
    var mid = el("div", "mid"); mid.appendChild(el("b", "", t.pct == null ? "–" : String(t.pct))); mid.appendChild(el("small", "", "out of 100")); d.appendChild(mid);
    d.setAttribute("aria-label", t.pct == null ? "No score yet" : "Score " + t.pct + " out of 100");
    var L = $("sumLetter"); L.textContent = t.pct == null ? "?" : G.letter(t.pct);
    L.style.setProperty("--c", col ? col[0] : "var(--pri)"); L.style.setProperty("--cs", col ? col[1] : "var(--pri-soft)");
    $("sumVerdict").textContent = t.pct == null ? "Answer a few questions to get your grade" : G.verdict(t.pct);
    $("sumNote").textContent = t.all ? "All 5 sections graded" : t.done + " of 5 sections graded so far";
    var bars = $("bars"); bars.textContent = "";
    CATS.forEach(function (cat, i) {
      var s = t.per[i], row = el("div", "bar");
      row.appendChild(icon(cat.icon)); row.appendChild(el("span", "", cat.name));
      var tr = el("div", "tr" + (s.open ? " todo" : "")), fill = el("i");
      if (!s.open) {
        var p = s.pts / cat.max * 100;
        fill.style.setProperty("--c", tone(p)[0]); fill.style.width = (reduce ? p : 0) + "%";
        requestAnimationFrame(function () { fill.style.width = p + "%"; });
      }
      tr.appendChild(fill); row.appendChild(tr);
      row.appendChild(el("output", s.open ? "todo" : "", s.open ? s.open + " to answer" : s.pts + " / " + cat.max));
      bars.appendChild(row);
    });
    $("sumEx").hidden = cur.source !== "example";
  }
  function labelFor(k, v) {
    var c = C[k];
    if (k === "hasSite") return v ? "You have a website" : "No website yet";
    if (c.pts) { var o = c.opts.filter(function (x) { return String(x[1]) === String(v); })[0]; return c.label + ": " + (o ? o[0].toLowerCase() : ""); }
    return v === true ? c.label : (c.no || "Not yet: " + c.label.charAt(0).toLowerCase() + c.label.slice(1));
  }
  function stIcon(st) { return icon(st === "y" ? "i-check" : st === "q" ? "i-q" : st === "p" ? "i-warn" : "i-x"); }
  // what the site check found, worded by what the check answered (not by a later tap)
  function foundText(k) {
    if (cur.gauto && cur.gauto[k] !== undefined) {
      var gev = (cur.gfound && cur.gfound[k]) || "";
      return "Found on Google" + (gev ? ": " + gev : "");
    }
    if (!cur.readable || !cur.auto || cur.auto[k] === undefined) return "";
    var v = cur.auto[k], ev = (cur.found && cur.found[k]) || "", yes = v === true || v === "sched" || v === "form";
    if (yes) return "Found on your site" + (ev ? ": " + ev : "");
    return ev ? "Checked your site: " + ev : "Not found on the pages we read";
  }
  function row(k, st, label, sub, pts, askable) {
    var r = el("div", "ck"), s = el("span", "st " + st);
    s.appendChild(stIcon(st)); r.appendChild(s);
    var tx = el("div", "tx"); tx.appendChild(el("b", "", label)); if (sub) tx.appendChild(el("small", "", sub));
    var ft = foundText(k);
    if (ft) { var f = el("span", "found"); f.appendChild(icon("i-search")); f.appendChild(document.createTextNode(ft)); tx.appendChild(f); }
    r.appendChild(tx);
    r.appendChild(el("span", "pts", pts));
    if (askable) {
      var a = el("div", "ask"); a.setAttribute("role", "group"); a.setAttribute("aria-label", C[k].q);
      C[k].opts.forEach(function (o) {
        var b = el("button", "", o[0]); b.type = "button"; b.setAttribute("data-k", k);
        var on = ans[k] !== undefined && ansLabel[k] === o[0];
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.addEventListener("click", function () { ans[k] = o[1]; ansLabel[k] = o[0]; update(k, b); });
        a.appendChild(b);
      });
      r.appendChild(a);
    }
    return r;
  }
  // "What we found" holds whatever was read for them (website and booking from their site, rating,
  // review count and phone match from Google); the rest are "a few things only you know".
  var SITE_CATS = ["site", "book"];
  function openIn(cats) {
    var n = 0;
    CATS.forEach(function (cat) { if (cats.indexOf(cat.k) >= 0) cat.checks.forEach(function (k) { if (G.needs(ans, k)) n++; }); });
    return n;
  }
  function openAll() { return openIn(CATS.map(function (c) { return c.k; })); }
  function quick(n) { return n + (n === 1 ? " quick question" : " quick questions"); }
  function gUsed() { return !!(cur && cur.gauto && Object.keys(cur.gauto).length); }
  function checkRow(k, editable) {
    var c = C[k];
    if (!c.gate && ans.hasSite === false && SITE_KEYS.indexOf(k) >= 0) return row(k, "n", c.label, "Needs a website first", "0 / " + c.max, false);
    var v = ans[k], pt = G.ptsOf(ans, k);
    var st = v === undefined ? "q" : c.gate ? (v ? "y" : "n") : pt >= c.max ? "y" : pt > 0 ? "p" : "n";
    return row(k, st, v === undefined ? c.label : labelFor(k, v), v === undefined && !foundText(k) ? c.q : "",
      c.gate ? "" : (pt == null ? c.max + " pts" : pt + " / " + c.max), editable);
  }
  function cardHead(card, iconId, name, sub, pts, max, open) {
    var ch = el("div", "ch"), ci = el("span", "ci"); ci.appendChild(icon(iconId)); ch.appendChild(ci);
    var hd = el("div"); hd.appendChild(el("h4", "", name)); hd.appendChild(el("p", "", sub)); ch.appendChild(hd);
    var mini = el("div", "mini"), p = open ? null : pts / max * 100;
    mini.innerHTML = ring(p, 50, ""); if (p != null) mini.style.setProperty("--c", tone(p)[0]);
    mini.appendChild(el("div", "mid" + (open ? " todo" : ""), open ? open + " to\nanswer" : pts + "/" + max));
    ch.appendChild(mini); card.appendChild(ch);
  }
  // free after-hours test call: an opt-in under the missed-call question, separate from the grade
  function testCallBox() {
    var box = el("div", "tcall");
    var lab = el("label", "consent"); lab.setAttribute("for", "gTest");
    var cb = el("input"); cb.type = "checkbox"; cb.id = "gTest"; cb.name = "testCall"; cb.checked = testCall;
    cb.setAttribute("aria-describedby", "gTestSub gTestNote");
    lab.appendChild(cb); lab.appendChild(el("span", "", "Not sure? We'll call once after hours and tell you what a customer hears. Free."));
    box.appendChild(lab);
    box.appendChild(el("p", "small muted", "This doesn't change your grade. Pick an answer above for that.")).id = "gTestSub";
    var n = el("p", "small"); n.id = "gTestNote"; n.hidden = !testCall;
    n.appendChild(document.createTextNode("Add your cell phone in the "));
    var a = el("a", "", "form below"); a.href = "#leadSec"; n.appendChild(a);
    n.appendChild(document.createTextNode(" so we can follow up."));
    box.appendChild(n);
    cb.addEventListener("change", function () { testCall = cb.checked; n.hidden = !testCall; showTestLine(); });
    return box;
  }
  function showTestLine() {
    var on = !!(testCall && cur && cur.source !== "example");
    $("leadTest").hidden = !on; $("lPhone").required = on;   // a test call needs a number to follow up on
  }
  function renderCats(t) {
    var editable = cur.source !== "example", gOk = gUsed(), siteFound = !!cur.readable;
    var foundWrap = $("catsSite"), youWrap = $("cats");
    foundWrap.textContent = ""; youWrap.textContent = "";
    var from = [];
    if (siteFound) from.push(cur.site);
    if (gOk) from.push("your Google listing");
    $("grpSiteH").textContent = from.length ? "What we found" : "Website and booking";
    $("grpSiteS").hidden = !from.length;
    $("grpSiteS").textContent = from.length ? "Filled in from " + from.join(" and ") + ". If we got one wrong, tap the right answer." : "";
    // website and booking sit in the first group, unless only Google was read
    var siteTo = siteFound || !gOk ? foundWrap : youWrap;
    if (gOk) {
      var gk = G_KEYS.filter(function (k) { return cur.gauto[k] !== undefined; }), gp = 0, gm = 0, go = 0;
      gk.forEach(function (k) { var p = G.ptsOf(ans, k); gm += C[k].max; if (p == null) go++; else gp += p; });
      var gc = el("article", "card cat");
      cardHead(gc, "i-map", "Your Google listing", cur.gname ? "Found on Google: " + cur.gname : "What Google shows", gp, gm, go);
      gk.forEach(function (k) { gc.appendChild(checkRow(k, editable)); });
      foundWrap.appendChild(gc);
    }
    CATS.forEach(function (cat, i) {
      var wrap = SITE_CATS.indexOf(cat.k) >= 0 ? siteTo : youWrap;
      var s = t.per[i], card = el("article", "card cat" + (cat.k === "miss" ? " wide" : ""));
      cardHead(card, cat.icon, cat.name, cat.sub, s.pts, cat.max, s.open);
      cat.checks.forEach(function (k) {
        if (C[k].gate && cur.readable && ans.hasSite === true) return;   // we just read their site
        if (gOk && cur.gauto[k] !== undefined) return;                    // shown with what we found on Google
        card.appendChild(checkRow(k, editable));
      });
      if (cat.k === "miss" && editable) card.appendChild(testCallBox());
      wrap.appendChild(card);
    });
    var youOpen = youWrap.querySelectorAll(".ck .st.q").length, chip = $("grpYouN");
    chip.hidden = !editable; chip.textContent = youOpen ? quick(youOpen) : "All answered";
  }
  function renderFixes() {
    var list = G.fixes(ans), ol = $("fixes"); ol.textContent = "";
    if (!list.length) { ol.appendChild(el("li", "empty", "Nothing to fix in what's graded so far. Answer the open questions to see the rest.")); return; }
    list.slice(0, 4).forEach(function (f) {
      var li = el("li"), d = el("div"); d.appendChild(el("b", "", f.fix[0])); d.appendChild(el("span", "", f.fix[1]));
      li.appendChild(d); li.appendChild(el("em", "", "+" + f.gain + " pts")); ol.appendChild(li);
    });
  }
  function update(changedKey, btn) {
    var t = G.totals(ans);
    renderSummary(t); renderCats(t); renderFixes();
    $("leadShop").textContent = cur.source === "example" ? "Start your own report card first (top of the page)"
      : cur.name + (cur.town ? ", " + cur.town : "") + (t.pct == null ? "" : " · grade " + G.letter(t.pct) + " (" + t.pct + ")");
    showTestLine();
    if (changedKey) {
      // keep keyboard focus on the answer just picked, then nudge to the next open question
      var again = document.querySelector('.ask button[data-k="' + changedKey + '"][aria-pressed="true"]');
      if (again) again.focus({ preventScroll: true });
      var nextQ = document.querySelector(".ck .st.q");
      if (nextQ && !reduce) { var r = nextQ.getBoundingClientRect(); if (r.top > innerHeight - 80 || r.top < 0) nextQ.parentNode.scrollIntoView({ behavior: "smooth", block: "center" }); }
    }
  }
  function load(r) {
    cur = r; ans = {}; ansLabel = {};
    if (r.preset) Object.keys(r.preset).forEach(function (k) {
      ans[k] = r.preset[k];
      var o = C[k].opts.filter(function (x) { return x[1] === r.preset[k]; })[0]; if (o) ansLabel[k] = o[0];
    });
    $("repTitle").textContent = r.source === "example" ? "The full report card (made-up example)" : "Report card for " + r.name;
    var left = openAll(), tail = left ? " That leaves " + quick(left) + " only you can answer." : "";
    var gNote = r.gauto && Object.keys(r.gauto).length ? " We also found your Google listing and filled in what it shows." : "";
    var notes = {
      example: "This example shows how the grade works. Start your own at the top of the page and every question here becomes yours to answer.",
      read: "We read " + (r.pages && r.pages.length > 1 ? r.pages.length + " pages on " + r.site : "the home page of " + r.site) +
        " and answered the website and booking questions for you." + gNote + tail,
      nosite: "No website yet is a fine place to start. The website and booking sections stay at zero until you have one." +
        (left ? " Answer the " + quick(left) + " below and your grade updates as you go." : ""),
      fallback: sentence(r.reason) + " No problem: answer the website questions yourself below." + gNote + " Your grade updates as you go.",
      self: "Tap an answer for each question. Your grade updates as you go. Only you see your answers until you ask for the full report."
    };
    $("repNote").textContent = r.note ? r.note : notes[r.source === "example" ? "example" : r.mode || "self"];
    update(null);
  }
  function sentence(t) { t = String(t || "").trim(); return t && !/[.!?]$/.test(t) ? t + "." : t; }

  // ---- start your own
  var noSite = $("gNoSite"), siteIn = $("gSite"), runId = 0;
  noSite.addEventListener("change", function () { siteIn.disabled = noSite.checked; if (noSite.checked) $("gStartNote").textContent = ""; });
  function goToFirstOpen() {
    var q = document.querySelector("#report .ck .st.q"), target = q ? q.parentNode : $("report");
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: q ? "center" : "start" });
    var b = q && q.parentNode.querySelector(".ask button");
    if (b) b.focus({ preventScroll: true });
  }
  // the six things the site check answers, shown ticking in on the summary card
  function showChecking(host) {
    checking = true;
    var card = $("sumCard"), list = $("gCheckList");
    card.setAttribute("aria-busy", "true");
    $("dial").parentNode.hidden = true; $("bars").hidden = true; $("sumEx").hidden = true;
    $("gCheck").hidden = false;
    $("gCheckH").textContent = "Reading " + host + "…";
    list.textContent = "";
    SITE_KEYS.forEach(function (k) {
      var li = el("li", "ck"), st = el("span", "st q wait"); st.appendChild(stIcon("q")); li.appendChild(st);
      var tx = el("div", "tx"); tx.appendChild(el("b", "", C[k].label)); tx.appendChild(el("small", "", "Looking"));
      li.appendChild(tx); li.setAttribute("data-k", k); list.appendChild(li);
    });
    var r = card.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight - 120) card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
  function tickIn(res, done) {
    var items = Array.prototype.slice.call(document.querySelectorAll("#gCheckList li")), i = 0;
    $("gCheckH").textContent = "Read " + res.site + ". Here's what we found:";
    function one(li) {
      var k = li.getAttribute("data-k"), v = res.answers[k], pt = G.ptsOf(res.answers, k), c = C[k];
      var st = v === undefined ? "q" : pt >= c.max ? "y" : pt > 0 ? "p" : "n";
      var dot = li.querySelector(".st"); dot.className = "st " + st; dot.textContent = ""; dot.appendChild(stIcon(st));
      li.querySelector("small").textContent = v === undefined ? "You'll answer this one" : st === "y" ? "Found" : st === "p" ? "Partly there" : "Not found";
    }
    if (reduce) { items.forEach(one); setTimeout(done, 150); return; }
    (function step() {
      if (i < items.length) { one(items[i++]); setTimeout(step, 110); } else setTimeout(done, 250);
    })();
  }
  function endChecking() { checking = false; $("sumCard").setAttribute("aria-busy", "false"); }
  // Google answers count only when the lookup found the listing, and only values the rubric offers
  function cleanGoogle(g) {
    if (!g || g.status !== "ok" || !g.answers || typeof g.answers !== "object") return null;
    var out = {}, found = {};
    G_KEYS.forEach(function (k) {
      if (!(k in g.answers)) return;
      var v = g.answers[k];
      if (!C[k].opts.some(function (o) { return o[1] === v; })) return;
      out[k] = v; if (g.found && g.found[k]) found[k] = g.found[k];
    });
    return Object.keys(out).length ? { name: g.name || "", answers: out, found: found } : null;
  }
  function useGoogle(base, g) {
    if (!g) return;
    base.preset = base.preset || {};
    Object.keys(g.answers).forEach(function (k) { base.preset[k] = g.answers[k]; });
    base.gauto = g.answers; base.gfound = g.found; base.gname = g.name;
  }
  function cleanAnswers(a) {
    var out = { hasSite: true };
    SITE_KEYS.forEach(function (k) {
      if (!a || !(k in a)) return;
      var v = a[k]; if (C[k].opts.some(function (o) { return o[1] === v; })) out[k] = v;
    });
    return out;
  }

  $("gStartForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (checking) return;
    var n = $("gName").value.trim(), url = siteIn.value.trim(), none = noSite.checked;
    var base = { source: "self", name: n, trade: $("gTrade").value, town: $("gTown").value.trim() };
    var noteEl = $("gStartNote");
    if (!n) { noteEl.textContent = "Add your business name to start."; $("gName").focus(); return; }
    if (!none && url && !CC.looksLikeSite(url)) { noteEl.textContent = "That doesn't look like a web address. Try something like yourbusiness.com, or tick No website yet."; siteIn.focus(); return; }
    noteEl.textContent = "";
    if (none) { base.preset = { hasSite: false }; base.mode = "nosite"; load(base); goToFirstOpen(); return; }
    if (!url) { base.mode = "self"; load(base); goToFirstOpen(); return; }

    var host = CC.hostOf(url), me = ++runId;
    base.site = host;
    showChecking(host);
    CC.check(url, $("gHp").value, { name: n, town: base.town }).then(function (res) {
      if (me !== runId) return;
      var g = res.ok ? cleanGoogle(res.google) : null;
      if (res.ok && res.readable) {
        base.site = res.site || host;
        tickIn({ site: base.site, answers: cleanAnswers(res.answers) }, function () {
          endChecking();
          var auto = cleanAnswers(res.answers);
          base.mode = "read"; base.readable = true; base.preset = auto; base.auto = auto; base.found = res.found || {};
          base.pages = res.pages || []; base.checked = res.checked || "";
          useGoogle(base, g);
          load(base); goToFirstOpen();
        });
        return;
      }
      endChecking();
      if (!res.ok && !res.busy) {
        // the address itself was refused: let them fix it
        if (cur) update(null);
        noteEl.textContent = res.error; siteIn.focus(); return;
      }
      base.mode = "fallback"; base.reason = res.ok ? res.reason : res.error;
      useGoogle(base, g);
      load(base); goToFirstOpen();
    });
  });

  // ---- missed-call money
  var FMT = new Intl.NumberFormat("en-US"), S = (CC.pub && CC.pub.stats) || { unanswered: 27, voicemail: 3 };
  var job = $("cJob"), jobDefault = CC.pub && CC.pub.grader && +CC.pub.grader.avg_job_default;
  if (jobDefault) job.value = jobDefault;
  function calc() {
    var calls = +$("cCalls").value, book = +$("cBook").value / 100, jv = +job.value;
    $("oCalls").textContent = calls; $("oBook").textContent = Math.round(book * 100) + "%"; $("oJob").textContent = "$" + FMT.format(jv);
    var missed = calls * 52 / 12 * (S.unanswered / 100) * (1 - S.voicemail / 100), month = missed * book * jv;
    $("mCalls").textContent = FMT.format(Math.round(missed));
    $("mMonth").textContent = "$" + FMT.format(Math.round(month / 10) * 10);
    $("mYear").textContent = "$" + FMT.format(Math.round(month * 12 / 100) * 100);
  }
  ["cCalls", "cBook", "cJob"].forEach(function (id) { $(id).addEventListener("input", calc); });
  calc();

  // ---- lead form -> send.php
  function note(msg, err) { var n = $("formNote"); n.textContent = msg; n.className = "formnote" + (err ? " err" : ""); }
  $("leadForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, E = f.elements, name = E.name.value.trim(), phone = E.phone.value.trim(), email = E.email.value.trim();
    var pref = (f.querySelector("input[name=prefer]:checked") || {}).value || "text", textOk = E.textOk.checked;
    if (!cur || cur.source === "example") { note("Start your own report card at the top of the page first, so we know which business it's for.", true); $("gName").focus(); return; }
    if (!name) { note("Add your name so we know who to ask for.", true); E.name.focus(); return; }
    if (testCall && !phone) { note("Add a phone number so we can call.", true); E.phone.focus(); return; }
    if (!phone && !email) { note("Add a cell phone or an email so we can reach you.", true); E.phone.focus(); return; }
    if (phone && !CC.validPhone(phone)) { note("That phone number looks off. Include the area code.", true); E.phone.focus(); return; }
    if (email && !CC.validEmail(email)) { note("That email doesn't look complete. Check it and try again.", true); E.email.focus(); return; }
    if ((pref === "text" || pref === "call") && !phone) { note("Add a cell phone for a " + pref + ", or pick email.", true); E.phone.focus(); return; }
    if (pref === "email" && !email) { note("Add an email, or pick text or a call.", true); E.email.focus(); return; }
    if (pref === "text" && !textOk) { note("Tick the box to say texts are OK, or pick email or a call.", true); E.textOk.focus(); return; }
    var t = G.totals(ans), answers = Object.keys(ans).map(function (k) { return k + "=" + ans[k]; }).join("; ");
    $("lSend").disabled = true; note("Sending...");
    CC.post("grader", {
      website: E.website.value, shop: cur.name, trade: cur.trade, town: cur.town || "", site: cur.site || "",
      score: t.pct == null ? "" : t.pct, grade: t.pct == null ? "" : G.letter(t.pct), sections: t.done, answers: answers,
      name: name, phone: phone, email: email, prefer: pref, textOk: textOk ? "1" : "0", test_call: testCall ? "1" : "0"
    }).then(function (res) {
      $("lSend").disabled = false;
      if (!res.ok) { note(res.error, true); return; }
      note("");
      f.hidden = true; $("leadDone").hidden = false;
      $("doneText").textContent = (CC.pub.owner || "We") + " will put together the full report for " + cur.name + " and reach out by " + (pref === "call" ? "phone" : pref) + ".";
      $("leadDone").focus();
    });
  });
  $("editLead").addEventListener("click", function () { $("leadDone").hidden = true; $("leadForm").hidden = false; });

  // ---- optional pre-filled start (used for Chris's private test copies; ignored if missing or malformed)
  // window.CC_PREFILL = { name, trade, town, answers: { tap: true, book: "form", ... }, note }
  function prefill() {
    var p = window.CC_PREFILL;
    if (!p) {
      var m = /^#prefill=([A-Za-z0-9_-]+)$/.exec(location.hash || "");
      if (m) { try { p = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))); } catch (e) { p = null; } }
    }
    if (!p || typeof p.name !== "string" || !p.name.trim()) return false;
    var preset = {};
    Object.keys(p.answers || {}).forEach(function (k) {
      if (!C[k]) return;
      var v = p.answers[k], allowed = C[k].opts.some(function (o) { return o[1] === v; });
      if (allowed) preset[k] = v;
    });
    load({ source: "self", name: p.name.trim().slice(0, 120), trade: String(p.trade || "Handyman").slice(0, 40), town: String(p.town || "").slice(0, 60),
      preset: preset, note: p.note ? String(p.note).slice(0, 400) : null });
    $("gName").value = p.name.trim().slice(0, 120); $("gTown").value = String(p.town || "").slice(0, 60);
    return true;
  }
  if (!prefill()) load(EXAMPLE);
  window.CCGraderUI = { load: load, answers: function () { return ans; } };
})();
