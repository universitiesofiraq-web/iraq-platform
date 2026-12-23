// functions/_lib/assistant_limits.js — حد أسئلة المساعد لكل طالب، وطلب زيادته. منقول من ميدكسا.
//   GET  /api/assistant/limits?q=&ids=            (مشرف المنصة)  → { base, max, limits, found, of, requests }
//   POST /api/assistant/limits                    (مشرف المنصة)  → { user_id, daily | open | reset } أو { request_id, decision, daily | open }
//   GET|POST /api/assistant/limit-request         (صاحب الحساب)  → آخر طلب له / إرسال طلب بعد نفاد أسئلته
// لا أحد في ai_limits = الحد العام للجميع. حد أعلى أو «مفتوح» لا يتجاوز حدود المزوّدين المجانية للموقع كله (assistant_usage.js).
import { sameOriginOrAbsent } from "./origin.js";
import { isGlobalAdmin } from "./scope.js";
import { adminAudit } from "./admin_audit.js";
import { notify } from "./push.js";

export const LIMIT_MAX = 500;
const NO_CAP = 1000000000;
export const baseLimit = (env) => (Number(env.DAILY_QUOTA_UNITS) > 0 ? Number(env.DAILY_QUOTA_UNITS) : 50);
const USED = "SELECT COALESCE(SUM(units),0) FROM ai_quota_ledger WHERE user_id = CAST(u.id AS TEXT) AND day_key = ? AND status IN ('reserved','committed')";
const UNAME = "(SELECT name FROM usernames WHERE user_id = u.id AND released_at IS NULL)";

export async function userLimit(env, uid) {
  try { return await env.DB.prepare("SELECT daily, open FROM ai_limits WHERE user_id = ?").bind(Number(uid)).first(); } catch { return null; } // الجدول لم يُنشأ بعد
}
// الحد الفعلي لطالب: { daily: رقم للمقارنة في الحجز، open, personal }
export async function effectiveLimit(env, uid) {
  const r = await userLimit(env, uid);
  if (r && r.open) return { daily: NO_CAP, open: true, personal: true };
  if (r && r.daily != null) return { daily: Number(r.daily), open: false, personal: true };
  return { daily: baseLimit(env), open: false, personal: false };
}

export async function listLimits(env, { q, day, ids = [] }) {
  const set = (await env.DB.prepare("SELECT u.id, u.name, " + UNAME + " AS username, l.daily, l.open, (" + USED + ") AS used FROM ai_limits l JOIN users u ON u.id = l.user_id ORDER BY l.updated_at DESC LIMIT 200").bind(day).all()).results || [];
  const term = String(q || "").trim().replace(/^@/, "").replace(/[%_\\]/g, "").slice(0, 40);
  let found = [];
  if (term.length >= 2) {
    const like = "%" + term + "%";
    found = (await env.DB.prepare("SELECT u.id, u.name, " + UNAME + " AS username, (" + USED + ") AS used, (SELECT daily FROM ai_limits WHERE user_id = u.id) AS daily, (SELECT open FROM ai_limits WHERE user_id = u.id) AS open FROM users u WHERE u.active = 1 AND (u.name LIKE ? OR u.id IN (SELECT user_id FROM usernames WHERE released_at IS NULL AND name LIKE ?)) ORDER BY u.name LIMIT 12").bind(day, like, like).all()).results || [];
  }
  const row = (r) => ({ id: r.id, name: r.name, username: r.username || null, used: Number(r.used || 0), daily: r.open || r.daily == null ? null : Number(r.daily), open: !!r.open, custom: r.open != null || r.daily != null });
  let of = [];
  if (ids.length) of = (await env.DB.prepare("SELECT user_id AS id, daily, open FROM ai_limits WHERE user_id IN (" + ids.map(() => "?").join(",") + ")").bind(...ids).all()).results || [];
  return { ok: true, base: baseLimit(env), max: LIMIT_MAX, limits: set.map(row), found: found.map(row), of: of.map((r) => ({ id: r.id, daily: r.open || r.daily == null ? null : Number(r.daily), open: !!r.open })) };
}

export async function setLimit(env, b, { by, now }) {
  const uid = Number(b.user_id);
  if (!Number.isInteger(uid) || uid <= 0 || !(await env.DB.prepare("SELECT 1 FROM users WHERE id = ?").bind(uid).first())) return { ok: false, error: "bad_user" };
  if (b.reset === true) { await env.DB.prepare("DELETE FROM ai_limits WHERE user_id = ?").bind(uid).run(); return { ok: true, user_id: uid, daily: baseLimit(env), open: false, custom: false }; }
  const put = "INSERT INTO ai_limits(user_id, daily, open, set_by, updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET daily = excluded.daily, open = excluded.open, set_by = excluded.set_by, updated_at = excluded.updated_at";
  if (b.open === true) { await env.DB.prepare(put).bind(uid, null, 1, by, now).run(); return { ok: true, user_id: uid, daily: null, open: true, custom: true }; }
  const d = Number(b.daily);
  if (!Number.isInteger(d) || d < 1 || d > LIMIT_MAX) return { ok: false, error: "bad_daily", max: LIMIT_MAX };
  await env.DB.prepare(put).bind(uid, d, 0, by, now).run();
  return { ok: true, user_id: uid, daily: d, open: false, custom: true };
}

/* ---------- طلب زيادة الحد: يرسله الطالب حين تنفد أسئلته، والمشرف وحده يقرر. طلب واحد في اليوم ولا يغيّر شيئاً بنفسه ---------- */
const reqRow = (r) => (r ? { id: r.id, status: r.status, day: r.day_key, note: r.note || "", granted: r.granted_open || r.granted == null ? null : Number(r.granted), open: !!r.granted_open, created_at: r.created_at, handled_at: r.handled_at || null } : null);
export async function myRequest(env, uid) {
  try { return reqRow(await env.DB.prepare("SELECT * FROM ai_limit_requests WHERE user_id = ? ORDER BY id DESC LIMIT 1").bind(Number(uid)).first()); } catch { return null; }
}
// آخر طلب خلال 3 أيام، حتى يرى الطالب أنه أُرسل وما قُرر فيه
export async function recentRequest(env, uid, now) {
  const r = await myRequest(env, uid);
  return r && (r.status === "open" || (r.handled_at || r.created_at) > now - 3 * 864e5) ? r : null;
}
export async function createRequest(env, user, { day, used, limit, note, now }) {
  if (limit.open || used < limit.daily) return { ok: false, error: "not_out", message: "يمكنك طلب الزيادة بعد أن تنفد أسئلتك اليوم." };
  const clean = String(note == null ? "" : note).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  const r = await env.DB.prepare("INSERT OR IGNORE INTO ai_limit_requests(user_id, day_key, note, status, created_at) VALUES(?,?,?, 'open', ?)").bind(user.id, day, clean, now).run();
  const mine = await myRequest(env, user.id);
  return r.meta && r.meta.changes ? { ok: true, request: mine, created: true } : { ok: true, request: mine, already: true };
}
export async function listRequests(env, now) {
  const rows = (await env.DB.prepare("SELECT r.*, u.name, " + UNAME + " AS username FROM ai_limit_requests r JOIN users u ON u.id = r.user_id WHERE r.status = 'open' OR r.handled_at > ? ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 50").bind(now - 7 * 864e5).all()).results || [];
  return rows.map((r) => ({ ...reqRow(r), user_id: r.user_id, name: r.name, username: r.username || null }));
}
// قرار المشرف: approve مع daily أو open، أو refuse. القبول يضبط الحد بالطريقة نفسها التي يضبطه بها يدوياً
export async function decideRequest(env, b, { by, now }) {
  const id = Number(b.request_id);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "bad_request_id" };
  const r = await env.DB.prepare("SELECT * FROM ai_limit_requests WHERE id = ?").bind(id).first();
  if (!r) return { ok: false, error: "bad_request_id" };
  if (r.status !== "open") return { ok: false, error: "already_decided", request: reqRow(r) };
  let set = null;
  if (b.decision === "approve") {
    set = await setLimit(env, { user_id: r.user_id, daily: b.daily, open: b.open === true }, { by, now });
    if (!set.ok) return set;
    await env.DB.prepare("UPDATE ai_limit_requests SET status = 'approved', granted = ?, granted_open = ?, handled_at = ?, handled_by = ? WHERE id = ? AND status = 'open'").bind(set.open ? null : set.daily, set.open ? 1 : 0, now, by, id).run();
  } else if (b.decision === "refuse") {
    await env.DB.prepare("UPDATE ai_limit_requests SET status = 'refused', handled_at = ?, handled_by = ? WHERE id = ? AND status = 'open'").bind(now, by, id).run();
  } else return { ok: false, error: "bad_decision" };
  return { ok: true, request: reqRow(await env.DB.prepare("SELECT * FROM ai_limit_requests WHERE id = ?").bind(id).first()), limit: set, user_id: r.user_id };
}

/* مشرفو المنصة (لإشعارهم بطلب جديد): من ADMIN_EMAILS ومن فوّضهم المالك */
async function adminIds(env) {
  const emails = String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10);
  const rows = (await env.DB.prepare("SELECT id FROM users WHERE active = 1 AND (lower(email) IN (SELECT value FROM json_each(?)) OR id IN (SELECT user_id FROM global_admins WHERE active = 1)) LIMIT 10").bind(JSON.stringify(emails)).all()).results || [];
  return rows.map((r) => r.id);
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
const fail = (error, status, message) => json({ ok: false, error, message }, status);
const body = async (req) => { let b = null; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { /* فارغ */ } return b && typeof b === "object" && !Array.isArray(b) ? b : {}; };

// c: { user, now, day, used(): أسئلة صاحب الحساب اليوم, waitUntil, fetch }
export async function handleLimits(p, url, req, env, c) {
  const { user, now, day } = c, later = c.waitUntil || (() => {});
  const push = (ids, msg) => later((async () => { if (ids.length) await notify(env, { kind: "announcement", audience: { user_ids: ids }, ...msg }, c.fetch); })().catch(() => null));
  if (p === "/api/assistant/limit-request") {
    if (req.method === "GET") return json({ ok: true, request: await myRequest(env, user.id) });
    if (req.method !== "POST") return fail("not_found", 404);
    if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
    const b = await body(req);
    const out = await createRequest(env, user, { day, used: await c.used(), limit: await effectiveLimit(env, user.id), note: b.note, now });
    if (out.created) push(await adminIds(env).catch(() => []), { title: "طلب زيادة أسئلة المساعد", body: "طالب نفدت أسئلته اليوم ويطلب حداً أعلى.", url: "admin.html?view=accounts", tag: "ai-limit-request-" + out.request.id });
    return json(out, out.ok ? 200 : 400);
  }
  if (p !== "/api/assistant/limits") return null;
  if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
  if (req.method === "GET") {
    const ids = String(url.searchParams.get("ids") || "").split(",").map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 90);
    return json({ ...(await listLimits(env, { q: url.searchParams.get("q"), day, ids })), requests: await listRequests(env, now) });
  }
  if (req.method !== "POST") return fail("not_found", 404);
  if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
  const b = await body(req), decide = b.request_id != null;
  const out = decide ? await decideRequest(env, b, { by: user.id, now }) : await setLimit(env, b, { by: user.id, now });
  if (out.ok) {
    await adminAudit(env, user.id, out.user_id, decide ? "ai_limit_request" : "ai_limit", decide ? { decision: b.decision, daily: out.limit ? out.limit.daily : null, open: !!(out.limit && out.limit.open) } : { daily: out.daily, open: out.open, reset: !out.custom }, now);
    if (decide) push([out.user_id], b.decision === "approve"
      ? { title: "قُبل طلبك لزيادة أسئلة المساعد", body: out.limit.open ? "صارت أسئلتك بلا حد شخصي." : "صار حدك " + out.limit.daily + " سؤالاً يومياً.", url: "assistant.html", tag: "ai-limit-" + out.request.id }
      : { title: "طلب زيادة أسئلة المساعد", body: "لم يُقبل طلبك هذه المرة، ويبقى حدك كما هو.", url: "assistant.html", tag: "ai-limit-" + out.request.id });
  }
  return json(out, out.ok ? 200 : 400);
}
