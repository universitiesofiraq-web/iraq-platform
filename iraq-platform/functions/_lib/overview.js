// functions/_lib/overview.js — ملخّص حساب الطالب لصفحة «الملف الشخصي».
//   GET /api/profile/overview   أرقام صاحب الحساب فقط، للقراءة، ولا يقبل رقم مستخدم من الطلب.
// كل قسم يُقرأ وحده: جدول ناقص أو خطأ فيه يعيد null لهذا القسم، فتخفيه الصفحة ولا تعرض صفراً غير صحيح.
// لا يعيد محتوى خاصاً (لا نص رسائل ولا ملاحظات)، بل الأعداد والتواريخ.
import { LIMITS } from "./mine.js";
import { studentContext } from "./student.js";

const DAY = 864e5;
const num = (v) => Number(v) || 0;
export const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10); // مثل user_activity.day (UTC)

/* الأيام المتتالية حتى اليوم، أو حتى أمس إن لم يدخل اليوم بعد */
export function streakOf(days, now) {
  const set = new Set(days);
  let t = now, n = 0;
  if (!set.has(dayKey(t))) t -= DAY;
  while (set.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}

export async function overview(env, user, now) {
  const one = (sql, ...a) => env.DB.prepare(sql).bind(...a).first();
  const part = async (fn) => { try { return await fn(); } catch { return null; } };
  const id = user.id;
  const [study, change, account, sessions, activity, pdf, mine, bank, league, assistant] = await Promise.all([
    part(async () => (await studentContext(env, user)) || {}),
    part(async () => num((await one("SELECT changed_at FROM profile_changes WHERE user_id = ?", id))?.changed_at)),
    part(async () => ({ created: num((await one("SELECT created_at FROM users WHERE id = ?", id)).created_at) || null })),
    part(async () => num((await one("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?", id, now)).n)),
    part(async () => {
      const rows = (await env.DB.prepare("SELECT day, site_s, study_s FROM user_activity WHERE user_id = ? AND day > ? ORDER BY day").bind(id, dayKey(now - 366 * DAY)).all()).results || [];
      const by = new Map(rows.map((r) => [r.day, r])), recent = [];
      for (let i = 13; i >= 0; i--) { const d = dayKey(now - i * DAY), r = by.get(d); recent.push({ day: d, site: num(r && r.site_s), study: num(r && r.study_s) }); }
      return { site: rows.reduce((s, r) => s + num(r.site_s), 0), study: rows.reduce((s, r) => s + num(r.study_s), 0), days: rows.length, since: rows.length ? rows[0].day : null, streak: streakOf(rows.map((r) => r.day), now), recent };
    }),
    part(async () => num((await one("SELECT COUNT(DISTINCT doc) AS n FROM pdf_notes WHERE user_id = ? AND LENGTH(d) > 2", id)).n)),
    part(async () => {
      const f = await one("SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM my_files WHERE user_id = ? AND ready = 1", id);
      const b = await one("SELECT COUNT(*) AS n FROM my_notebooks WHERE user_id = ? AND gone = 0", id);
      return { files: num(f.n), bytes: num(f.s), limit: LIMITS.user, notebooks: num(b.n) };
    }),
    env.QB_ENABLED === "1" ? part(async () => { const r = await one("SELECT COALESCE(SUM(answered), 0) AS a, COALESCE(SUM(correct), 0) AS c FROM qb_student_stats WHERE user_id = ?", id); return { answered: num(r.a), correct: num(r.c) }; }) : null,
    part(async () => {
      const m = await one("SELECT s.id, s.title FROM league_seasons s JOIN league_members m ON m.season_id = s.id WHERE s.state = 'active' AND m.user_id = ?", id);
      return m ? { title: m.title, points: num((await one("SELECT COALESCE(SUM(delta), 0) AS p FROM league_ledger WHERE season_id = ? AND user_id = ?", m.id, id)).p) } : null;
    }),
    part(async () => num((await one("SELECT COUNT(*) AS n FROM ai_messages WHERE user_id = ? AND role = 'user'", String(id))).n))
  ]);
  return { ok: true, study, change_at: change ? change + 7 * DAY > now ? change + 7 * DAY : 0 : 0, account, sessions, activity, pdf, mine, bank, league, assistant };
}
