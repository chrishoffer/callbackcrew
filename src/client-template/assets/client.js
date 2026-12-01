/* Handyman client template: menu button and "open now" hours (Cincinnati time). No libraries.
   Without JavaScript the hours table still shows every day. */
(function () {
  "use strict";
  var btn = document.querySelector(".nav-btn"), nav = document.getElementById("siteNav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); }
    });
  }

  var hours;
  try { hours = JSON.parse(document.getElementById("hoursData").textContent); } catch (e) { return; }
  var KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  function nowInCincinnati() {
    // day and minutes past midnight in Eastern time, whatever the visitor's clock says
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
      var get = function (t) { return (parts.filter(function (p) { return p.type === t; })[0] || {}).value; };
      return { day: get("weekday").slice(0, 3).toLowerCase(), min: (+get("hour")) * 60 + (+get("minute")) };
    } catch (e) { var d = new Date(); return { day: KEYS[d.getDay()], min: d.getHours() * 60 + d.getMinutes() }; }
  }
  function mins(t) { var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function fmt(t) { var p = t.split(":"), h = +p[0], m = +p[1]; return (h % 12 || 12) + (m ? ":" + p[1] : "") + (h < 12 ? " am" : " pm"); }

  var now = nowInCincinnati(), today = hours[now.day];
  var isOpen = !!today && now.min >= mins(today[0]) && now.min < mins(today[1]);
  var label;
  if (isOpen) label = "Open now until " + fmt(today[1]);
  else {
    var i = KEYS.indexOf(now.day), next = null;
    if (today && now.min < mins(today[0])) next = "today at " + fmt(today[0]);
    for (var k = 1; !next && k <= 7; k++) {
      var key = KEYS[(i + k) % 7], h = hours[key];
      if (h) next = (k === 1 ? "tomorrow" : key.charAt(0).toUpperCase() + key.slice(1)) + " at " + fmt(h[0]);
    }
    label = "Closed now" + (next ? ", opens " + next : "");
  }
  document.querySelectorAll("[data-open-now]").forEach(function (el) {
    el.textContent = label; el.hidden = false; el.classList.toggle("is-open", isOpen);
  });
  document.querySelectorAll('[data-hours] tr[data-day="' + now.day + '"]').forEach(function (tr) {
    tr.classList.add("today");
    var th = tr.querySelector("th"); if (th) th.insertAdjacentHTML("beforeend", ' <span class="visually-hidden">(today)</span>');
  });
  document.querySelectorAll("[data-today]").forEach(function (el) {
    el.textContent = (isOpen ? "Open today until " + fmt(today[1]) : label) + ". Text anytime.";
  });
})();
