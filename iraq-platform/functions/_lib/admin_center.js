/* functions/_lib/admin_center.js — مركز الحسابات: بحث وتصفية وتفاصيل ونشاط وسجل وتصدير وإشعار مجموعة.
   GET  /api/admin/center/stats | accounts | account?id= | export | audit | push
   POST /api/admin/center/signout {id} | notify {type?,id?,user_id?,title,body,preview?}
   POST /api/activity {mode}   نبضة نشاط من صاحب الحساب
   المشرف العام يرى كل الحسابات. ممثل النطاق يمرّر type وid ويرى طلاب نطاقه فقط: الاسم والمرحلة والتأكيد وآخر يوم دخول،
   بلا بريد ولا أجهزة ولا جلسات ولا سجل ولا تصدير. لا درجات ولا رسائل ولا نص كتبه الطالب لأحد: أعداد وتواريخ فقط. */
import { currentUser as sessionUser, announcePush } from "./auth.js";
import { isAdminUser, isGlobalAdmin, policy } from "./scope.js";
import { audienceCount, vapidReady } from "./push.js";
import { adminAudit } from "./admin_audit.js";
import { sameOriginStrict } from "./origin.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
const DAY = 86400000, PAGE = 30, EXPORT_MAX = 5000, NOTIFY_PER_HOUR = 10;
const positive = (v) => Number.isSafeInteger(v) && v > 0;
const TYPES = { university: "un.id", college: "c.id", department: "d.id", stage: "st.id" };
const dayOf = (t) => new Date(t + 3 * 3600000).toISOString().slice(0, 10); // يوم بغداد
async function readJson(req) { try { const b = await req.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; } }
const admins = (env) => JSON.stringify(String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean));

/* ---------- النشاط ---------- */
/* نبضة كل 5 دقائق والصفحة ظاهرة: يُضاف الوقت الفعلي بين نبضتين متتاليتين فقط، فلا يزيده إرسال متكرر (12 كتابة في الساعة حداً) */
async function ping(req, env, user, now) {
  const b = await readJson(req), study = b && b.mode === "study" ? 1 : 0;
  const gap = "(excluded.last_at-user_activity.last_at)", add = `(CASE WHEN ${gap}<=360000 THEN ${gap}/1000 ELSE 0 END)`;
  await env.DB.prepare(`INSERT INTO user_activity (user_id,day,site_s,study_s,last_at) VALUES (?,?,0,0,?) ON CONFLICT(user_id,day) DO UPDATE SET site_s=site_s+${add}, study_s=study_s+${study}*${add}, last_at=excluded.last_at WHERE ${gap}>=240000`)
    .bind(user.id, dayOf(now), now).run();
  return json({ ok: true });
}

/* ---------- القائمة ---------- */
const FROM = " FROM users u LEFT JOIN user_profile p ON p.user_id=u.id LEFT JOIN stages st ON st.id=p.stage_id LEFT JOIN departments d ON d.id=st.department_id LEFT JOIN colleges c ON c.id=d.college_id LEFT JOIN universities un ON un.id=c.university_id " +
  "LEFT JOIN student_verification v ON v.user_id=u.id AND v.stage_id=p.stage_id LEFT JOIN user_avatars av ON av.user_id=u.id";
const LAST = "(SELECT MAX(a.last_at) FROM user_activity a WHERE a.user_id=u.id)";
const HOURS = "(SELECT COALESCE(SUM(a.site_s),0) FROM user_activity a WHERE a.user_id=u.id)";
const IS_ADMIN = "(lower(u.email) IN (SELECT value FROM json_each(?)) OR EXISTS (SELECT 1 FROM global_admins g WHERE g.user_id=u.id AND g.active=1))";
const HAS = (level) => `EXISTS (SELECT 1 FROM scopes s WHERE s.user_id=u.id AND s.level='${level}')`;
const COLS = "u.id,u.name,u.email,u.active,u.created_at,un.name_ar AS university,c.name_ar AS college,d.name_ar AS department,st.number AS stage,(v.user_id IS NOT NULL) AS verified,CASE WHEN av.avatar IS NOT NULL THEN av.updated_at END AS avatar_at";
// البحث بلا حساسية للهمزات والتاء المربوطة والألف المقصورة
const FOLD = [["أ", "ا"], ["إ", "ا"], ["آ", "ا"], ["ة", "ه"], ["ى", "ي"]];
const fold = (s) => FOLD.reduce((t, [a, b]) => t.split(a).join(b), s.toLowerCase());
const FOLD_SQL = FOLD.reduce((t, [a, b]) => `replace(${t},'${a}','${b}')`, "lower(u.name)");

function filters(q, env, scope, now, full = !scope) {
  const w = ["u.email NOT LIKE 'deleted-%@deleted.invalid'"], a = [];
  if (scope) { w.push(TYPES[scope.type] + "=?"); a.push(scope.id); }
  if (!full) w.push("u.active=1");
  const text = fold(String(q.get("q") || "").trim().slice(0, 60)).replace(/[\\%_]/g, "\\$&");
  if (text) { w.push(!full ? `${FOLD_SQL} LIKE ? ESCAPE '\\'` : `(${FOLD_SQL} LIKE ? ESCAPE '\\' OR lower(u.email) LIKE ? ESCAPE '\\')`); a.push("%" + text + "%", ...(full ? ["%" + text + "%"] : [])); }
  const membership = q.get("membership");
  if (membership === "verified") w.push("v.user_id IS NOT NULL"); else if (membership === "pending") w.push("v.user_id IS NULL AND p.stage_id IS NOT NULL"); else if (membership === "none" && !scope) w.push("p.stage_id IS NULL");
  const seen = q.get("activity");
  if (seen === "week") { w.push(LAST + ">?"); a.push(now - 7 * DAY); }
  else if (seen === "away") { w.push(`(${LAST} IS NULL OR ${LAST}<?)`); a.push(now - 14 * DAY); }
  if (full) {
    const role = q.get("role"), status = q.get("status");
    if (role === "admin") { w.push(IS_ADMIN); a.push(admins(env)); }
    else if (role === "rep" || role === "uploader") w.push(HAS(role));
    else if (role === "student") { w.push("NOT " + IS_ADMIN, "NOT EXISTS (SELECT 1 FROM scopes s WHERE s.user_id=u.id)"); a.push(admins(env)); }
    if (status === "active" || status === "suspended") w.push("u.active=" + (status === "active" ? 1 : 0));
  }
  return { where: " WHERE " + w.join(" AND "), args: a };
}
const SORTS = { created: "u.id", name: "u.name COLLATE NOCASE", active: "last_at", hours: "site_s" };
function order(q, full) {
  const key = Object.hasOwn(SORTS, q.get("sort")) && !(!full && q.get("sort") === "hours") ? q.get("sort") : "created";
  return ` ORDER BY ${SORTS[key]} ${q.get("dir") === "asc" ? "ASC" : "DESC"}, u.id DESC`;
}
const adminShape = (r) => ({ id: r.id, name: r.name, email: r.email, active: !!r.active, role: r.is_admin ? "admin" : r.is_rep ? "rep" : r.is_uploader ? "uploader" : "student", created_at: r.created_at,
  university: r.university, college: r.college, department: r.department, stage: r.stage, verified: !!r.verified, avatar_at: r.avatar_at || null, last_at: r.last_at || null, site_s: r.site_s || 0 });
const repShape = (r) => ({ id: r.id, name: r.name, department: r.department, stage: r.stage, verified: !!r.verified, avatar_at: r.avatar_at || null, last_day: r.last_at ? dayOf(r.last_at) : null });

async function select(env, q, scope, now, limit, offset, full) {
  const f = filters(q, env, scope, now, full);
  const r = await env.DB.prepare(`SELECT ${COLS},${LAST} AS last_at,${HOURS} AS site_s,${IS_ADMIN} AS is_admin,${HAS("rep")} AS is_rep,${HAS("uploader")} AS is_uploader` + FROM + f.where + order(q, full) + " LIMIT ? OFFSET ?")
    .bind(admins(env), ...f.args, limit, offset).all();
  return { rows: r.results || [], f };
}
async function accounts(env, q, scope, now, full) {
  const page = Math.min(1000, Math.max(1, Number(q.get("page")) || 1));
  const { rows, f } = await select(env, q, scope, now, PAGE, (page - 1) * PAGE, full);
  const total = (await env.DB.prepare("SELECT COUNT(*) AS n" + FROM + f.where).bind(...f.args).first()).n;
  return json({ ok: true, full, items: rows.map(full ? adminShape : repShape), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) });
}

/* ---------- التفاصيل ---------- */
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
async function account(env, me, q, scope, now) {
  const id = Number(q.get("user_id"));
  if (!positive(id)) return fail("bad_request", 400);
  const f = scope ? { where: ` WHERE u.id=? AND u.active=1 AND ${TYPES[scope.type]}=?`, args: [id, scope.id] } : { where: " WHERE u.id=?", args: [id] };
  const r = await env.DB.prepare(`SELECT ${COLS},${LAST} AS last_at,${HOURS} AS site_s,${IS_ADMIN} AS is_admin,${HAS("rep")} AS is_rep,${HAS("uploader")} AS is_uploader` + FROM + f.where).bind(admins(env), ...f.args).first();
  if (!r) return fail("not_found", 404);
  if (scope) return json({ ok: true, full: false, account: repShape(r) });
  const one = (sql, ...a) => env.DB.prepare(sql).bind(...a).first(), all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results || [];
  const activity = await all("SELECT day,site_s,study_s FROM user_activity WHERE user_id=? AND day>? ORDER BY day", id, dayOf(now - 30 * DAY));
  const scopes = await all("SELECT s.type,s.level,s.node_id,CASE s.type WHEN 'university' THEN (SELECT name_ar FROM universities WHERE id=s.node_id) WHEN 'college' THEN (SELECT name_ar FROM colleges WHERE id=s.node_id) WHEN 'department' THEN (SELECT name_ar FROM departments WHERE id=s.node_id) " +
    "ELSE (SELECT d.name_ar||' · المرحلة '||st.number FROM stages st JOIN departments d ON d.id=st.department_id WHERE st.id=s.node_id) END AS label FROM scopes s WHERE s.user_id=? ORDER BY s.type,s.node_id LIMIT 20", id);
  const read = parse((await one("SELECT v FROM user_data WHERE user_id=? AND k='ms.read'", id))?.v);
  const lectures = read && typeof read === "object" ? Object.values(read).reduce((n, v) => n + (Array.isArray(v) ? v.length : v ? 1 : 0), 0) : 0;
  const notes = await one("SELECT COUNT(*) AS n FROM pdf_notes WHERE user_id=? AND k LIKE 'ink:%'", id).catch(() => null);
  const log = await all("SELECT l.at,l.action,l.detail,a.name AS actor FROM admin_audit l LEFT JOIN users a ON a.id=l.actor_id WHERE l.target_id=? ORDER BY l.id DESC LIMIT 20", id);
  return json({ ok: true, full: true, account: { ...adminShape(r), owner: isAdminUser(r, env), self: r.id === me.id }, activity, scopes,
    counts: { sessions: (await one("SELECT COUNT(*) AS n FROM sessions WHERE user_id=? AND expires_at>?", id, now)).n, devices: (await one("SELECT COUNT(*) AS n FROM push_subs WHERE user_id=?", id)).n, lectures, notes: notes ? notes.n : null },
    log: log.map((x) => ({ at: x.at, action: x.action, actor: x.actor || "", detail: parse(x.detail) })) });
}

async function stats(env, now) {
  const one = (sql, ...a) => env.DB.prepare(sql).bind(...a).first(), live = "SELECT COUNT(*) AS n FROM users u WHERE u.email NOT LIKE 'deleted-%@deleted.invalid'";
  const act = await one("SELECT COUNT(DISTINCT user_id) AS users, COALESCE(SUM(site_s),0) AS site_s FROM user_activity WHERE day>?", dayOf(now - 7 * DAY));
  return json({ ok: true, accounts: (await one(live)).n, suspended: (await one(live + " AND u.active=0")).n, week: act.users, week_s: act.site_s,
    away: (await one(live + ` AND u.active=1 AND (${LAST} IS NULL OR ${LAST}<?)`, now - 14 * DAY)).n, reports: (await one("SELECT COUNT(*) AS n FROM problem_reports WHERE status='open'")).n });
}
async function pushState(env) {
  if (!vapidReady(env)) return json({ ok: true, ready: false });
  const s = await env.DB.prepare("SELECT COUNT(*) AS devices, COUNT(DISTINCT user_id) AS users FROM push_subs").first();
  const w = await env.DB.prepare("SELECT COUNT(*) AS n FROM push_jobs WHERE done=0 AND expires_at>?").bind(Date.now()).first();
  return json({ ok: true, ready: true, devices: s.devices, users: s.users, waiting: w.n });
}

/* ---------- التصدير ---------- */
export function csvCell(v) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // لا تُفسَّر كصيغة في Excel
  return '"' + s.replace(/"/g, '""') + '"';
}
async function exportCsv(env, me, q, scope, now) {
  const { rows } = await select(env, q, scope, now, EXPORT_MAX, 0, true);
  const role = { student: "طالب", uploader: "رافع ملفات", rep: "ممثل", admin: "مشرف" };
  const lines = [["الاسم", "البريد", "الصفة", "الحالة", "الجامعة", "الكلية", "القسم", "المرحلة", "العضوية", "تاريخ التسجيل", "آخر نشاط", "ساعات الاستخدام"],
    ...rows.map(adminShape).map((u) => [u.name, u.email, role[u.role], u.active ? "نشط" : "موقوف", u.university, u.college, u.department, u.stage, u.stage ? (u.verified ? "مؤكدة" : "غير مؤكدة") : "", u.created_at ? dayOf(Number(u.created_at) || Date.parse(u.created_at) || 0) : "", u.last_at ? dayOf(u.last_at) : "", (u.site_s / 3600).toFixed(1)])];
  await adminAudit(env, me.id, null, "export", { rows: rows.length }, now);
  return new Response("\ufeff" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="accounts-${dayOf(now)}.csv"`, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}

/* ---------- الأفعال ---------- */
async function signout(env, me, b, now) {
  if (!b || !positive(b.id)) return fail("bad_request", 400);
  const t = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(b.id).first();
  if (!t) return fail("not_found", 404);
  if (t.id !== me.id && !isAdminUser(me, env) && await isGlobalAdmin(t, env)) return fail("admin_locked", 409); // المفوَّض لا يُخرج مشرفاً آخر
  const r = await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(t.id).run();
  await env.DB.prepare("DELETE FROM push_subs WHERE user_id=?").bind(t.id).run();
  await adminAudit(env, me.id, t.id, "signout_all", { sessions: r.meta.changes }, now);
  return json({ ok: true, ended: r.meta.changes });
}
async function notifyGroup(env, me, b, scope, waitUntil, now) {
  if (!vapidReady(env)) return fail("not_configured", 503);
  const title = String(b.title || "").trim(), body = String(b.body || "").trim();
  if (!title || title.length > 100 || body.length > 240) return fail("bad_request", 400);
  let audience;
  if (b.user_id !== undefined) { if (scope || !positive(b.user_id)) return fail("forbidden", 403); audience = { user_ids: [b.user_id] }; }
  else if (!scope) audience = { all: true };
  else if (scope.type === "stage") audience = { stage_ids: [scope.id], verified: true };
  else if (scope.type === "department") audience = { department_id: scope.id, verified: true };
  else {
    const r = await env.DB.prepare("SELECT st.id FROM stages st JOIN departments d ON d.id=st.department_id JOIN colleges c ON c.id=d.college_id WHERE " + (scope.type === "college" ? "c.id" : "c.university_id") + "=? LIMIT 5000").bind(scope.id).all();
    audience = { stage_ids: (r.results || []).map((x) => x.id), verified: true };
  }
  const msg = { kind: "announcement", title, body, url: "platform.html", tag: "admin-" + me.id + "-" + now, audience, exclude: b.user_id ? undefined : me.id, by: me.id };
  if (b.preview === true) return json({ ok: true, preview: true, devices: await audienceCount(env, msg) });
  const recent = (await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE actor_id=? AND action='push_group' AND at>?").bind(me.id, now - 3600000).first()).n;
  if (recent >= NOTIFY_PER_HOUR) return fail("rate_limited", 429);
  await adminAudit(env, me.id, b.user_id || null, "push_group", { ...(scope || {}), title }, now);
  return json({ ok: true, push: await announcePush(env, msg, waitUntil) });
}

export async function handleAdminCenter(req, env, opts = {}) {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ""), q = url.searchParams, now = Date.now();
  const op = path === "/api/activity" ? "ping" : path.startsWith("/api/admin/center/") ? path.slice(18) : null;
  if (!op) return null;
  const write = ["ping", "signout", "notify"].includes(op);
  if (!write && !["stats", "accounts", "account", "export", "audit", "push"].includes(op)) return fail("not_found", 404);
  if (req.method !== (write ? "POST" : "GET")) return fail("method_not_allowed", 405);
  if (!env.DB) return fail("not_configured", 503);
  if (write && !sameOriginStrict(req)) return fail("forbidden", 403);
  try {
    const me = await (opts.currentUser || sessionUser)(req, env);
    if (!me) return fail("unauthorized", 401);
    if (op === "ping") return await ping(req, env, me, now);
    const perm = await policy(env, me);
    if (!perm.admin && !perm.scopes.some((s) => s.level === "rep")) return fail("forbidden", 403);
    const b = write ? await readJson(req) : null;
    if (write && !b) return fail("bad_request", 400);
    /* النطاق: إلزامي للممثل ويُتحقق منه، واختياري للمشرف العام (تصفية) */
    const type = write ? b.type : q.get("type"), id = Number(write ? b.id : q.get("id"));
    let scope = null;
    if (op !== "signout" && type != null) {
      if (!Object.hasOwn(TYPES, type) || !positive(id)) return fail("bad_request", 400);
      if (!(await perm.manage(type, id))) return fail("forbidden", 403);
      scope = { type, id };
    }
    if (!perm.admin && (!scope || !["accounts", "account", "notify"].includes(op))) return fail("forbidden", 403);
    if (op === "accounts") return await accounts(env, q, scope, now, perm.admin);
    if (op === "account") return await account(env, me, q, perm.admin ? null : scope, now);
    if (op === "stats") return await stats(env, now);
    if (op === "push") return await pushState(env);
    if (op === "export") return await exportCsv(env, me, q, scope, now);
    if (op === "signout") return await signout(env, me, b, now);
    if (op === "notify") return await notifyGroup(env, me, b, scope, opts.waitUntil, now);
    const before = Number(q.get("before"));
    const r = (await env.DB.prepare("SELECT l.id,l.at,l.action,l.detail,l.target_id,a.name AS actor,t.name AS target FROM admin_audit l LEFT JOIN users a ON a.id=l.actor_id LEFT JOIN users t ON t.id=l.target_id" + (positive(before) ? " WHERE l.id<?" : "") + " ORDER BY l.id DESC LIMIT 41").bind(...(positive(before) ? [before] : [])).all()).results || [];
    return json({ ok: true, items: r.slice(0, 40).map((x) => ({ at: x.at, action: x.action, actor: x.actor || "", target: x.target || "", detail: parse(x.detail) })), next: r.length > 40 ? r[39].id : null });
  } catch (e) {
    console.error("admin_center", String(e && e.message).slice(0, 200));
    return fail(/no such table/i.test(String(e && e.message)) ? "not_configured" : "server", 503);
  }
}
