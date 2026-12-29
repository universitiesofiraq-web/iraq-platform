// functions/_lib/msgreports.js — بلاغات الرسائل الخاصة للمشرف العام (تستدعيه msg.js بعد التحقق من الجلسة والأصل والصلاحية).
//   GET  /api/msg/reports?done=0|1       رسالة واحدة لكل صف، من لقطة البلاغ
//   POST /api/msg/reports {id, act}      act: done (لا مخالفة) · open · delete (تُحذف عند الطرفين)
// المشرف يرى الرسالة المُبلَّغ عنها وحدها، لا بقية المحادثة. بلاغات المجموعات يراجعها مسؤول المرحلة في group_chat_moderation.js.
import { split, plain, mediaIdOf, dropPhoto } from "./msgcore.js";
import { shortName } from "./msgaccess.js";
import { notify } from "./push.js";
import { removeDm } from "./dm.js";

const rowsOf = (r) => r.results || [];

/* إشعار عن أول بلاغ على الرسالة: مسؤولو المرحلة للمجموعة، والمشرفون العامون للخاص. بلا نص الرسالة. */
export async function onReport(env, kind, id, opts = {}) {
  const work = (async () => {
    if (kind === "dm") await env.DB.prepare("DELETE FROM dm_report_done WHERE message_id=?").bind(id).run();
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${kind === "dm" ? "dm_reports" : "chat_reports"} WHERE message_id=?`).bind(id).first();
    if (n.n !== 1) return;
    let ids, url;
    if (kind === "dm") {
      const emails = String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10);
      ids = rowsOf(await env.DB.prepare("SELECT user_id FROM global_admins WHERE active=1 UNION SELECT id FROM users WHERE active=1 AND lower(email) IN (SELECT value FROM json_each(?)) LIMIT 10").bind(JSON.stringify(emails)).all());
      url = "group-chat-admin.html?view=dm";
    } else {
      const g = await env.DB.prepare("SELECT m.group_id, g.stage_id FROM chat_messages m JOIN chat_groups g ON g.id=m.group_id WHERE m.id=?").bind(id).first();
      ids = rowsOf(await env.DB.prepare("SELECT user_id FROM scopes WHERE type='stage' AND node_id=? AND level='rep' LIMIT 10").bind(g.stage_id).all());
      url = "group-chat-admin.html?stage_id=" + g.stage_id + "&room=" + g.group_id;
    }
    if (ids.length) await notify(env, { kind: "message", title: "بلاغ عن رسالة", body: "وصل بلاغ جديد يحتاج مراجعتك.", url, tag: "msg-report", audience: { user_ids: ids.map((x) => x.user_id) } });
  })().catch(() => null);
  if (opts.waitUntil) opts.waitUntil(work); else await work;
}

export async function listReports(env, wantDone) {
  const rows = rowsOf(await env.DB.prepare(`SELECT r.message_id, r.reporter_id, r.reason, r.created_at, r.sender_id, r.body, m.created_at AS sent_at,
      CASE WHEN m.id IS NULL OR m.deleted_at IS NOT NULL THEN 1 ELSE 0 END AS gone, d.action,
      COALESCE(NULLIF(sa.display_name,''), su.name) AS sender, COALESCE(NULLIF(ra.display_name,''), ru.name) AS reporter
    FROM dm_reports r LEFT JOIN dm_messages m ON m.id=r.message_id LEFT JOIN dm_report_done d ON d.message_id=r.message_id
    LEFT JOIN users su ON su.id=r.sender_id LEFT JOIN user_avatars sa ON sa.user_id=r.sender_id
    LEFT JOIN users ru ON ru.id=r.reporter_id LEFT JOIN user_avatars ra ON ra.user_id=r.reporter_id
    WHERE d.message_id IS ${wantDone ? "NOT " : ""}NULL ORDER BY r.id DESC LIMIT 200`).all());
  const by = new Map();
  for (const r of rows) {
    let x = by.get(r.message_id);
    if (!x) by.set(r.message_id, x = { id: r.message_id, at: r.sent_at || null, deleted: !!r.gone, text: plain(r.body), media: mediaIdOf(r.body), voice: !!split(r.body).voice, video: !!split(r.body).video, file: !!split(r.body).file, done: r.action || null,
      sender: { id: r.sender_id, name: shortName(r.sender || "حساب محذوف") }, reports: [] });
    x.reports.push({ name: shortName(r.reporter || "حساب محذوف"), reason: r.reason, at: r.created_at });
  }
  return { items: [...by.values()].slice(0, 60) };
}

/* يعيد [رمز خطأ، الحالة] أو null */
export async function actOnReport(env, me, b, now) {
  const id = Number(b.id), act = b.act;
  if (!Number.isSafeInteger(id) || id < 1 || !["done", "open", "delete"].includes(act)) return ["bad_request", 400];
  const rep = await env.DB.prepare("SELECT body FROM dm_reports WHERE message_id=? LIMIT 1").bind(id).first();
  if (!rep) return ["not_found", 404]; // رسالة لم يُبلَّغ عنها لا تُمسّ من هنا
  if (act === "open") { await env.DB.prepare("DELETE FROM dm_report_done WHERE message_id=?").bind(id).run(); return null; }
  const msg = await env.DB.prepare("SELECT a_id, b_id, sender_id, body, deleted_at FROM dm_messages WHERE id=?").bind(id).first();
  if (act === "delete" && msg && !msg.deleted_at) await removeDm(env, id, msg, now, false);
  else if (!msg || msg.deleted_at) await dropPhoto(env, mediaIdOf(rep.body)); // انتهت المراجعة: لا حاجة للملف المحتجز
  await env.DB.prepare("INSERT OR REPLACE INTO dm_report_done(message_id,action,by_id,at) VALUES(?,?,?,?)").bind(id, act, me.id, now).run();
  return null;
}
