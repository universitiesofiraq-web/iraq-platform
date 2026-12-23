// functions/_lib/password.js — الدخول باسم مستخدم أو بريد مع كلمة مرور، بجانب حساب Google.
//   POST /api/auth/register {login, password, name}     POST /api/auth/login {login, password}
//   POST /api/auth/password {current, next}             تغييرها من صاحبها (يُنهي كل جلساته ويفتح جلسة جديدة)
//   POST /api/auth/password/reset {id, password?}       كلمة مؤقتة من المشرف العام (لا خدمة بريد للاستعادة)
//
// قواعد الأمان (تفحصها tests/password_auth.test.mjs):
// 1) البريد المكتوب غير مُتحقَّق منه. يُحفظ في password_credentials.login فقط، ويأخذ users.email عنواناً داخلياً
//    pw-<id>@password.invalid. فلا يطابق ADMIN_EMAILS ولا أي تعيين بالبريد (ممثل، رافع، فريق) مهما كان النص المكتوب.
// 2) لا ربط بين حساب كلمة مرور وحساب Google بالبريد، في أي اتجاه: الهوية google_sub وحدها ("pw:<login>" هنا).
// 3) لا يُسجَّل بريد مشرف ولا بريد حساب قائم، ورسالة الرفض واحدة للجميع.
import { startSession, adminList, readJson, json, fail, sha, hex, rand } from "./auth.js";
import { audit, isAdminUser, isGlobalAdmin } from "./scope.js";

const ITER = 100000;                       // أقصى ما يسمح به WebCrypto على Workers
const WINDOW = 15 * 60000, HOUR = 3600000;
const LIMITS = { pair: 8, account: 40, ip: 80, register: 30 }; // عنوان الشبكة أوسع: طلاب كثيرون خلف شبكة جامعة واحدة
const enc = new TextEncoder();
export const internalEmail = (id) => "pw-" + id + "@password.invalid";

async function derive(pw, saltHex, iterations) {
  const salt = Uint8Array.from(saltHex.match(/../g) || [], (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256)));
}
function same(a, b) { // بزمن ثابت
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const NOBODY = { salt: "00".repeat(16), hash: "", iterations: ITER };
/* تُحسب التجزئة حتى لو لم يوجد الحساب، كي لا يكشف الزمن وجوده */
async function matches(pw, row) {
  const r = row || NOBODY;
  const ok = same(await derive(normal(pw), r.salt, r.iterations), r.hash);
  return !!row && ok;
}
async function hashed(pw) {
  const salt = rand(16);
  return { salt, hash: await derive(normal(pw), salt, ITER) };
}

const normal = (pw) => pw.slice(0, 128).normalize("NFKC");
const loginOf = (v) => (typeof v === "string" ? v.trim().toLowerCase().slice(0, 200) : "");
const isEmail = (v) => v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && !v.endsWith(".invalid");
const isName = (v) => /^[a-z][a-z0-9_.-]{2,29}$/.test(v);
const COMMON = new Set(["password", "password1", "12345678", "123456789", "1234567890", "qwertyui", "qwerty123", "11111111", "00000000", "87654321", "iloveyou", "abcd1234", "abc12345"]);
function badPassword(pw, login) {
  if (typeof pw !== "string" || pw.length < 8 || pw.length > 128) return "weak_password";
  const low = pw.toLowerCase();
  if (COMMON.has(low) || low === login || low === login.split("@")[0] || /^(.)\1+$/.test(pw)) return "common_password";
  return "";
}

/* ---------- حد المحاولات: نحجز المحاولة قبل حساب التجزئة (زيادة ذرّية) فلا تفلت الطلبات المتزامنة ---------- */
const keyOf = (kind, ...parts) => sha("pw|" + kind + "|" + parts.join("|"));
async function reserve(env, key, limit, now, span) {
  const row = await env.DB.prepare(
    "INSERT INTO pw_attempts (k, n, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET " +
    "n = CASE WHEN pw_attempts.reset_at <= ?3 THEN 1 ELSE pw_attempts.n + 1 END, " +
    "reset_at = CASE WHEN pw_attempts.reset_at <= ?3 THEN excluded.reset_at ELSE pw_attempts.reset_at END RETURNING n"
  ).bind(key, now + span, now).first();
  return row.n <= limit;
}
async function guard(env, login, ip, now) {
  const keys = { ip: await keyOf("ip", ip), pair: await keyOf("pair", login, ip), account: await keyOf("account", login) };
  await env.DB.prepare("DELETE FROM pw_attempts WHERE reset_at <= ?").bind(now).run();
  // الترتيب مهم: من تجاوز حدّه من عنوانه لا يستهلك حصة الحساب كله، فيصعب قفل حساب غيره
  const ok = await reserve(env, keys.ip, LIMITS.ip, now, WINDOW) && await reserve(env, keys.pair, LIMITS.pair, now, WINDOW) &&
    await reserve(env, keys.account, LIMITS.account, now, WINDOW);
  return { ok, async clear() {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM pw_attempts WHERE k IN (?,?)").bind(keys.pair, keys.account),
      env.DB.prepare("UPDATE pw_attempts SET n = n - 1 WHERE k = ? AND n > 0").bind(keys.ip)
    ]);
  } };
}

export async function credentialOf(env, userId) {
  try { return await env.DB.prepare("SELECT login, salt, hash, iterations, must_change FROM password_credentials WHERE user_id = ?").bind(userId).first(); }
  catch (e) { if (/no such table/i.test(String(e && e.message))) return null; throw e; }
}
/* تأكيد كلمة المرور لعملية حساسة (تغييرها، حذف الحساب). يعيد رد خطأ أو null */
export async function confirmPassword(env, cred, given, ip, now) {
  const g = await guard(env, cred.login, ip, now);
  if (!g.ok) return fail("too_many", 429);
  if (typeof given !== "string" || !(await matches(given, cred))) return fail("bad_credentials", 403);
  await g.clear();
  return null;
}

async function register(req, env, ip, now) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const login = loginOf(b.login), email = isEmail(login);
  const name = String(b.name || "").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!email && !isName(login)) return fail("bad_login", 400);
  if (name.length < 2) return fail("bad_name", 400);
  const weak = badPassword(b.password, login);
  if (weak) return fail(weak, 400);
  if (!(await reserve(env, await keyOf("register", ip), LIMITS.register, now, HOUR))) return fail("too_many", 429);
  const taken = (email && adminList(env).includes(login)) || await env.DB.prepare(
    "SELECT 1 AS x FROM users WHERE google_sub = ?1 OR lower(email) = ?2 UNION ALL SELECT 1 FROM usernames WHERE name = ?2 AND released_at IS NULL LIMIT 1"
  ).bind("pw:" + login, login).first();
  if (taken) return fail("login_taken", 409);
  const { salt, hash } = await hashed(b.password);
  const sub = "pw:" + login;
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (google_sub, email, name, role, active, created_at) VALUES (?, 'pending@password.invalid', ?, 'student', 1, ?)").bind(sub, name, now),
      env.DB.prepare("UPDATE users SET email = 'pw-' || id || '@password.invalid' WHERE google_sub = ?").bind(sub),
      env.DB.prepare("INSERT INTO password_credentials (user_id, login, salt, hash, iterations, updated_at) SELECT id, ?, ?, ?, ?, ? FROM users WHERE google_sub = ?")
        .bind(login, salt, hash, ITER, now, sub)
    ]);
  } catch (e) {
    if (/unique|constraint/i.test(String(e && e.message))) return fail("login_taken", 409);
    throw e;
  }
  const u = await env.DB.prepare("SELECT id, name, role FROM users WHERE google_sub = ?").bind(sub).first();
  return signedIn(req, env, u, false, now);
}

async function signedIn(req, env, u, mustChange, now) {
  const cookie = await startSession(env, u.id, req, now);
  return json({ ok: true, user: { id: u.id, email: "", name: u.name, role: u.role, method: "password", must_change: !!mustChange } }, 200, { "set-cookie": cookie });
}

async function login(req, env, ip, now) {
  const b = await readJson(req);
  if (!b || typeof b.password !== "string") return fail("bad_request", 400);
  const name = loginOf(b.login);
  const g = await guard(env, name, ip, now);
  if (!g.ok) return fail("too_many", 429);
  const row = await env.DB.prepare(
    "SELECT u.id, u.name, u.role, u.active, c.salt, c.hash, c.iterations, c.must_change FROM password_credentials c JOIN users u ON u.id = c.user_id WHERE c.login = ?"
  ).bind(name).first();
  if (!(await matches(b.password, row))) return fail("bad_credentials", 401);
  if (!row.active) return fail("disabled", 403);
  await g.clear();
  return signedIn(req, env, row, row.must_change, now);
}

async function change(req, env, user, ip, now) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const cred = await credentialOf(env, user.id);
  if (!cred) return fail("not_password_account", 400);
  const weak = badPassword(b.next, cred.login);
  if (weak) return fail(weak, 400);
  const denied = await confirmPassword(env, cred, b.current, ip, now);
  if (denied) return denied;
  if (normal(b.next) === normal(b.current)) return fail("same_password", 400);
  const { salt, hash } = await hashed(b.next);
  await env.DB.batch([
    env.DB.prepare("UPDATE password_credentials SET salt = ?, hash = ?, iterations = ?, must_change = 0, updated_at = ? WHERE user_id = ?").bind(salt, hash, ITER, now, user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id)
  ]);
  return json({ ok: true }, 200, { "set-cookie": await startSession(env, user.id, req, now) });
}

/* المشرف العام فقط: ممثل المرحلة لا يعيد كلمة مرور طالب لأنها تفتح رسائله الخاصة. يُطلب من الطالب تغييرها عند دخوله. */
async function reset(req, env, actor, now) {
  if (!(await isGlobalAdmin(actor, env))) return fail("forbidden", 403);
  const b = await readJson(req);
  if (!b || !Number.isSafeInteger(b.id) || b.id < 1) return fail("bad_request", 400);
  const target = await env.DB.prepare("SELECT id, email, active FROM users WHERE id = ?").bind(b.id).first();
  const cred = target && target.active ? await credentialOf(env, b.id) : null;
  if (!target) return fail("not_found", 404);
  if (!cred) return fail("not_password_account", 409);
  if (!isAdminUser(actor, env) && await isGlobalAdmin(target, env)) return fail("admin_locked", 409);
  let temp = b.password;
  if (temp === undefined || temp === "") {
    const abc = "abcdefghjkmnpqrstuvwxyz23456789";
    temp = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => abc[x % abc.length]).join("");
  } else {
    const weak = badPassword(temp, cred.login);
    if (weak) return fail(weak, 400);
  }
  const { salt, hash } = await hashed(temp);
  await env.DB.batch([
    env.DB.prepare("UPDATE password_credentials SET salt = ?, hash = ?, iterations = ?, must_change = 1, updated_at = ? WHERE user_id = ?").bind(salt, hash, ITER, now, b.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(b.id),
    env.DB.prepare("DELETE FROM pw_attempts WHERE k = ?").bind(await keyOf("account", cred.login))
  ]);
  await audit(env, actor.id, b.id, "password_reset", null, null);
  return json({ ok: true, login: cred.login, temp });
}

/* يستدعيه handleAuth بعد فحص الأصل. user فارغ في register وlogin */
export async function handlePassword(req, env, p, user, { ip = "", now = Date.now() } = {}) {
  if (req.method !== "POST") return null;
  const from = String(ip || req.headers.get("cf-connecting-ip") || "unknown").slice(0, 60);
  if (p === "/api/auth/register") return register(req, env, from, now);
  if (p === "/api/auth/login") return login(req, env, from, now);
  if (!user) return null;
  if (p === "/api/auth/password") return change(req, env, user, from, now);
  if (p === "/api/auth/password/reset") return reset(req, env, user, now);
  return null;
}
