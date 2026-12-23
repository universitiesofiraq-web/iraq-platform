// functions/_lib/push.js — الإشعارات على الهاتف (Web Push) بلا مكتبات: Web Crypto فقط (RFC 8291 وRFC 8292).
// متغيرات Cloudflare: VAPID_PUBLIC_KEY، VAPID_PRIVATE_KEY (سرّ)، VAPID_SUBJECT (mailto: أو https:).
//   اختياري: PUSH_BATCH (حجم الدفعة، الأصل 8 لأن الخطة المجانية تعطي 10ms معالجة للطلب والحد 40)، PUSH_DRAIN_KEY (سرّ لمجدول خارجي يفرّغ الطابور).
// المسارات: GET key | GET,POST prefs | POST subscribe, unsubscribe, test, drain (كلها تحت /api/push/).
//
// حدود الخطة المجانية: 50 طلباً خارجياً و10ms معالجة لكل استدعاء. لذلك كل إشعار يُسجَّل في push_jobs ثم تُرسل
// دفعة واحدة، والباقي يُرسل مع الإشعارات التالية ونداءات /api/push/drain (صفحات الطلاب وصفحة الناشر).
// المؤشر يتحرّك قبل الإرسال: لا يصل الإشعار مرتين، لكن فشل خدمة الإشعارات المؤقت لا يُعاد.
import { currentUser as sessionUser, readCookie } from "./auth.js";
import { sameOriginStrict } from "./origin.js";

/* العقد المشترك لكل الميزات (لا تغيّره):
   notify(env, { kind, title, body, url, tag, audience: { user_ids?, stage_ids?, department_id? }, exclude? })
   kind: "lecture" | "announcement" | "exam" | "timetable" | "message" | "grade".
   لا يرمي خطأ أبداً، ولا يفعل شيئاً إن لم تُضبط مفاتيح VAPID. استدعِه داخل waitUntil، ومرتين على الأكثر في الطلب الواحد.
   إضافات اختيارية: audience.all (كل المنصة)، audience.verified (المؤكَّدون فقط)، subject_id (لاحترام كتم المادة)، by. */
export const KINDS = ["lecture", "announcement", "exam", "timetable", "message", "grade"];

const enc = new TextEncoder();
const HOUR = 3600 * 1000;
const MAX_DEVICES = 10;
const EXPIRES = { message: 12 * HOUR };
const DEDUPE = 10 * 60 * 1000;
const batchSize = (env) => Math.min(40, Math.max(1, Math.floor(Number(env.PUSH_BATCH)) || 8));
const cut = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
async function sha(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function b64u(bytes) {
  let s = ""; const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function concat(...parts) {
  const len = parts.reduce((n, p) => n + p.length, 0), out = new Uint8Array(len);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

/* ---------- VAPID (RFC 8292) ---------- */
export function vapidReady(env) {
  try { return unb64u(env.VAPID_PUBLIC_KEY || "").length === 65 && unb64u(env.VAPID_PRIVATE_KEY || "").length === 32; } catch { return false; }
}
async function vapidKey(env) {
  const pub = unb64u(env.VAPID_PUBLIC_KEY);
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY, ext: true };
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
export async function vapidHeader(env, endpoint, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "https://iraq-platform.pages.dev" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await vapidKey(env), enc.encode(head + "." + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

/* ---------- تشفير الرسالة (RFC 8291, aes128gcm) ---------- */
export async function encryptPayload(p256dh, authSecret, plaintext, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const uaPublic = unb64u(p256dh), auth = unb64u(authSecret);
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const data = concat(typeof plaintext === "string" ? enc.encode(plaintext) : plaintext, new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, data));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/* خدمات الإشعارات المعروفة فقط: العنوان يأتي من المتصفح، فلا يُسمح للخادم بطلب أي عنوان آخر */
const HOSTS = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/];
export function validEndpoint(value) {
  if (typeof value !== "string" || value.length > 1000) return false;
  let u; try { u = new URL(value); } catch { return false; }
  return u.protocol === "https:" && !u.port && !u.username && !u.password && HOSTS.some((h) => h.test(u.hostname));
}

/* إرسال لاشتراك واحد. يعيد رمز الحالة (0 = خطأ شبكة) */
async function sendOne(env, sub, job, vapid, fetchImpl) {
  if (!validEndpoint(sub.endpoint)) return 410;
  try {
    const origin = new URL(sub.endpoint).origin;
    if (!vapid.has(origin)) vapid.set(origin, vapidHeader(env, sub.endpoint)); // توقيع واحد لكل خدمة في الدفعة
    const headers = {
      "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(job.ttl),
      urgency: job.kind === "message" || job.kind === "exam" ? "high" : "normal", authorization: await vapid.get(origin)
    };
    if (job.topic) headers.topic = job.topic;
    const r = await fetchImpl(sub.endpoint, {
      method: "POST", headers, redirect: "manual", signal: AbortSignal.timeout(8000),
      body: await encryptPayload(sub.p256dh, sub.auth, job.payload)
    });
    return r.status;
  } catch { return 0; }
}

async function deliver(env, rows, job, fetchImpl) {
  const vapid = new Map(), ok = [], gone = [];
  let failed = 0;
  await Promise.all(rows.map(async (s) => {
    const st = await sendOne(env, s, job, vapid, fetchImpl);
    if (st >= 200 && st < 300) ok.push(s.id); else if (st === 404 || st === 410) gone.push(s.id); else failed++;
  }));
  const writes = [];
  if (ok.length) writes.push(env.DB.prepare("UPDATE push_subs SET last_ok=? WHERE id IN (SELECT value FROM json_each(?))").bind(Date.now(), JSON.stringify(ok)));
  if (gone.length) writes.push(env.DB.prepare("DELETE FROM push_subs WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(gone)));
  if (job.id) writes.push(env.DB.prepare("UPDATE push_jobs SET sent=sent+?, failed=failed+? WHERE id=?").bind(ok.length, failed, job.id));
  if (writes.length) await env.DB.batch(writes);
  return { sent: ok.length, failed, removed: gone.length };
}

/* ---------- الجمهور ---------- */
const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, 5000).sort((a, b) => a - b);
function cleanAudience(msg) {
  const a = msg.audience || {}, out = {};
  if (a.all === true) out.all = true;
  const users = ids(a.user_ids), stages = ids(a.stage_ids), [dep] = ids([a.department_id]);
  if (users.length) out.user_ids = users;
  if (stages.length) out.stage_ids = stages;
  if (dep) out.department_id = dep;
  if (!Object.keys(out).length) return null;
  // تبليغ المرحلة يقرؤه من أكّد الممثل عضويته فقط، فلا يصل نصّه إلى غيره
  if (a.verified === true || (msg.kind === "announcement" && !out.all && (stages.length || dep))) out.verified = true;
  const ex = ids([].concat(msg.exclude ?? []));
  if (ex.length) out.exclude = ex;
  return out;
}
function audienceSql(kind, a, subjectId, now) {
  const args = [now], who = [];
  if (a.all) who.push("1=1");
  if (a.user_ids) { who.push("s.user_id IN (SELECT value FROM json_each(?))"); args.push(JSON.stringify(a.user_ids)); }
  const verified = a.verified ? " AND EXISTS (SELECT 1 FROM student_verification v WHERE v.user_id=p.user_id AND v.stage_id=p.stage_id)" : "";
  if (a.stage_ids) { who.push("s.user_id IN (SELECT p.user_id FROM user_profile p WHERE p.stage_id IN (SELECT value FROM json_each(?))" + verified + ")"); args.push(JSON.stringify(a.stage_ids)); }
  if (a.department_id) { who.push("s.user_id IN (SELECT p.user_id FROM user_profile p JOIN stages st ON st.id=p.stage_id WHERE st.department_id=?" + verified + ")"); args.push(a.department_id); }
  let sql = "FROM push_subs s JOIN sessions ses ON ses.token_hash=s.session_hash AND ses.user_id=s.user_id AND ses.expires_at>? " +
    "JOIN users u ON u.id=s.user_id AND u.active=1 LEFT JOIN push_prefs pf ON pf.user_id=s.user_id WHERE (" + who.join(" OR ") + ")";
  if (a.exclude) { sql += " AND s.user_id NOT IN (SELECT value FROM json_each(?))"; args.push(JSON.stringify(a.exclude)); }
  if (KINDS.includes(kind)) sql += " AND COALESCE(pf." + kind + ",1)=1"; // الاسم من القائمة الثابتة فقط
  if (subjectId) { sql += " AND NOT EXISTS (SELECT 1 FROM json_each(COALESCE(pf.muted_subjects,'[]')) WHERE value=?)"; args.push(subjectId); }
  return { sql, args };
}
/* عدد الأجهزة التي سيصلها الإشعار (يُعرض لمن ينشر التبليغ) */
export async function audienceCount(env, msg) {
  const a = env.DB && vapidReady(env) && cleanAudience(msg);
  if (!a) return 0;
  const q = audienceSql(msg.kind, a, msg.subject_id, Date.now());
  return (await env.DB.prepare("SELECT COUNT(*) AS n " + q.sql).bind(...q.args).first()).n;
}

/* ---------- الطابور ---------- */
/* رابط داخلي فقط */
function safeUrl(u) {
  const s = String(u || "").trim();
  return s && s.length <= 300 && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[/\\]{2}/.test(s) && !/[\u0000-\u001f\\]/.test(s) ? s : "platform.html";
}
/* يسجّل الإشعار بلا إرسال. يعيد { id } أو null (مكرر، بلا جمهور، أو الخدمة غير مضبوطة) */
export async function enqueue(env, msg, now = Date.now()) {
  if (!env.DB || !vapidReady(env) || !msg || !KINDS.includes(msg.kind)) return null;
  const audience = cleanAudience(msg), title = cut(msg.title, 120);
  if (!audience || !title) return null;
  const tag = cut(msg.tag, 80), to = JSON.stringify(audience);
  const message = { title, body: cut(msg.body, 240), url: safeUrl(msg.url), tag: tag || msg.kind, kind: msg.kind, ts: now };
  if (Array.isArray(msg.actions)) message.actions = msg.actions.slice(0, 2).map((x) => ({ action: cut(x.action, 20), title: cut(x.title, 40), url: safeUrl(x.url) }));
  const { ts, ...same } = message;
  const hash = await sha(JSON.stringify([same, to])), payload = JSON.stringify(message);
  if (msg.kind !== "message") {
    const dup = await env.DB.prepare("SELECT 1 AS x FROM push_jobs WHERE hash=? AND created_at>?").bind(hash, now - DEDUPE).first();
    if (dup) return null;
  }
  if (tag) { // إشعار بالوسم نفسه لم يبدأ إرساله: يُحدَّث نصّه بدل إرسال اثنين
    const row = await env.DB.prepare("SELECT id FROM push_jobs WHERE done=0 AND cursor=0 AND kind=? AND tag=? AND audience=? AND expires_at>? LIMIT 1").bind(msg.kind, tag, to, now).first();
    if (row) {
      const r = await env.DB.prepare("UPDATE push_jobs SET payload=?, hash=? WHERE id=? AND done=0 AND cursor=0").bind(payload, hash, row.id).run();
      if (r.meta.changes) return { id: row.id };
    }
  }
  const [r] = await env.DB.batch([
    env.DB.prepare("INSERT INTO push_jobs (kind,tag,hash,payload,audience,subject_id,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(msg.kind, tag, hash, payload, to, ids([msg.subject_id])[0] || null, ids([msg.by])[0] || null, now, now + (EXPIRES[msg.kind] || 24 * HOUR)),
    env.DB.prepare("DELETE FROM push_jobs WHERE created_at<?").bind(now - 7 * 24 * HOUR),
    // تنظيف اشتراكات انتهت جلستها (مسح كامل للجدول، فيُكتفى به مع التبليغات)
    ...(msg.kind === "announcement" ? [env.DB.prepare("DELETE FROM push_subs WHERE NOT EXISTS (SELECT 1 FROM sessions x WHERE x.token_hash=push_subs.session_hash)")] : [])
  ]);
  return { id: Number(r.meta.last_row_id) };
}

/* يأخذ الدفعة التالية من مهمة ويرسلها. تحريك المؤشر مشروط، فلا تأخذ عمليتان الدفعة نفسها */
async function runChunk(env, job, limit, now, fetchImpl) {
  const q = audienceSql(job.kind, JSON.parse(job.audience), job.subject_id, now);
  const rows = (await env.DB.prepare("SELECT s.id, s.endpoint, s.p256dh, s.auth " + q.sql + " AND s.id>? ORDER BY s.id LIMIT ?").bind(...q.args, job.cursor, limit).all()).results || [];
  const done = rows.length < limit ? 1 : 0;
  const claim = await env.DB.prepare("UPDATE push_jobs SET cursor=?, done=? WHERE id=? AND cursor=? AND done=0")
    .bind(rows.length ? rows[rows.length - 1].id : job.cursor, done, job.id, job.cursor).run();
  if (!claim.meta.changes) return { taken: rows.length || 1, sent: 0, failed: 0, removed: 0 };
  if (!rows.length) return { taken: 0, sent: 0, failed: 0, removed: 0 };
  const r = await deliver(env, rows, {
    id: job.id, kind: job.kind, payload: job.payload, ttl: Math.max(60, Math.floor((job.expires_at - now) / 1000)),
    topic: job.tag ? (await sha(job.tag)).slice(0, 32) : ""
  }, fetchImpl);
  return { taken: rows.length, ...r };
}
/* يفرّغ دفعة واحدة على الأكثر؛ first = مهمة تُقدَّم على غيرها */
export async function drain(env, { first = 0, now = Date.now(), fetchImpl = fetch } = {}) {
  let left = batchSize(env);
  const total = { sent: 0, failed: 0, removed: 0 };
  const jobs = (await env.DB.prepare("SELECT * FROM push_jobs WHERE done=0 AND expires_at>? ORDER BY (id=?) DESC, id LIMIT 5").bind(now, first).all()).results || [];
  for (const job of jobs) {
    if (left < 1) break;
    const r = await runChunk(env, job, left, now, fetchImpl);
    left -= r.taken;
    for (const k of Object.keys(total)) total[k] += r[k];
  }
  const more = !!(await env.DB.prepare("SELECT 1 AS x FROM push_jobs WHERE done=0 AND expires_at>? LIMIT 1").bind(now).first());
  return { ...total, more };
}

export async function notify(env, msg, fetchImpl) {
  try {
    const job = await enqueue(env, msg);
    return job ? await drain(env, { first: job.id, fetchImpl: fetchImpl || fetch }) : { sent: 0 };
  } catch (e) {
    console.error("push", String(e && e.message).slice(0, 200));
    return { sent: 0 };
  }
}

/* إرسال مباشر إلى أجهزة حساب واحد (زر الاختبار) */
export async function sendTest(env, user, fetchImpl = fetch) {
  const q = audienceSql("test", { user_ids: [user.id] }, null, Date.now());
  const rows = (await env.DB.prepare("SELECT s.id, s.endpoint, s.p256dh, s.auth " + q.sql + " LIMIT " + MAX_DEVICES).bind(...q.args).all()).results || [];
  const payload = JSON.stringify({ title: "إشعارات دفعتنا تعمل", body: "وصل هذا الإشعار إلى أجهزتك أنت فقط.", url: "platform.html", tag: "test", kind: "test", ts: Date.now() });
  return { devices: rows.length, ...(await deliver(env, rows, { kind: "test", payload, ttl: 300, topic: "" }, fetchImpl)) };
}

/* ---------- المسارات ---------- */
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
async function readJson(req) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) return null;
  try { const t = await req.text(); const b = t.length > 8000 ? null : JSON.parse(t); return b && typeof b === "object" ? b : null; } catch { return null; }
}
const parseList = (s) => { try { return ids(JSON.parse(s)); } catch { return []; } };

async function readPrefs(env, user) {
  const [row, subjects, devices] = await Promise.all([
    env.DB.prepare("SELECT * FROM push_prefs WHERE user_id=?").bind(user.id).first(),
    env.DB.prepare("SELECT sb.id, sb.name_ar, sb.name_en, t.number AS term FROM user_profile p JOIN terms t ON t.stage_id=p.stage_id JOIN subjects sb ON sb.term_id=t.id WHERE p.user_id=? ORDER BY t.number, sb.name_ar LIMIT 100").bind(user.id).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?").bind(user.id).first()
  ]);
  return json({ ok: true, kinds: Object.fromEntries(KINDS.map((k) => [k, !row || !!row[k]])), muted_subjects: row ? parseList(row.muted_subjects) : [], subjects: subjects.results || [], devices: devices.n });
}
async function writePrefs(env, user, b) {
  if (!b || !b.kinds || typeof b.kinds !== "object") return fail("bad_request", 400);
  const muted = ids(b.muted_subjects).slice(0, 200);
  await env.DB.prepare("INSERT INTO push_prefs (user_id," + KINDS.join(",") + ",muted_subjects,updated_at) VALUES (?" + ",?".repeat(KINDS.length + 2) + ") ON CONFLICT(user_id) DO UPDATE SET " +
    KINDS.concat("muted_subjects", "updated_at").map((k) => k + "=excluded." + k).join(","))
    .bind(user.id, ...KINDS.map((k) => (b.kinds[k] === false ? 0 : 1)), JSON.stringify(muted), Date.now()).run();
  return readPrefs(env, user);
}
async function subscribe(req, env, user, b) {
  if (!b || !validEndpoint(b.endpoint) || !b.keys) return fail("bad_request", 400);
  const p256dh = String(b.keys.p256dh || ""), auth = String(b.keys.auth || "");
  try { const k = unb64u(p256dh); if (k.length !== 65 || k[0] !== 4 || unb64u(auth).length !== 16) return fail("bad_request", 400); } catch { return fail("bad_request", 400); }
  await env.DB.batch([
    env.DB.prepare("INSERT INTO push_subs (endpoint,p256dh,auth,user_id,session_hash,created_at) VALUES (?,?,?,?,?,?) " +
      "ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, user_id=excluded.user_id, session_hash=excluded.session_hash")
      .bind(b.endpoint, p256dh, auth, user.id, await sha(readCookie(req)), Date.now()),
    env.DB.prepare("DELETE FROM push_subs WHERE user_id=?1 AND id NOT IN (SELECT id FROM push_subs WHERE user_id=?1 ORDER BY (endpoint=?2) DESC, id DESC LIMIT " + MAX_DEVICES + ")").bind(user.id, b.endpoint)
  ]);
  return json({ ok: true });
}

export async function handlePush(req, env, opts = {}) {
  const p = new URL(req.url).pathname.replace(/\/+$/, "");
  if (!p.startsWith("/api/push/")) return null;
  const op = p.slice(10), get = req.method === "GET", fetchImpl = opts.pushFetch || fetch;
  const ready = !!env.DB && vapidReady(env);
  if (op === "key" && get) return json({ ok: true, ready, publicKey: ready ? env.VAPID_PUBLIC_KEY : "" });
  if (!["prefs", "subscribe", "unsubscribe", "test", "drain"].includes(op)) return fail("not_found", 404);
  if (get ? op !== "prefs" : req.method !== "POST") return fail("method_not_allowed", 405);
  try {
    // مجدول خارجي (cron) بسرّ خاص، بلا حساب
    if (ready && op === "drain" && String(env.PUSH_DRAIN_KEY || "").length >= 16 && (await sha(req.headers.get("x-push-drain-key") || "")) === (await sha(env.PUSH_DRAIN_KEY))) return json({ ok: true, ...(await drain(env, { fetchImpl })) });
    if (!get && !sameOriginStrict(req)) return fail("forbidden", 403);
    const user = await (opts.currentUser || sessionUser)(req, env);
    if (!user) return fail("unauthorized", 401);
    if (!ready) return fail("not_configured", 503);
    if (op === "prefs") return get ? readPrefs(env, user) : writePrefs(env, user, await readJson(req));
    const b = await readJson(req);
    if (op === "subscribe") return subscribe(req, env, user, b);
    if (op === "unsubscribe") {
      if (!b || typeof b.endpoint !== "string") return fail("bad_request", 400);
      await env.DB.prepare("DELETE FROM push_subs WHERE endpoint=? AND user_id=?").bind(b.endpoint, user.id).run();
      return json({ ok: true });
    }
    if (op === "test") {
      const now = Date.now();
      const r = await env.DB.prepare("INSERT INTO push_prefs (user_id,last_test_at) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET last_test_at=excluded.last_test_at WHERE push_prefs.last_test_at<?").bind(user.id, now, now - 30000).run();
      if (!r.meta.changes) return fail("slow_down", 429);
      return json({ ok: true, ...(await sendTest(env, user, fetchImpl)) });
    }
    // drain: يدفع الطابور دفعة واحدة. من نشر الإشعار يرى عدد من وصلهم، وغيره يعرف فقط هل بقي شيء
    const r = await drain(env, { first: ids([b && b.job])[0] || 0, fetchImpl });
    const job = b && b.job ? await env.DB.prepare("SELECT sent, failed, done FROM push_jobs WHERE id=? AND created_by=?").bind(Number(b.job) || 0, user.id).first() : null;
    return json({ ok: true, more: r.more, ...(job ? { job: { sent: job.sent, failed: job.failed, done: !!job.done } } : {}) });
  } catch (e) {
    console.error("push", String(e && e.message).slice(0, 200));
    return fail(/no such table/i.test(String(e && e.message)) ? "not_configured" : "server", 503);
  }
}
