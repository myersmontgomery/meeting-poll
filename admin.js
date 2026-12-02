// Organizer dashboard. Data access is enforced by database rules, not this page.
(async function () {
  const $ = (id) => document.getElementById(id);
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
  let poll, participants = [], answers = [], suggestions = [];

  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((_e, s) => { if (s && !poll) load(); });
  if (!session) $("login").classList.remove("hidden"); else load();

  $("sendLink").onclick = async () => {
    const email = $("adminEmail").value.trim();
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split("#")[0] } });
    $("loginMsg").replaceChildren(el("div", { class: "msg " + (error ? "err" : "ok"),
      text: error ? error.message : "Check your email for the sign-in link." }));
  };
  $("signOut").onclick = async () => { await sb.auth.signOut(); location.reload(); };
  $("refresh").onclick = () => load();

  async function fetchAll(table) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select("*").eq("poll_id", CFG.pollId).range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }

  async function load() {
    $("login").classList.add("hidden");
    try {
      const { data: polls, error } = await sb.from("polls").select("*").eq("id", CFG.pollId);
      if (error) throw error;
      if (!polls.length) throw new Error("Signed in, but this account is not in the admins table (or the poll id is wrong).");
      poll = polls[0];
      [participants, answers, suggestions] = await Promise.all([fetchAll("participants"), fetchAll("answers"), fetchAll("suggestions")]);
    } catch (e) {
      $("login").classList.remove("hidden");
      $("loginMsg").replaceChildren(el("div", { class: "msg err", text: e.message }));
      return;
    }
    const { data: { user } } = await sb.auth.getUser();
    $("who").textContent = "Signed in as " + (user?.email || "");
    $("panel").classList.remove("hidden");
    render();
  }

  function render() {
    $("total").textContent = participants.length + " responses";
    const c = (f) => participants.filter(f).length;
    $("stats").textContent =
      `${c((p) => p.referred_by)} via referral · ${c((p) => p.share_name_with_officials)} named in report · ` +
      `${c((p) => p.future_polls_email)} email opt-in · ${c((p) => p.sms_consent)} text opt-in · ${suggestions.length} suggested contacts`;
    $("toggleOpen").textContent = poll.status === "open" ? "Close poll" : "Reopen poll";
    $("togglePublic").textContent = poll.results_public ? "Hide public results" : "Publish results";

    const byRef = {};
    participants.forEach((p) => { if (p.referred_by) byRef[p.referred_by] = (byRef[p.referred_by] || 0) + 1; });
    const nameOf = Object.fromEntries(participants.map((p) => [p.ref_code, p.full_name]));
    const top = Object.entries(byRef).sort((a, b) => b[1] - a[1]).slice(0, 15);
    $("referrers").replaceChildren(el("tr", {}, el("th", { text: "Participant" }), el("th", { text: "People brought in" })),
      ...top.map(([r, n]) => el("tr", {}, el("td", { text: nameOf[r] || r }), el("td", { text: String(n) }))));
  }

  async function setPoll(status, pub) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await rpc("admin_set_poll", { p_poll: CFG.pollId, p_status: status, p_results_public: pub }, session.access_token);
    if (r.ok) { poll.status = status; poll.results_public = pub; render(); } else alert("Not allowed: " + r.error);
  }
  $("toggleOpen").onclick = () => setPoll(poll.status === "open" ? "closed" : "open", poll.results_public);
  $("togglePublic").onclick = () => setPoll(poll.status, !poll.results_public);

  // ---- CSV
  const cell = (v) => {
    let s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;           // block spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  function download(name, header, rows) {
    const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const a = el("a", { href: URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  function answersFor(id) {
    const m = {};
    answers.filter((a) => a.participant_id === id).forEach((a) => (m[a.question_id] = m[a.question_id] ? [].concat(m[a.question_id], a.value) : a.value));
    return m;
  }
  const qs = CFG.questions;
  $("csvAll").onclick = () => download(`${CFG.pollId}-responses.csv`,
    ["submitted", "name", "email", "phone", "zip", "parish", "name_in_report", "email_opt_in", "sms_opt_in", "ref_code", "referred_by", "source", ...qs.map((q) => q.id)],
    participants.map((p) => { const a = answersFor(p.id); return [p.created_at, p.full_name, p.email, p.phone, p.zip, p.parish, p.share_name_with_officials, p.future_polls_email, p.sms_consent, p.ref_code, p.referred_by, p.source, ...qs.map((q) => a[q.id])]; }));
  $("csvFuture").onclick = () => download(`${CFG.pollId}-future-polls.csv`,
    ["name", "email", "email_opt_in", "phone", "sms_opt_in", "sms_consent_text", "consent_date", "parish"],
    participants.filter((p) => p.future_polls_email || p.sms_consent).map((p) => [p.full_name, p.future_polls_email ? p.email : "", p.future_polls_email, p.sms_consent ? p.phone : "", p.sms_consent, p.sms_consent_text, p.created_at, p.parish]));
  $("csvSuggest").onclick = () => {
    const nameOf = Object.fromEntries(participants.map((p) => [p.ref_code, p.full_name]));
    download(`${CFG.pollId}-suggested-contacts.csv`, ["name", "email", "phone", "note", "suggested_by", "date"],
      suggestions.map((s) => [s.name, s.email, s.phone, s.note, nameOf[s.suggested_by] || s.suggested_by, s.created_at]));
  };

  // ---- Commissioner report (print to PDF)
  $("printReport").onclick = () => {
    const n = participants.length;
    const R = $("report");
    const kids = [
      el("h1", { text: CFG.title }),
      el("p", { text: `Summary of public input collected by ${CFG.organizer}. Prepared ${new Date().toLocaleDateString()}.` }),
      el("p", { text: `${n} people responded. Respondents chose to participate; this is not a scientific sample. Each email or phone number could respond once.` }),
      el("h2", { text: "Delivered to" }),
      el("ul", {}, CFG.recipients.map((r) => el("li", { text: `${r.name}, ${r.role}` }))),
    ];
    for (const q of qs.filter((q) => q.type !== "text")) {
      const counts = {};
      answers.filter((a) => a.question_id === q.id).forEach((a) => (counts[a.value] = (counts[a.value] || 0) + 1));
      const base = q.type === "multi" ? n : Object.values(counts).reduce((a, b) => a + b, 0);
      kids.push(el("h2", { text: q.label }), el("table", {},
        el("tr", {}, el("th", { text: "Response" }), el("th", { text: "Count" }), el("th", { text: "%" })),
        q.options.map((o) => el("tr", {}, el("td", { text: o }), el("td", { text: String(counts[o] || 0) }),
          el("td", { text: base ? Math.round((100 * (counts[o] || 0)) / base) + "%" : "–" })))));
    }
    const byParish = {};
    participants.forEach((p) => (byParish[p.parish || "Not given"] = (byParish[p.parish || "Not given"] || 0) + 1));
    kids.push(el("h2", { text: "Respondents by parish" }), el("table", {},
      Object.entries(byParish).sort((a, b) => b[1] - a[1]).map(([p, c]) => el("tr", {}, el("td", { text: p }), el("td", { text: String(c) })))));

    const textQ = qs.find((q) => q.type === "text");
    if (textQ) {
      const byId = Object.fromEntries(participants.map((p) => [p.id, p]));
      const comments = answers.filter((a) => a.question_id === textQ.id);
      kids.push(el("h2", { text: `Comments (${comments.length})` }),
        el("p", { class: "hint", text: "Named only where the respondent gave permission." }),
        comments.map((a) => { const p = byId[a.participant_id];
          const who = p?.share_name_with_officials ? `${p.full_name}${p.parish ? ", " + p.parish + " Parish" : ""}` : `Anonymous${p?.parish ? ", " + p.parish + " Parish" : ""}`;
          return el("blockquote", {}, el("p", { text: `“${a.value}”` }), el("p", { class: "hint", text: "— " + who })); }));
    }
    const named = participants.filter((p) => p.share_name_with_officials);
    kids.push(el("h2", { text: `Respondents who asked to be named (${named.length})` }), el("table", {},
      el("tr", {}, el("th", { text: "Name" }), el("th", { text: "Parish" })),
      named.map((p) => el("tr", {}, el("td", { text: p.full_name }), el("td", { text: p.parish || "" })))));
    R.replaceChildren(...kids);
    R.classList.remove("hidden");
    print();
  };
})();
