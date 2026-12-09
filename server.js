// Starlight Dance Studio: website + events admin.
// No dependencies. Run with `npm start` (Node 22+).
//
// Staff logins: `npm run add-user` (see ADMIN.md).
// Settings (environment variables, or a .env file next to this one):
//   PORT            optional, default 3000
//   DATA_DIR        optional, folder where events.json and users.json are saved (default ./data)

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const QRCode = require("qrcode");
const { loadUsers, checkLogin, setUser, getUser, newTotpSecret, checkTotp, setTotpSecret } = require("./users.js");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
const SESSION_HOURS = 12;
const TYPES = ["show", "studio", "reg", "closed"];

if (!loadUsers().length) console.warn("⚠  No staff logins yet, so nobody can sign in to /admin. Run: npm run add-user");

/* ---------- event storage (a JSON file) ---------- */

function loadEvents() {
  try { return JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")); }
  catch (err) { if (err.code === "ENOENT") return []; throw err; }
}

function saveEvents(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = EVENTS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, EVENTS_FILE);              // atomic: never leaves a half-written file
}

let events = loadEvents();
const sorted = () => [...events].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  new Date(s + "T00:00:00Z").toISOString().startsWith(s);

// Returns [cleanEvent, null] or [null, "error message for staff"].
function validate(body) {
  const str = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max);
  const e = {
    title: str(body.title, 120),
    date: str(body.date, 10),
    end: str(body.end, 10),
    time: str(body.time, 60),
    type: str(body.type, 10),
    note: str(body.note, 500),
  };
  if (!e.title) return [null, "Please give the event a name."];
  if (!isDate(e.date)) return [null, "Please pick a date."];
  if (e.end && !isDate(e.end)) return [null, "The end date isn't a valid date."];
  if (e.end && e.end < e.date) return [null, "The end date is before the start date."];
  if (!TYPES.includes(e.type)) e.type = "studio";
  for (const k of ["end", "time", "note"]) if (!e[k] || (k === "end" && e.end === e.date)) delete e[k];
  return [e, null];
}

/* ---------- sign-in ---------- */

const sessions = new Map();                     // token -> {username, expires}
const failedLogins = new Map();                 // ip -> {count, until}
const pendingLogins = new Map();                // token -> {username, newSecret?, expires, tries}: password OK, waiting for the app code
const lastCodeStep = new Map();                 // username -> last time step used, so a code can't be used twice
const ISSUER = "Starlight Dance Studio";

function getCookie(req, name) {
  const m = (req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : null;
}

// Returns the signed-in username, or null. Removed users are signed out immediately.
function signedInAs(req) {
  const t = getCookie(req, "sid");
  const s = t && sessions.get(t);
  if (!s) return null;
  const stillExists = loadUsers().some(u => u.username === s.username);
  if (s.expires < Date.now() || !stillExists) { sessions.delete(t); return null; }
  return s.username;
}

function sessionCookie(req, token, maxAge, name = "sid") {
  const secure = req.headers["x-forwarded-proto"] === "https" || req.socket.encrypted ? "; Secure" : "";
  return `${name}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

/* ---------- http helpers ---------- */

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".ico": "image/x-icon", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8",
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, {
    "Content-Type": isJson ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!(req.headers["content-type"] || "").startsWith("application/json")) return reject(new Error("bad content type"));
    let data = "";
    req.on("data", chunk => {
      data += chunk;
      if (data.length > 10_000) { reject(new Error("too large")); req.destroy(); }
    });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === "/admin") return send(res, 301, "", { Location: "/admin/" });
  if (pathname.endsWith("/")) pathname += "index.html";
  let file;
  try { file = path.join(PUBLIC_DIR, decodeURIComponent(pathname)); } catch { return send(res, 400, "Bad request"); }
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, "Not found");
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "Not found");
    const headers = {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache",
    };
    if (pathname.startsWith("/admin/")) { headers["X-Frame-Options"] = "DENY"; headers["X-Robots-Tag"] = "noindex"; }
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

/* ---------- routes ---------- */

async function handle(req, res) {
  const { pathname } = new URL(req.url, "http://x");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");

  // Public: the website's calendar reads this.
  if (pathname === "/api/events" && req.method === "GET") return send(res, 200, sorted());

  if (pathname === "/api/session" && req.method === "GET") {
    const username = signedInAs(req);
    return send(res, 200, { signedIn: !!username, username });
  }

  if (pathname === "/api/login" && req.method === "POST") {
    const ip = req.headers["fly-client-ip"] || req.socket.remoteAddress;
    const f = failedLogins.get(ip);
    if (f && f.count >= 10 && f.until > Date.now()) return send(res, 429, { error: "Too many tries. Please wait 15 minutes and try again." });
    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: "Bad request." }); }
    const username = checkLogin(body.username, body.password);
    if (!username) {
      const n = f && f.until > Date.now() ? f.count + 1 : 1;
      failedLogins.set(ip, { count: n, until: Date.now() + 15 * 60 * 1000 });
      return send(res, 401, { error: "That username or password isn't right." });
    }
    failedLogins.delete(ip);

    // Password is right. Step two: a code from their authenticator app.
    const pending = crypto.randomBytes(32).toString("hex");
    const user = getUser(username);
    const p = { username, expires: Date.now() + 10 * 60 * 1000, tries: 0 };
    let reply = { step: "code" };
    if (!user.totpSecret) {                     // first time: show a QR code to add the studio to their app
      p.newSecret = newTotpSecret();
      const uri = `otpauth://totp/${encodeURIComponent(ISSUER + ":" + username)}?secret=${p.newSecret}&issuer=${encodeURIComponent(ISSUER)}`;
      reply = { step: "setup", qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), secret: p.newSecret.match(/.{1,4}/g).join(" ") };
    }
    pendingLogins.set(pending, p);
    return send(res, 200, reply, { "Set-Cookie": sessionCookie(req, pending, 600, "pending") });
  }

  if (pathname === "/api/login/verify" && req.method === "POST") {
    const pt = getCookie(req, "pending");
    const p = pt && pendingLogins.get(pt);
    const restart = msg => { pendingLogins.delete(pt); return send(res, 401, { error: msg, restart: true }, { "Set-Cookie": sessionCookie(req, "", 0, "pending") }); };
    if (!p) return restart("Please sign in again.");
    if (p.expires < Date.now()) return restart("That took too long. Please sign in again.");
    const user = getUser(p.username);
    if (!user) return restart("Please sign in again.");
    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: "Bad request." }); }

    const step = checkTotp(p.newSecret || user.totpSecret, body.code);
    if (step === null || step <= (lastCodeStep.get(user.username) ?? -1)) {
      if (++p.tries >= 5) return restart("Too many wrong codes. Please sign in again.");
      return send(res, 400, { error: "That code isn't right. Check your app and try the newest code." });
    }
    lastCodeStep.set(user.username, step);
    if (p.newSecret) setTotpSecret(user.username, p.newSecret);
    pendingLogins.delete(pt);
    for (const [t, x] of pendingLogins) if (x.expires < Date.now()) pendingLogins.delete(t);   // tidy up

    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { username: user.username, expires: Date.now() + SESSION_HOURS * 3600 * 1000 });
    return send(res, 200, { ok: true, username: user.username }, { "Set-Cookie": [
      sessionCookie(req, token, SESSION_HOURS * 3600),
      sessionCookie(req, "", 0, "pending"),
    ] });
  }

  if (pathname === "/api/password" && req.method === "POST") {
    const username = signedInAs(req);
    if (!username) return send(res, 401, { error: "Please sign in again." });
    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: "Bad request." }); }
    if (!checkLogin(username, body.current)) return send(res, 400, { error: "Your current password isn't right." });
    if (typeof body.password !== "string" || body.password.length < 10) return send(res, 400, { error: "The new password must be at least 10 characters." });
    if (body.password === body.current) return send(res, 400, { error: "The new password is the same as the old one." });
    setUser(username, body.password);
    // Sign this person out everywhere else (other computers, phones), but keep this session.
    const mine = getCookie(req, "sid");
    for (const [t, sess] of sessions) if (sess.username === username && t !== mine) sessions.delete(t);
    return send(res, 200, { ok: true });
  }

  if (pathname === "/api/logout" && req.method === "POST") {
    sessions.delete(getCookie(req, "sid"));
    return send(res, 200, { ok: true }, { "Set-Cookie": sessionCookie(req, "", 0) });
  }

  // Everything below changes events: must be signed in.
  const m = pathname.match(/^\/api\/events(?:\/([\w-]+))?$/);
  if (m && ["POST", "PUT", "DELETE"].includes(req.method)) {
    if (!signedInAs(req)) return send(res, 401, { error: "Please sign in again." });
    const id = m[1];

    if (req.method === "DELETE") {
      if (!id || !events.some(e => e.id === id)) return send(res, 404, { error: "That event no longer exists." });
      events = events.filter(e => e.id !== id);
      saveEvents(events);
      return send(res, 200, { ok: true });
    }

    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: "Bad request." }); }
    const [clean, error] = validate(body);
    if (error) return send(res, 400, { error });

    if (req.method === "POST" && !id) {
      const created = { id: crypto.randomUUID(), ...clean };
      events.push(created);
      saveEvents(events);
      return send(res, 201, created);
    }
    if (req.method === "PUT" && id) {
      const i = events.findIndex(e => e.id === id);
      if (i < 0) return send(res, 404, { error: "That event no longer exists." });
      events[i] = { id, ...clean };
      saveEvents(events);
      return send(res, 200, events[i]);
    }
    return send(res, 405, { error: "Not allowed." });
  }

  if (pathname.startsWith("/api/")) return send(res, 404, { error: "Not found." });
  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, pathname);
  send(res, 405, "Method not allowed");
}

http.createServer((req, res) => {
  handle(req, res).catch(err => { console.error(err); if (!res.headersSent) send(res, 500, { error: "Something went wrong on the server." }); });
}).listen(PORT, () => {
  console.log(`Website:  http://localhost:${PORT}`);
  console.log(`Admin:    http://localhost:${PORT}/admin`);
});
