// functions/_lib/msgcore.js — أدوات مشتركة للدردشة والرسائل الخاصة: عدّاد التغيير، الوسائط، إعادة التوجيه، البحث، التفاعلات، التثبيت.
// kind: 'room' | 'dm'. ref للمجموعة = رقمها، وللخاص = "<أصغر>-<أكبر>". كل قراءة هنا تتحمّل غياب الجدول (تعيد فراغاً).
import { shortName } from "./msgaccess.js";

export const roomScope = (roomId) => "room:" + roomId;
export const pairRef = (a, b) => { const x = Number(a), y = Number(b); return x < y ? x + "-" + y : y + "-" + x; };
export const dmScope = (a, b) => "dm:" + pairRef(a, b);
export const userScope = (id) => "u:" + id;
export const IMG = "[[img]]", ATT = "[[att]]", RE = "[[re]]";
export const VIDEO = "[[video]]", DOC = "[[file]]";

/* يزيد إصدار النطاقات بعد أي تغيير (إرسال/تعديل/حذف/قراءة خاصة/تفاعل/تثبيت) فتستيقظ الأجهزة المنتظرة في /api/msg/wait. لا يرمي */
export async function bump(env, ...scopes) {
  for (const s of scopes) {
    try { await env.DB.prepare("INSERT INTO msg_ver(scope, v) VALUES(?, 1) ON CONFLICT(scope) DO UPDATE SET v = v + 1").bind(s).run(); } catch { /* الجدول غير مطبَّق */ }
  }
}
/* بعد الإرسال: يختفي «يكتب الآن» فوراً */
export async function stopTyping(env, scope, userId) {
  try { await env.DB.prepare("DELETE FROM msg_typing WHERE scope=? AND user_id=?").bind(scope, userId).run(); } catch { /* لا شيء */ }
}

/* ---------- سطور الرسالة الخاصة ----------
   أول الرسالة قد يحمل سطوراً يكتبها الخادم وحده: إشارة [[at]]، تصويت [[poll]]، رد [[re]]، إعادة توجيه [[fw]]، مرفق [[att]]، صورة [[img]]، صوت [[voice]]. ثم نص الطالب.
   MARK يمنع نص الطالب نفسه من أن يبدأ بسطر منها (انتحال اقتباس أو ملف). */
export const VOICE = "[[voice]]", FW = "[[fw]]", POLL = "[[poll]]", AT = "[[at]]";
export const MARK = /^\[\[(re|fw|att|img|voice|video|file|poll|at)\]\]/;
export function split(body) {
  let t = String(body || ""), head = "";
  const out = {};
  for (let m = MARK.exec(t); m; m = MARK.exec(t)) {
    const nl = t.indexOf("\n"), line = nl < 0 ? t : t.slice(0, nl);
    try { out[m[1]] = JSON.parse(line.slice(m[0].length)); } catch { /* سطر تالف */ }
    head += line + "\n"; t = nl < 0 ? "" : t.slice(nl + 1);
  }
  return { ...out, head, text: t };
}
/* نص الرسالة للمعاينة والاقتباس والإشعار */
export function plain(body) {
  const p = split(body);
  if (p.poll) return "📊 " + String(p.poll.q || "");
  if (p.voice) return "🎤 " + (p.text || "رسالة صوتية");
  if (p.img) return "📷 " + (p.text || "صورة");
  if (p.video) return "🎬 " + (p.text || "فيديو");
  if (p.file) return "📎 " + (p.text || String(p.file.n || "ملف"));
  return p.text || (p.att ? String(p.att.title || "") : "");
}
/* يزيل السطور الخاصة المزوّرة من أول نص الطالب */
export const stripMarks = (t) => { let s = String(t || ""); while (MARK.test(s)) s = s.replace(MARK, "").trimStart(); return s; };
export const headOf = (body) => split(body).head;

const mediaLine = (m) => (m.kind === "voice" ? VOICE + JSON.stringify({ id: m.id, d: m.dur, w: m.name })
  : m.kind === "video" ? VIDEO + JSON.stringify({ id: m.id, d: m.dur, s: m.size })
  : m.kind === "file" ? DOC + JSON.stringify({ id: m.id, n: m.name, s: m.size })
  : IMG + JSON.stringify({ id: m.id, w: m.w, h: m.h }));
/* ربط ملف (صورة أو صوت أو فيديو أو مستند) رفعه المرسل ولم يُرسل بعد بهذه المحادثة. يعيد سطره أو null */
export async function claimMedia(env, id, ownerId, kind, ref) {
  if (!/^[0-9a-f]{32}$/.test(String(id || ""))) return null;
  try {
    const r = await env.DB.prepare("UPDATE msg_media SET scope_kind=?, scope_ref=? WHERE id=? AND owner_id=? AND scope_kind IS NULL").bind(kind, String(ref), id, ownerId).run();
    if (!r.meta || r.meta.changes !== 1) return null;
    return mediaLine(await env.DB.prepare("SELECT id, kind, name, size, w, h, dur FROM msg_media WHERE id=?").bind(id).first());
  } catch { return null; }
}
export const TOTAL_MEDIA = 200 * 1024 * 1024; // الصور والصوت (D1 المجانية 500 ميغا)
/* الفيديو والملفات في KV المشترك مع المحاضرات (LECTURES): 1 غيغا ونحو 1000 كتابة يومياً في الخطة المجانية، فلها سقف مستقل */
export const KV_KINDS = ["video", "file"];
export const KV_MAX_FILE = 20 * 1024 * 1024;
export const KV_TOTAL = 300 * 1024 * 1024;
export const KV_PER_DAY_ALL = 60;
export const kvKey = (id) => "chatm/" + id;
export const PER_DAY = { photo: 30, voice: 60, video: 5, file: 10 };
export const DAY_BYTES = 12 * 1024 * 1024;       // حصة الحساب الواحد في اليوم
export const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((v) => v.toString(16).padStart(2, "0")).join("");
/* هل يتسع لملف جديد؟ رمز الخطأ أو null */
export async function mediaRoom(env, ownerId, kind, size, now) {
  const kv = KV_KINDS.includes(kind), where = "kind " + (kv ? "IN" : "NOT IN") + " ('video','file')";
  const mine = await env.DB.prepare("SELECT COALESCE(SUM(kind=?),0) AS n, COALESCE(SUM(size),0) AS b FROM msg_media WHERE owner_id=? AND created_at>? AND " + where).bind(kind, ownerId, now - 86400000).first();
  if (mine.n >= PER_DAY[kind] || (!kv && mine.b + size > DAY_BYTES)) return kind + "_limit";
  if (kv) {
    const day = await env.DB.prepare("SELECT COUNT(*) AS n FROM msg_media WHERE kind IN ('video','file') AND created_at>?").bind(now - 86400000).first();
    if (day.n >= KV_PER_DAY_ALL) return "day_full";
  }
  const all = await env.DB.prepare("SELECT COALESCE(SUM(size),0) AS n FROM msg_media WHERE " + where).first();
  return all.n + size > (kv ? KV_TOTAL : TOTAL_MEDIA) ? "storage_full" : null;
}
/* يمسح من KV ملفات الصفوف المطابقة (قبل حذف صفوفها من D1). where من الشيفرة لا من المستخدم */
export async function dropKvWhere(env, where, ...args) {
  if (!env.LECTURES) return;
  try {
    const rows = (await env.DB.prepare("SELECT id FROM msg_media WHERE kind IN ('video','file') AND " + where).bind(...args).all()).results || [];
    for (const r of rows) await env.LECTURES.delete(kvKey(r.id));
  } catch { /* لا شيء */ }
}

/* إعادة التوجيه: يبني نص الرسالة الجديدة من رسالة يستطيع الطالب قراءتها. to = {kind, ref}.
   رسالة الغرفة تحمل اسم كاتبها؛ والرسالة الخاصة تُوسم «مُعاد توجيهها» بلا اسم (لا نكشف من كتبها). الاقتباس لا ينتقل.
   الصورة أو الصوت تُنسخ نسخة مستقلة، فحذف الأصل لا يكسرها ولا يوسّع من يراه. يعيد {body} أو {error, status} */
export async function forwardBody(env, me, fwd, to, roomOk, origin, now) {
  const id = Number(fwd && fwd.id), room = fwd && fwd.kind === "room", none = { error: "not_found", status: 404 };
  if (!Number.isSafeInteger(id) || id <= 0 || (!room && fwd.kind !== "dm")) return { error: "bad_request", status: 400 };
  const src = await env.DB.prepare(room ? "SELECT m.group_id AS room_id, m.body, m.deleted_at, COALESCE(NULLIF(a.display_name,''), u.name) AS user_name FROM chat_messages m JOIN users u ON u.id=m.sender_id LEFT JOIN user_avatars a ON a.user_id=u.id WHERE m.id=?" : "SELECT a_id, b_id, body, deleted_at FROM dm_messages WHERE id=?").bind(id).first();
  if (!src || src.deleted_at) return none;
  if (room ? !(await roomOk(env, me, src.room_id)) : src.a_id !== me.id && src.b_id !== me.id) return none;
  const p = split(src.body);
  if (p.poll) return { error: "bad_request", status: 400 }; // الأصوات مربوطة بالرسالة الأصلية
  let body = FW + JSON.stringify({ n: p.fw ? String(p.fw.n || "") : room ? shortName(src.user_name) : "" }), text = p.text;
  if (p.att) {
    if (to.kind === "room") body += "\n" + ATT + JSON.stringify(p.att);
    else text = "📎 " + p.att.title + "\n" + origin + "/" + String(p.att.href).replace(/^\/+/, "") + (text ? "\n" + text : ""); // الخاص بلا بطاقات: عنوان ورابط
  }
  const mid = (p.img || p.voice || p.video || p.file || {}).id;
  if (mid) {
    const m = await env.DB.prepare("SELECT id, kind, name, mime, size, w, h, dur FROM msg_media WHERE id=?").bind(mid).first();
    if (!m) return none;
    const full = await mediaRoom(env, me.id, m.kind, m.size, now);
    if (full) return { error: full, status: full === "storage_full" ? 507 : 429 };
    const nid = newId();
    if (KV_KINDS.includes(m.kind)) {
      const buf = env.LECTURES ? await env.LECTURES.get(kvKey(mid), "arrayBuffer") : null;
      if (!buf) return none;
      await env.LECTURES.put(kvKey(nid), buf);
    } else await env.DB.prepare("INSERT INTO msg_media_chunks(media_id,seq,owner_id,data) SELECT ?,seq,?,data FROM msg_media_chunks WHERE media_id=?").bind(nid, me.id, mid).run();
    await env.DB.prepare("INSERT INTO msg_media(id,owner_id,kind,name,mime,size,w,h,dur,created_at,scope_kind,scope_ref) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(nid, me.id, m.kind, m.name, m.mime, m.size, m.w, m.h, m.dur, now, to.kind, String(to.ref)).run();
    body += "\n" + mediaLine({ ...m, id: nid });
  }
  if (text) body += "\n" + text;
  return { body };
}

/* ---------- البحث ---------- يتجاهل الحركات والهمزات وة/ه وى/ي وحالة الأحرف اللاتينية */
export const norm = (s) => String(s || "").toLowerCase().replace(/[\u064b-\u065f\u0670\u0640\u200c]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى|ی/g, "ي").replace(/ة/g, "ه").replace(/ک/g, "ك").replace(/\s+/g, " ").trim();
export function searchRows(rows, q, max = 40) {
  const out = [];
  for (const r of rows) {
    const t = plain(r.body).replace(/\s+/g, " "), i = norm(t).indexOf(q);
    if (i < 0) continue;
    out.push({ id: r.id, by: r.by, n: r.n, at: r.created_at, t: (i > 50 ? "…" + t.slice(i - 30, i + 90) : t.slice(0, 120)) });
    if (out.length >= max) break;
  }
  return out;
}
/* من سطور الخادم فقط، لا من نص الطالب (وإلا حذفت رسالةٌ مزوّرة ملفَ غيره) */
export const mediaIdOf = (body) => { const p = split(body), id = (p.img || p.voice || p.video || p.file || {}).id; return /^[0-9a-f]{32}$/.test(id || "") ? id : null; };
export async function dropPhoto(env, id) {
  if (!id) return;
  await dropKvWhere(env, "id=?", id);
  try {
    await env.DB.prepare("DELETE FROM msg_media_chunks WHERE media_id=?").bind(id).run();
    await env.DB.prepare("DELETE FROM msg_media WHERE id=?").bind(id).run();
  } catch { /* لا شيء */ }
}
/* هل كتم المستخدم إشعارات هذه المحادثة الخاصة؟ */
export async function isQuiet(env, userId, peerId) {
  try { return !!(await env.DB.prepare("SELECT 1 AS x FROM dm_prefs WHERE user_id=? AND peer_id=? AND quiet=1").bind(userId, peerId).first()); } catch { return false; }
}
/* بعد حذف رسالة عند الجميع: تفاعلاتها وأصواتها وملفها. keep = بلاغ لم يُراجَع، فيبقى الملف دليلاً لا يراه إلا المسؤول */
export async function purgeMessage(env, kind, msgId, body, keep) {
  const run = (sql, ...a) => env.DB.prepare(sql).bind(...a).run();
  try {
    await run("DELETE FROM msg_reactions WHERE scope_kind=? AND msg_id=?", kind, msgId);
    if (kind === "dm") await run("DELETE FROM dm_pins WHERE message_id=?", msgId);
    else for (const t of ["chat_poll_votes", "chat_poll_closed"]) await run("DELETE FROM " + t + " WHERE msg_id=?", msgId);
    if (keep) await run("UPDATE msg_media SET scope_kind=? WHERE id=? AND scope_kind=?", "x" + kind, mediaIdOf(body) || "", kind);
  } catch { /* لا شيء */ }
  if (!keep) await dropPhoto(env, mediaIdOf(body));
}
/* إشعار واحد في الدقيقة على الأكثر لكل مستلم من كل محادثة */
export async function mayNotify(env, userId, scope, now) {
  try {
    const r = await env.DB.prepare("INSERT INTO msg_notified(user_id,scope,at) VALUES(?1,?2,?3) ON CONFLICT(user_id,scope) DO UPDATE SET at=excluded.at WHERE msg_notified.at<=?3-60000").bind(userId, scope, now).run();
    return !!(r.meta && r.meta.changes);
  } catch { return false; }
}

/* تفاعلات الرسائل ذات الأرقام [from..to] في محادثة: { رقم: [[إيموجي، العدد، هل أنا منهم]] } */
export async function reactionsFor(env, kind, where, args, me, from, to) {
  const out = {};
  const tbl = kind === "room" ? "chat_messages" : "dm_messages";
  try {
    const rows = (await env.DB.prepare(
      "SELECT x.msg_id AS id, x.emoji AS e, COUNT(*) AS n, MAX(CASE WHEN x.user_id=? THEN 1 ELSE 0 END) AS me FROM " + tbl + " m CROSS JOIN msg_reactions x ON x.scope_kind=? AND x.msg_id=m.id " +
      "WHERE " + where + " AND m.id>=? AND m.id<=? AND m.deleted_at IS NULL GROUP BY x.msg_id, x.emoji ORDER BY x.msg_id, MIN(x.created_at)"
    ).bind(me, kind, ...args, from, to).all()).results || [];
    for (const r of rows) (out[r.id] = out[r.id] || []).push([r.e, r.n, r.me]);
  } catch { /* الجدول غير مطبَّق */ }
  return out;
}
