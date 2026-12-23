// functions/_lib/subject_admin.js — تعديل مادة وإخفاؤها وحذفها مع ملفاتها. الصلاحية لمن يدير المادة (مرحلتها أو ما فوقها).
//   POST /api/catalog/subjectedit   {id, name_ar, name_en?, professor?}
//   POST /api/catalog/subjecthide   {id, hidden}      إخفاء قابل للتراجع: الملفات تبقى، وتظهر للمسؤولين فقط
//   POST /api/catalog/subjectdelete {id, confirm:true} نهائي: تُحذف ملفاتها على دفعات؛ left > 0 = أعد الطلب
import { currentUser } from "./auth.js";
import { audit, policy } from "./scope.js";
import { dropEntries } from "../../netlify/lib/core.mjs";
import { kvStore } from "./kvstore.js";
import { d1Manifest } from "./d1manifest.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const SUBJECT_ACTIONS = ["subjectedit", "subjecthide", "subjectdelete"];

/* عدد الملفات والروابط المتبقية بعد حذف دفعة. 10 ملفات في الطلب: كل ملف حتى 16 قطعة في KV */
export async function purgeSubjectFiles(env, id) {
  if (!env.LECTURES) return 0;
  const r = await dropEntries({ store: kvStore(env.LECTURES), manifest: d1Manifest(env.DB, env.LECTURES) }, (e) => e.courseId === "s" + id, 5);
  return r.left;
}
export async function deleteSubjectRow(env, id) {
  // بنك الأسئلة لا يربطه قيد في القاعدة: مادة لها أسئلة تُخفى ولا تُحذف
  if (await env.DB.prepare("SELECT 1 FROM qb_questions WHERE subject_id=? LIMIT 1").bind(id).first().catch(() => null)) return false;
  try {
    await env.DB.batch([env.DB.prepare("DELETE FROM hidden_subjects WHERE subject_id=?").bind(id), env.DB.prepare("DELETE FROM subjects WHERE id=?").bind(id)]);
    return true;
  } catch (e) {
    if (/FOREIGN KEY/i.test(String(e && e.message))) return false; // مرتبطة ببيانات أخرى (محاضرات مسجلة أو أسئلة)
    throw e;
  }
}

export async function subjectAction(req, env, action) {
  const me = await currentUser(req, env);
  if (!me) return fail("unauthorized", 401);
  let b; try { b = await req.json(); } catch { b = null; }
  const id = Number(b && b.id);
  if (!Number.isSafeInteger(id) || id < 1) return fail("bad_request", 400);
  if (!(await (await policy(env, me)).manage("subject", id))) return fail("forbidden", 403);
  const row = await env.DB.prepare("SELECT id FROM subjects WHERE id=?").bind(id).first();
  if (!row) return fail("not_found", 404);

  if (action === "subjectedit") {
    const name = txt(b.name_ar, 120);
    if (!name) return fail("name_required", 400);
    await env.DB.prepare("UPDATE subjects SET name_ar=?, name_en=?, professor=? WHERE id=?").bind(name, txt(b.name_en, 120) || null, txt(b.professor, 120) || null, id).run();
    await audit(env, me.id, me.id, "subject_edit", "subject", id);
    return json({ ok: true });
  }
  if (action === "subjecthide") {
    if (typeof b.hidden !== "boolean") return fail("bad_request", 400);
    if (b.hidden) await env.DB.prepare("INSERT OR IGNORE INTO hidden_subjects (subject_id,hidden_by,hidden_at) VALUES (?,?,?)").bind(id, me.id, Date.now()).run();
    else await env.DB.prepare("DELETE FROM hidden_subjects WHERE subject_id=?").bind(id).run();
    await audit(env, me.id, me.id, b.hidden ? "subject_hide" : "subject_show", "subject", id);
    return json({ ok: true, hidden: b.hidden });
  }
  if (b.confirm !== true) return fail("confirm_required", 400);
  // تُخفى أولاً: لا يرى الطالب مادة نصف محذوفة إن احتاج الحذف أكثر من طلب
  await env.DB.prepare("INSERT OR IGNORE INTO hidden_subjects (subject_id,hidden_by,hidden_at) VALUES (?,?,?)").bind(id, me.id, Date.now()).run();
  const left = await purgeSubjectFiles(env, id);
  if (left) return json({ ok: true, done: false, left });
  if (!(await deleteSubjectRow(env, id))) return fail("in_use", 409);
  await audit(env, me.id, me.id, "subject_delete", "subject", id);
  return json({ ok: true, done: true, left: 0 });
}
