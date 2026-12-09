/* ===== EDIT THESE: paste your Studio Pro links here ===== */
const LINKS = {
  portal:   "#portal",   // e.g. your Studio Pro Parent Portal login URL
  register: "#portal"    // e.g. your Studio Pro online registration URL
};

const PROGRAMS = [
  {name:"Tiny Tots", age:"Ages 2–4", text:"Creative movement, music and first ballet steps. Grown-ups join for the first few classes.", ph:""},
  {name:"Ballet", age:"Ages 5–18", text:"Classical technique from pre-ballet through pointe, the foundation for every style.", ph:"alt"},
  {name:"Tap", age:"Ages 5–18", text:"Rhythm, musicality and a whole lot of noise. Beginner through advanced levels.", ph:"alt2"},
  {name:"Jazz & Hip Hop", age:"Ages 6–18", text:"High-energy classes with turns, leaps and current music kids love.", ph:"alt"},
  {name:"Competition Company", age:"By audition", text:"Our performance team trains year-round and competes regionally.", ph:"alt2"},
  {name:"Summer Intensive", age:"Ages 9–18", text:"Two weeks of focused technique each July with guest teachers.", ph:""},
  {name:"Storybook Ballet Camp", age:"Ages 3–6", text:"A half-day summer camp with crafts, dress-up and a mini show for families.", ph:"alt"}
];

const SCHEDULE = {
  Monday:[["4:00 pm","Tiny Tots","Ages 2–4","Studio A"],["4:45 pm","Ballet 1","Ages 5–7","Studio A"],["5:00 pm","Jazz 2","Ages 8–10","Studio B"],["6:00 pm","Ballet 3","Ages 11+","Studio A"]],
  Tuesday:[["4:15 pm","Tap 1","Ages 5–7","Studio B"],["5:00 pm","Hip Hop 1","Ages 6–9","Studio A"],["6:00 pm","Lyrical","Ages 10+","Studio A"],["7:00 pm","Company rehearsal","By audition","Studio B"]],
  Wednesday:[["4:00 pm","Tiny Tots","Ages 2–4","Studio A"],["5:00 pm","Ballet 2","Ages 8–10","Studio A"],["6:00 pm","Tap 2","Ages 8+","Studio B"]],
  Thursday:[["4:30 pm","Acro","Ages 6+","Studio B"],["5:30 pm","Jazz 3","Ages 11+","Studio A"],["6:30 pm","Pointe","By teacher placement","Studio A"]],
  Saturday:[["9:00 am","Tiny Tots","Ages 2–4","Studio A"],["9:45 am","Ballet 1","Ages 5–7","Studio A"],["10:30 am","Hip Hop 2","Ages 10+","Studio B"]]
};

const FAQS = [
  ["What should my dancer wear?","Fitted dancewear and the right shoes for each class: pink ballet slippers for ballet, black tap shoes for tap, and clean sneakers for hip hop. Hair pulled back for every class. See our dress code for details."],
  ["Can my child try a class first?","Yes. Every new dancer can take one free trial class. Use the form below to book."],
  ["Can parents watch class?","Parents can watch through our lobby window, and we hold a family viewing week each December and April."],
  ["When is the recital?","Our recital is held in early June. Every recreational class performs one dance. Tickets go on sale in the Parent Portal in May."],
  ["What if we miss a class?","Missed classes can be made up in any class at the same or lower level within 30 days."],
  ["How do I withdraw?","Give written notice by the 15th of the month through the Parent Portal or by email. Tuition stops the following month."]
];

const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* links */
document.querySelectorAll("[data-link]").forEach(a => { a.href = LINKS[a.dataset.link] || "#"; });

/* programs */
document.getElementById("progs").innerHTML = PROGRAMS.map(p => `
  <article class="prog">
    <div class="ph ${p.ph}"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#dancer"/></svg><span>Photo: ${esc(p.name)}</span></div>
    <div class="t"><span class="age">${esc(p.age)}</span><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p><a href="#contact">Learn more</a></div>
  </article>`).join("");
document.getElementById("fprogs").innerHTML = PROGRAMS.map(p => `<li><a href="#programs">${esc(p.name)}</a></li>`).join("");

/* schedule */
const daysEl = document.getElementById("days"), slotsEl = document.getElementById("slots");
const dayNames = Object.keys(SCHEDULE);
const showDay = d => {
  daysEl.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.d === d));
  slotsEl.innerHTML = SCHEDULE[d].map(([t,n,a,r]) => `
    <div class="slot"><span class="tm">${esc(t)}</span><div><b>${esc(n)}</b><small>${esc(a)}</small></div><span class="rm">${esc(r)}</span></div>`).join("");
};
daysEl.innerHTML = dayNames.map(d => `<button type="button" data-d="${d}" aria-pressed="false">${d}</button>`).join("");
daysEl.addEventListener("click", e => { const b = e.target.closest("button"); if (b) showDay(b.dataset.d); });
const today = new Date().toLocaleDateString("en-US",{weekday:"long"});
showDay(SCHEDULE[today] ? today : dayNames[0]);

/* faq */
document.getElementById("faqs").innerHTML = FAQS.map(([q,a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("");

/* mobile menu */
const btn = document.getElementById("menuBtn"), nav = document.getElementById("nav");
btn.addEventListener("click", () => { const o = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", o); });
nav.addEventListener("click", e => { if (e.target.closest("a")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", false); } });

/* contact form: sends for real once you add a Formspree URL in action="" */
const form = document.getElementById("contactForm"), msg = document.getElementById("formMsg");
form.addEventListener("submit", e => {
  if (form.getAttribute("action")) return;
  e.preventDefault();
  msg.textContent = "Thanks! This preview form isn't connected yet. Add your Formspree link to send messages to your inbox.";
});

document.getElementById("yr").textContent = new Date().getFullYear();

/* ===== EVENTS CALENDAR =====
   Events are managed by staff at /admin and loaded from the server. */
let EVENTS = [];
const TYPES = {show:"Shows & performances", studio:"Studio events", reg:"Registration & deadlines", closed:"Studio closed"};

const parseDate = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); };
const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const sameDay = (a,b) => key(a) === key(b);
const eventsOn = d => EVENTS.filter(e => { const s = parseDate(e.date), en = e.end ? parseDate(e.end) : s; return d >= s && d <= en; });
const fmt = (d, o) => d.toLocaleDateString("en-US", o);

const calGrid = document.getElementById("calGrid"), calTitle = document.getElementById("calTitle");
const agenda = document.getElementById("agenda"), agendaTitle = document.getElementById("agendaTitle");
const now = new Date(); now.setHours(0,0,0,0);
let view = new Date(now.getFullYear(), now.getMonth(), 1);
let selected = null;

function renderCal(){
  calTitle.textContent = fmt(view, {month:"long", year:"numeric"});
  const start = new Date(view); start.setDate(1 - view.getDay());
  let html = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (i === 35 && d.getMonth() !== view.getMonth()) break;
    const evs = eventsOn(d);
    const cls = ["day", d.getMonth() !== view.getMonth() ? "out" : "", sameDay(d, now) ? "today" : ""].join(" ");
    const label = fmt(d, {weekday:"long", month:"long", day:"numeric"}) + (evs.length ? ", " + evs.map(e => e.title).join(", ") : "");
    html += `<button type="button" class="${cls}" data-k="${key(d)}" aria-selected="${!!selected && sameDay(d, selected)}" aria-label="${esc(label)}">
      <span class="num">${d.getDate()}</span>
      ${evs.slice(0,2).map(e => `<span class="chip t-${e.type}">${esc(e.title)}</span>`).join("")}
      ${evs.length > 2 ? `<span class="chip">+${evs.length - 2} more</span>` : ""}
      <span class="dots">${evs.map(e => `<i class="dot t-${e.type}"></i>`).join("")}</span>
    </button>`;
  }
  calGrid.innerHTML = html;
}

function agendaItem(e){
  const s = parseDate(e.date), en = e.end ? parseDate(e.end) : null;
  const when = en ? `${fmt(s,{month:"short",day:"numeric"})} – ${fmt(en,{month:"short",day:"numeric"})}` : fmt(s,{weekday:"long"});
  return `<li><div class="dt t-${e.type}"><small>${fmt(s,{month:"short"})}</small><b>${s.getDate()}</b></div>
    <div><strong>${esc(e.title)}</strong><p>${esc([when, e.time].filter(Boolean).join(" · "))}</p>${e.note ? `<p>${esc(e.note)}</p>` : ""}</div></li>`;
}

function renderAgenda(){
  let list;
  if (selected) {
    agendaTitle.textContent = fmt(selected, {weekday:"long", month:"long", day:"numeric"});
    list = eventsOn(selected);
  } else {
    agendaTitle.textContent = "Coming up";
    list = EVENTS.filter(e => parseDate(e.end || e.date) >= now).sort((a,b) => parseDate(a.date) - parseDate(b.date)).slice(0,5);
  }
  agenda.innerHTML = list.length ? list.map(agendaItem).join("")
    : `<li><span class="empty">${selected ? "No events this day." : "No upcoming events."}</span></li>`;
}

document.getElementById("legend").innerHTML = Object.entries(TYPES).map(([t,l]) => `<span><i class="dot t-${t}"></i>${l}</span>`).join("");
document.getElementById("calPrev").addEventListener("click", () => { view.setMonth(view.getMonth() - 1); renderCal(); });
document.getElementById("calNext").addEventListener("click", () => { view.setMonth(view.getMonth() + 1); renderCal(); });
document.getElementById("calToday").addEventListener("click", () => { view = new Date(now.getFullYear(), now.getMonth(), 1); selected = null; renderCal(); renderAgenda(); });
calGrid.addEventListener("click", e => {
  const b = e.target.closest(".day"); if (!b) return;
  const d = parseDate(b.dataset.k);
  selected = selected && sameDay(selected, d) ? null : d;
  if (d.getMonth() !== view.getMonth()) view = new Date(d.getFullYear(), d.getMonth(), 1);
  renderCal(); renderAgenda();
});
renderCal();
agenda.innerHTML = `<li><span class="empty">Loading events…</span></li>`;

/* ---- load events from the server ---- */
fetch("/api/events")
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(list => { EVENTS = list; renderCal(); renderAgenda(); })
  .catch(err => {
    console.warn("Couldn't load events", err);
    agenda.innerHTML = `<li><span class="empty">Events couldn't be loaded. Please refresh the page.</span></li>`;
  });
