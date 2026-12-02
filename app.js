// Intake + poll + share flow.
(function () {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const referredBy = (params.get("ref") || "").slice(0, 16);
  const source = (params.get("src") || (referredBy ? "referral" : "direct")).slice(0, 40);

  document.title = CFG.title;
  $("title").textContent = CFG.title;
  $("intro").textContent = CFG.intro;
  $("sms_text").textContent = CFG.smsConsentText;
  CFG.parishes.forEach((p) => $("parish").append(el("option", { value: p, text: p })));

  // ---- render questions
  const qBox = $("questions");
  for (const q of CFG.questions) {
    if (q.type === "text") {
      qBox.append(
        el("label", { class: "f", for: q.id, text: q.label }),
        el("textarea", { id: q.id, name: q.id, maxlength: q.maxLength || 500 })
      );
      continue;
    }
    const fs = el("fieldset", { id: "fs_" + q.id });
    const lg = el("legend", {}, q.label);
    if (q.required) lg.append(" ", el("span", { class: "req", text: "*" }));
    fs.append(lg);
    for (const o of q.options) {
      const input = el("input", { type: q.type === "multi" ? "checkbox" : "radio", name: q.id, value: o });
      if (q.type === "multi" && q.max) {
        input.addEventListener("change", () => {
          const checked = fs.querySelectorAll("input:checked");
          fs.querySelectorAll("input").forEach((i) => (i.disabled = !i.checked && checked.length >= q.max));
        });
      }
      fs.append(el("label", { class: "opt" }, input, el("span", { text: o })));
    }
    qBox.append(fs);
  }

  function showMsg(box, text, kind = "err") {
    $(box).replaceChildren(text ? el("div", { class: "msg " + kind, text }) : "");
  }

  const ERRORS = {
    already_responded: "It looks like you've already responded with that email or phone. Thank you!",
    poll_closed: "This poll is now closed. Thank you for your interest.",
    contact_required: "Please enter an email or a phone number.",
    phone_invalid: "Please enter a 10-digit US phone number.",
    name_required: "Please enter your name.",
  };

  // ---- submit
  $("poll").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("full_name").value.trim();
    const email = $("email").value.trim();
    const phone = $("phone").value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (name.length < 2) return showMsg("formmsg", ERRORS.name_required);
    if (!email && !phone) return showMsg("formmsg", ERRORS.contact_required);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return showMsg("formmsg", "Please check your email address.");
    if (phone && phone.length !== 10) return showMsg("formmsg", ERRORS.phone_invalid);

    const answers = {};
    for (const q of CFG.questions) {
      if (q.type === "text") {
        const v = $(q.id).value.trim();
        if (v) answers[q.id] = v;
      } else if (q.type === "multi") {
        const v = [...document.querySelectorAll(`input[name="${q.id}"]:checked`)].map((i) => i.value);
        if (v.length) answers[q.id] = v;
      } else {
        const c = document.querySelector(`input[name="${q.id}"]:checked`);
        if (c) answers[q.id] = c.value;
      }
      if (q.required && !answers[q.id]) {
        $("fs_" + q.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
        return showMsg("formmsg", "Please answer: " + q.label);
      }
    }
    const smsOn = $("sms_consent").checked;
    if (smsOn && !phone) return showMsg("formmsg", "Add a phone number to receive texts, or uncheck that box.");

    $("submit").disabled = true;
    showMsg("formmsg", "");
    try {
      const r = await rpc("submit_response", {
        payload: {
          poll_id: CFG.pollId, full_name: name, email: email || null, phone: phone || null,
          zip: $("zip").value.trim() || null, parish: $("parish").value || null,
          share_name_with_officials: $("share_name").checked,
          future_polls_email: $("future_email").checked,
          sms_consent: smsOn, sms_consent_text: smsOn ? CFG.smsConsentText : null,
          referred_by: referredBy || null, source, website: $("website").value, answers,
        },
      });
      if (!r.ok) {
        showMsg("formmsg", ERRORS[r.error] || "Something went wrong. Please try again.");
        $("submit").disabled = false;
        return;
      }
      showThanks(r.ref_code);
    } catch (err) {
      showMsg("formmsg", "Couldn't reach the server. Check your connection and try again.");
      $("submit").disabled = false;
    }
  });

  // ---- thank-you + sharing
  let myRef = "";
  function showThanks(ref) {
    myRef = ref;
    $("poll").classList.add("hidden");
    $("thanks").classList.remove("hidden");
    window.scrollTo(0, 0);
    const link = `${siteBase()}?ref=${encodeURIComponent(ref)}`;
    const msg = `I just added my view to a public poll on Louisiana's data center power decisions. Results go to the Public Service Commission. Add yours (2 min): ${link}`;
    $("mylink").value = link;
    $("b_sms").href = `sms:?&body=${encodeURIComponent(msg)}`;
    $("b_mail").href = `mailto:?subject=${encodeURIComponent("Add your voice: Louisiana data center decision")}&body=${encodeURIComponent(msg)}`;
    $("b_share").classList.toggle("hidden", !navigator.share);
    $("b_share").onclick = () => navigator.share({ title: CFG.title, text: msg, url: link }).catch(() => {});
    $("b_copy").onclick = async () => {
      try { await navigator.clipboard.writeText(link); $("b_copy").textContent = "Copied!"; }
      catch { $("mylink").select(); }
    };
    if (CFG.discussionUrl && /^https:\/\//.test(CFG.discussionUrl)) {
      $("b_discuss").href = CFG.discussionUrl;
      $("b_discuss").classList.remove("hidden");
    }
  }

  $("suggest").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("s_name").value.trim();
    const email = $("s_email").value.trim();
    const phone = $("s_phone").value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (name.length < 2 || (!email && !phone)) return showMsg("suggestmsg", "Add their name and an email or phone.");
    try {
      const r = await rpc("submit_suggestion", {
        payload: { poll_id: CFG.pollId, suggested_by: myRef, name, email: email || null, phone: phone || null, note: $("s_note").value.trim() || null },
      });
      if (!r.ok) return showMsg("suggestmsg", r.error === "limit_reached" ? "Thanks — you've reached the suggestion limit." : "Please check the details and try again.");
      showMsg("suggestmsg", `Thanks — ${name} has been suggested.`, "ok");
      ["s_name", "s_email", "s_phone", "s_note"].forEach((id) => ($(id).value = ""));
    } catch {
      showMsg("suggestmsg", "Couldn't reach the server. Try again.");
    }
  });

  footer();
})();
