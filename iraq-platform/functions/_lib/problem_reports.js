/* functions/_lib/problem_reports.js — «الإبلاغ عن مشكلة». (بلاغات الملفات القديمة في /api/report منفصلة ولم تتغير.)
   POST /api/problem-reports {category, body, contact?, page?}   زائر أو حساب؛ 5 كل 10 دقائق
   GET  /api/problem-reports/mine                                 بلاغات صاحب الحساب مع الرد
   GET  /api/problem-reports/admin?status=&category=&before=[&type=&id=]
   POST /api/problem-reports/admin/update {id, status?, note?}    الإغلاق والرد
   POST /api/problem-reports/admin/delete {id}                    المشرف العام فقط
   من يرى ماذا: المشرف العام يرى الكل. ممثل النطاق يرى بلاغات «المحتوى» لنطاقه فقط، بلا اسم ولا وسيلة تواصل ولا جهاز
   (قد يكون البلاغ عن الممثل نفسه، لذلك لا يصله غير المحتوى). النموذج يقول للطالب من سيقرأ بلاغه.
   مكان الطالب من ملفه في الخادم (student.js). عنوان IP لا يُحفظ: بصمة للزائر تُمسح بعد نافذة الحد. */
import { currentUser as sessionUser } from "./auth.js";
import { policy, covers } from "./scope.js";
import { studentContext } from "./student.js";
import { notify } from "./push.js";
import { adminAudit } from "./admin_audit.js";
import { sameOriginStrict } from "./origin.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
export const CATEGORIES = ["bug", "content", "account", "staff", "suggestion", "other"];
const STATUSES = ["open", "done"], TYPES = ["university", "college", "department", "stage"];
const LIMIT = 5, WINDOW = 10 * 60 * 1000, GUESTS_PER_HOUR = 60, PAGE = 40;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const clean = (s, n) => String(s == null ? "" : s).replace(CONTROL, "").trim().slice(0, n);
const line = (s, n) => clean(s, n * 2).replace(/\s+/g, " ").slice(0, n);
const positive = (v) => Number.isSafeInteger(v) && v > 0;
async function readJson(req) { try { const b = await req.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; } }
async function sha(s) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join(""); }

async function adminIds(env) {
  const list = String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  const r = await env.DB.prepare("SELECT id FROM users WHERE active=1 AND (lower(email) IN (SELECT value FROM json_each(?)) OR id IN (SELECT user_id FROM global_admins WHERE active=1)) LIMIT 20").bind(JSON.stringify(list)).all();
  return (r.results || []).map((x) => x.id);
}

async function create(req, env, me, opts, now) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const category = CATEGORIES.includes(b.category) ? b.category : "other", body = clean(b.body, 2001);
  if (body.length < 5) return fail("too_short", 400);
  if (body.length > 2000) return fail("too_long", 400);
  // مسار الصفحة ومعرّف المادة فقط: بقية الرابط قد تحمل رمز دعوة أو بحثاً
  let page = null;
  try { const u = new URL(String(b.page || ""), "https://x.invalid"); const id = u.searchParams.get("id"); page = b.page ? u.pathname.slice(0, 120) + (/^s?\d{1,12}$/.test(id || "") ? "?id=" + id : "") : null; } catch { /* بلا صفحة */ }
  const ipHash = me ? null : (await sha("problem-report:" + (opts.ip || "") + ":" + Math.floor(now / 86400000))).slice(0, 32);
  await env.DB.prepare("UPDATE problem_reports SET ip_hash=NULL WHERE ip_hash IS NOT NULL AND created_at<?").bind(now - 3600000).run();
  const place = me ? await studentContext(env, me) : null;
  const vals = [me ? me.id : null, me ? line(me.name, 80) : null, line(b.contact, 120) || null, category, body, page, line(req.headers.get("user-agent"), 200) || null, ipHash,
    place?.university_id ?? null, place?.college_id ?? null, place?.department_id ?? null, place?.stage_id ?? null, now];
  // العدّ والإدخال في جملة واحدة: طلبات متزامنة لا تتجاوز الحد
  const guard = me ? "(SELECT COUNT(*) FROM problem_reports WHERE user_id=? AND created_at>?)<" + LIMIT
    : "(SELECT COUNT(*) FROM problem_reports WHERE ip_hash=? AND created_at>?)<" + LIMIT + " AND (SELECT COUNT(*) FROM problem_reports WHERE ip_hash IS NOT NULL AND created_at>?)<" + GUESTS_PER_HOUR;
  const r = await env.DB.prepare("INSERT INTO problem_reports (user_id,name,contact,category,body,page,ua,ip_hash,university_id,college_id,department_id,stage_id,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE " + guard)
    .bind(...vals, ...(me ? [me.id, now - WINDOW] : [ipHash, now - WINDOW, now - 3600000])).run();
  if (!r.meta.changes) return fail("rate_limited", 429);
  // نص البلاغ لا يظهر على شاشة القفل
  later(opts, adminIds(env).then((user_ids) => notify(env, { kind: "message", title: "بلاغ جديد على المنصة", body: "افتح لوحة الإدارة لقراءته.", url: "admin.html?view=problems", tag: "problem-reports", audience: { user_ids }, exclude: me?.id })));
  return json({ ok: true, id: r.meta.last_row_id });
}
const later = (opts, p) => (opts.waitUntil || ((x) => x))(p.catch(() => null));

const shape = (r, full) => ({
  id: r.id, category: r.category, body: r.body, status: r.status, page: r.page || "", created_at: r.created_at, handled_at: r.handled_at || null, note: r.staff_note || "",
  place: [r.university, r.college, r.department, r.stage && "المرحلة " + r.stage].filter(Boolean).join(" · "),
  ...(full ? { user_id: r.user_id || null, name: r.live_name || r.name || "", email: r.email || "", contact: r.contact || "", ua: r.ua || "" } : {})
});
const mineShape = (r) => ({ id: r.id, category: r.category, body: r.body, status: r.status, created_at: r.created_at, note: r.staff_note || "" });

async function list(url, env, admin, scope) {
  const q = url.searchParams, where = [], args = [];
  if (scope) { where.push("r." + scope.type + "_id=?"); args.push(scope.id); }
  if (!admin) where.push("r.category='content'");
  else if (CATEGORIES.includes(q.get("category"))) { where.push("r.category=?"); args.push(q.get("category")); }
  const base = where.length ? " WHERE " + where.join(" AND ") : "", baseArgs = args.slice();
  const more = [];
  if (STATUSES.includes(q.get("status"))) { more.push("r.status=?"); args.push(q.get("status")); }
  const before = Number(q.get("before"));
  if (positive(before)) { more.push("r.id<?"); args.push(before); }
  const full = [...where, ...more];
  const rows = (await env.DB.prepare("SELECT r.*, u.name AS live_name, u.email, un.name_ar AS university, c.name_ar AS college, d.name_ar AS department, st.number AS stage FROM problem_reports r LEFT JOIN users u ON u.id=r.user_id " +
    "LEFT JOIN universities un ON un.id=r.university_id LEFT JOIN colleges c ON c.id=r.college_id LEFT JOIN departments d ON d.id=r.department_id LEFT JOIN stages st ON st.id=r.stage_id" +
    (full.length ? " WHERE " + full.join(" AND ") : "") + " ORDER BY r.id DESC LIMIT " + (PAGE + 1)).bind(...args).all()).results || [];
  const counts = { open: 0, done: 0 };
  for (const x of (await env.DB.prepare("SELECT r.status, COUNT(*) AS n FROM problem_reports r" + base + " GROUP BY r.status").bind(...baseArgs).all()).results || []) if (x.status in counts) counts[x.status] = x.n;
  const items = rows.slice(0, PAGE);
  return json({ ok: true, full: admin, items: items.map((r) => shape(r, admin)), counts, next: rows.length > PAGE ? items.at(-1).id : null });
}

async function update(env, me, perm, r, b, opts, now) {
  const status = b.status === undefined ? r.status : b.status;
  if (!STATUSES.includes(status)) return fail("bad_status", 400);
  const hasNote = typeof b.note === "string", note = hasNote ? clean(b.note, 1000) || null : r.staff_note;
  await env.DB.prepare("UPDATE problem_reports SET status=?, staff_note=?, handled_at=?, handled_by=? WHERE id=?").bind(status, note, now, me.id, r.id).run();
  await adminAudit(env, me.id, perm.admin ? r.user_id : null, "report_update", { report: r.id, status, note: hasNote }, now);
  if (r.user_id && ((hasNote && note && note !== r.staff_note) || (status === "done" && r.status !== "done")))
    later(opts, notify(env, { kind: "message", title: hasNote && note ? "وصل رد على بلاغك" : "تمت معالجة بلاغك", body: "افتح «بلاغاتي» لتفاصيله.", url: "notifications.html#report", tag: "problem-report-" + r.id, audience: { user_ids: [r.user_id] }, exclude: me.id }));
  return json({ ok: true });
}

export async function handleProblemReports(req, env, opts = {}) {
  const url = new URL(req.url), m = /^\/api\/problem-reports(?:\/(mine|admin|admin\/update|admin\/delete))?$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  const op = m[1] || "create", get = op === "mine" || op === "admin", now = Date.now();
  if (req.method !== (get ? "GET" : "POST")) return fail("method_not_allowed", 405);
  if (!env.DB) return fail("not_configured", 503);
  if (!get && !sameOriginStrict(req)) return fail("forbidden", 403);
  try {
    const me = await (opts.currentUser || sessionUser)(req, env);
    if (op === "create") return await create(req, env, me, opts, now);
    if (!me) return fail("unauthorized", 401);
    if (op === "mine") {
      const r = await env.DB.prepare("SELECT * FROM problem_reports WHERE user_id=? ORDER BY id DESC LIMIT 30").bind(me.id).all();
      return json({ ok: true, items: (r.results || []).map(mineShape) });
    }
    const perm = await policy(env, me);
    if (op === "admin") {
      const type = url.searchParams.get("type"), id = Number(url.searchParams.get("id"));
      if (type === null) return perm.admin ? await list(url, env, true, null) : fail("forbidden", 403);
      if (!TYPES.includes(type) || !positive(id)) return fail("bad_request", 400);
      if (!(await perm.manage(type, id))) return fail("forbidden", 403);
      return await list(url, env, perm.admin, { type, id });
    }
    if (!perm.admin && (op === "admin/delete" || !perm.scopes.some((s) => s.level === "rep"))) return fail("forbidden", 403);
    const b = await readJson(req);
    if (!b || !positive(b.id)) return fail("bad_request", 400);
    const r = await env.DB.prepare("SELECT * FROM problem_reports WHERE id=?").bind(b.id).first();
    // خارج نطاقه = غير موجود، حتى لا يُستدل على وجود البلاغ
    const mine = r && (perm.admin || (r.category === "content" && covers(perm.scopes, { stage: r.stage_id, department: r.department_id, college: r.college_id, university: r.university_id }, true)));
    if (!mine) return fail("not_found", 404);
    if (op === "admin/update") return await update(env, me, perm, r, b, opts, now);
    await env.DB.prepare("DELETE FROM problem_reports WHERE id=?").bind(r.id).run();
    await adminAudit(env, me.id, r.user_id, "report_delete", { report: r.id }, now);
    return json({ ok: true });
  } catch (e) {
    console.error("problem_reports", String(e && e.message).slice(0, 200));
    return fail(/no such table/i.test(String(e && e.message)) ? "not_configured" : "server", 503);
  }
}
