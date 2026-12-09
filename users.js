// Staff accounts for the events admin, stored in DATA_DIR/users.json.
// Passwords are never stored: only a salted scrypt hash.

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const USERS_FILE = path.join(DATA_DIR, "users.json");

const norm = u => String(u || "").trim().toLowerCase();

function loadUsers() {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, "utf8")); }
  catch (err) { if (err.code === "ENOENT") return []; throw err; }
}

function saveUsers(users) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = USERS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
  fs.renameSync(tmp, USERS_FILE);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}

// Adds the user, or changes their password if they already exist. Returns true if new.
function setUser(username, password) {
  const users = loadUsers();
  const existing = users.find(u => norm(u.username) === norm(username));
  if (existing) Object.assign(existing, hashPassword(password));
  else users.push({ username: username.trim(), ...hashPassword(password) });
  saveUsers(users);
  return !existing;
}

function removeUser(username) {
  const users = loadUsers();
  const left = users.filter(u => norm(u.username) !== norm(username));
  saveUsers(left);
  return left.length < users.length;
}

/* ---------- two-step sign-in (authenticator app codes, RFC 6238 TOTP) ---------- */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function newTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = "", out = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function base32Decode(str) {
  let bits = "";
  for (const c of str.replace(/=+$/, "").toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totpAt(secret, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// Returns the 30-second time step the code matched (allowing for a slightly wrong phone clock), or null.
function checkTotp(secret, code) {
  code = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return null;
  const now = Math.floor(Date.now() / 30000);
  for (const step of [now, now - 1, now + 1]) {
    if (crypto.timingSafeEqual(Buffer.from(totpAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

function getUser(username) {
  return loadUsers().find(u => norm(u.username) === norm(username)) || null;
}

// Saves a secret (turns two-step on) or pass null to reset it (they set it up again at next sign-in).
function setTotpSecret(username, secret) {
  const users = loadUsers();
  const user = users.find(u => norm(u.username) === norm(username));
  if (!user) return false;
  if (secret) user.totpSecret = secret; else delete user.totpSecret;
  saveUsers(users);
  return true;
}

const DUMMY = hashPassword("dummy");

// Returns the user's display name if the username and password match, else null.
function checkLogin(username, password) {
  if (typeof username !== "string" || typeof password !== "string") return null;
  const user = loadUsers().find(u => norm(u.username) === norm(username));
  const { salt, hash } = user || DUMMY;            // same work for unknown users, so timing gives nothing away
  const ok = crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(hashPassword(password, salt).hash, "hex"));
  return user && ok ? user.username : null;
}

module.exports = { USERS_FILE, loadUsers, setUser, removeUser, checkLogin, getUser, newTotpSecret, checkTotp, setTotpSecret, totpAt };
