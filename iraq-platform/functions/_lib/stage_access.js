// functions/_lib/stage_access.js — من يرى جدول مرحلة وامتحاناتها، ومن يديرها.
// الطالب: مرحلته هو فقط (من student.js). المسؤول: كل مرحلة داخل نطاقه (ممثل مرحلة/قسم/كلية/جامعة)، والمشرف العام كلها.
import { policy } from "./scope.js";
import { studentContext } from "./student.js";

export const posInt = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };
const COLS = "SELECT st.id AS id, st.number AS number, d.id AS department_id, d.name_ar AS department, c.id AS college_id, c.name_ar AS college, u.id AS university_id, u.name_ar AS university " +
  "FROM stages st JOIN departments d ON d.id=st.department_id JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id WHERE ";
const LIMIT = 60;

export const stageRow = (env, id) => env.DB.prepare(COLS + "st.id=?").bind(id).first();

/* مراحل يديرها المستخدم (للاختيار في صفحات الإدارة). المشرف العام يبحث بالاسم لأن القائمة كلها كبيرة. */
export async function managedStages(env, pol, { q = "", departmentId = 0 } = {}) {
  const parts = [], args = [];
  const add = (where, ...a) => { parts.push(COLS + where); args.push(...a); };
  const text = String(q || "").trim().slice(0, 60);
  const like = "%" + text.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
  const extra = (departmentId ? " AND d.id=?" : "") + (text ? " AND (d.name_ar LIKE ? ESCAPE '\\' OR c.name_ar LIKE ? ESCAPE '\\' OR u.name_ar LIKE ? ESCAPE '\\')" : "");
  const extraArgs = [...(departmentId ? [departmentId] : []), ...(text ? [like, like, like] : [])];
  if (pol.admin) {
    if (!text && !departmentId) return [];
    add("1=1" + extra, ...extraArgs);
  } else {
    const col = { stage: "st.id", department: "d.id", college: "c.id", university: "u.id" };
    for (const s of pol.scopes) if (s.level === "rep" && col[s.type] && parts.length < 20) add(col[s.type] + "=?" + extra, s.node_id, ...extraArgs);
    if (!parts.length) return [];
  }
  const rows = await env.DB.prepare(parts.join(" UNION ") + " ORDER BY university, college, department, number LIMIT " + LIMIT).bind(...args).all();
  return rows.results || [];
}

/* المرحلة المعروضة: المطلوبة إن كان المستخدم يديرها أو كانت مرحلته، وإلا مرحلته هو، وإلا أول ما يديره.
   يعيد { pol, stage, canManage } أو { denied: true } عند طلب مرحلة لا تخصّه. */
export async function stageView(env, user, requested) {
  const pol = await policy(env, user);
  const own = await studentContext(env, user);
  const want = posInt(requested);
  if (want) {
    const canManage = await pol.manage("stage", want);
    if (!canManage && !(own && own.stage_id === want)) return { pol, own, denied: true };
    const stage = await stageRow(env, want);
    return stage ? { pol, own, stage, canManage } : { pol, own, denied: true };
  }
  if (own) return { pol, own, stage: await stageRow(env, own.stage_id), canManage: await pol.manage("stage", own.stage_id) };
  const first = (await managedStages(env, pol))[0] || null;
  return { pol, own, stage: first, canManage: !!first };
}
export const isStaff = (pol) => pol.admin || pol.scopes.some((s) => s.level === "rep");
