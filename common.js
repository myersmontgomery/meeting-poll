// Shared helpers for the public pages.
const CFG = window.POLL_CONFIG;

async function rpc(fn, args, accessToken) {
  const res = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: CFG.supabaseAnonKey,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

// Build an element safely: text content only, never innerHTML from data.
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(String(k)));
  return n;
}

function siteBase() {
  return location.origin + location.pathname.replace(/[^/]*$/, "");
}

function footer() {
  const contact = (CFG.organizerContact || "").trim();
  const hasContact = contact && !/^REPLACE/i.test(contact);
  const f = el("p", { class: "by" },
    `Conducted by ${CFG.organizer}. ${hasContact ? `Contact: ${contact}. ` : ""}`,
    "Your name, email and phone are never published. Results are shared only as totals.");
  document.querySelector("main").append(f);
}
