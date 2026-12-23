// functions/_lib/upload_notify.js — إشعار «محاضرة جديدة» لطلاب مرحلة المادة، بعد أن يصبح الملف منشوراً فقط.
// يلتفّ حول مسارات الرفع (finish وlink وreview) في core.mjs دون أن يغيّر ردّها. الملف المعلّق لا يُشعر به.
import { enqueue, drain, vapidReady } from "./push.js";
import { ACTIVE_UNIVERSITY, withShown } from "./onboarding.js";

export const GROUP_WINDOW = 30 * 60 * 1000;   // عدة محاضرات للمادة خلالها تُجمع في إشعار واحد
export const DEDUPE_WINDOW = 12 * 3600 * 1000; // ملف ثانٍ للمحاضرة نفسها خلالها لا يُشعر به
const KIND = {
  lecture: { one: "محاضرة جديدة", many: "محاضرات جديدة" },
  quiz: { one: "اختبار تفاعلي جديد", many: "اختبارات تفاعلية جديدة" },
  exam: { one: "أسئلة سنوات سابقة", many: "أسئلة سنوات سابقة" }
};
const joinAr = (l) => (l.length < 2 ? String(l[0] || "") : l.slice(0, -1).join("، ") + " و" + l[l.length - 1]);

/* يبني إشعار الملف المنشور ويسجّله في push_recent. يعيد null إن كان مكرراً أو لا يستحق إشعاراً */
export async function lectureNotice(env, entry, now = Date.now()) {
  const m = entry && /^s(\d+)$/.exec(String(entry.courseId || ""));
  const type = entry && (entry.type || "lecture");
  if (!m || !KIND[type] || (entry.status && entry.status !== "approved") || entry.showInLatest === false) return null;
  const subject = Number(m[1]);
  const place = await withShown((shown) => env.DB.prepare( // مادة مخفية لا يُشعر بها
    "SELECT sb.name_ar AS subject, st.id AS stage_id, st.number AS stage, d.id AS department_id FROM subjects sb JOIN terms t ON t.id=sb.term_id " +
    "JOIN stages st ON st.id=t.stage_id JOIN departments d ON d.id=st.department_id JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id " +
    "WHERE sb.id=? AND " + shown + " AND " + ACTIVE_UNIVERSITY
  ).bind(subject).first());
  if (!place) return null;
  const n = entry.number > 0 ? entry.number : 0, label = String(entry.label || "").slice(0, 80);
  const item = type + ":" + (n || label);
  const added = await env.DB.prepare(
    "INSERT INTO push_recent (subject_id,item,number,type,at) VALUES (?,?,?,?,?) ON CONFLICT(subject_id,item) DO UPDATE SET at=excluded.at WHERE push_recent.at<?"
  ).bind(subject, item, n, type, now, now - DEDUPE_WINDOW).run();
  if (!added.meta.changes) return null;
  const recent = n ? (await env.DB.prepare("SELECT number FROM push_recent WHERE subject_id=? AND type=? AND number>0 AND at>? ORDER BY number LIMIT 30").bind(subject, type, now - GROUP_WINDOW).all()).results || [] : [];
  const nums = recent.map((r) => r.number);
  const page = (k) => "course.html?" + new URLSearchParams({ id: entry.courseId, dept: place.department_id, stage: place.stage }) + (k ? "#lec-" + k : "");
  const base = { kind: "lecture", tag: "course-" + entry.courseId, subject_id: subject, audience: { stage_ids: [place.stage_id] }, exclude: entry.uploadedBy };
  if (nums.length > 1) {
    return { ...base, title: KIND[type].many + " · " + place.subject, body: (type === "lecture" ? "المحاضرات " : "للمحاضرات ") + joinAr(nums), url: page(nums[0]), actions: [{ action: "open", title: "افتح المادة", url: page(nums[0]) }] };
  }
  const body = type === "lecture"
    ? (n ? "المحاضرة " + n + (entry.title ? ": " + entry.title : "") : label)
    : [n ? "المحاضرة " + n : "", label].filter(Boolean).join(" · ");
  const actions = [{ action: "open", title: type === "lecture" ? "افتح المحاضرة" : "افتحها", url: page(n) }];
  if (entry.kind !== "link" && entry.id) actions.push({ action: "file", title: "افتح الملف", url: "api/file/" + encodeURIComponent(entry.id) });
  return { ...base, title: KIND[type].one + " · " + place.subject, body, url: page(n), actions };
}

const entryOf = async (env, id) => {
  const r = await env.DB.prepare("SELECT json FROM upload_manifest WHERE id=?").bind(String(id || "")).first();
  return r ? JSON.parse(r.json) : null;
};

export async function withUploadNotice(request, env, waitUntil, run) {
  const op = (/^\/api\/(finish|link|review)$/.exec(new URL(request.url).pathname) || [])[1];
  if (request.method !== "POST" || !op || !env.DB || !vapidReady(env)) return run();
  let ask = null, before = null;
  try {
    ask = await request.clone().json();
    if (op === "review") before = ask.action === "approve" ? await entryOf(env, ask.id) : null;
  } catch { /* الطلب غير الصالح يردّ عليه core.mjs */ }
  const res = await run();
  if (!res.ok) return res;
  if (op === "review" && (!before || !before.status || before.status === "approved")) return res; // لم تتغيّر حالته الآن
  const body = await res.clone().json().catch(() => null);
  const id = op === "review" ? before.id : body && body.entry && body.entry.id;
  if (!id || (op !== "review" && body.status !== "approved")) return res;
  waitUntil((async () => {
    const msg = await lectureNotice(env, await entryOf(env, id));
    const job = msg && await enqueue(env, msg);
    if (job) await drain(env, { first: job.id });
  })().catch((e) => console.error("upload notice", String(e && e.message).slice(0, 200))));
  return res;
}
