/* Callback Crew: shared page behavior. Vanilla JS, no libraries.
   - menu button on phones
   - animated counters        <span data-count="27" data-suffix="%">27%</span>
   - missed-call timeline     <ol class="timeline" data-timeline>
   - before/after toggle      <div data-ba> with buttons [data-show] and panels [data-panel]
   - CC.post(form, fields)    sends a form to send.php and returns {ok, error}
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
  CC.validPhone = function (p) { var d = String(p || "").replace(/\D/g, ""); return d.length >= 10 && d.length <= 15; };
  CC.validEmail = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); };
})();
