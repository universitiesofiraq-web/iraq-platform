// functions/_lib/exams.js — تقويم الامتحانات.
//   GET  /api/exams?department_id=&stage=   قادم الامتحانات (عام للجامعات المفعّلة)
//   GET  /api/exams                          امتحانات مرحلة صاحب الحساب (أو ?stage_id= ضمن نطاقه)، ومعها السابقة لأربعة أشهر
//   GET  /api/exams/access                   هل لي مرحلة؟ وهل أدير امتحاناتها؟ (لا بيانات)
//   POST /api/exams            {department_id, stage?, title, exam_date:"YYYY-MM-DD", exam_time?, place?, kind?, note?, subject_id?, notify?}
//   POST /api/exams/update     {id, ...الحقول نفسها}   (القسم لا يتغير)
//   POST /api/exams/remind     {id}   تذكير يدوي للطلاب، مرة كل 6 ساعات لكل امتحان
//   POST /api/exams/delete     {id, notify?}
// الإضافة والحذف لمن يدير القسم (ممثل قسم/كلية/جامعة أو مشرف) أو ممثل المرحلة نفسها.
import { currentUser } from "./auth.js";
import { policy } from "./scope.js";
import { ACTIVE_UNIVERSITY } from "./onboarding.js";
import { sameOriginOrAbsent } from "./origin.js";
import { stageView, isStaff } from "./stage_access.js";
import { notify } from "./push.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
const num = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };
const clean = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

export const EXAM_KINDS = ["theory", "practical", "quiz", "other"];
const KIND_AR = { theory: "نظري", practical: "عملي", quiz: "اختبار قصير", other: "امتحان" };
const MAX_PER_DEPT = 500, REMIND_GAP = 6 * 3600000, PAST_DAYS = 120;
const SELECT = "SELECT e.id, e.stage, e.title, e.exam_date, e.exam_time, e.place, COALESCE(x.kind,'theory') AS kind, COALESCE(x.note,'') AS note, x.subject_id AS subject_id FROM exams e LEFT JOIN exam_details x ON x.exam_id=e.id ";
const daysUntil = (date, now) => Math.round((Date.parse(date) - Date.parse(dayOf(now))) / 86400000);

/* الشكل الذي تقرؤه صفحات الامتحانات والمخطط (subject/date/start/room) مع الحقول الأصلية */
const out = (r) => ({ ...r, subject: r.title, date: r.exam_date, start: r.exam_time || "", room: r.place || "", course: r.subject_id ? "s" + r.subject_id : "" });

/* إشعار طلاب المرحلة، أو كل القسم إن كان الامتحان لكل المراحل */
async function tell(env, opts, user, x, lead, now) {
  const st = x.stage ? await env.DB.prepare("SELECT id FROM stages WHERE department_id=? AND number=?").bind(x.department_id, x.stage).first() : null;
  if (x.stage && !st) return;
  const n = daysUntil(x.exam_date, now), when = n <= 0 ? "اليوم" : n === 1 ? "غداً" : n === 2 ? "بعد يومين" : "بعد " + n + (n % 100 >= 3 && n % 100 <= 10 ? " أيام" : " يوماً");
  const task = notify(env, {
    kind: "exam", title: lead + " · " + x.title, body: [KIND_AR[x.kind] || "امتحان", x.exam_date + (x.exam_time ? " " + x.exam_time : ""), x.place, when].filter(Boolean).join(" · "),
    url: "exams.html", tag: "exam-" + x.id, audience: st ? { stage_ids: [st.id] } : { department_id: x.department_id }, exclude: user.id
  });
  if (opts.waitUntil) opts.waitUntil(task);
}

/* التحقق من الحقول: { value } أو { error } */
function cleanExam(b, now) {
  const stage = b.stage == null || b.stage === "" ? null : num(b.stage);
  const title = clean(b.title, 120), date = clean(b.exam_date, 10), time = clean(b.exam_time, 5), place = clean(b.place, 80);
  if (!title || (stage !== null && (!stage || stage > 8))) return { error: "bad_request" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || dayOf(Date.parse(date)) !== date) return { error: "bad_date" };
  if (date < dayOf(now - 86400000) || date > dayOf(now + 400 * 86400000)) return { error: "bad_date" };
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "bad_time" };
  return { value: { stage, title, date, time: time || null, place: place || null, kind: EXAM_KINDS.includes(b.kind) ? b.kind : "theory", note: clean(b.note, 200), subject: num(b.subject_id) || null } };
}
/* المادة يجب أن تكون من القسم نفسه (ومن المرحلة نفسها إن حُدِّدت) */
async function subjectOk(env, v, did) {
  if (!v.subject) return true;
  return !!(await env.DB.prepare("SELECT 1 FROM subjects sb JOIN terms t ON t.id=sb.term_id JOIN stages st ON st.id=t.stage_id WHERE sb.id=? AND st.department_id=? AND (? IS NULL OR st.number=?)").bind(v.subject, did, v.stage, v.stage).first());
}
const saveDetails = (env, id, v) => env.DB.prepare("INSERT INTO exam_details (exam_id, kind, note, subject_id) VALUES (?,?,?,?) ON CONFLICT(exam_id) DO UPDATE SET kind=excluded.kind, note=excluded.note, subject_id=excluded.subject_id").bind(id, v.kind, v.note, v.subject);

async function canManage(env, user, did, stage) {
  const pol = await policy(env, user);
  if (await pol.manage("department", did)) return true;
  if (stage) {
    const st = await env.DB.prepare("SELECT id FROM stages WHERE department_id=? AND number=?").bind(did, stage).first();
    if (st && (await pol.manage("stage", st.id))) return true;
  }
  return false;
}

export async function handleExams(req, env, opts = {}) {
  const url = new URL(req.url);
  const m = /^\/api\/exams(\/(?:delete|update|remind|access))?\/?$/.exec(url.pathname);
  if (!m) return null;
  if (!env.DB) return fail("not_configured", 503);
  const now = (opts.now || Date.now)();
  try {
    if (req.method === "GET" && (m[1] === "/access" || (!m[1] && !url.searchParams.has("department_id")))) {
      const user = await (opts.currentUser || currentUser)(req, env);
      if (!user) return m[1] ? json({ ok: true, signedIn: false, staff: false, canManage: false, stage: null }) : fail("unauthorized", 401);
      const v = await stageView(env, user, url.searchParams.get("stage_id"));
      if (m[1]) return json({ ok: true, signedIn: true, staff: isStaff(v.pol), canManage: !!(v.stage && v.canManage), stage: v.stage || null });
      if (v.denied) return fail("forbidden", 403);
      if (!v.stage) return fail("no_stage", 403);
      const rows = (await env.DB.prepare(SELECT + "WHERE e.department_id=? AND (e.stage IS NULL OR e.stage=?) AND e.exam_date>=? ORDER BY e.exam_date, e.exam_time LIMIT 200")
        .bind(v.stage.department_id, v.stage.number, dayOf(now - PAST_DAYS * 86400000)).all()).results || [];
      const all = v.canManage && (await v.pol.manage("department", v.stage.department_id)); // امتحان كل المراحل يديره القسم فأعلى
      return json({ ok: true, stage: v.stage, canManage: v.canManage, canAll: all, items: rows.map((r) => ({ ...out(r), can: r.stage ? v.canManage : all })), today: dayOf(now) });
    }
    if (req.method === "GET" && !m[1]) {
      const did = num(url.searchParams.get("department_id")), stage = num(url.searchParams.get("stage"));
      if (!did) return fail("bad_request", 400);
      const from = dayOf(now - 86400000); // يبقى امتحان اليوم ظاهراً طوال يومه
      const rows = (await env.DB.prepare(
        `SELECT e.id, e.stage, e.title, e.exam_date, e.exam_time, e.place, COALESCE(x.kind,'theory') AS kind, COALESCE(x.note,'') AS note
         FROM exams e LEFT JOIN exam_details x ON x.exam_id=e.id JOIN departments d ON d.id=e.department_id JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id
         WHERE e.department_id=? AND e.exam_date>=? AND ${ACTIVE_UNIVERSITY} AND (? = 0 OR e.stage IS NULL OR e.stage=?)
         ORDER BY e.exam_date, e.exam_time LIMIT 60`).bind(did, from, stage, stage).all()).results || [];
      return json({ ok: true, items: rows, today: dayOf(now) });
    }
    if (req.method !== "POST") return fail("not_found", 404);
    if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
    const user = await (opts.currentUser || currentUser)(req, env);
    if (!user) return fail("unauthorized", 401);
    let b = null; try { b = await req.json(); } catch { /* فارغ */ }
    if (!b || typeof b !== "object") return fail("bad_request", 400);
    if (m[1] === "/access") return fail("not_found", 404);
    if (m[1]) {
      const id = num(b.id);
      const row = id && (await env.DB.prepare("SELECT e.id, e.department_id, e.stage, e.title, e.exam_date, e.exam_time, e.place, x.kind, x.reminded_at FROM exams e LEFT JOIN exam_details x ON x.exam_id=e.id WHERE e.id=?").bind(id).first());
      if (!row) return fail("not_found", 404);
      if (!(await canManage(env, user, row.department_id, row.stage))) return fail("forbidden", 403);
      if (m[1] === "/update") {
        const c = cleanExam(b, now);
        if (c.error) return fail(c.error, 400);
        const v = c.value;
        if (v.stage !== row.stage && !(await canManage(env, user, row.department_id, v.stage))) return fail("forbidden", 403);
        if (!(await subjectOk(env, v, row.department_id))) return fail("bad_subject", 400);
        await env.DB.batch([
          env.DB.prepare("UPDATE exams SET stage=?, title=?, exam_date=?, exam_time=?, place=? WHERE id=?").bind(v.stage, v.title, v.date, v.time, v.place, id), saveDetails(env, id, v)]);
        const changed = v.date !== row.exam_date || (v.time || "") !== (row.exam_time || "") || (v.place || "") !== (row.place || "") || v.stage !== row.stage;
        if (changed && b.notify !== false) await tell(env, opts, user, { id, department_id: row.department_id, stage: v.stage, title: v.title, kind: v.kind, exam_date: v.date, exam_time: v.time, place: v.place }, "تعديل موعد امتحان", now);
        return json({ ok: true, id });
      }
      if (m[1] === "/remind") {
        if (row.exam_date < dayOf(now)) return fail("past", 400);
        if (row.reminded_at && now - row.reminded_at < REMIND_GAP) return fail("too_soon", 429);
        await env.DB.prepare("INSERT INTO exam_details (exam_id, reminded_at) VALUES (?,?) ON CONFLICT(exam_id) DO UPDATE SET reminded_at=excluded.reminded_at").bind(id, now).run();
        await tell(env, opts, user, row, "تذكير", now);
        return json({ ok: true });
      }
      await env.DB.batch([env.DB.prepare("DELETE FROM exam_details WHERE exam_id=?").bind(id), env.DB.prepare("DELETE FROM exams WHERE id=?").bind(id)]);
      if (row.exam_date >= dayOf(now) && b.notify !== false) await tell(env, opts, user, row, "أُلغي امتحان", now);
      return json({ ok: true });
    }
    const did = num(b.department_id), c = cleanExam(b, now);
    if (!did) return fail("bad_request", 400);
    if (c.error) return fail(c.error, 400);
    const v = c.value;
    if (!(await env.DB.prepare("SELECT 1 FROM departments WHERE id=?").bind(did).first())) return fail("not_found", 404);
    if (!(await canManage(env, user, did, v.stage))) return fail("forbidden", 403);
    if (!(await subjectOk(env, v, did))) return fail("bad_subject", 400);
    if ((await env.DB.prepare("SELECT COUNT(*) AS n FROM exams WHERE department_id=? AND exam_date>=?").bind(did, dayOf(now - 86400000)).first()).n >= MAX_PER_DEPT) return fail("too_many", 409);
    const r = await env.DB.prepare("INSERT INTO exams (department_id,stage,title,exam_date,exam_time,place,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(did, v.stage, v.title, v.date, v.time, v.place, user.id, now).run();
    const id = Number(r.meta.last_row_id);
    await saveDetails(env, id, v).run();
    if (b.notify !== false) await tell(env, opts, user, { id, department_id: did, stage: v.stage, title: v.title, kind: v.kind, exam_date: v.date, exam_time: v.time, place: v.place }, "امتحان جديد", now);
    return json({ ok: true, id });
  } catch (e) {
    console.error("exams", String(e && e.message).slice(0, 200));
    return fail("server_error", 500);
  }
}
