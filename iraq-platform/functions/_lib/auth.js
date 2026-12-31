// functions/_lib/auth.js — الدخول بحساب Google ومزامنة بيانات الطالب على Cloudflare D1.
// يحتاج ربط D1 باسم DB ومتغير GOOGLE_CLIENT_ID. اختياري: ADMIN_EMAILS (بريد المشرفين مفصولاً بفاصلة)،
// REQUIRE_LOGIN=1 (يقيّد الموقع كله؛ يطبّقه functions/_middleware.js).
// المسارات: GET /api/auth/config، POST /api/auth/google|logout، GET /api/auth/me، GET|PUT /api/sync،
//           GET /api/auth/users وPOST /api/auth/user (للمشرف فقط: إيقاف/تفعيل وتعيين الدور).
//           GET /api/announcements (عام)، POST /api/announcements وPOST /api/announcements/delete (ممثل الدفعة أو المشرف).
// بجانبه: اسم مستخدم أو بريد مع كلمة مرور (functions/_lib/password.js). POST /api/auth/sessions/revoke خروج من بقية الأجهزة،
//           POST /api/auth/ping وقت الاستعمال، POST /api/auth/user/delete حذف حساب نهائياً (المشرف العام).
// الأدوار: student (الأصل) | uploader (رفع الملفات) | rep (ممثل الدفعة: رفع + تبليغات) | admin (من ADMIN_EMAILS).

import { adminAudit } from "./admin_audit.js";
import { wipeMine } from "./mine.js";
import { dropKvWhere } from "./msgcore.js";
import { audit, handleScopes, policy, userScopes, isAdminUser, isGlobalAdmin } from "./scope.js";

import { handleGlobalAdmins } from "./global-admin.js";
import { handlePassword, credentialOf, confirmPassword } from "./password.js";
import { sameOriginOrAbsent, sameOriginOrFetchSite } from "./origin.js";
import { audienceCount, drain, enqueue } from "./push.js";

export const SYNC_KEYS = ["ms.fav", "ms.read", "ms.last", "ms.exam", "ms.review", "ms.study", "iq.dept", "ms.planner", "ms.tasks", "ms.focus"];
export const ROLES = ["student", "uploader", "rep"];          // يعيّنها المشرف؛ admin يأتي من ADMIN_EMAILS فقط
export const UPLOAD_ROLES = ["uploader", "rep", "admin"];
export const ANNOUNCE_ROLES = ["admin"]; // التبليغات عامة للمنصة: للمشرف العام فقط (الممثل مقيّد بنطاقه)
const MAX_TITLE = 120;
const MAX_BODY = 2000;
const SESSION_MS = 30 * 24 * 3600 * 1000;
const MAX_VALUE = 200 * 1024;
const COOKIE = "ms_session";

const enc = new TextEncoder();
export const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
export async function sha(s) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
function b64u(str) {
  const b = atob(str.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(str.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
const dec = new TextDecoder();
export const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
export const fail = (error, status) => json({ ok: false, error }, status);

function cookieHeader(token, req, maxAge) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export function readCookie(req) {
  const m = (req.headers.get("cookie") || "").match(new RegExp("(?:^|; )" + COOKIE + "=([0-9a-f]{64})"));
  return m ? m[1] : null;
}

/* المستخدم الحالي من الجلسة، أو null */
export async function currentUser(req, env, now = Date.now()) {
  const token = readCookie(req);
  if (!token || !env.DB) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.email, u.name, u.role, u.active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(await sha(token), now).first();
  return row && row.active ? row : null;
}

/* إنهاء جلسة هذا المتصفح: إشعارات الهاتف مربوطة بها، فلا تصل رسائل الحساب السابق إلى جهاز مشترك */
async function endSession(env, req) {
  const token = readCookie(req);
  if (!token) return;
  const hash = await sha(token);
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash).run();
  await env.DB.prepare("DELETE FROM push_subs WHERE session_hash = ?").bind(hash).run().catch(() => {}); // قبل الترحيل 0032
}

export async function startSession(env, userId, req, now) {
  await endSession(env, req); // دخول حساب آخر بلا خروج: الجلسة القديمة لا تبقى حيّة على الجهاز
  const token = rand(32);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha(token), userId, now + SESSION_MS).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  return cookieHeader(token, req, SESSION_MS / 1000);
}

/* العنوان الداخلي لحساب كلمة المرور ليس بريداً، فلا يُعرض لصاحبه */
const publicUser = (u) => ({ id: u.id, email: String(u.email || "").endsWith("@password.invalid") ? "" : u.email, name: u.name, role: u.role });
export const adminList = (env) => String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);

export async function readJson(req) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) return null;
  try { return await req.json(); } catch { return null; }
}

/* ---------- التحقق من رمز Google (ID token) ---------- */
const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
let certCache = { keys: null, exp: 0 };
async function googleKeys(opts, now) {
  if (certCache.keys && certCache.exp > now) return certCache.keys;
  const res = await (opts.fetch || fetch)(CERTS_URL);
  if (!res.ok) throw new Error("certs_unavailable");
  const keys = (await res.json()).keys || [];
  certCache = { keys, exp: now + 3600 * 1000 };
  return keys;
}

export async function verifyGoogleToken(token, clientId, opts = {}, now = Date.now()) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || !clientId) return null;
  let header, payload;
  try {
    header = JSON.parse(dec.decode(b64u(parts[0])));
    payload = JSON.parse(dec.decode(b64u(parts[1])));
  } catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;
  let keys = await googleKeys(opts, now);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) { certCache = { keys: null, exp: 0 }; keys = await googleKeys(opts, now); jwk = keys.find((k) => k.kid === header.kid); }
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") return null;
  if (payload.aud !== clientId) return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= now) return null;
  if (payload.email_verified !== true && payload.email_verified !== "true") return null;
  if (typeof payload.sub !== "string" || !payload.sub || typeof payload.email !== "string") return null;
  return payload;
}

async function googleLogin(req, env, now, opts) {
  if (!env.GOOGLE_CLIENT_ID) return fail("not_configured", 503);
  const b = await readJson(req);
  if (!b || typeof b.credential !== "string") return fail("bad_request", 400);
  let p;
  try { p = await verifyGoogleToken(b.credential, env.GOOGLE_CLIENT_ID, opts, now); } catch { return fail("google_unavailable", 502); }
  if (!p) return fail("bad_token", 401);
  const email = p.email.toLowerCase();
  const name = String(p.name || email.split("@")[0]).trim().slice(0, 60) || "دفعتنا";
  const isAdmin = adminList(env).includes(email);

  let u = await env.DB.prepare("SELECT * FROM users WHERE google_sub = ?").bind(p.sub).first();
  if (!u) {
    const r = await env.DB.prepare("INSERT INTO users (google_sub, email, name, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)")
      .bind(p.sub, email, name, isAdmin ? "admin" : "student", now).run();
    u = { id: r.meta && r.meta.last_row_id, email, name, role: isAdmin ? "admin" : "student", active: 1 };
  } else {
    if (!u.active) return fail("disabled", 403);
    // Revoke any previously stored admin role when removed from ADMIN_EMAILS.
    const role = isAdmin ? "admin" : u.role === "admin" ? "student" : u.role;
    await env.DB.prepare("UPDATE users SET email = ?, name = ?, role = ? WHERE id = ?").bind(email, name, role, u.id).run();
    u = { ...u, email, name, role };
  }
  const cookie = await startSession(env, u.id, req, now);
  return json({ ok: true, user: publicUser(u) }, 200, { "set-cookie": cookie });
}

/* حذف الحساب: تُمسح بيانات الطالب الشخصية ويُجهَّل سجل المستخدم (يبقى الصف لسلامة المفاتيح الأجنبية) */
async function deleteAccount(req, env, user, ip, now) {
  const b = await readJson(req);
  if (!b || b.confirm !== "DELETE") return fail("bad_request", 400);
  const id = user.id;
  const cred = await credentialOf(env, id);
  if (cred) { // حساب كلمة مرور: نطلبها للتأكيد، بحدّ المحاولات نفسه
    const denied = await confirmPassword(env, cred, b.password, ip, now);
    if (denied) return denied;
  }
  const owner = isAdminUser(user, env);
  const args = ["deleted-" + id + "@deleted.invalid", "حساب محذوف", "deleted-" + id, id];
  const ownerGuard = owner ? ` AND EXISTS (
    SELECT 1 FROM users AS other
    WHERE other.active=1 AND other.id<>users.id AND lower(other.email) IN (SELECT value FROM json_each(?))
  )` : "";
  if (owner) args.push(JSON.stringify(adminList(env)));
  // التحقق وإيقاف الحساب في كتابة واحدة حتى لا يستطيع مالكان حذف حسابيهما معاً.
  const updated = await env.DB.prepare(
    "UPDATE users SET email=?, name=?, google_sub=?, active=0 WHERE id=? AND active=1" + ownerGuard
  ).bind(...args).run();
  if (!updated.meta.changes) return fail(owner ? "last_owner" : "account_inactive", 409);
  await eraseData(env, id);
  return json({ ok: true }, 200, { "set-cookie": cookieHeader("", req, 0) });
}

/* المشرف العام يحذف حساباً نهائياً: المسار نفسه بلا استثناء. المشرفون وحسابه هو لا يُحذفون من هنا. */
async function adminDelete(req, env, actor) {
  const b = await readJson(req);
  if (!b || !Number.isSafeInteger(b.id) || b.confirm !== "DELETE") return fail("bad_request", 400);
  const target = await env.DB.prepare("SELECT id, email, active, google_sub FROM users WHERE id = ?").bind(b.id).first();
  if (!target || String(target.google_sub).startsWith("deleted-")) return fail("not_found", 404);
  if (target.id === actor.id || isAdminUser(target, env) || await isGlobalAdmin({ ...target, active: 1 }, env)) return fail("admin_locked", 409);
  await env.DB.prepare("UPDATE users SET email=?, name=?, google_sub=?, role='student', active=0 WHERE id=?")
    .bind("deleted-" + target.id + "@deleted.invalid", "حساب محذوف", "deleted-" + target.id, target.id).run();
  await eraseData(env, target.id);
  await audit(env, actor.id, target.id, "account_delete", null, null);
  return json({ ok: true });
}

/* يمسح كل ما يخص الحساب. كل جدول جديد فيه بيانات طالب يُضاف هنا (يفحصه tests/account_wipe.test.mjs) */
async function eraseData(env, id) {
  const sid = String(id);
  await wipeMine(env, id);   // ملفاته الخاصة ودفاتره
  await dropKvWhere(env, "owner_id=?", id);   // فيديو وملفات رسائله في KV
  const stmts = [
    ["DELETE FROM password_credentials WHERE user_id = ?", id], ["DELETE FROM usernames WHERE user_id = ?", id], ["DELETE FROM user_activity WHERE user_id = ?", id],
    ["DELETE FROM sessions WHERE user_id = ?", id], ["DELETE FROM user_data WHERE user_id = ?", id],
    ["DELETE FROM user_avatars WHERE user_id = ?", id],
    ["DELETE FROM push_subs WHERE user_id = ?", id], ["DELETE FROM push_prefs WHERE user_id = ?", id],
    ["UPDATE problem_reports SET name=NULL, contact=NULL, ua=NULL, user_id=NULL WHERE user_id = ?", id],
    ["DELETE FROM profile_changes WHERE user_id = ?", id], ["DELETE FROM user_profile WHERE user_id = ?", id], ["DELETE FROM user_scopes WHERE user_id = ?", id],
    ["DELETE FROM scopes WHERE user_id = ?", id], ["DELETE FROM rep_requests WHERE user_id = ?", id],
    ["DELETE FROM pdf_notes WHERE user_id = ?", id], ["DELETE FROM pdf_assets WHERE user_id = ?", id],
    ["DELETE FROM student_verification WHERE user_id = ?", id], ["DELETE FROM chat_members WHERE user_id = ?", id],
    ["DELETE FROM chat_silence WHERE user_id = ?", id], ["DELETE FROM chat_reports WHERE reporter_id = ?", id],
    ["INSERT INTO chat_message_archive(message_id,body,reason,created_at) SELECT id,body,'account_deleted',strftime('%s','now')*1000 FROM chat_messages WHERE sender_id = ? AND length(body)>0", id],
    ["UPDATE chat_messages SET body='', deleted_at=COALESCE(deleted_at, strftime('%s','now')*1000), pinned_at=NULL, pinned_by=NULL WHERE sender_id = ?", id],
    ["DELETE FROM ai_messages WHERE user_id = ?", sid], ["DELETE FROM ai_conversations WHERE user_id = ?", sid],
    ["DELETE FROM ai_document_chunks WHERE user_id = ?", sid], ["DELETE FROM ai_documents WHERE user_id = ?", sid],
    ["DELETE FROM ai_artifacts WHERE user_id = ?", sid], ["DELETE FROM ai_quiz_attempts WHERE user_id = ?", sid],
    ["DELETE FROM ai_notebook_notes WHERE user_id = ?", sid], ["DELETE FROM ai_mistakes WHERE user_id = ?", sid], ["DELETE FROM ai_missing_topics WHERE user_id = ?", sid],
    ["DELETE FROM ai_quota_ledger WHERE user_id = ?", sid], ["DELETE FROM ai_limits WHERE user_id = ?", id], ["DELETE FROM ai_limit_requests WHERE user_id = ?", id], ["UPDATE ai_audit_logs SET user_id = NULL WHERE user_id = ?", sid],
    ["UPDATE reports SET reporter_id = NULL WHERE reporter_id = ?", id],
    // الرسائل الخاصة: يُمسح نص رسائل الحساب (ونسخها في قائمة المحادثات)، وتبقى رسائل الطرف الآخر له.
    // نسخة الرسالة المبلَّغ عنها في dm_reports تبقى للإشراف كما تنص سياسة الخصوصية.
    ["UPDATE dm_messages SET body='', deleted_at=COALESCE(deleted_at, strftime('%s','now')*1000) WHERE sender_id = ?", id],
    ["UPDATE dm_threads SET last_body='' WHERE last_sender = ?", id],
    ["DELETE FROM dm_reads WHERE user_id = ?1 OR peer_id = ?1", id], ["DELETE FROM dm_blocks WHERE blocker_id = ?1 OR blocked_id = ?1", id],
    ["DELETE FROM dm_reports WHERE reporter_id = ?", id],
    // المراسلة: ملفات الحساب وتفاعلاته وأصواته وتفضيلاته
    ["DELETE FROM msg_media_chunks WHERE owner_id = ?", id], ["DELETE FROM msg_media WHERE owner_id = ?", id],
    ["DELETE FROM msg_reactions WHERE user_id = ?", id], ["DELETE FROM chat_poll_votes WHERE user_id = ?", id],
    ["DELETE FROM msg_hidden WHERE user_id = ?", id], ["DELETE FROM msg_presence WHERE user_id = ?", id],
    ["DELETE FROM msg_typing WHERE user_id = ?", id], ["DELETE FROM msg_notified WHERE user_id = ?", id],
    ["DELETE FROM dm_prefs WHERE user_id = ?1 OR peer_id = ?1", id], ["DELETE FROM dm_pins WHERE a_id = ?1 OR b_id = ?1", id],
    ["DELETE FROM chat_join_requests WHERE user_id = ?", id], ["DELETE FROM activation_requests WHERE user_id = ?", id],
    ["DELETE FROM anatomy_progress WHERE user_id = ?", id],
    ["DELETE FROM dm_calls WHERE caller_id = ?1 OR callee_id = ?1", id],
    // الدرجات: يُفك ربط السجل بالحساب ويبقى كشف القسم كما هو
    ["UPDATE grade_people SET user_id=NULL, status=NULL, link_stage_id=NULL, linked_at=NULL WHERE user_id = ?", id], ["DELETE FROM grade_attempts WHERE user_id = ?", id],
    ["DELETE FROM telegram_accounts WHERE user_id = ?", id], ["DELETE FROM telegram_codes WHERE user_id = ?", id], ["DELETE FROM telegram_groups WHERE created_by = ?", id],
    ["UPDATE telegram_files SET owner_id=0, sender='', status=CASE WHEN status IN ('ask','busy','failed') THEN 'ignored' ELSE status END WHERE owner_id = ?", id],
    ["DELETE FROM qb_attempts WHERE user_id = ?", id], ["DELETE FROM qb_bookmarks WHERE user_id = ?", id],
    ["DELETE FROM qb_student_stats WHERE user_id = ?", id], ["DELETE FROM qb_card_state WHERE user_id = ?", id],
    ["DELETE FROM qb_seen WHERE user_id = ?", id], ["DELETE FROM qb_rate WHERE user_id = ?", id],
    ["DELETE FROM qb_reports WHERE user_id = ?", id]
  ];
  // دفعات لا جمل منفردة: حصة الطلبات لكل استدعاء محدودة (50)، وتجاوزها كان سيترك بيانات بلا مسح.
  for (let i = 0; i < stmts.length; i += 15) {
    const part = stmts.slice(i, i + 15).map(([q, v]) => env.DB.prepare(q).bind(v));
    try { await env.DB.batch(part); } catch (e) { // جدول غير موجود بعد في هذه الدفعة: جملة جملة
      for (const one of part) { try { await one.run(); } catch (err) { if (!/no such table/i.test(String(err && err.message))) console.error("wipe", String(err && err.message).slice(0, 120)); } }
    }
  }
}

/* الخروج من بقية الأجهزة: تبقى الجلسة الحالية وحدها */
async function revokeOthers(req, env, user) {
  const r = await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").bind(user.id, await sha(readCookie(req) || "")).run();
  return json({ ok: true, revoked: Number(r.meta && r.meta.changes) || 0 });
}

/* وقت الاستعمال: ترسله الصفحة المفتوحة كل خمس دقائق (لا كل دقيقة، حفاظاً على حصة الكتابة). لا نقبل أكثر من الوقت المنقضي فعلاً. */
async function ping(req, env, user, now) {
  const b = await readJson(req);
  const site = b && Number(b.site), study = b && Number(b.study);
  if (!Number.isFinite(site) || !Number.isFinite(study) || site < 0 || study < 0) return fail("bad_request", 400);
  if (site < 20) return json({ ok: true });
  const s = Math.min(330, Math.floor(site)), day = new Date(now).toISOString().slice(0, 10);
  await env.DB.prepare(
    "INSERT INTO user_activity (user_id, day, site_s, study_s, last_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(user_id, day) DO UPDATE SET " +
    "site_s = site_s + MIN(excluded.site_s, (excluded.last_at - last_at) / 1000), study_s = study_s + MIN(excluded.study_s, (excluded.last_at - last_at) / 1000), " +
    "last_at = excluded.last_at WHERE excluded.last_at - last_at >= 15000"
  ).bind(user.id, day, s, Math.min(s, Math.floor(study)), now).run();
  return json({ ok: true });
}

async function logout(req, env) {
  await endSession(env, req);
  return json({ ok: true }, 200, { "set-cookie": cookieHeader("", req, 0) });
}

async function syncGet(user, env) {
  const rows = await env.DB.prepare("SELECT k, v, t FROM user_data WHERE user_id = ?").bind(user.id).all();
  const data = {};
  for (const r of rows.results || []) {
    try { data[r.k] = { v: JSON.parse(r.v), t: r.t }; } catch { /* قيمة تالفة تُهمل */ }
  }
  return json({ ok: true, data });
}

async function syncPut(req, user, env) {
  const b = await readJson(req);
  if (!b || typeof b.items !== "object" || !b.items) return fail("bad_request", 400);
  // تبويب بقي مفتوحاً على حساب ثم دخل غيره: لا تُكتب بيانات الأول في حساب الثاني
  if (b.user !== undefined && b.user !== user.id) return fail("account_changed", 409);
  const stmts = [];
  for (const k of Object.keys(b.items)) {
    if (!SYNC_KEYS.includes(k)) continue;
    const it = b.items[k];
    if (!it || typeof it.t !== "number") continue;
    const v = JSON.stringify(it.v === undefined ? null : it.v);
    if (v.length > MAX_VALUE) return fail("too_large", 413);
    // الأحدث يفوز: لا نكتب فوق قيمة أحدث منها
    stmts.push(env.DB.prepare(
      "INSERT INTO user_data (user_id, k, v, t) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, t = excluded.t WHERE excluded.t > user_data.t"
    ).bind(user.id, k, v, Math.floor(it.t)));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return syncGet(user, env);
}

async function adminUsers(env) {
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.role, u.active, u.created_at, COALESCE(g.active,0) AS delegated
     FROM users u LEFT JOIN global_admins g ON g.user_id=u.id ORDER BY u.id`
  ).all();
  const admins = new Set(adminList(env));
  // طريقة الدخول واسم الدخول لحسابات كلمة المرور (استعلام مستقل: الجدول من 0042)
  const logins = new Map(((await env.DB.prepare("SELECT user_id, login FROM password_credentials").all().catch(() => ({}))).results || []).map((r) => [r.user_id, r.login]));
  const users = (rows.results || []).map(({ delegated, ...u }) => ({
    ...u, method: logins.has(u.id) ? "password" : "google", login: logins.get(u.id) || "",
    role: admins.has(String(u.email || "").toLowerCase()) || (u.active && delegated) ? "admin" : u.role === "admin" ? "student" : u.role
  }));
  return json({ ok: true, users });
}

async function adminUpdate(req, env, me) {
  const b = await readJson(req);
  if (!b || !Number.isInteger(b.id)) return fail("bad_request", 400);
  const target = await env.DB.prepare("SELECT id, email, active FROM users WHERE id = ?").bind(b.id).first();
  if (!target) return fail("not_found", 404);
  // Neither role nor active state of listed administrators may be edited here.
  if (isAdminUser(target, env) || await isGlobalAdmin(target, env)) return fail("admin_locked", 409);
  if (b.role !== undefined) {
    if (!ROLES.includes(b.role)) return fail("bad_role", 400);
    await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(b.role, b.id).run();
  }
  if (typeof b.active === "boolean") {
    await env.DB.prepare("UPDATE users SET active = ? WHERE id = ?").bind(b.active ? 1 : 0, b.id).run();
    if (!b.active) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(b.id).run();
    if (!!target.active !== b.active) await adminAudit(env, me.id, b.id, b.active ? "account_enabled" : "account_suspended");
  }
  return json({ ok: true });
}

/* ---------- التبليغات ---------- */
async function announcementsList(env) {
  if (!env.DB) return json({ ok: true, items: [] });
  const rows = await env.DB.prepare("SELECT id, title, body, author_name, created_at FROM announcements ORDER BY created_at DESC, id DESC LIMIT 30").all();
  const items = (rows.results || []).map((r) => ({ id: r.id, title: r.title, body: r.body, by: r.author_name, at: r.created_at }));
  return json({ ok: true, items });
}

async function announcementAdd(req, user, env, now, waitUntil) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const title = String(b.title || "").trim();
  const body = String(b.body || "").trim();
  if (!title || title.length > MAX_TITLE || body.length > MAX_BODY) return fail("bad_request", 400);
  const r = await env.DB.prepare("INSERT INTO announcements (title, body, author_id, author_name, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(title, body, user.id, user.name, now).run();
  const id = r.meta && r.meta.last_row_id;
  const push = await announcePush(env, { kind: "announcement", title: "تبليغ · " + title, body, url: "platform.html#announcements", tag: "announcement-" + id, audience: { all: true }, exclude: user.id, by: user.id }, waitUntil);
  return json({ ok: true, id, ...(push ? { push } : {}) });
}

/* يسجّل إشعار التبليغ ويبدأ إرساله. يعيد { job, devices } ليتابع الناشر الإرسال، ولا يُفشل النشر أبداً */
export async function announcePush(env, msg, waitUntil = (p) => p) {
  try {
    const job = await enqueue(env, msg);
    if (!job) return null;
    const devices = await audienceCount(env, msg);
    waitUntil(drain(env, { first: job.id }).catch(() => null));
    return { job: job.id, devices };
  } catch { return null; }
}

async function announcementDelete(req, env) {
  const b = await readJson(req);
  if (!b || !Number.isInteger(b.id)) return fail("bad_request", 400);
  await env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(b.id).run();
  return json({ ok: true });
}

/* رفع بالحساب: يستعمله core.mjs عبر deps.account. الدور رافع أو ممثل أو مشرف، وطلبات POST من نفس الموقع فقط */
export function uploadAccount(env) {
  return async (req) => {
    if (!env.DB) return null;
    if (req.method !== "GET" && !sameOriginOrAbsent(req)) return null;
    const u = await currentUser(req, env);
    if (!u) return null;
    const pol = await policy(env, u);
    const anyRep = pol.scopes.some((s) => s.level === "rep");
    if (!pol.admin && !pol.scopes.length) return null;
    return {
      name: u.name,
      userId: u.id,
      stageScoped: !pol.admin && pol.scopes.some((scope) => scope.type === "stage"),
      role: pol.admin ? "admin" : anyRep ? "rep" : "uploader",
      can: (courseId) => pol.manageCourse(courseId),
      canUpload: (courseId) => pol.upload(courseId),
      async stageCourses(stageId) {
        if (!(await pol.manage("stage", stageId))) return null;
        const { results } = await env.DB.prepare(
          "SELECT sb.id FROM subjects sb JOIN terms t ON t.id=sb.term_id WHERE t.stage_id=?"
        ).bind(stageId).all();
        return new Set((results || []).map(item => "s" + item.id));
      }
    };
  };
}

/* نقطة الدخول: يعيد null إن لم يكن المسار من اختصاصه */
export async function handleAuth(req, env, opts = {}) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, "");
  const isAnn = p === "/api/announcements" || p === "/api/announcements/delete";
  if (!p.startsWith("/api/auth/") && p !== "/api/sync" && !isAnn) return null;
  const now = (opts.now || Date.now)();
  if (p === "/api/announcements" && req.method === "GET") return announcementsList(env);
  if (p === "/api/auth/config" && req.method === "GET") return json({ ok: true, googleClientId: env.GOOGLE_CLIENT_ID || "", ready: !!(env.DB && env.GOOGLE_CLIENT_ID), password: !!env.DB });
  if (!env.DB) return fail("not_configured", 503);

  /* حماية CSRF: الطلبات المغيّرة يجب أن تأتي من نفس الموقع */
  if (req.method !== "GET" && !sameOriginOrAbsent(req)) return fail("forbidden", 403);

  /* الدخول أشدّ (منع «دخول مزوَّر» بحساب المهاجم): بلا Origin يلزم Sec-Fetch-Site من نفس الموقع.
     المتصفحات الحديثة ترسل Origin مع كل POST، فلا يتأثر الدخول العادي. */
  if (p === "/api/auth/google" && req.method === "POST") {
    if (!sameOriginOrFetchSite(req)) return fail("forbidden", 403);
    return googleLogin(req, env, now, opts);
  }
  if ((p === "/api/auth/register" || p === "/api/auth/login") && req.method === "POST") {
    if (!sameOriginOrFetchSite(req)) return fail("forbidden", 403);
    return handlePassword(req, env, p, null, { ip: opts.ip, now });
  }
  if (p === "/api/auth/logout" && req.method === "POST") return logout(req, env);

  const user = await currentUser(req, env, now);
  if (p === "/api/auth/me" && req.method === "GET") {
    if (!user) return fail("unauthorized", 401);
    const sc = await userScopes(env, user.id);
    for (const x of sc) { // اسم النطاق للعرض فقط (جامعة/كلية/قسم/مرحلة)
      try {
        const q = { university: "SELECT name_ar AS n FROM universities WHERE id=?", college: "SELECT name_ar AS n FROM colleges WHERE id=?",
          department: "SELECT name_ar AS n FROM departments WHERE id=?", stage: "SELECT d.name_ar || ' · المرحلة ' || st.number AS n FROM stages st JOIN departments d ON d.id=st.department_id WHERE st.id=?" }[x.type];
        if (q) x.label = (await env.DB.prepare(q).bind(x.node_id).first())?.n || "";
        if (x.type === "stage") {
          const st = await env.DB.prepare("SELECT number, department_id FROM stages WHERE id=?").bind(x.node_id).first();
          if (st) { x.stage_number = st.number; x.department_id = st.department_id; }
        }
      } catch (e) { x.label = ""; }
    }
    const cred = await credentialOf(env, user.id);
    return json({ ok: true, user: { ...publicUser(user), method: cred ? "password" : "google", login: cred ? cred.login : "", must_change: !!(cred && cred.must_change), scopes: sc, admin: await isGlobalAdmin(user, env), owner: isAdminUser(user, env) } });
  }
  if (!user) return fail("unauthorized", 401);

  if (p === "/api/auth/delete" && req.method === "POST") return deleteAccount(req, env, user, String(opts.ip || "unknown"), now);
  if (p.startsWith("/api/auth/password")) return (await handlePassword(req, env, p, user, { ip: opts.ip, now })) || fail("not_found", 404);
  if (p === "/api/auth/sessions/revoke" && req.method === "POST") return revokeOthers(req, env, user);
  if (p === "/api/auth/ping" && req.method === "POST") return ping(req, env, user, now);
  if (p === "/api/auth/global-admins") return handleGlobalAdmins(req, env, user);

  if (p === "/api/sync" && req.method === "GET") return syncGet(user, env);
  if (p === "/api/sync" && req.method === "PUT") return syncPut(req, user, env);

  if (isAnn && req.method === "POST") {
    if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
    return p === "/api/announcements" ? announcementAdd(req, user, env, now, opts.waitUntil) : announcementDelete(req, env);
  }

  if (p === "/api/auth/scopes" || p === "/api/auth/scope" || p.startsWith("/api/auth/rep-request")) {
    const r = await handleScopes(req, env, user, p);
    if (r) return r;
  }

  if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
  if (p === "/api/auth/users" && req.method === "GET") return adminUsers(env);
  if (p === "/api/auth/user" && req.method === "POST") return adminUpdate(req, env, user);
  if (p === "/api/auth/user/delete" && req.method === "POST") return adminDelete(req, env, user);
  return fail("not_found", 404);
}
