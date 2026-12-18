// functions/_lib/anatomy.js — حفظ تقدّم «التدريب على التشريح» في حساب الطالب (بطلب محمد 2026-12-05).
// GET  /api/anatomy/progress → { snapshot|null, revision }   (401 للزائر)
// PUT  /api/anatomy/progress { snapshot, revision } → { revision } | 409 إن تغيّر من جهاز آخر
// GET  /api/anatomy/access   → { ok:true } لطلاب كلية الطب الذين أكّد الممثل مرحلتهم، وللمشرف (403 لغيرهم: medicine_only أو confirmation_required، 401 للزائر)
// منقول من خادم اللعبة الأصلي (dist/server/index.js) مع هوية حساب المنصة. مخصّص لكلية الطب فقط ولا يؤثر في بقية الكليات.
import { currentUser } from "./auth.js";
import { sameOriginStrict } from "./origin.js";
import { maxStages } from "./stages.js";

const PATH = "/api/anatomy/progress";
const ACCESS = "/api/anatomy/access";
/* «كلية الطب» = ما تعدّه المنصة كلية طب (ست مراحل في stages.js): كلية الطب وكلية طب الزهراء وكلية طب الموصل وكلية الطب - الحسين…
   لا تشمل طب الأسنان ولا الصيدلة ولا الطب البيطري ولا الطب الحياتي ولا التقنيات الطبية. مصدر واحد مع عدد المراحل. */

/* هل الحساب لطالب كلية الطب (أو مشرف)؟ يعتمد على كلية الملف الشخصي في المنصة. */
export async function isMedicine(env, me) {
  if (me.role === "admin") return true;
  const row = await env.DB.prepare(
    "SELECT c.slug AS slug, c.name_ar AS name FROM user_profile p JOIN colleges c ON c.id = p.college_id WHERE p.user_id = ?"
  ).bind(me.id).first();
  return !!row && (row.slug === "medicine" || maxStages(row.name) === 6);
}

/* الكلية والمرحلة يختارهما الطالب بنفسه، فلا يكفي اختيار «الطب» لفتح المختبر: يلزم أن يكون الممثل قد أكّد طالب
   مرحلته الحالية (student_verification). المشرف مستثنى. النتيجة: "ok" | "medicine_only" | "confirmation_required". */
export async function anatomyAccess(env, me) {
  if (me.role === "admin") return "ok";
  if (!(await isMedicine(env, me))) return "medicine_only";
  const v = await env.DB.prepare(
    "SELECT 1 AS ok FROM student_verification v JOIN user_profile p ON p.user_id=v.user_id AND p.stage_id=v.stage_id WHERE v.user_id=?"
  ).bind(me.id).first();
  return v ? "ok" : "confirmation_required";
}
const MAX = 250000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

export async function handleAnatomy(req, env) {
  const url = new URL(req.url);
  if (url.pathname !== PATH && url.pathname !== ACCESS) return null;
  if (!env.DB) return json({ error: "unavailable" }, 503);
  let me = null;
  try { me = await currentUser(req, env, Date.now()); } catch { me = null; }
  if (!me) return json({ error: "Sign-in required" }, 401);
  try {
    const access = await anatomyAccess(env, me);
    if (access !== "ok") return json({ error: access }, 403);
    if (url.pathname === ACCESS) return req.method === "GET" ? json({ ok: true }) : json({ error: "Method not allowed" }, 405);
    if (req.method === "GET") {
      const row = await env.DB.prepare("SELECT snapshot, revision FROM anatomy_progress WHERE user_id = ?").bind(me.id).first();
      return json({ snapshot: row ? JSON.parse(row.snapshot) : null, revision: row ? row.revision : 0 });
    }
    if (req.method !== "PUT") return json({ error: "Method not allowed" }, 405);
    if (!sameOriginStrict(req) || !(req.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "Invalid request" }, 403);
    const body = await req.text();
    if (body.length > MAX) return json({ error: "Progress exceeds storage limit" }, 413);
    let input;
    try { input = JSON.parse(body); } catch { return json({ error: "Invalid JSON" }, 400); }
    const s = input && input.snapshot;
    if (!s || !s.regions || typeof s.regions !== "object" || Array.isArray(s.regions) || !Number.isSafeInteger(input.revision) || input.revision < 0) return json({ error: "Invalid progress" }, 400);
    const snap = JSON.stringify(s), now = Date.now();
    const r = input.revision === 0
      ? await env.DB.prepare("INSERT OR IGNORE INTO anatomy_progress (user_id, snapshot, revision, updated_at) VALUES (?, ?, 1, ?)").bind(me.id, snap, now).run()
      : await env.DB.prepare("UPDATE anatomy_progress SET snapshot = ?, revision = revision + 1, updated_at = ? WHERE user_id = ? AND revision = ?").bind(snap, now, me.id, input.revision).run();
    return r.meta && r.meta.changes ? json({ revision: input.revision + 1 }) : json({ error: "Progress changed on another device" }, 409);
  } catch (e) {
    return json({ error: "Progress storage unavailable" }, 503);
  }
}
