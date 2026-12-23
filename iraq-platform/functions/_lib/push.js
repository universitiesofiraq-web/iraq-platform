// functions/_lib/push.js — الإشعارات على الهاتف (Web Push).

/* العقد المشترك لكل الميزات (لا تغيّره):
   notify(env, { kind, title, body, url, tag, audience: { user_ids?, stage_ids?, department_id? }, exclude? })
   kind: "lecture" | "announcement" | "exam" | "timetable" | "message" | "grade".
   لا يرمي خطأ أبداً، ولا يفعل شيئاً إن لم تُضبط مفاتيح VAPID. استدعِه داخل waitUntil. */
export async function notify(env, msg) { return { sent: 0 }; }

export async function handlePush(req, env, opts = {}) { return null; }
