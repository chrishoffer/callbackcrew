/* Client intake form -> send.php (form=intake). Needs site.js (window.CC).
   Checks required fields, lists every problem at the top with links to the field,
   and refuses anything that looks like a password. */
(function () {
  "use strict";
  var CC = window.CC, f = document.getElementById("intakeForm");
  if (!CC || !f) return;
  var E = f.elements, DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  var PASSWORD = /\b(pass(word|code|wd)?|pwd|pw)\s*(is|=|:)\s*\S/i;

  // hours rows: grey out times when "Closed" is ticked
  DAYS.forEach(function (d) {
    var c = E["closed_" + d];
    function sync() { [E["open_" + d], E["close_" + d]].forEach(function (i) { i.disabled = c.checked; }); }
    c.addEventListener("change", sync); sync();
  });
  // "Select all" per area
  document.querySelectorAll("[data-all]").forEach(function (b) {
    b.addEventListener("click", function () {
      var boxes = f.querySelectorAll('input[name=town][data-region="' + b.getAttribute("data-all") + '"]');
      var all = Array.prototype.every.call(boxes, function (x) { return x.checked; });
      boxes.forEach(function (x) { x.checked = !all; });
      b.textContent = all ? "Select all" : "Clear";
    });
  });

  function checked(name) { return Array.prototype.filter.call(f.querySelectorAll("input[name=" + name + "]"), function (x) { return x.checked; }); }
  function hoursString() {
    return DAYS.map(function (d) {
      if (E["closed_" + d].checked) return d + "=closed";
      return d + "=" + E["open_" + d].value + "-" + E["close_" + d].value;
    }).join("; ");
  }
  function townsString() {
    var groups = {};
    checked("town").forEach(function (x) { var r = x.getAttribute("data-region"); (groups[r] = groups[r] || []).push(x.value); });
    return Object.keys(groups).map(function (r) { return r + ": " + groups[r].join(", "); }).join(" | ");
  }

  var errBox = document.getElementById("errBox"), errList = document.getElementById("errList"), noteEl = document.getElementById("iNote");
  function showErrors(errs) {
    errList.textContent = "";
    f.querySelectorAll("[aria-invalid]").forEach(function (x) { x.removeAttribute("aria-invalid"); });
    errs.forEach(function (e) {
      var li = document.createElement("li"), a = document.createElement("a");
      a.href = "#" + e.id; a.textContent = e.msg;
      a.addEventListener("click", function (ev) { ev.preventDefault(); var t = document.getElementById(e.id); if (t) { t.focus(); t.scrollIntoView({ block: "center" }); } });
      li.appendChild(a); errList.appendChild(li);
      var t = document.getElementById(e.id); if (t && t.matches("input, select, textarea")) t.setAttribute("aria-invalid", "true");
    });
    errBox.hidden = !errs.length;
    if (errs.length) { errBox.focus(); errBox.scrollIntoView({ block: "start" }); }
  }

  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var errs = [], v = function (n) { return (E[n].value || "").trim(); };
    if (!v("shop")) errs.push({ id: "iShop", msg: "Add your business name." });
    if (!v("owner")) errs.push({ id: "iOwner", msg: "Add your name." });
    if (!CC.validPhone(v("phone"))) errs.push({ id: "iPhone", msg: "Add your cell phone with the area code." });
    if (!CC.validEmail(v("email"))) errs.push({ id: "iEmail", msg: "Add a full email address." });
    if (!CC.validPhone(v("biz_phone"))) errs.push({ id: "iBizPhone", msg: "Add the number customers call, with the area code." });
    if (!v("carrier")) errs.push({ id: "iCarrier", msg: "Pick the phone company for that number (or \"Not sure\")." });
    if (v("gbp_email") && !CC.validEmail(v("gbp_email"))) errs.push({ id: "iGbpEmail", msg: "The Google account email doesn't look complete." });
    var svcs = checked("svc").map(function (x) { return x.value; });
    if (!svcs.length && !v("services_other")) errs.push({ id: "iSvcOther", msg: "Pick at least one service, or type what you do." });
    var towns = townsString();
    if (!towns && !v("towns_other")) errs.push({ id: "iTownOther", msg: "Pick at least one town or area, or type yours." });
    var open = 0;
    DAYS.forEach(function (d) {
      if (E["closed_" + d].checked) return;
      open++;
      var o = E["open_" + d].value, c = E["close_" + d].value;
      if (!o || !c || c <= o) errs.push({ id: "h-" + d, msg: "Check the hours for " + document.getElementById("h-" + d).textContent + ": closing has to be after opening." });
    });
    if (!open) errs.push({ id: "h-mon", msg: "Add at least one day you're open." });
    var texty = ["notes", "licensed", "min_charge", "services_other", "towns_other", "brand_colors", "carrier_other", "domain_where", "job_tool_other"];
    if (texty.some(function (n) { return PASSWORD.test(v(n)); })) errs.push({ id: "iNotes", msg: "Please take out the password. We'll set up access with you directly." });
    if (!E.consent.checked) errs.push({ id: "iConsent", msg: "Tick the box at the bottom to confirm the details." });
    showErrors(errs);
    if (errs.length) return;

    var data = { website: E.hp_website.value, hours: hoursString(),
      services: svcs.join(", "), towns: towns, consent: "1",
      photos_plan: (f.querySelector("input[name=photos_plan]:checked") || {}).value || "later" };
    ["shop", "legal_name", "business_type", "owner", "phone", "email", "biz_phone", "biz_phone_type", "carrier", "carrier_other",
     "callback_minutes", "emergencies", "text_signoff", "services_other", "min_charge", "insured", "licensed", "towns_other",
     "site_url", "domain_status", "domain_where", "gbp_status", "gbp_email", "review_link", "job_tool", "job_tool_other",
     "photos_link", "brand_colors", "notes"].forEach(function (n) { data[n] = v(n); });
    var btn = document.getElementById("iSend");
    btn.disabled = true; noteEl.className = "formnote"; noteEl.textContent = "Sending...";
    CC.post("intake", data).then(function (res) {
      btn.disabled = false;
      if (!res.ok) { noteEl.className = "formnote err"; noteEl.textContent = res.error; return; }
      noteEl.textContent = ""; f.hidden = true; errBox.hidden = true;
      var d = document.getElementById("iDone"); d.hidden = false; d.focus(); d.scrollIntoView({ block: "start" });
    });
  });
})();
