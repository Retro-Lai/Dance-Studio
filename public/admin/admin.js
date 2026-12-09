/* Events admin: sign in, then add / edit / delete calendar events. */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const TYPE_NAMES = {show:"Show or performance", studio:"Studio event", reg:"Registration or deadline", closed:"Studio closed"};

const loginView = $("#loginView"), appView = $("#appView");
const form = $("#eventForm"), formMsg = $("#formMsg"), list = $("#eventList");
const multiDay = $("#multiDay"), endWrap = $("#endWrap");
let events = [], editingId = null, showing = "upcoming", currentUser = "";

/* ---------- talking to the server ---------- */
async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? {"Content-Type": "application/json"} : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/login")) { showLogin("You've been signed out. Please sign in again."); throw new Error("signed out"); }
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

/* ---------- sign in / out ---------- */
function showLogin(message = "") {
  appView.hidden = true; loginView.hidden = false; $("#logout").hidden = $("#changePw").hidden = true;
  if ($("#pwDialog").open) $("#pwDialog").close();
  $("#whoami").textContent = "";
  $("#loginMsg").textContent = message;
  const f = $("#loginForm");
  f.hidden = false; $("#codeForm").hidden = true;
  (f.username.value ? f.password : f.username).focus();
}

async function showApp(username) {
  loginView.hidden = true; appView.hidden = false; $("#logout").hidden = $("#changePw").hidden = false;
  currentUser = username || "";
  $("#whoami").textContent = username ? `Signed in as ${username}` : "";
  await loadEvents();
}

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const pw = e.target.password;
  $("#loginMsg").textContent = "";
  try {
    const r = await api("POST", "/api/login", {username: e.target.username.value.trim(), password: pw.value});
    pw.value = "";
    showCodeStep(r);
  } catch (err) {
    $("#loginMsg").textContent = err.message;
    pw.select();
  }
});

/* step two: code from the authenticator app */
const codeForm = $("#codeForm");
function showCodeStep(r) {
  $("#loginForm").hidden = true; codeForm.hidden = false;
  const setup = r.step === "setup";
  $("#setupPart").hidden = !setup; $("#codePart").hidden = setup;
  if (setup) { $("#qr").src = r.qr; $("#secret").textContent = r.secret; }
  codeForm.reset(); $("#codeMsg").textContent = "";
  codeForm.code.focus();
}
$("#codeBack").addEventListener("click", () => showLogin());
codeForm.addEventListener("submit", async e => {
  e.preventDefault();
  $("#codeMsg").textContent = "";
  const btn = codeForm.querySelector("[type=submit]"); btn.disabled = true;
  try {
    const r = await api("POST", "/api/login/verify", {code: codeForm.code.value.replace(/\s/g, "")});
    await showApp(r.username);
  } catch (err) {
    if (/sign in again/i.test(err.message)) return showLogin(err.message);
    $("#codeMsg").textContent = err.message;
    codeForm.code.select();
  } finally { btn.disabled = false; }
});

$("#logout").addEventListener("click", async () => {
  await api("POST", "/api/logout").catch(() => {});
  resetForm();
  showLogin();
});

/* ---------- change password ---------- */
const pwDialog = $("#pwDialog"), pwForm = $("#pwForm"), pwMsg = $("#pwMsg");
$("#changePw").addEventListener("click", () => {
  pwForm.reset();
  pwForm.username.value = currentUser;      // helps password managers save the new password
  pwMsg.textContent = ""; pwMsg.classList.remove("err");
  pwForm.querySelector("[type=submit]").hidden = false;
  $("#pwCancel").textContent = "Cancel";
  pwDialog.showModal();
});
$("#pwCancel").addEventListener("click", () => pwDialog.close());

pwForm.addEventListener("submit", async e => {
  e.preventDefault();
  const f = pwForm, err = t => { pwMsg.textContent = t; pwMsg.classList.add("err"); };
  pwMsg.textContent = ""; pwMsg.classList.remove("err");
  if (!f.current.value) return err("Please enter your current password.");
  if (f.password.value.length < 10) return err("The new password must be at least 10 characters.");
  if (f.password.value !== f.confirm.value) return err("The two new passwords don't match.");
  const btn = f.querySelector("[type=submit]"); btn.disabled = true;
  try {
    await api("POST", "/api/password", {current: f.current.value, password: f.password.value});
    f.current.value = f.password.value = f.confirm.value = "";
    pwMsg.textContent = "Done. Your password has been changed.";
    btn.hidden = true;
    $("#pwCancel").textContent = "Close";
  } catch (e2) { if (e2.message !== "signed out") err(e2.message); }
  finally { btn.disabled = false; }
});

/* ---------- list ---------- */
const parse = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); };
const fmt = (d, o) => d.toLocaleDateString("en-US", o);
const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })();

async function loadEvents() {
  list.innerHTML = `<li class="empty">Loading…</li>`;
  try { events = await api("GET", "/api/events"); renderList(); }
  catch (err) { if (err.message !== "signed out") list.innerHTML = `<li class="empty">${esc(err.message)}</li>`; }
}

function renderList() {
  const upcoming = showing === "upcoming";
  let shown = events.filter(e => ((e.end || e.date) >= todayKey) === upcoming);
  if (!upcoming) shown.reverse();
  if (!shown.length) {
    list.innerHTML = `<li class="empty">${upcoming ? "No upcoming events yet. Add one using the form." : "No past events."}</li>`;
    return;
  }
  let lastMonth = "", html = "";
  for (const e of shown) {
    const s = parse(e.date), month = fmt(s, {month:"long", year:"numeric"});
    if (month !== lastMonth) { html += `<li class="month">${month}</li>`; lastMonth = month; }
    const when = e.end ? `${fmt(s,{month:"short",day:"numeric"})} – ${fmt(parse(e.end),{month:"short",day:"numeric"})}` : fmt(s,{weekday:"long"});
    html += `<li>
      <div class="badge t-${e.type}"><small>${fmt(s,{month:"short"})}</small><b>${s.getDate()}</b></div>
      <div class="ev"><strong>${esc(e.title)}</strong>
        <p>${esc([when, e.time, TYPE_NAMES[e.type]].filter(Boolean).join(" · "))}</p>
        ${e.note ? `<p>${esc(e.note)}</p>` : ""}</div>
      <div class="row-actions">
        <button type="button" data-edit="${e.id}" aria-label="Edit ${esc(e.title)}">Edit</button>
        <button type="button" class="del" data-del="${e.id}" aria-label="Delete ${esc(e.title)}">Delete</button>
      </div></li>`;
  }
  list.innerHTML = html;
}

document.querySelector(".tabs").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  showing = b.dataset.show;
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-pressed", x === b));
  renderList();
});

list.addEventListener("click", async e => {
  const edit = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
  if (edit) startEdit(events.find(x => x.id === edit.dataset.edit));
  if (del) {
    const ev = events.find(x => x.id === del.dataset.del);
    if (!ev || !confirm(`Delete "${ev.title}"?\n\nIt will be removed from the website straight away.`)) return;
    try {
      await api("DELETE", `/api/events/${ev.id}`);
      if (editingId === ev.id) resetForm();
      await loadEvents();
      flash(`"${ev.title}" was deleted.`);
    } catch (err) { if (err.message !== "signed out") flash(err.message, true); }
  }
});

/* ---------- add / edit form ---------- */
multiDay.addEventListener("change", () => {
  endWrap.hidden = !multiDay.checked;
  if (multiDay.checked && !form.end.value) form.end.value = form.date.value;
});
form.date.addEventListener("change", () => { form.end.min = form.date.value; });

function flash(text, isError = false) {
  formMsg.textContent = text;
  formMsg.classList.toggle("err", isError);
}

function startEdit(ev) {
  if (!ev) return;
  editingId = ev.id;
  form.title.value = ev.title;
  form.date.value = ev.date;
  form.time.value = ev.time || "";
  form.note.value = ev.note || "";
  multiDay.checked = !!ev.end; endWrap.hidden = !ev.end;
  form.end.value = ev.end || "";
  form.type.value = ev.type;
  $("#formTitle").textContent = "Edit event";
  $("#saveBtn").textContent = "Save changes";
  $("#cancelEdit").hidden = false;
  form.closest(".card").classList.add("editing");
  flash("");
  form.closest(".card").scrollIntoView({behavior: "smooth", block: "start"});
  form.title.focus({preventScroll: true});
}

function resetForm() {
  editingId = null;
  form.reset();
  multiDay.checked = false; endWrap.hidden = true;
  form.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid"));
  $("#formTitle").textContent = "Add an event";
  $("#saveBtn").textContent = "Add to calendar";
  $("#cancelEdit").hidden = true;
  form.closest(".card").classList.remove("editing");
}
$("#cancelEdit").addEventListener("click", () => { resetForm(); flash(""); });

form.addEventListener("submit", async e => {
  e.preventDefault();
  form.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid"));
  const data = {
    title: form.title.value.trim(),
    date: form.date.value,
    end: multiDay.checked ? form.end.value : "",
    time: form.time.value.trim(),
    type: form.type.value,
    note: form.note.value.trim(),
  };
  const bad = (field, text) => { form[field].setAttribute("aria-invalid", "true"); form[field].focus(); flash(text, true); };
  if (!data.title) return bad("title", "Please give the event a name.");
  if (!data.date) return bad("date", "Please pick a date.");
  if (data.end && data.end < data.date) return bad("end", "The last day can't be before the first day.");

  const btn = $("#saveBtn"); btn.disabled = true;
  try {
    const wasEditing = !!editingId;
    if (wasEditing) await api("PUT", `/api/events/${editingId}`, data);
    else await api("POST", "/api/events", data);
    resetForm();
    showing = (data.end || data.date) >= todayKey ? "upcoming" : "past";
    document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-pressed", x.dataset.show === showing));
    await loadEvents();
    flash(wasEditing ? `Saved. "${data.title}" is updated on the website.` : `Added. "${data.title}" is now on the website calendar.`);
  } catch (err) {
    if (err.message !== "signed out") flash(err.message, true);
  } finally { btn.disabled = false; }
});

/* ---------- start ---------- */
api("GET", "/api/session")
  .then(s => s.signedIn ? showApp(s.username) : showLogin())
  .catch(() => showLogin("Can't reach the server. Is it running?"));
