// functions/_lib/telegram.js — بوت تلغرام: ينقل ملفات PDF من مجموعة مرحلة (أو مادة) إلى قائمة الرفع نفسها.
// خامل تماماً بلا السرّ TELEGRAM_BOT_TOKEN (كل المسارات 503). الإعداد: docs/TELEGRAM-SETUP.md.
//
// الأمان: المجموعة يربطها مسؤول المرحلة برمز لمرة واحدة، وتُفحص صلاحيته من جديد عند كل ملف وكل زر.
// ملف المجموعة ينتظر المراجعة إلا إن فعّل المسؤول النشر التلقائي لها. ما يرسله المسؤول بنفسه إلى البوت يأخذ حالة رفعه المعتاد.
//
// المسارات (تحت /api/telegram/):
//   POST hook     تحديثات تلغرام؛ يُتحقق منها بالترويسة X-Telegram-Bot-Api-Secret-Token
//   GET  stages?q= · GET status?stage_id=
//   POST webhook (المشرف العام) · POST code {stage_id,subject_id?,kind} · POST group {chat_id,auto_publish} · POST unlink {chat_id}
//   POST account/unlink · POST resolve {id,subject_id,number,type,title} · POST ignore {id}
import N from "../../site/js/upload-names.js";
import { importPdf, patchEntry, dropEntries, LIMITS } from "../../netlify/lib/core.mjs";
import { kvStore } from "./kvstore.js";
import { d1Manifest } from "./d1manifest.js";
import { currentUser } from "./auth.js";
import { policy } from "./scope.js";
import { managedStages, stageRow, posInt, isStaff } from "./stage_access.js";
import { sameOriginOrAbsent, sameOriginOrFetchSite } from "./origin.js";
import { serviceErrorResponse } from "./service-errors.js";
import { notify } from "./push.js";

const API = "https://api.telegram.org";
const CODE_MS = 15 * 60 * 1000, BUSY_MS = 5 * 60 * 1000, DAY = 24 * 3600 * 1000;
export const QUOTA = { stageDay: 40, allDay: 120, waiting: 100 };
const enc = new TextEncoder();
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export async function hookSecret(token) {
  const key = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("dafatna-telegram-hook:v1"))));
}
function sameText(a, b) { // زمن ثابت: كلا النصين بصمة بطول ثابت
  let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ---------- مطابقة المادة من اسم الملف والتعليق ---------- */
const STOP = new Set(("the of and in to for a an on with principles principle introduction intro basic basics general " +
  "lecture lec lect session week part dr prof doctor pdf slides slide final new file chapter ch ii iii " +
  "مبادئ مقدمه اساسيات العامه محاضره المحاضره الدكتور الدكتوره ملف ماده").split(" "));
const norm = (s) => String(s || "").toLowerCase().replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ًٌٍَُِّْـ]/g, "").replace(/[^a-z\u0600-\u06ff]+/g, " ").trim();
const words = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w) => (w.length > 6 ? w.slice(0, 6) : w);

/* subjects: [{id,name_ar,name_en}]. يعيد رقم المادة إن كانت المطابقة واضحة، وإلا null */
export function matchSubject(text, subjects) {
  const have = new Set(words(text).map(stem)), df = {};
  const toks = subjects.map((c) => new Set([c.name_ar, c.name_en].flatMap(words).map(stem)));
  toks.forEach((t) => t.forEach((w) => { df[w] = (df[w] || 0) + 1; }));
  const ranked = subjects.map((c, i) => {
    let score = 0; toks[i].forEach((w) => { if (have.has(w)) score += 1 / df[w]; });
    return { id: c.id, score };
  }).sort((a, b) => b.score - a.score);
  const best = ranked[0], second = ranked[1];
  return best && best.score >= 1 && (!second || second.score <= best.score * 0.6) ? best.id : null;
}
const stageSubjects = async (env, stageId) => (await env.DB.prepare(
  "SELECT sb.id, sb.name_ar, sb.name_en, t.number AS term FROM subjects sb JOIN terms t ON t.id=sb.term_id WHERE t.stage_id=? " +
  "AND NOT EXISTS (SELECT 1 FROM hidden_subjects h WHERE h.subject_id=sb.id) ORDER BY t.number, sb.id LIMIT 60").bind(stageId).all()).results || [];

/* ---------- واجهة تلغرام. الرمز في العنوان، فلا يُسجَّل أي خطأ منها ---------- */
async function tg(env, ctx, method, body) {
  try {
    const r = await ctx.fetch(`${API}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
    return await r.json();
  } catch { return { ok: false }; }
}
async function download(env, ctx, fileId) {
  const meta = await tg(env, ctx, "getFile", { file_id: fileId }), path = meta.ok && meta.result && meta.result.file_path;
  if (!path) return null;
  try {
    const r = await ctx.fetch(`${API}/file/bot${env.TELEGRAM_BOT_TOKEN}/${path}`);
    if (!r.ok || Number(r.headers.get("content-length")) > LIMITS.file) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch { return null; }
}
const send = (env, ctx, chat, text, kb) => tg(env, ctx, "sendMessage", { chat_id: chat, text, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });

/* ---------- الصلاحيات ---------- */
const userRow = (env, id) => env.DB.prepare("SELECT id, name, email, active FROM users WHERE id=? AND active=1").bind(id).first();
async function accountOf(env, tgId) {
  const a = posInt(tgId) && await env.DB.prepare("SELECT tg_id, user_id, stage_id FROM telegram_accounts WHERE tg_id=?").bind(tgId).first();
  const user = a && await userRow(env, a.user_id);
  return user ? { ...a, user, pol: await policy(env, user) } : null;
}
const depsOf = (env, ctx) => ({ store: kvStore(env.LECTURES), manifest: d1Manifest(env.DB, env.LECTURES), now: ctx.now });
const place = (s) => `${s.department} · المرحلة ${s.number}`;
const ERR = {
  quota: "بلغت المرحلة حد اليوم. أعد المحاولة غداً من صفحة تلغرام في المنصة.", forbidden: "من ربط المجموعة لم يعد يملك صلاحية على المادة.",
  too_big: "الملف أكبر من 20 ميغابايت.", not_pdf: "الملف ليس PDF سليماً.", download: "تعذّر تنزيل الملف من تلغرام.", server: "تعذّر الحفظ. أعد المحاولة من المنصة."
};

/* ---------- الاستيراد ---------- */
const fileRow = (env, id) => env.DB.prepare("SELECT * FROM telegram_files WHERE id=?").bind(id).first();
const lectureUrl = (s, courseId, n) => "course.html?" + new URLSearchParams({ id: courseId, dept: s.department_id, stage: s.number }) + (n ? "#lec-" + n : "");
async function announce(env, ctx, stage, subject, entry) {
  await notify(env, { kind: "lecture", title: "محاضرة جديدة · " + subject.name_ar, body: entry.number ? `المحاضرة ${entry.number}: ${entry.title}` : entry.label,
    url: lectureUrl(stage, entry.courseId, entry.number), tag: "course-" + entry.courseId, audience: { stage_ids: [stage.id] }, exclude: entry.uploadedBy });
}

/* يستورد صفاً محدد المادة والرقم باسم actor. يعيد { entry } أو { error } ويكتب الحالة في الصف */
export async function importFile(env, ctx, id, actor) {
  const now = ctx.now();
  // حجز ذرّي: زران متزامنان أو إعادة إرسال من تلغرام لا يرفعان الملف مرتين
  const got = await env.DB.prepare("UPDATE telegram_files SET status='busy', error='', at=?1 WHERE id=?2 AND (status IN ('ask','failed') OR (status='busy' AND at<?3))").bind(now, id, now - BUSY_MS).run();
  if (!got.meta.changes) return { error: "busy" };
  const row = await fileRow(env, id);
  const end = async (status, error, entryId = null) => { await env.DB.prepare("UPDATE telegram_files SET status=?, error=?, entry_id=? WHERE id=?").bind(status, error, entryId, id).run(); return { error }; };
  try {
    const subject = (await stageSubjects(env, row.stage_id)).find((s) => s.id === row.subject_id);
    const number = row.type === "exam" ? 0 : row.number;
    if (!subject || !(number > 0 || row.type === "exam")) return await end("ask", "");
    const courseId = "s" + subject.id, pol = await policy(env, actor);
    if (!(await pol.upload(courseId))) return await end("failed", "forbidden");
    const used = await env.DB.prepare("SELECT COUNT(*) AS all_n, COALESCE(SUM(stage_id=?1),0) AS stage_n FROM telegram_files WHERE at>?2 AND status='done'").bind(row.stage_id, now - DAY).first();
    if (used.stage_n >= QUOTA.stageDay || used.all_n >= QUOTA.allDay) return await end("failed", "quota");
    const group = row.direct ? null : await env.DB.prepare("SELECT auto_publish FROM telegram_groups WHERE chat_id=? AND stage_id=?").bind(row.chat_id, row.stage_id).first();
    const approved = (row.direct || group?.auto_publish) && await pol.manageCourse(courseId);
    const bytes = await download(env, ctx, row.file_id);
    if (!bytes) return await end("failed", "download");
    const deps = depsOf(env, ctx);
    const taken = (await deps.manifest.read()).filter((e) => e.courseId === courseId && e.number === number && e.type === row.type).map((e) => e.label);
    const r = await importPdf(deps, { bytes, courseId, number, type: row.type, title: row.title || "المحاضرة " + number, label: N.uniqueLabel(N.suggestLabel(row.name, row.type), taken),
      filename: row.name, by: "Telegram: " + (row.sender || actor.name), userId: actor.id, status: approved ? "approved" : "pending" });
    if (r.error) return await end("failed", r.error);
    await end("done", "", r.entry.id);
    const stage = await stageRow(env, row.stage_id);
    if (approved) await announce(env, ctx, stage, subject, r.entry).catch(() => {});
    return { entry: r.entry, subject, stage };
  } catch (e) {
    console.error("telegram import", String(e && e.name));
    return end("failed", "server");
  }
}
const resultText = (row, r) => r.error ? (r.error === "busy" ? "يُعالَج هذا الملف الآن أو عولج من قبل." : `⚠️ «${row.name}»: ${ERR[r.error] || ERR.server}`)
  : `${r.entry.status === "approved" ? "✅ نُشر" : "🕓 وصل وينتظر المراجعة"}: «${row.name}»\nالمادة: ${r.subject.name_ar}\n${r.entry.number ? `المحاضرة ${r.entry.number}: ${r.entry.title}` : "أسئلة سنوات سابقة"}`;
const doneKb = (id, r) => r.error ? null : [
  ...(r.entry.status === "approved" ? [] : [[{ text: "✅ نشر", callback_data: "p:" + id }]]),
  [{ text: "مادة أخرى", callback_data: "m:" + id }, { text: "حذف", callback_data: "u:" + id }]];
const subjectKb = (id, list, kind) => list.slice(0, 40).map((s) => [{ text: s.name_ar.slice(0, 60), callback_data: `${kind}:${id}:${s.id}` }]).concat(kind === "c" ? [[{ text: "✖ تجاهل الملف", callback_data: "x:" + id }]] : []);
function numberKb(id) {
  const rows = [];
  for (let r = 0; r < 5; r++) rows.push([1, 2, 3, 4, 5, 6].map((k) => ({ text: String(r * 6 + k), callback_data: `n:${id}:${r * 6 + k}` })));
  return rows.concat([[{ text: "أسئلة سنوات سابقة (للمادة كلها)", callback_data: `n:${id}:0` }], [{ text: "✖ تجاهل الملف", callback_data: "x:" + id }]]);
}
/* رسالة الخطوة التالية لصف ناقص، أو نتيجة استيراده */
async function advance(env, ctx, id, actor) {
  const row = await fileRow(env, id);
  if (!row.subject_id) return { text: `📄 ${row.name}\nلم أعرف المادة. اختر مادته:`, kb: subjectKb(id, await stageSubjects(env, row.stage_id), "c") };
  if (!row.number && row.type !== "exam") return { text: `📄 ${row.name}\nما رقم المحاضرة؟ إن كان أكبر من 30 فحدده من صفحة تلغرام في المنصة.`, kb: numberKb(id) };
  const r = await importFile(env, ctx, id, actor);
  return { text: resultText(row, r), kb: doneKb(id, r) };
}

/* ---------- تحديثات تلغرام ---------- */
export async function processUpdate(update, env, ctx) {
  if (update.callback_query) return onButton(update.callback_query, env, ctx);
  const m = update.message || update.channel_post;
  if (!m || !m.chat || !Number.isSafeInteger(m.chat.id)) return;
  if (m.migrate_to_chat_id && Number.isSafeInteger(m.migrate_to_chat_id)) {
    await env.DB.prepare("UPDATE OR IGNORE telegram_groups SET chat_id=? WHERE chat_id=?").bind(m.migrate_to_chat_id, m.chat.id).run(); return;
  }
  const text = String(m.text || "").trim();
  if (text.startsWith("/")) return onCommand(m, text, env, ctx);
  if (m.document) return onDocument(m, env, ctx); // باقي رسائل المجموعة لا تُقرأ ولا تُحفظ
}

async function onCommand(m, text, env, ctx) {
  const [head, arg = ""] = text.split(/\s+/, 2), cmd = head.replace(/@\w+$/, "").toLowerCase(), priv = m.chat.type === "private", now = ctx.now();
  if ((cmd === "/start" || cmd === "/link") && arg) {
    if (!/^[0-9a-f]{20}$/.test(arg)) return;
    // استهلاك الرمز ذرّياً: لا يُستعمل مرتين، ولا رمز حساب في مجموعة أو العكس
    const code = await env.DB.prepare("DELETE FROM telegram_codes WHERE code_hash=? AND expires_at>? AND kind=? RETURNING user_id, stage_id, subject_id").bind(await sha(arg), now, priv ? "account" : "group").first();
    if (!code) return priv ? send(env, ctx, m.chat.id, "الرمز غير صحيح أو انتهت مدته. أنشئ رمزاً جديداً من صفحة تلغرام في دفعتنا.") : undefined;
    const user = await userRow(env, code.user_id), stage = user && await stageRow(env, code.stage_id);
    if (!stage || !(await (await policy(env, user)).manage("stage", code.stage_id))) return;
    if (priv) {
      if (!posInt(m.from && m.from.id)) return;
      await env.DB.batch([
        env.DB.prepare("DELETE FROM telegram_accounts WHERE user_id=? OR tg_id=?").bind(user.id, m.from.id),
        env.DB.prepare("INSERT INTO telegram_accounts (tg_id,user_id,name,stage_id,linked_at) VALUES (?,?,?,?,?)").bind(m.from.id, user.id, clean(m.from.first_name || m.from.username, 60), stage.id, now)]);
      return send(env, ctx, m.chat.id, `رُبط حسابك بدفعتنا ✅\nالمرحلة: ${place(stage)}\n\nأرسل أو أعد توجيه ملف PDF إلى هنا فيُرفع إلى مادته. وستصلك هنا أسئلة الملفات التي لا أعرف مادتها أو رقمها.`);
    }
    await env.DB.prepare("INSERT INTO telegram_groups (chat_id,title,stage_id,subject_id,created_by,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, stage_id=excluded.stage_id, subject_id=excluded.subject_id, auto_publish=0, created_by=excluded.created_by, created_at=excluded.created_at")
      .bind(m.chat.id, clean(m.chat.title, 80), stage.id, code.subject_id, user.id, now).run();
    return send(env, ctx, m.chat.id, `رُبطت هذه المجموعة بدفعتنا ✅\n${place(stage)}\nملفات PDF التي تُنشر هنا تُرسل إلى مراجعة ممثل المرحلة قبل ظهورها في المنصة.`);
  }
  if (cmd === "/unlink" && !priv) {
    const a = await accountOf(env, m.from && m.from.id), g = a && await env.DB.prepare("SELECT stage_id FROM telegram_groups WHERE chat_id=?").bind(m.chat.id).first();
    if (!g || !(await a.pol.manage("stage", g.stage_id))) return;
    await env.DB.prepare("DELETE FROM telegram_groups WHERE chat_id=?").bind(m.chat.id).run();
    return send(env, ctx, m.chat.id, "فُك ربط هذه المجموعة. لن تُنقل ملفاتها.");
  }
  if (cmd === "/start" && priv) return send(env, ctx, m.chat.id, (await accountOf(env, m.from && m.from.id)) ? "أرسل أو أعد توجيه ملف PDF وسأرفعه إلى مرحلتك." : "هذا البوت لمسؤولي المراحل في دفعتنا. اربط حسابك من صفحة تلغرام في المنصة.");
}

async function onDocument(m, env, ctx) {
  const priv = m.chat.type === "private", doc = m.document;
  let stageId, subjectId = null, actor, account;
  if (priv) {
    account = await accountOf(env, m.from && m.from.id);
    if (!account) return;
    stageId = account.stage_id; actor = account.user;
    if (!(await account.pol.manage("stage", stageId))) return send(env, ctx, m.chat.id, "لم تعد تملك صلاحية على هذه المرحلة.");
  } else {
    const g = await env.DB.prepare("SELECT * FROM telegram_groups WHERE chat_id=?").bind(m.chat.id).first();
    if (!g) return;
    actor = await userRow(env, g.created_by); stageId = g.stage_id; subjectId = g.subject_id;
    if (!actor || !(await (await policy(env, actor)).manage("stage", stageId))) return; // سُحبت صلاحية من ربطها
    account = await env.DB.prepare("SELECT tg_id FROM telegram_accounts WHERE user_id=?").bind(actor.id).first();
  }
  const tell = (text, kb) => (account ? send(env, ctx, account.tg_id, text, kb) : undefined);
  const name = clean(doc.file_name || "lecture.pdf", 120);
  if (doc.mime_type !== "application/pdf" && !/\.pdf$/i.test(name)) return priv ? tell("أنقل ملفات PDF فقط.") : undefined;
  if (doc.file_size > LIMITS.file) return tell(`«${name}»: ${ERR.too_big} ارفعه مضغوطاً من صفحة الرفع.`);
  if (!doc.file_id || !doc.file_unique_id) return;
  const caption = String(m.caption || "").slice(0, 300), s = N.suggest(name), cap = N.lectureNumber(caption);
  if (!subjectId) subjectId = matchSubject(name + " " + caption, await stageSubjects(env, stageId));
  const from = m.from || {}, now = ctx.now();
  // الملف نفسه لا يُرفع مرتين في المرحلة، والمتجاهَل يعود إن أُرسل من جديد إلى البوت مباشرة
  const ins = await env.DB.prepare("INSERT OR IGNORE INTO telegram_files (stage_id,file_uid,file_id,chat_id,owner_id,direct,sender,name,title,type,number,subject_id,at) " +
    "SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13 WHERE (SELECT COUNT(*) FROM telegram_files WHERE stage_id=?1 AND status IN ('ask','failed')) < ?14 RETURNING id")
    .bind(stageId, clean(doc.file_unique_id, 100), String(doc.file_id).slice(0, 300), m.chat.id, actor.id, priv ? 1 : 0, clean(from.first_name || from.username || m.chat.title, 40), name,
      s.title || N.suggestTitle(caption.split("\n")[0] || ""), s.type === "exam" ? "exam" : "lecture", s.number || (cap ? cap.number : null), subjectId, now, QUOTA.waiting).first();
  let id = ins && ins.id;
  if (!id && priv) {
    const old = await env.DB.prepare("SELECT id, status FROM telegram_files WHERE stage_id=? AND file_uid=?").bind(stageId, clean(doc.file_unique_id, 100)).first();
    if (!old) return tell("توجد ملفات كثيرة تنتظر تحديد مادتها. أكملها من صفحة تلغرام في المنصة أولاً.");
    if (old.status === "done" || old.status === "busy") return tell("هذا الملف وصل سابقاً.");
    await env.DB.prepare("UPDATE telegram_files SET status='ask', direct=1, chat_id=?, owner_id=?, file_id=? WHERE id=? AND status<>'busy'").bind(m.chat.id, actor.id, String(doc.file_id).slice(0, 300), old.id).run();
    id = old.id;
  }
  if (!id) return;
  const r = await advance(env, ctx, id, actor);
  return tell(r.text, r.kb);
}

async function onButton(q, env, ctx) {
  await tg(env, ctx, "answerCallbackQuery", { callback_query_id: q.id });
  if (!q.message || !q.message.chat || q.message.chat.type !== "private") return;
  const [kind, rawId, val] = String(q.data || "").split(":"), id = posInt(rawId);
  const a = id && await accountOf(env, q.from && q.from.id), row = a && await fileRow(env, id);
  if (!row || !(await a.pol.manage("stage", row.stage_id))) return;
  const say = (text, kb) => tg(env, ctx, "editMessageText", { chat_id: q.message.chat.id, message_id: q.message.message_id, text, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
  const deps = depsOf(env, ctx), subjects = await stageSubjects(env, row.stage_id);

  if (kind === "x") {
    const r = await env.DB.prepare("UPDATE telegram_files SET status='ignored' WHERE id=? AND status IN ('ask','failed')").bind(id).run();
    return say(r.meta.changes ? `تُجوهل «${row.name}».` : "عولج هذا الملف من قبل.");
  }
  if (kind === "c" || kind === "n") {
    if (row.status !== "ask" && row.status !== "failed") return say("عولج هذا الملف من قبل.");
    const n = Number(val);
    if (kind === "c") {
      if (!subjects.some((s) => s.id === n)) return;
      await env.DB.prepare("UPDATE telegram_files SET subject_id=? WHERE id=?").bind(n, id).run();
    } else {
      if (!Number.isInteger(n) || n < 0 || n > 999) return;
      await env.DB.prepare("UPDATE telegram_files SET number=?, type=? WHERE id=?").bind(n || null, n ? "lecture" : "exam", id).run();
    }
    const r = await advance(env, ctx, id, a.user);
    return say(r.text, r.kb);
  }
  const entry = row.entry_id && (await deps.manifest.read()).find((e) => e.id === row.entry_id);
  if (!entry) return say("هذا الملف لم يعد موجوداً.");
  if (!(await a.pol.manageCourse(entry.courseId))) return say("لا تملك صلاحية على مادة هذا الملف.");
  const subject = subjects.find((s) => "s" + s.id === entry.courseId) || { name_ar: "" }, stage = await stageRow(env, row.stage_id);
  if (kind === "p") {
    const was = entry.status, e = await patchEntry(deps, entry.id, { status: "approved" });
    if (e && was !== "approved") await announce(env, ctx, stage, subject, e).catch(() => {});
    return e ? say(resultText(row, { entry: e, subject }), doneKb(id, { entry: e })) : say("هذا الملف لم يعد موجوداً.");
  }
  if (kind === "u") {
    await dropEntries(deps, (e) => e.id === entry.id);
    await env.DB.prepare("UPDATE telegram_files SET status='ignored', entry_id=NULL WHERE id=?").bind(id).run();
    return say(`حُذف «${row.name}» من المنصة.`);
  }
  if (kind === "m") return say(`📄 ${row.name}\nاختر المادة الصحيحة:`, subjectKb(id, subjects, "v"));
  if (kind === "v") {
    const to = subjects.find((s) => s.id === Number(val));
    if (!to || !(await a.pol.manageCourse("s" + to.id))) return;
    const e = await patchEntry(deps, entry.id, { courseId: "s" + to.id });
    if (!e) return say("هذا الملف لم يعد موجوداً.");
    await env.DB.prepare("UPDATE telegram_files SET subject_id=? WHERE id=?").bind(to.id, id).run();
    return say(resultText(row, { entry: e, subject: to }), doneKb(id, { entry: e }));
  }
}

/* ---------- المسارات ---------- */
async function body(req) { try { const t = await req.text(), v = t.length <= 2000 ? JSON.parse(t) : null; return v && typeof v === "object" ? v : null; } catch { return null; } }

async function status(req, env, ctx, me, pol) {
  const url = new URL(req.url), stageId = posInt(url.searchParams.get("stage_id"));
  const bot = await tg(env, ctx, "getMe"), out = { ok: true, admin: pol.admin, bot: bot.ok ? { username: bot.result.username, reads_groups: !!bot.result.can_read_all_group_messages } : null };
  if (pol.admin) {
    const h = await tg(env, ctx, "getWebhookInfo");
    out.webhook = { active: !!h.ok && h.result.url === url.origin + "/api/telegram/hook", waiting: (h.ok && h.result.pending_update_count) || 0 };
  }
  const acc = await env.DB.prepare("SELECT name, stage_id FROM telegram_accounts WHERE user_id=?").bind(me.id).first();
  const accStage = acc && await stageRow(env, acc.stage_id);
  out.account = acc ? { name: acc.name, stage: accStage ? { id: accStage.id, number: accStage.number, department: accStage.department } : null } : null;
  if (!stageId) return json(out);
  if (!(await pol.manage("stage", stageId))) return fail("forbidden", 403);
  out.stage = await stageRow(env, stageId);
  if (!out.stage) return fail("not_found", 404);
  out.subjects = await stageSubjects(env, stageId);
  out.groups = (await env.DB.prepare("SELECT g.chat_id, g.title, g.subject_id, g.auto_publish, g.created_at AS at, u.name AS by_name, u.active FROM telegram_groups g LEFT JOIN users u ON u.id=g.created_by WHERE g.stage_id=? ORDER BY g.created_at DESC LIMIT 50").bind(stageId).all()).results || [];
  out.files = (await env.DB.prepare("SELECT id, name, title, type, number, subject_id, status, error, sender, at FROM telegram_files WHERE stage_id=? AND (status IN ('ask','failed') OR (status='busy' AND at<?)) ORDER BY id DESC LIMIT 50").bind(stageId, ctx.now() - BUSY_MS).all()).results || [];
  return json(out);
}

export async function handleTelegram(req, env, opts = {}) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "");
  if (!p.startsWith("/api/telegram/")) return null;
  // خوادم تلغرام لا ترسل Origin؛ وجوده من أصل آخر يعني متصفحاً
  if (req.method !== "GET" && !(p === "/api/telegram/hook" ? sameOriginOrAbsent(req) : sameOriginOrFetchSite(req))) return fail("forbidden", 403);
  if (!env.TELEGRAM_BOT_TOKEN || !env.LECTURES || !env.DB) return fail("not_enabled", 503);
  const op = p.slice("/api/telegram/".length), ctx = { fetch: opts.fetch || ((...a) => fetch(...a)), now: opts.now || Date.now };

  if (op === "hook") {
    if (req.method !== "POST") return fail("not_found", 404);
    // تُقارن بصمتا النصين فلا يكشف الطول ولا الزمن شيئاً
    const [got, want] = await Promise.all([sha(req.headers.get("x-telegram-bot-api-secret-token") || ""), hookSecret(env.TELEGRAM_BOT_TOKEN).then(sha)]);
    if (!sameText(got, want)) return fail("unauthorized", 401);
    let update; try { update = await req.json(); } catch { return json({ ok: true }); }
    const job = Promise.resolve(update && processUpdate(update, env, ctx)).catch((e) => console.error("telegram", String(e && e.name)));
    if (opts.waitUntil) opts.waitUntil(job); else await job;
    return json({ ok: true });
  }

  try {
    const me = await (opts.currentUser || currentUser)(req, env);
    if (!me) return fail("unauthorized", 401);
    const pol = await policy(env, me);
    if (!isStaff(pol)) return fail("forbidden", 403);
    if (req.method === "GET") {
      if (op === "status") return await status(req, env, ctx, me, pol);
      if (op === "stages") return json({ ok: true, admin: pol.admin, items: await managedStages(env, pol, { q: url.searchParams.get("q") || "" }) });
      return fail("not_found", 404);
    }
    if (req.method !== "POST") return fail("method_not_allowed", 405);
    const b = await body(req);
    if (!b) return fail("bad_request", 400);

    if (op === "webhook") {
      if (!pol.admin) return fail("forbidden", 403);
      const r = await tg(env, ctx, "setWebhook", { url: url.origin + "/api/telegram/hook", secret_token: await hookSecret(env.TELEGRAM_BOT_TOKEN), allowed_updates: ["message", "channel_post", "callback_query"], max_connections: 5 });
      return r.ok ? json({ ok: true }) : fail("telegram", 502);
    }
    if (op === "account/unlink") { await env.DB.prepare("DELETE FROM telegram_accounts WHERE user_id=?").bind(me.id).run(); return json({ ok: true }); }
    if (op === "code") {
      const stageId = posInt(b.stage_id), subjectId = b.subject_id == null ? null : posInt(b.subject_id), now = ctx.now();
      if (!stageId || !["group", "account"].includes(b.kind)) return fail("bad_request", 400);
      if (!(await pol.manage("stage", stageId))) return fail("forbidden", 403);
      if (subjectId !== null && !(await stageSubjects(env, stageId)).some((s) => s.id === subjectId)) return fail("bad_request", 400);
      await env.DB.prepare("DELETE FROM telegram_codes WHERE user_id=? AND expires_at<=?").bind(me.id, now).run();
      const code = hex(crypto.getRandomValues(new Uint8Array(10)));
      const r = await env.DB.prepare("INSERT INTO telegram_codes (code_hash,user_id,kind,stage_id,subject_id,expires_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE (SELECT COUNT(*) FROM telegram_codes WHERE user_id=?2)<10")
        .bind(await sha(code), me.id, b.kind, stageId, b.kind === "group" ? subjectId : null, now + CODE_MS).run();
      if (!r.meta.changes) return fail("too_many_attempts", 429);
      const bot = await tg(env, ctx, "getMe"), name = bot.ok ? bot.result.username : "";
      return json({ ok: true, code, minutes: CODE_MS / 60000, link: name ? `https://t.me/${name}?${b.kind === "group" ? "startgroup" : "start"}=${code}` : "" });
    }
    if (op === "group" || op === "unlink") {
      const g = Number.isSafeInteger(b.chat_id) && await env.DB.prepare("SELECT stage_id FROM telegram_groups WHERE chat_id=?").bind(b.chat_id).first();
      if (!g) return fail("not_found", 404);
      if (!(await pol.manage("stage", g.stage_id))) return fail("forbidden", 403);
      if (op === "unlink") await env.DB.prepare("DELETE FROM telegram_groups WHERE chat_id=?").bind(b.chat_id).run();
      else if (typeof b.auto_publish !== "boolean") return fail("bad_request", 400);
      else await env.DB.prepare("UPDATE telegram_groups SET auto_publish=? WHERE chat_id=?").bind(b.auto_publish ? 1 : 0, b.chat_id).run();
      return json({ ok: true });
    }
    if (op === "resolve" || op === "ignore") {
      const row = posInt(b.id) && await fileRow(env, posInt(b.id));
      if (!row) return fail("not_found", 404);
      if (!(await pol.manage("stage", row.stage_id))) return fail("forbidden", 403);
      if (op === "ignore") {
        const r = await env.DB.prepare("UPDATE telegram_files SET status='ignored' WHERE id=? AND status IN ('ask','failed')").bind(row.id).run();
        return r.meta.changes ? json({ ok: true }) : fail("busy", 409);
      }
      const type = b.type === "exam" ? "exam" : "lecture", number = type === "exam" ? null : posInt(b.number), subjectId = posInt(b.subject_id), title = clean(b.title, 200);
      if ((type === "lecture" && (!number || number > 999)) || !(await stageSubjects(env, row.stage_id)).some((s) => s.id === subjectId)) return fail("bad_request", 400);
      if (!["ask", "failed", "busy"].includes(row.status)) return fail("busy", 409);
      await env.DB.prepare("UPDATE telegram_files SET subject_id=?, number=?, type=?, title=? WHERE id=? AND (status IN ('ask','failed') OR (status='busy' AND at<?))").bind(subjectId, number, type, title || row.title, row.id, ctx.now() - BUSY_MS).run();
      const r = await importFile(env, ctx, row.id, me);
      return r.error ? fail(r.error, r.error === "quota" ? 429 : r.error === "forbidden" ? 403 : 409) : json({ ok: true, status: r.entry.status });
    }
    return fail("not_found", 404);
  } catch (e) {
    return serviceErrorResponse(e);
  }
}
