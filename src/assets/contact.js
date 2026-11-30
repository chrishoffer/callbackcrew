/* Contact form -> send.php (form=contact). Needs site.js (window.CC). */
(function () {
  "use strict";
  var CC = window.CC, f = document.getElementById("contactForm");
  if (!CC || !f) return;
  var E = f.elements, noteEl = document.getElementById("cNote");
  function note(msg, err) { noteEl.textContent = msg; noteEl.className = "formnote" + (err ? " err" : ""); }
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = E.name.value.trim(), phone = E.phone.value.trim(), email = E.email.value.trim();
    var pref = (f.querySelector("input[name=prefer]:checked") || {}).value || "call", textOk = E.textOk.checked;
    if (!name) { note("Add your name so I know who to ask for.", true); E.name.focus(); return; }
    if (!phone && !email) { note("Add a cell phone or an email so I can reach you.", true); E.phone.focus(); return; }
    if (phone && !CC.validPhone(phone)) { note("That phone number looks off. Include the area code.", true); E.phone.focus(); return; }
    if (email && !CC.validEmail(email)) { note("That email doesn't look complete.", true); E.email.focus(); return; }
    if ((pref === "text" || pref === "call") && !phone) { note("Add a cell phone, or pick email.", true); E.phone.focus(); return; }
    if (pref === "email" && !email) { note("Add an email, or pick a call or text.", true); E.email.focus(); return; }
    if (pref === "text" && !textOk) { note("Tick the box to say texts are OK, or pick a call or email.", true); E.textOk.focus(); return; }
    document.getElementById("cSend").disabled = true; note("Sending...");
    CC.post("contact", { website: E.website.value, name: name, shop: E.shop.value.trim(), phone: phone, email: email,
      message: E.message.value.trim(), prefer: pref, textOk: textOk ? "1" : "0" }).then(function (res) {
      document.getElementById("cSend").disabled = false;
      if (!res.ok) { note(res.error, true); return; }
      note(""); f.hidden = true; var d = document.getElementById("cDone"); d.hidden = false; d.focus();
    });
  });
})();
