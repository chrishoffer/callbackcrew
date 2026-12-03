/* report card: page behavior (self-graded; no lookups, no Google API).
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

  var cur = null, ans = {}, ansLabel = {};
  var EXAMPLE = { source: "example", name: "Example Handyman Co.", trade: "Handyman", town: "Westwood",
    preset: { hasSite: true, tap: true, cta: false, text: false, hrs: true, https: true, book: "form", gclaim: true, gmatch: false, gphotos: false, gposts: false, rating: "a", count: "c", askrev: "some", follow: "later" } };

  // ---- render
  function renderSummary(t) {
    $("sumName").textContent = cur.name;
    $("sumMeta").textContent = cur.trade + (cur.town ? " · " + cur.town : "");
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
  function row(k, st, label, sub, pts, askable) {
    var r = el("div", "ck"), s = el("span", "st " + st);
    s.appendChild(icon(st === "y" ? "i-check" : st === "q" ? "i-q" : st === "p" ? "i-warn" : "i-x")); r.appendChild(s);
    var tx = el("div", "tx"); tx.appendChild(el("b", "", label)); if (sub) tx.appendChild(el("small", "", sub)); r.appendChild(tx);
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
  function renderCats(t) {
    var wrap = $("cats"), editable = cur.source !== "example"; wrap.textContent = "";
    CATS.forEach(function (cat, i) {
      var s = t.per[i], card = el("article", "card cat" + (cat.k === "miss" ? " wide" : ""));
      var ch = el("div", "ch"), ci = el("span", "ci"); ci.appendChild(icon(cat.icon)); ch.appendChild(ci);
      var hd = el("div"); hd.appendChild(el("h3", "", cat.name)); hd.appendChild(el("p", "", cat.sub)); ch.appendChild(hd);
      var mini = el("div", "mini"), p = s.open ? null : s.pts / cat.max * 100;
      mini.innerHTML = ring(p, 50, ""); if (p != null) mini.style.setProperty("--c", tone(p)[0]);
      mini.appendChild(el("div", "mid" + (s.open ? " todo" : ""), s.open ? s.open + " to\nanswer" : s.pts + "/" + cat.max));
      ch.appendChild(mini); card.appendChild(ch);
      cat.checks.forEach(function (k) {
        var c = C[k];
        if (!c.gate && ans.hasSite === false && SITE_KEYS.indexOf(k) >= 0) { card.appendChild(row(k, "n", c.label, "Needs a website first", "0 / " + c.max, false)); return; }
        var v = ans[k], pt = G.ptsOf(ans, k);
        var st = v === undefined ? "q" : c.gate ? (v ? "y" : "n") : pt >= c.max ? "y" : pt > 0 ? "p" : "n";
        card.appendChild(row(k, st, v === undefined ? c.label : labelFor(k, v), v === undefined ? c.q : "",
          c.gate ? "" : (pt == null ? c.max + " pts" : pt + " / " + c.max), editable));
      });
      wrap.appendChild(card);
    });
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
    $("repNote").textContent = r.note ? r.note : r.source === "example"
      ? "This example shows how the grade works. Start your own at the top of the page and every question here becomes yours to answer."
      : "Tap an answer for each question. Your grade updates as you go. Only you see your answers until you ask for the full report.";
    update(null);
  }

  // ---- start your own
  $("gStartForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var n = $("gName").value.trim();
    if (!n) { $("gStartNote").textContent = "Add your business name to start."; $("gName").focus(); return; }
    $("gStartNote").textContent = "";
    load({ source: "self", name: n, trade: $("gTrade").value, town: $("gTown").value.trim() });
    $("report").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    var first = document.querySelector(".ask button"); if (first) first.focus({ preventScroll: true });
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
    if (!phone && !email) { note("Add a cell phone or an email so we can reach you.", true); E.phone.focus(); return; }
    if (phone && !CC.validPhone(phone)) { note("That phone number looks off. Include the area code.", true); E.phone.focus(); return; }
    if (email && !CC.validEmail(email)) { note("That email doesn't look complete. Check it and try again.", true); E.email.focus(); return; }
    if ((pref === "text" || pref === "call") && !phone) { note("Add a cell phone for a " + pref + ", or pick email.", true); E.phone.focus(); return; }
    if (pref === "email" && !email) { note("Add an email, or pick text or a call.", true); E.email.focus(); return; }
    if (pref === "text" && !textOk) { note("Tick the box to say texts are OK, or pick email or a call.", true); E.textOk.focus(); return; }
    var t = G.totals(ans), answers = Object.keys(ans).map(function (k) { return k + "=" + ans[k]; }).join("; ");
    $("lSend").disabled = true; note("Sending...");
    CC.post("grader", {
      website: E.website.value, shop: cur.name, trade: cur.trade, town: cur.town || "",
      score: t.pct == null ? "" : t.pct, grade: t.pct == null ? "" : G.letter(t.pct), sections: t.done, answers: answers,
      name: name, phone: phone, email: email, prefer: pref, textOk: textOk ? "1" : "0"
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
