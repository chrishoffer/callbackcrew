/* shared page behavior. Vanilla JS, no libraries.
   - menu button on phones
   - animated counters        <span data-count="27" data-suffix="%">27%</span>
   - missed-call timeline     <ol class="timeline" data-timeline>
   - before/after toggle      <div data-ba> with buttons [data-show] and panels [data-panel]
   - CC.post(form, fields)    sends a form to send.php and returns {ok, error}
   - CC.check(url, honeypot, more)  asks check.php to read a website (and, when that's switched
                              on, look up the Google listing by name and town) for the report card
   Every module shows its final state without JavaScript or with reduced motion. */
(function () {
  "use strict";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var loadedAt = Date.now();
  var CC = (window.CC = window.CC || {});
  try { CC.pub = JSON.parse(document.getElementById("ccPublic").textContent); } catch (e) { CC.pub = {}; }
  CC.reduce = reduce;

  // ---- menu
  var navBtn = document.querySelector(".nav-btn"), nav = document.getElementById("siteNav");
  if (navBtn && nav) {
    navBtn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      navBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); navBtn.setAttribute("aria-expanded", "false"); navBtn.focus(); }
    });
  }

  function onVisible(el, fn) {
    if (reduce || !("IntersectionObserver" in window)) { fn(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.disconnect(); fn(); } });
    }, { threshold: 0.35 });
    io.observe(el);
  }
  CC.onVisible = onVisible;

  // ---- counters
  var FMT = new Intl.NumberFormat("en-US");
  document.querySelectorAll("[data-count]").forEach(function (el) {
    var to = parseFloat(el.getAttribute("data-count")), pre = el.getAttribute("data-prefix") || "", suf = el.getAttribute("data-suffix") || "";
    if (isNaN(to) || reduce) return;
    var finalText = el.textContent;
    el.textContent = pre + "0" + suf;
    onVisible(el, function () {
      var start = null, dur = 1100;
      function step(t) {
        if (start === null) start = t;
        var p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = p < 1 ? pre + FMT.format(Math.round(to * e)) + suf : finalText;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  });

  // ---- missed-call timeline
  document.querySelectorAll("[data-timeline]").forEach(function (tl) {
    var items = Array.prototype.slice.call(tl.querySelectorAll(".tl-item"));
    var prog = document.createElement("span"); prog.className = "prog"; prog.setAttribute("aria-hidden", "true"); tl.appendChild(prog);
    var timer = null;
    function show(n) {
      items.forEach(function (it, i) { it.classList.toggle("on", i < n); });
      var last = items[Math.max(0, n - 1)];
      prog.style.height = n ? (last.offsetTop + 22 - 8) + "px" : "0";
    }
    function play() {
      clearInterval(timer);
      if (reduce) { show(items.length); return; }
      var n = 0; show(0);
      timer = setInterval(function () { n++; show(n); if (n >= items.length) clearInterval(timer); }, 750);
    }
    show(items.length);
    onVisible(tl, play);
    var replay = document.querySelector('[data-tl-replay="' + tl.id + '"]');
    if (replay) replay.addEventListener("click", play);
    window.addEventListener("resize", function () { if (items[items.length - 1].classList.contains("on")) show(items.length); });
  });

  // ---- before / after toggle
  document.querySelectorAll("[data-ba]").forEach(function (box) {
    var btns = box.querySelectorAll("[data-show]"), panels = box.querySelectorAll("[data-panel]");
    function set(which) {
      btns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-show") === which ? "true" : "false"); });
      panels.forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== which; });
    }
    btns.forEach(function (b) { b.addEventListener("click", function () { set(b.getAttribute("data-show")); }); });
  });

  // ---- form posting (same pattern for every form: honeypot + time on page)
  CC.post = function (formName, fields) {
    var fd = new FormData();
    fd.append("form", formName);
    fd.append("website", fields.website || "");               // honeypot: people never see it
    fd.append("elapsed", String(Math.round((Date.now() - loadedAt) / 1000)));
    Object.keys(fields).forEach(function (k) { if (k !== "website") fd.append(k, fields[k] == null ? "" : String(fields[k])); });
    return fetch("send.php", { method: "POST", body: fd, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "" }; }); })
      .catch(function () { return { ok: false, error: "" }; })
      .then(function (j) {
        if (j && j.ok) return { ok: true };
        var reach = CC.pub.phone && CC.pub.phone.charAt(0) !== "[" ? " or call " + CC.pub.phone : "";
        return { ok: false, error: (j && j.error) || "That didn't go through. Try once more" + reach + "." };
      });
  };
  // ---- website check (check.php reads a visitor's public pages for the report card)
  // Resolves to one of (never rejects):
  //   { ok: true, readable: true, site, checked, pages, answers, found, google }
  //   { ok: true, readable: false, site, reason, google }   also used when the network or server fails
  //   { ok: false, error, busy }                              busy = HTTP 429, too many checks
  // google is always { status: "off" | "nomatch" | "error" } or { status: "ok", name, answers, found }.
  // A server too old to send it counts as "off". grader.js checks each answer against the rubric.
  CC.hostOf = function (url) {
    var h = String(url || "").trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[\/?#]/)[0].replace(/:\d+$/, "").replace(/^www\./i, "");
    return h.toLowerCase();
  };
  CC.looksLikeSite = function (url) {
    var h = CC.hostOf(url);
    return h.length <= 253 && /^[a-z0-9¡-￿]([a-z0-9¡-￿-]*[a-z0-9¡-￿])?(\.[a-z0-9¡-￿]([a-z0-9¡-￿-]*[a-z0-9¡-￿])?)+$/i.test(h) && !/\s/.test(String(url).trim());
  };
  CC.check = function (url, honeypot, more) {
    more = more || {};
    var fd = new FormData();
    fd.append("url", String(url || "").trim());
    fd.append("name", String(more.name || "").trim());          // for the Google lookup (when it's on)
    fd.append("town", String(more.town || "").trim());
    fd.append("website", honeypot || "");                    // honeypot, same as the forms
    fd.append("elapsed", String(Math.round((Date.now() - loadedAt) / 1000)));
    var down = { ok: true, readable: false, site: CC.hostOf(url), reason: "We couldn't check your site just now.", google: { status: "off" } };
    function str(v, max) { return v == null ? "" : String(v).slice(0, max || 200); }
    function google(g) {
      if (!g || typeof g !== "object") return { status: "off" };
      if (g.status === "nomatch" || g.status === "error") return { status: g.status };
      if (g.status !== "ok" || !g.answers || typeof g.answers !== "object") return { status: g.status === "ok" ? "error" : "off" };
      var found = {};
      if (g.found && typeof g.found === "object") Object.keys(g.found).forEach(function (k) { if (g.found[k]) found[k] = str(g.found[k], 140); });
      return { status: "ok", name: str(g.name, 120), answers: g.answers, found: found };
    }
    return fetch("check.php", { method: "POST", body: fd, headers: { Accept: "application/json" } })
      .then(function (r) {
        return r.json().then(function (j) { return { status: r.status, j: j }; }, function () { return { status: r.status, j: null }; });
      }, function () { return { status: 0, j: null }; })
      .then(function (x) {
        var j = x.j && typeof x.j === "object" ? x.j : null;
        if (x.status === 429) return { ok: false, busy: true, error: str(j && j.error, 300) || "That's a lot of checks in a short time. Try again in a few minutes." };
        if (!j) return down;
        if (j.ok === false) return { ok: false, busy: false, error: str(j.error, 300) || down.reason };
        if (j.ok !== true) return down;
        var site = str(j.site, 120) || down.site;
        if (j.readable === false) return { ok: true, readable: false, site: site, reason: str(j.reason, 300) || down.reason, google: google(j.google) };
        if (j.readable !== true || !j.answers || typeof j.answers !== "object") return down;
        var found = {};
        if (j.found && typeof j.found === "object") Object.keys(j.found).forEach(function (k) { if (j.found[k]) found[k] = str(j.found[k], 140); });
        return { ok: true, readable: true, site: site, checked: str(j.checked, 40),
          pages: Array.isArray(j.pages) ? j.pages.slice(0, 20).map(function (p) { return str(p, 300); }) : [],
          answers: j.answers, found: found, google: google(j.google) };
      });
  };
  CC.validPhone = function (p) { var d = String(p || "").replace(/\D/g, ""); return d.length >= 10 && d.length <= 15; };
  CC.validEmail = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); };
})();
