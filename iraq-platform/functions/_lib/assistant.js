// functions/_lib/assistant.js — المساعد الذكي (منقول من ميدكسا ومحصور بقسم الطالب ومرحلته).
//   GET  /api/assistant/status               → هل ضُبط مزوّد (بلا استدعاء)
//   GET  /api/assistant/me                   → الحصة، ومكان الطالب ومواده، وهل للمحاضرات فهرس
//   POST /api/assistant/ask                  → { question, mode: ask|quiz|cards|map|sheet|anatomy, pages:[{p,t}] | context | doc, courseName, lectureTitle,
//                                                explain: auto|ar|en, history, conversation, replaceLast, image, structure, region, stream,
//                                                kmode: source|medical|both (المساعد المحسَّن)، mode session: part{n,of}, missed[] }
//        stream: بث SSE: {sources} {step} {quiz} {sheet} {d} … {done, conversation, msg, cut, quota}، أو {reset} عند الانتقال لنموذج آخر، أو {error, message}
//   GET|PATCH|DELETE /api/assistant/conversations[/<id>] ، PATCH …/messages/<mid> {rating} ، GET|POST /api/assistant/mistakes
//   POST /api/assistant/kb/missing {question} → الطالب يرسل موضوعاً بلا محاضرة؛ {done: key} → من يدير المرحلة يحذفه
//   GET /api/assistant/kb ، POST /api/assistant/kb/sync → فهرس محاضرات المرحلة وتسريعه (من يدير المرحلة)
//   GET /api/assistant/nodes (مشرف) ، /api/assistant/limits و limit-request (assistant_limits.js) ، /api/assistant/kb/ocr (assistant_ocr.js)
// المساعد المحسَّن (isV14): أوضاع المعرفة، شرح أعمق، جلسة المذاكرة، حدود المزوّدين. للمشرف وحده حتى يُقاس على النماذج.
// العزل: مواد البحث من studyScope (ملف الطالب في الخادم) فقط. لا يُقبل من المتصفح قسم ولا مرحلة ولا قائمة مواد.
// الملف الخاص: نصه يصل مع السؤال نفسه ولا يُحفظ ولا يُفهرس. لا اسم ولا بريد ولا رقم حساب في سياق النموذج.
import { currentUser } from "./auth.js";
import { sameOriginOrAbsent } from "./origin.js";
import { anatomyAccess, isMedicine } from "./anatomy.js";
import { policy, isAdminUser, isGlobalAdmin } from "./scope.js";
import { loadAll, expand, addDays } from "./timetable.js";
import { loadGrades } from "./study_assistant.js";
import { studyScope, syncIndex, indexStatus, hasIndexed, keywords, latinCount, retrieve, docInfo, readDoc } from "./assistant_kb.js";
import { providerChain, streamChain, runChain, loadCooldown, aiRun, aiText, extraParams } from "./assistant_models.js";
import { dayUTC, dailyCap, loadUsage, overCap, quotaGone } from "./assistant_usage.js";
import { handleLimits, effectiveLimit, recentRequest } from "./assistant_limits.js";
import { handleOcr } from "./assistant_ocr.js";
import { evalList, runEval } from "./assistant_eval.js";
import { glossaryBlock, enTermsFromArabic, fixArabic } from "./assistant_glossary.js";
import { runAgent, makeRegistry, formatResults } from "./assistant_agent.js";
import { handleStudy, countMistakes } from "./assistant_study.js";
import * as P from "./assistant_prompts.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
const fail = (error, status, message) => json({ ok: false, error, message }, status);
const clip = (s, n) => String(s == null ? "" : s).slice(0, n);
const iso = (ms) => new Date(ms).toISOString();
export const dayKeyOf = (now) => new Date(now + 3 * 3600 * 1000).toISOString().slice(0, 10); // يوم بغداد
const MODES = ["ask", "quiz", "cards", "map", "sheet", "anatomy", "session"];
const FROM_FILE = ["quiz", "cards", "map", "sheet"];
const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const MAX_BODY = 2000000;
const MAX_CONVS = 50;
const MISSING_PER_DAY = 5;
const topicKey = (q) => q.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 200);

/* المساعد المحسَّن: للمشرف وحده حتى يُقاس على النماذج (كما في ميدكسا). لحسابات بعينها: ASSISTANT_V14_USERS=8,12 ،
   ولكل الطلاب: ASSISTANT_V14=1 في إعدادات Cloudflare Pages ثم إعادة النشر. غيرهم يأخذ مساعد اليوم كما هو. */
export const isV14 = (env, user) => !!user && (user.role === "admin" || isAdminUser(user, env) || String(env.ASSISTANT_V14_USERS || "").split(",").map((x) => x.trim()).includes(String(user.id)) || String(env.ASSISTANT_V14 || "0").trim() === "1");
// كل ما هو طبي (استدلال، معجم المصطلحات) لطالب طب مؤكَّد وحده
const medConfirmed = (env, user) => anatomyAccess(env, user).then((a) => a === "ok", () => false);

/* ---------- الحصة: دفتر ai_quota_ledger المشترك مع المرشد القديم ---------- */
const USED = "SELECT COALESCE(SUM(units),0) AS used FROM ai_quota_ledger WHERE user_id = ? AND day_key = ? AND status IN ('reserved','committed')";
// الحد العام، أو حد خاص ضبطه المشرف (ai_limits). open = بلا حد شخصي
async function quotaNow(env, uid, now) {
  const lim = await effectiveLimit(env, uid), used = Number(((await env.DB.prepare(USED).bind(uid, dayKeyOf(now)).first()) || {}).used || 0);
  return lim.open ? { limit: null, used, remaining: null, open: true } : { limit: lim.daily, used, remaining: Math.max(0, lim.daily - used) };
}
async function reserve(env, uid, task, now) {
  const day = dayKeyOf(now), cap = Number(env.GLOBAL_DAILY_UNITS) > 0 ? Number(env.GLOBAL_DAILY_UNITS) : 0;
  if (cap) {
    const g = await env.DB.prepare("SELECT COALESCE(SUM(units),0) AS used FROM ai_quota_ledger WHERE day_key = ? AND status IN ('reserved','committed')").bind(day).first();
    if (Number((g && g.used) || 0) >= cap) return { full: "busy" };
  }
  const id = "as_" + crypto.randomUUID().replace(/-/g, ""), at = iso(now);
  // إدراج مشروط واحد: طلبات متوازية لا تتجاوز الحد
  const r = await env.DB.prepare("INSERT INTO ai_quota_ledger (reservation_id, user_id, task, units, status, day_key, created_at, updated_at) SELECT ?, ?, ?, 1, 'reserved', ?, ?, ? WHERE (" + USED.replace(" AS used", "") + ") < ?")
    .bind(id, uid, "assistant:" + task, day, at, at, uid, day, (await effectiveLimit(env, uid)).daily).run();
  if (!r.meta || !r.meta.changes) return { full: "quota" };
  return { settle: (status) => env.DB.prepare("UPDATE ai_quota_ledger SET status = ?, updated_at = ? WHERE reservation_id = ? AND status = 'reserved'").bind(status, iso(Date.now()), id).run().catch(() => null) };
}

/* ---------- سياق المنصة: ما يخص هذا الطالب ومرحلته ---------- */
const place = (scope) => (scope.ctx ? scope.ctx.department + "، " + scope.ctx.college + "، " + scope.ctx.university + "، المرحلة " + scope.ctx.stage : "");
async function userKeys(env, uid) {
  const o = {};
  try { for (const r of (await env.DB.prepare("SELECT k, v FROM user_data WHERE user_id = ? AND k IN ('ms.read','ms.review','ms.study','ms.last','ms.planner','ms.tasks')").bind(uid).all()).results || []) { try { o[r.k] = JSON.parse(r.v); } catch { /* تالف */ } } } catch { /* لا بيانات */ }
  return o;
}
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const dayName = (d) => DAYS[new Date(d + "T00:00:00Z").getUTCDay()];
const GUIDE = "صفحات المنصة: الرئيسية، صفحة كل مادة (ملفات المحاضرات)، قارئ PDF بالكتابة والتظليل، دفتري (ملفاتي ودفاتري الخاصة)، جدول المحاضرات، التقويم والامتحانات، مخطط الدراسة، بنك الأسئلة، دوري الجامعات، درجاتي الجامعية، دردشة مجموعتي، الرسائل الخاصة، التمثيل الطلابي. وفيها المفضلة والبحث.\n" +
  "عن المنصة نفسها: مجانية ولا دفع فيها ولا اشتراك. الدخول بحساب Google أو باسم مستخدم وكلمة مرور. لا توجد استعادة لكلمة المرور بالبريد؛ من نسيها يطلب من المشرف العام كلمة مؤقتة. " +
  "الملفات يرفعها ممثلو الأقسام والمشرفون، ومن وجد ملفاً خاطئاً يضغط «إبلاغ» بجانبه.";
// ما تحتاجه أزرار البداية لتذكر الطالب بالاسم: آخر مادة فتحها (وإلا أول مادة فيها ملفات) وأقرب امتحان لقسمه ومرحلته
async function focusOf(env, user, scope, now) {
  const c = scope.ctx; if (!c) return { subject: null, exam: null };
  const today = dayKeyOf(now), last = scope.subjects.get((await userKeys(env, user.id))["ms.last"]);
  const withFiles = [...scope.files.values()].map((f) => scope.subjects.get(f.course)).find(Boolean);
  let e = null;
  try { e = await env.DB.prepare("SELECT title, exam_date FROM exams WHERE department_id = ? AND (stage IS NULL OR stage = ?) AND exam_date >= ? ORDER BY exam_date, exam_time LIMIT 1").bind(c.department_id, c.stage, today).first(); } catch { /* الأزرار العامة تكفي */ }
  return { subject: (last || withFiles)?.name || null, exam: e ? { title: clip(e.title, 60), date: e.exam_date, days: Math.round((Date.parse(e.exam_date) - Date.parse(today)) / 86400000) } : null };
}
export async function platformContext(env, user, scope, now) {
  const today = dayKeyOf(now), c = scope.ctx, lines = ["اليوم: " + dayName(today) + " " + today + " (توقيت بغداد)."];
  const name = (id) => (scope.subjects.has(id) ? scope.subjects.get(id).name : null);
  if (!c) lines.push("الطالب لم يكمل ملفه (القسم والمرحلة)، فلا تعرف جدوله ولا امتحاناته ولا مواده. يكملها من الملف الشخصي.");
  else lines.push("الطالب: " + place(scope) + ".", "مواد مرحلته (" + scope.subjects.size + "): " + ([...scope.subjects].map(([id, s]) => s.name + " (" + id + (s.professor ? "، " + s.professor : "") + "، الكورس " + s.term + ")").join("؛ ") || "لم تُضف بعد") + ".");
  const safe = (p, bad = "") => p.catch(() => bad), rows = (q) => q.all().then((r) => r.results || []);
  const [k, grades, table, exams, news, stageNews, notes] = await Promise.all([
    userKeys(env, user.id), safe(loadGrades(env, String(user.id)), []),
    c ? safe(loadAll(env, c.stage_id, { from: today, to: addDays(today, 6) }).then(({ lectures, exceptions }) => {
      const items = expand(lectures, exceptions, today, addDays(today, 6)).filter((x) => x.state !== "moved").slice(0, 30);
      return items.length ? "جدول المحاضرات (7 أيام):\n" + items.map((x) => "- " + dayName(x.date) + " " + x.date + " " + x.start + "-" + x.end + " " + clip(x.subject, 60) + (x.topic ? " — " + clip(x.topic, 60) : "") + (x.room ? " — قاعة " + clip(x.room, 30) : "") + (x.state === "cancelled" ? " (ملغاة)" : x.state === "rescheduled" ? " (موعد معدّل)" : "")).join("\n") : "جدول المحاضرات: لا شيء منشور في الأيام السبعة القادمة.";
    }), "جدول المحاضرات: غير متاح الآن.") : "",
    c ? safe(rows(env.DB.prepare("SELECT title, exam_date, exam_time, place FROM exams WHERE department_id = ? AND (stage IS NULL OR stage = ?) AND exam_date >= ? ORDER BY exam_date, exam_time LIMIT 12").bind(c.department_id, c.stage, today)).then((r) => r.length ? "الامتحانات القادمة:\n" + r.map((x) => "- " + dayName(x.exam_date) + " " + x.exam_date + (x.exam_time ? " " + x.exam_time : "") + " " + clip(x.title, 80) + (x.place ? " — " + clip(x.place, 40) : "")).join("\n") : "الامتحانات القادمة: لا يوجد امتحان مسجّل."), "الامتحانات: غير متاحة الآن.") : "",
    safe(rows(env.DB.prepare("SELECT title, body, created_at FROM announcements ORDER BY created_at DESC LIMIT 3")), []),
    c ? safe(rows(env.DB.prepare("SELECT title, body, created_at FROM stage_announcements WHERE stage_id = ? ORDER BY id DESC LIMIT 3").bind(c.stage_id)), []) : [],
    c ? safe(rows(env.DB.prepare("SELECT title, content FROM ai_department_knowledge WHERE department_key = ? ORDER BY updated_at DESC LIMIT 12").bind("d" + c.department_id)), []) : []
  ]);
  const nums = (a) => (Array.isArray(a) ? a.filter(Number.isFinite).sort((x, y) => x - y).join("، ") : "");
  const per = (o) => Object.keys(o && typeof o === "object" ? o : {}).filter((id) => name(id) && nums(o[id])).slice(0, 20).map((id) => name(id) + ": " + nums(o[id])).join(" | ");
  if (per(k["ms.read"])) lines.push("محاضرات علّمها مقروءة — " + per(k["ms.read"]));
  if (per(k["ms.review"])) lines.push("علّمها للمراجعة — " + per(k["ms.review"]));
  if (name(k["ms.last"])) lines.push("آخر مادة فتحها: " + name(k["ms.last"]) + ".");
  const plan = (Array.isArray(k["ms.planner"]) ? k["ms.planner"] : []).filter((x) => x && !x.done && x.date >= today).slice(0, 6).map((x) => clip(x.title, 60) + " (" + x.date + (x.time ? " " + x.time : "") + ")");
  if (plan.length) lines.push("جلسات في مخططه: " + plan.join(" | "));
  const tasks = (Array.isArray(k["ms.tasks"]) ? k["ms.tasks"] : []).filter((x) => x && !x.done).slice(0, 6).map((x) => clip(x.title, 60));
  if (tasks.length) lines.push("مهام غير منجزة: " + tasks.join(" | "));
  if (grades.length) lines.push("درجات سجّلها الطالب بنفسه (ليست رسمية): " + grades.slice(-30).map((g) => clip(g.subject, 50) + " " + clip(g.kind, 20) + " " + g.score + "/" + g.max).join(" | "));
  else lines.push("الدرجات: لا تعرفها. يجدها في صفحة «درجاتي الجامعية».");
  for (const x of [table, exams]) if (x) lines.push(x);
  const at = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? dayKeyOf(n < 1e12 ? n * 1000 : n) : ""; };
  const ann = [...stageNews.map((x) => ["مرحلتك", x]), ...news.map((x) => ["عام", x])];
  if (ann.length) lines.push("آخر التبليغات:\n" + ann.map(([w, x]) => "- (" + w + ") " + at(x.created_at) + ": " + clip(x.title, 100) + (x.body ? " — " + clip(x.body, 200) : "")).join("\n"));
  if (notes.length) lines.push("ملاحظات أضافها ممثل القسم:\n" + notes.map((x) => "- " + clip(x.title, 100) + ": " + clip(x.content, 500)).join("\n"));
  return lines.join("\n") + "\n" + GUIDE;
}

/* ---------- البحث في محاضرات مرحلته ---------- */
const withTimeout = (pr, ms) => Promise.race([pr, new Promise((ok) => setTimeout(() => ok(null), ms))]);
// سؤال عربي ومحاضرات إنجليزية (أو العكس): نموذج صغير سريع يقترح كلمات بحث، بمهلة 2.5 ثانية
export async function searchTerms(env, question) {
  if (!env.AI) return [];
  try {
    const out = await withTimeout(env.AI.run(env.CF_AI_FAST_MODEL || "@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [{ role: "system", content: "Convert the university student's question into 3 to 8 English search keywords (technical terms as used in lecture slides of the subject). Output only the keywords separated by spaces." }, { role: "user", content: clip(question, 600) }], max_tokens: 48
    }), 2500);
    return keywords(aiText(out)).filter((w) => /^[a-z]/.test(w)).slice(0, 8);
  } catch { return []; }
}
export async function findSources(env, scope, question, history, { med = false } = {}) {
  const prev = (history || []).filter((m) => m.role === "user").slice(-1).map((m) => m.content).join(" ");
  let words = keywords(question);
  if (words.length < 2 && prev) words = [...words, ...keywords(prev)];
  const q = question + (prev && words.length < 3 ? " (" + clip(prev, 300) + ")" : "");
  // سؤال عربي يذكر مصطلحاً طبياً بالعربية («خلايا سيرتولي»): مصطلحه الإنجليزي من القائمة المعتمدة أولاً، فالمحاضرات مكتوبة بالإنجليزية
  if (med) words = [...new Set([...enTermsFromArabic(question).flatMap((t) => keywords(t)), ...words])];
  // بحث بالكلمات كما هي أولاً: محاضرات كثيرة بالعربية. المرادفات الإنجليزية فقط إن لم يكف (expand)
  return retrieve(env, scope, { query: q, words, expand: latinCount(words) < 2 ? searchTerms : null });
}

/* ---------- المحادثات ---------- */
const CONV_RE = /^[A-Za-z0-9-]{8,40}$/;
async function convHistory(env, uid, id) {
  if (!CONV_RE.test(String(id || ""))) return null;
  const c = await env.DB.prepare("SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?").bind(id, uid).first();
  if (!c) return null;
  const rows = (await env.DB.prepare("SELECT role, content FROM ai_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10").bind(id, uid).all()).results || [];
  return P.keepLastAnswer(rows.reverse(), 1500);
}
async function saveTurn(env, uid, conv, isNew, question, answer, meta, now, replaceLast) {
  const st = [], mid = crypto.randomUUID();
  if (replaceLast && !isNew) { // «أعد الجواب» أو «عدّل السؤال»: يحل الجديدان محل آخر سؤال وجواب
    const last = (await env.DB.prepare("SELECT id, role FROM ai_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 2").bind(conv, uid).all()).results || [];
    if (last.length === 2 && last[0].role === "assistant" && last[1].role === "user") st.push(env.DB.prepare("DELETE FROM ai_messages WHERE id IN (?, ?) AND user_id = ?").bind(last[0].id, last[1].id, uid));
  }
  if (isNew) st.push(env.DB.prepare("INSERT INTO ai_conversations(id, user_id, title, created_at, updated_at) VALUES(?,?,?,?,?)").bind(conv, uid, clip(question.replace(/\s+/g, " ").trim(), 70), iso(now), iso(now)));
  else st.push(env.DB.prepare("UPDATE ai_conversations SET updated_at = ? WHERE id = ? AND user_id = ?").bind(iso(now), conv, uid));
  const add = "INSERT INTO ai_messages(id, conversation_id, user_id, role, task, content, provider_mode, created_at, meta) VALUES(?,?,?,?,'ask',?,?,?,?)";
  st.push(env.DB.prepare(add).bind(crypto.randomUUID(), conv, uid, "user", clip(question, 2000), "", iso(now), null));
  st.push(env.DB.prepare(add).bind(mid, conv, uid, "assistant", clip(answer, 12000), clip(meta.via, 30), iso(now + 1), clip(JSON.stringify(meta), 20000)));
  if (isNew) { // خمسون محادثة على الأكثر، والمثبّتة تبقى
    const old = "SELECT id FROM ai_conversations WHERE user_id = ?1 ORDER BY pinned DESC, updated_at DESC LIMIT -1 OFFSET " + MAX_CONVS;
    st.push(env.DB.prepare("DELETE FROM ai_messages WHERE user_id = ?1 AND conversation_id IN (" + old + ")").bind(uid), env.DB.prepare("DELETE FROM ai_conversations WHERE user_id = ?1 AND id IN (" + old + ")").bind(uid));
  }
  await env.DB.batch(st);
  return mid;
}
async function handleConversations(p, req, env, uid) {
  const m = /^\/api\/assistant\/conversations(?:\/([A-Za-z0-9-]{8,40}))?$/.exec(p);
  if (!m) return null;
  if (!m[1]) {
    if (req.method !== "GET") return fail("not_found", 404);
    // المثبّتة أولاً ثم الأحدث. q يبحث في العناوين ونصوص رسائل الطالب نفسه
    const q = clip(new URL(req.url).searchParams.get("q"), 80).trim(), cols = "c.id, c.title, c.updated_at, c.pinned", order = " ORDER BY c.pinned DESC, c.updated_at DESC LIMIT " + MAX_CONVS;
    const like = "%" + q.replace(/[%_\\]/g, (x) => "\\" + x) + "%", hit = "FROM ai_messages a WHERE a.conversation_id = c.id AND a.user_id = c.user_id AND a.content LIKE ?2 ESCAPE '\\'";
    const rows = (await (q ? env.DB.prepare("SELECT " + cols + ", (SELECT substr(a.content, max(1, instr(lower(a.content), lower(?3)) - 40), 140) " + hit + " LIMIT 1) AS hit FROM ai_conversations c WHERE c.user_id = ?1 AND (c.title LIKE ?2 ESCAPE '\\' OR EXISTS (SELECT 1 " + hit + "))" + order).bind(uid, like, q)
      : env.DB.prepare("SELECT " + cols + " FROM ai_conversations c WHERE c.user_id = ?" + order).bind(uid)).all()).results || [];
    return json({ ok: true, items: rows.map((r) => ({ id: r.id, title: r.title, updated_at: Date.parse(r.updated_at) || 0, pinned: !!r.pinned, hit: r.hit || null })) });
  }
  const own = await env.DB.prepare("SELECT id, title FROM ai_conversations WHERE id = ? AND user_id = ?").bind(m[1], uid).first();
  if (!own) return fail("not_found", 404);
  if (req.method === "GET") {
    // آخر 200 رسالة بترتيبها
    const rows = ((await env.DB.prepare("SELECT id, role, content, meta, rating FROM ai_messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 200").bind(m[1], uid).all()).results || []).reverse();
    return json({ ok: true, id: own.id, title: own.title, messages: rows.map((r) => { let meta = null; try { meta = r.meta ? JSON.parse(r.meta) : null; } catch { /* تالف */ } return { id: r.id, role: r.role, content: r.content, sources: (meta && meta.sources) || [], rating: r.rating || 0 }; }) });
  }
  if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
  if (req.method === "PATCH") {
    let b = null; try { b = JSON.parse(clip(await req.text(), 4000)); } catch { /* فارغ */ }
    b = b && typeof b === "object" ? b : {};
    const title = typeof b.title === "string" ? b.title.replace(/\s+/g, " ").trim().slice(0, 80) : null;
    if (title === "") return fail("bad_title", 400, "اكتب اسماً للمحادثة.");
    if (title !== null) await env.DB.prepare("UPDATE ai_conversations SET title = ? WHERE id = ? AND user_id = ?").bind(title, m[1], uid).run();
    if (typeof b.pinned === "boolean") await env.DB.prepare("UPDATE ai_conversations SET pinned = ? WHERE id = ? AND user_id = ?").bind(b.pinned ? 1 : 0, m[1], uid).run();
    return json({ ok: true });
  }
  if (req.method === "DELETE") {
    await env.DB.batch([env.DB.prepare("DELETE FROM ai_messages WHERE conversation_id = ? AND user_id = ?").bind(m[1], uid), env.DB.prepare("DELETE FROM ai_conversations WHERE id = ? AND user_id = ?").bind(m[1], uid)]);
    return json({ ok: true });
  }
  return fail("not_found", 404);
}

const sse = (o) => "data: " + JSON.stringify(o) + "\n\n";
const AI_DOWN = "تعذّر الحصول على جواب الآن. حاول بعد قليل.";

export async function handleAssistant(req, env, opts = {}) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "");
  if (!p.startsWith("/api/assistant/")) return null;
  if (p === "/api/assistant/status" && req.method === "GET") return json({ ok: true, ready: !!(env.DB && providerChain(env).length), providers: providerChain(env).map((x) => x.name) });
  if (!env.DB) return fail("not_configured", 503, "الخدمة غير مفعّلة.");
  try {
    const now = (opts.now || Date.now)(), user = await (opts.currentUser || currentUser)(req, env);
    if (!user) return fail("unauthorized", 401, "سجّل الدخول لاستخدام المساعد.");
    return await route(p, url, req, env, opts, user, now);
  } catch (e) {
    console.error("assistant", String(e && e.message).slice(0, 200));
    return /no such (?:table|column)/i.test(String(e && e.message)) ? fail("not_ready", 503, "المساعد قيد التجهيز. أعد المحاولة بعد دقيقة.") : fail("server_error", 500, AI_DOWN);
  }
}

async function route(p, url, req, env, opts, user, now) {
  const uid = String(user.id);
  const early = (await handleConversations(p, req, env, uid)) || (await handleStudy(p, req, env, user, now))
    || (await handleLimits(p, url, req, env, { user, now, day: dayKeyOf(now), used: async () => (await quotaNow(env, uid, now)).used, waitUntil: opts.waitUntil, fetch: opts.fetch }));
  if (early) return early;
  if (p === "/api/assistant/kb/ocr") return handleOcr(url, req, env, { user, now, deps: opts.kbDeps });
  if (p === "/api/assistant/nodes" && req.method === "GET") { // «العقد»: المزوّدون وحدودهم واستهلاك اليوم (مشرف المنصة)
    if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
    let rows = [];
    try { rows = (await env.DB.prepare("SELECT provider, model, requests, errors, ms_total, tokens_in, tokens_out, neurons FROM ai_usage WHERE day = ? ORDER BY provider, model").bind(dayUTC(now)).all()).results || []; } catch { /* الجدول لم يُنشأ بعد */ }
    const cd = await loadCooldown(env, now), usage = await loadUsage(env, now);
    return json({ ok: true, day: dayUTC(now),
      nodes: providerChain(env).map((x) => ({ provider: x.name, models: x.name === "workers" ? [env.CF_AI_MODEL || "@cf/openai/gpt-oss-120b"] : [x.model, x.lite].filter(Boolean), cap: dailyCap(env, x.name), over: overCap(env, x.name, usage) || null })),
      usage: rows.map((r) => ({ ...r, avg_ms: r.requests ? Math.round(r.ms_total / r.requests) : null })), cooldown: [...cd].map(([k, c]) => ({ k, why: c.why, until: new Date(c.until).toISOString() })) });
  }

  if (p === "/api/assistant/eval") { // مقارنة النماذج على أسئلة معروفة الإجابة (مشرف المنصة فقط)
    if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
    if (req.method === "GET") return json({ ok: true, ...evalList() });
    if (req.method !== "POST" || !sameOriginOrAbsent(req)) return fail("forbidden", 403);
    return json(await runEval(env, url.searchParams.get("target"), url.searchParams.get("qid"), { fetch: opts.fetch, now }));
  }

  if (p === "/api/assistant/kb/missing") {
    if (req.method !== "POST") return fail("not_found", 404);
    if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
    const scope = await studyScope(env, user);
    if (!scope.ctx) return fail("no_stage", 409, "أكمل قسمك ومرحلتك من الملف الشخصي أولاً.");
    let b = null; try { b = JSON.parse(clip(await req.text(), 4000)); } catch { /* فارغ */ }
    const stage = scope.ctx.stage_id;
    if (b && typeof b.done === "string") {
      const pol = await policy(env, user);
      if (!pol.admin && !(await pol.manage("stage", stage))) return fail("forbidden", 403);
      await env.DB.prepare("DELETE FROM ai_missing_topics WHERE stage_id = ? AND qkey = ?").bind(stage, clip(b.done, 200)).run();
      return json({ ok: true });
    }
    const question = clip(b && b.question, 300).replace(/\s+/g, " ").trim(), key = topicKey(question);
    if (key.length < 3) return fail("bad_request", 400, "اكتب سؤالك.");
    const sent = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_missing_topics WHERE user_id = ? AND created_at > ?").bind(uid, now - 86400000).first();
    if (Number(sent && sent.n) >= MISSING_PER_DAY) return fail("too_many", 429, "وصلت حد اليوم من الإرسال. حاول غداً.");
    await env.DB.prepare("INSERT OR IGNORE INTO ai_missing_topics(stage_id, user_id, qkey, question, created_at) VALUES(?,?,?,?,?)").bind(stage, uid, key, question, now).run();
    return json({ ok: true });
  }

  if (p === "/api/assistant/kb" || p === "/api/assistant/kb/sync") {
    if (req.method !== "GET" && !sameOriginOrAbsent(req)) return fail("forbidden", 403);
    const scope = await studyScope(env, user);
    if (!scope.ctx) return fail("no_stage", 409, "أكمل قسمك ومرحلتك من الملف الشخصي أولاً.");
    const pol = await policy(env, user), can = pol.admin || (await pol.manage("stage", scope.ctx.stage_id));
    if (p.endsWith("/sync")) {
      if (req.method !== "POST") return fail("not_found", 404);
      if (!can) return fail("forbidden", 403);
      const r = await syncIndex(env, scope, { now, force: true, maxDocs: 2, retry: url.searchParams.get("retry") === "1", deps: opts.kbDeps });
      return json({ ok: !r.error, sync: r, status: await indexStatus(env, scope) });
    }
    if (req.method !== "GET") return fail("not_found", 404);
    const status = await indexStatus(env, scope);
    if (!can) delete status.items;
    // للمدير فقط، بلا أسماء: الأكثر طلباً أولاً
    const missing = can ? (await env.DB.prepare("SELECT qkey AS key, MIN(question) AS question, COUNT(*) AS students FROM ai_missing_topics WHERE stage_id = ? GROUP BY qkey ORDER BY students DESC, MAX(created_at) DESC LIMIT 20").bind(scope.ctx.stage_id).all()).results || [] : undefined;
    return json({ ok: true, canManage: !!can, extractor: !!(env.AI && env.AI.toMarkdown), place: place(scope), status, missing });
  }

  if (p === "/api/assistant/me" && req.method === "GET") {
    const scope = await studyScope(env, user);
    const [quota, knows, mistakes, medical, med, admin, request] = await Promise.all([quotaNow(env, uid, now), hasIndexed(env, scope), countMistakes(env, uid).catch(() => 0), isMedicine(env, user), medConfirmed(env, user), isGlobalAdmin(user, env), recentRequest(env, uid, now)]);
    const focus = await focusOf(env, user, scope, now);
    return json({ ok: true, ready: providerChain(env).length > 0, vision: providerChain(env).some((x) => x.name === "gemini" || x.name === "workers"), quota, knows, mistakes, medical, medConfirmed: med, v14: isV14(env, user), admin, request, name: clip(String(user.name || "").trim().split(/\s+/)[0], 30),
      stage: scope.ctx ? { department: scope.ctx.department, college: scope.ctx.college, number: scope.ctx.stage, departmentId: scope.ctx.department_id } : null,
      subjects: [...scope.subjects].map(([id, s]) => ({ id, name: s.name, en: s.en })),
      focus,
      files: [...scope.files].slice(0, 400).map(([id, f]) => ({ id, course: f.course, number: f.number, title: f.title, type: f.type })) });
  }
  if (p !== "/api/assistant/ask" || req.method !== "POST") return fail("not_found", 404);
  if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail("too_large", 413, "الرسالة أو الصورة كبيرة جداً.");
  let b = null; try { b = JSON.parse(raw); } catch { /* فارغ */ }
  b = b && typeof b === "object" && !Array.isArray(b) ? b : {};
  const mode = MODES.includes(b.mode) ? b.mode : "ask", fromFile = FROM_FILE.includes(mode), json_ = mode === "quiz" || mode === "cards" || mode === "map" || mode === "session";
  if (mode === "anatomy") { // مختبر التشريح لطلاب كلية الطب المؤكَّدين فقط
    const a = await anatomyAccess(env, user);
    if (a !== "ok") return fail(a, 403, "مختبر التشريح لطلاب كلية الطب.");
  }
  const v14 = isV14(env, user);
  if (mode === "session" && !v14) return fail("not_allowed", 403, "جلسة المذاكرة غير متاحة لحسابك بعد.");
  const structure = clip(b.structure, 120).trim(), region = clip(b.region, 80).trim(), context = clip(b.context, 6000);
  let pages = P.cleanPages(b.pages), question = clip(b.question, 2000).trim();
  const image = (mode === "ask" || mode === "anatomy") && typeof b.image === "string" && b.image ? b.image : null;
  if (image && (image.length > 1600000 || !IMAGE_RE.test(image))) return fail("bad_image", 400, "الصورة غير صالحة أو كبيرة جداً.");
  if (!question && image) question = "اشرح لي ما في هذه الصورة.";
  if (!question && fromFile) question = { quiz: "Write 5 multiple-choice questions.", cards: "Write 8 flashcards.", map: "Make the mind map.", sheet: "اكتب ورقة مذاكرة لهذه المحاضرة." }[mode];
  if (!question && mode === "anatomy" && structure) question = "اشرح لي هذه البنية.";
  if (!question && mode === "session") question = "اشرح هذا الجزء ثم اختبرني عليه.";
  if (!question) return fail("bad_request", 400, "اكتب سؤالك.");
  if (!providerChain(env).length) return fail("ai_not_configured", 503, "المساعد الذكي غير مفعّل بعد على الخادم.");

  const scope = await studyScope(env, user);
  // محاضرة منشورة بمعرّفها بدل نصها: من مواد الطالب فقط
  let doc = null;
  if (!pages.length && !context.trim() && b.doc) {
    doc = await docInfo(env, scope, clip(b.doc, 80));
    if (!doc) return fail("no_lecture", 404, "هذه المحاضرة ليست ضمن مواد مرحلتك.");
    const text = (await readDoc(env, scope, doc.id, null, null, 14000)).text;
    if (!text) return fail("no_text", 409, "لم يُقرأ نص هذه المحاضرة بعد. افتح ملفها واسأل من داخله.");
    pages = null; doc.text = text;
  }
  if ((fromFile || mode === "session") && !doc && !pages.length && !context.trim()) return fail("no_lecture", 400, "اختر محاضرة أولاً.");
  const hold = await reserve(env, uid, mode, now);
  if (hold.full === "busy") return fail("busy", 429, "المساعد مزدحم حالياً. حاول لاحقاً.");
  if (hold.full) {
    const quota = await quotaNow(env, uid, now), request = await recentRequest(env, uid, now);
    return json({ ok: false, error: "quota", message: "انتهت حصتك اليومية من الأسئلة. عد غداً، أو اطلب من المشرف زيادة حدك.", quota, request, can_request: !(request && request.day === dayKeyOf(now)) }, 429);
  }
  // بعد الرد: نطابق فهرس مواد مرحلته ونقرأ ملفاً جديداً واحداً
  const later = opts.waitUntil || (() => {});

  const fetchImpl = opts.fetch || fetch, medical = await isMedicine(env, user).catch(() => false);
  const med = medical && (await medConfirmed(env, user));
  // حدود المزوّدين اليومية وعدّ الاستهلاك: للمساعد المحسَّن، ولمن له حد خاص (حتى لا يتجاوز الحصة المجانية)
  const metered = v14 || (await effectiveLimit(env, uid)).personal;
  const menv = metered ? { ...env, AI_METERED: "1" } : env;
  const course = clip(b.courseName || (doc && scope.subjects.get(doc.courseId).name), 120), lecture = clip(b.lectureTitle || (doc && doc.title), 160);
  let remembered = null, history = [], r0;
  try {
    remembered = mode === "ask" && b.conversation ? await convHistory(env, uid, b.conversation) : null;
    const sent = (Array.isArray(b.history) ? b.history : []).slice(-6).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
    // جواب أوقفه الطالب لا يُحفظ، والواجهة ترسله (ينتهي بـ «…»): يُضاف كي يفهم «كمل» ما قبله
    const tail = sent.slice(-2);
    if (remembered && tail.length === 2 && tail[0].role === "user" && tail[1].role === "assistant" && /\n…$/.test(tail[1].content)) remembered = [...remembered, { role: "user", content: clip(tail[0].content, 1200) }, { role: "assistant", content: clip(tail[1].content, P.LAST_ANSWER) }];
    r0 = b.replaceLast === true && !!remembered;
    if (r0 && remembered.length >= 2 && remembered[remembered.length - 1].role === "assistant") remembered = remembered.slice(0, -2);
    history = remembered || (mode === "ask" || mode === "anatomy" ? P.keepLastAnswer(sent, 3000, 1200) : []);
  } catch (e) { await hold.settle("released"); throw e; }

  const explain = P.EXPLAIN.includes(b.explain) ? b.explain : b.lang === "en" && mode === "anatomy" ? "en" : "auto";
  const follow = mode === "ask" && !image && P.isFollowUp(question, history), smallTalk = !follow && !image && P.isSmallTalk(question);
  const lang = P.outLang(question, history, explain), hasFile = !!doc || pages.length > 0;
  const kmode = v14 && mode === "ask" ? P.kmodeOf(b.kmode) : undefined; // يلتزم به الخادم؛ غير المشمولين: سلوك اليوم
  // طلب شرح: عمق لكل نقطة، وخرج أطول، وتفكير متوسط بدل القليل. سؤال الاختيار من متعدد له REASONING_MED
  const teach = v14 && mode === "ask" && !image && !smallTalk && P.EXPLAIN_RE.test(question) && !P.isMcqQ(question) && String(env.ASSISTANT_TEACH || "1") !== "0";
  const maxOut = teach ? 6000 : image || follow || P.DEEP_RE.test(question) ? 4000 : 2500;
  const lastUser = history.filter((m) => m.role === "user").slice(-1)[0], lastBot = history.filter((m) => m.role === "assistant").slice(-1)[0];
  const searchQ = follow ? clip(((lastUser && lastUser.content) || "") + " " + ((lastBot && lastBot.content) || ""), 500) : question;
  // الأدوات (طلبان أو أكثر) لما يحتاجها فقط؛ سؤال الشرح جواب مباشر بطلب واحد
  const agentOn = b.stream === true && mode === "ask" && !image && !follow && !hasFile && !context.trim() && P.TOOL_INTENT.test(question) && String(env.AGENT || "1") !== "0";
  const needPlatform = mode === "ask" && (agentOn || P.PLATFORM_RE.test(question) || (follow && lastUser && P.PLATFORM_RE.test(lastUser.content)));
  const reg = makeRegistry(scope), base = { place: place(scope), medical, lang, ...(kmode ? { kmode } : {}) };
  let noLecture = false; // بُحث في محاضرات مرحلته ولم يوجد: تعرض الواجهة زر إرساله إلى الممثل
  const fileText = () => (doc ? doc.text : pages.map((x) => "[ص " + x.p + "] " + x.t).join("\n"));

  const prepare = async () => {
    const names = (course ? "\nSubject: " + course : "") + (lecture ? "\nLecture: " + lecture : "");
    if (mode === "session") {
      const of = Math.max(1, Math.min(40, Math.floor(Number(b.part && b.part.of)) || 1)), part = Math.max(1, Math.min(of, Math.floor(Number(b.part && b.part.n)) || 1));
      const missed = (Array.isArray(b.missed) ? b.missed : []).slice(0, 4).map((x) => clip(x, 200)).filter(Boolean), src = hasFile ? fileText() : context;
      const ex = explain === "en" ? "en" : "ar";
      return [{ role: "system", content: P.sessionPrompt({ explain: ex, part, of, course, lecture, missed, medical: med }) + (med && ex === "ar" ? "\n" + glossaryBlock(src) : "") + "\n\n" + P.asData("lecture_file", src) }, { role: "user", content: question }];
    }
    if (mode === "sheet") return [{ role: "system", content: P.sheetPrompt(lang, base) + names + (med && lang === "ar" ? "\n" + glossaryBlock(hasFile ? fileText() : context) : "") + "\n\n" + P.asData("lecture_file", hasFile ? fileText() : context) }, { role: "user", content: question }];
    let platform = "", found = [], searched = false;
    if (mode === "ask") {
      // «المعرفة العامة»: بلا بحث في المحاضرات. «محاضراتي فقط»: يبحث حتى مع صورة
      const searchIt = kmode !== "medical" && !hasFile && !context.trim() && (!image || kmode === "source") && !smallTalk && scope.files.size > 0;
      const [pl, fr] = await Promise.all([needPlatform ? platformContext(env, user, scope, now) : null, searchIt ? findSources(env, scope, searchQ, follow ? [] : history, { med }).catch(() => null) : null]);
      platform = pl ? P.asData("platform_data", pl) : "Today: " + dayKeyOf(now) + ".";
      if (fr) { found = fr.weak ? [] : fr.items; searched = !found.length && !needPlatform && !follow; }
      noLecture = !!scope.ctx && !found.length && !needPlatform && !follow && !smallTalk && !image && !hasFile && !context.trim() && kmode !== "medical" && (!searchIt || !!fr); // مقاطع ضعيفة الصلة لا تُرسل ولا تظهر مصادر
    }
    // «محاضراتي فقط» ولا شيء في المحاضرات ولا ملف ولا بيانات منصة: جواب مباشر بلا نموذج
    if (kmode === "source" && !smallTalk && !follow && !image && !hasFile && !context.trim() && !found.length && !needPlatform && !agentOn) return { direct: P.NOT_IN_SOURCES(lang) };
    const parts = [P.systemPrompt(mode, { ...base, hasPages: hasFile, hasContext: !!context.trim(), hasSources: found.length > 0, agent: agentOn, searched })];
    if (platform) parts.push(platform);
    if (mode === "anatomy") parts.push("Structure shown in the lab now: " + (structure || "not specified") + (region ? "\nRegion: " + region : ""));
    if (names) parts.push(names.trim());
    if (hasFile) parts.push(P.asData("lecture_file", fileText()));
    else if (context.trim()) parts.push(P.asData("lecture_context", context));
    else if (found.length) parts.push(formatResults(reg, found, 1100));
    if (image) parts.push(P.VISION_NOTE);
    if (follow) parts.push(P.FOLLOW_NOTE);
    if (med && mode === "ask" && lang === "ar" && !smallTalk) parts.push(glossaryBlock([question, parts.slice(1).join("\n")].join("\n")));
    if (!json_) parts.push(P.languageRule(explain) + "\n" + P.FORMAT);
    if (kmode && !smallTalk) { // آخر ما يقرؤه النموذج قبل السؤال
      if (med) parts.push(P.REASONING_MED);
      parts.push(P.kmodeRule(kmode, lang, { sources: found.length > 0 || hasFile || !!context.trim(), teach, medical: med }) + (teach ? "\n" + P.teachRule(lang, med) : ""));
    }
    const text = json_ ? question : question + P.langTail(question, history, explain, smallTalk);
    return [{ role: "system", content: parts.join("\n\n") }, ...history, { role: "user", content: image ? [{ type: "text", text }, { type: "image_url", image_url: { url: image } }] : text }];
  };
  const sync = () => syncIndex(env, scope, { now, deps: opts.kbDeps }).catch(() => null);

  const gone = (e) => metered && quotaGone(e && e.attempts);
  const GONE = "انتهت الحصة المجانية للمساعد لهذا اليوم، ويعود حين تتجدد بعد ساعات. الموقع والمحاضرات والملفات تعمل كالعادة.";
  const extra = { ...(kmode ? { kmode } : {}), ...(teach ? { teach: 1 } : {}) };
  // وكيل المحاضرات يتخطى هو أيضاً المزوّد الذي بلغ حده اليومي
  const agentChain = async () => { const usage = metered ? await loadUsage(env, Date.now()) : null; return (e) => providerChain(e).filter((x) => !usage || !overCap(env, x.name, usage)); };

  if (b.stream === true && !json_ && mode !== "session") {
    const ts = new TransformStream(), w = ts.writable.getWriter(), enc = new TextEncoder();
    let left = false; // أوقف الطالب الجواب أو أغلق الصفحة: لا يُحفظ جواب لم يصله
    const send = (o) => w.write(enc.encode(sse(o))).catch(() => { left = true; });
    const beat = setInterval(() => { w.write(enc.encode(": ping\n\n")).catch(() => { left = true; }); }, 15000);
    const run = (async () => {
      try {
        const messages = await prepare();
        if (reg.size) send({ sources: reg.cards() });
        let r = null;
        if (messages.direct) { send({ d: messages.direct }); r = { text: messages.direct, via: "none", model: "", direct: true }; }
        if (!r && agentOn) {
          try {
            r = await runAgent({ env: menv, messages, kmode, fetchImpl, emit: send, scope, reg, expand: searchTerms, runChain, systemPrompt: (kind) => P.systemPrompt(kind, { ...base, hasPages: true }), sheetPrompt: P.sheetPrompt(lang, base), lang,
              parseItems: P.parseItems, aiText, aiRun, extraParams, providerChain: await agentChain(), cd: await loadCooldown(env, Date.now()), deadline: Date.now() + (Number(env.AGENT_DEADLINE_MS) || 45000), userId: uid });
          } catch (e) { console.error("agent fallback", String(e && e.message).slice(0, 120)); }
        }
        if (!r) r = await streamChain(teach ? { ...menv, AI_EFFORT: "medium" } : menv, messages, maxOut, fetchImpl, (d) => send({ d }), () => send({ reset: 1 }), { vision: !!image, fast: smallTalk });
        let keep = [];
        const chk = P.checkCitations(r.text, reg.size);
        if (chk.changed) { r.text = chk.text; send({ reset: 1 }); send({ d: chk.text }); }
        if (reg.size) { keep = reg.cards().filter((c) => chk.cited.has(c.n)); send({ sources: keep }); }
        let conversation = null, msg = null;
        if (mode === "ask" && !left) {
          const isNew = !remembered, id = isNew ? crypto.randomUUID() : b.conversation;
          msg = await saveTurn(env, uid, id, isNew, question + (image ? " [صورة]" : ""), r.text, { ...(keep.length ? { sources: keep } : {}), ...extra, via: r.via || "", model: r.model || "", ...(r.fails && r.fails.length ? { fails: r.fails.slice(0, 4) } : {}) }, now, r0).catch((e) => { console.error("assistant save", String(e && e.message).slice(0, 120)); return null; });
          if (msg) conversation = id;
        }
        await hold.settle(r.direct ? "released" : "committed"); // «ليس في محاضراتك» لا يُحسب من حصة الطالب
        send({ done: 1, steps: r.steps || 0, conversation, msg, cut: r.cut ? 1 : undefined, missing: noLecture && !keep.length && !agentOn ? 1 : undefined, ...(kmode ? { kmode } : {}), quota: await quotaNow(env, uid, now) });
      } catch (e) {
        console.error("assistant", String(e && e.message).slice(0, 200));
        await hold.settle("released");
        send({ error: gone(e) ? "ai_quota" : "ai_failed", message: gone(e) ? GONE : AI_DOWN, quota: await quotaNow(env, uid, now).catch(() => null) });
      } finally { clearInterval(beat); await w.close().catch(() => null); }
      await sync();
    })();
    later(run);
    return new Response(ts.readable, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  }

  try {
    const messages = await prepare();
    if (messages.direct) {
      await hold.settle("released");
      return json({ ok: true, mode, answer: messages.direct, sources: [], ...(kmode ? { kmode } : {}), quota: await quotaNow(env, uid, now) });
    }
    const r = await streamChain(teach ? { ...menv, AI_EFFORT: "medium" } : menv, messages, mode === "session" ? 3000 : json_ || mode === "sheet" ? 3500 : maxOut, fetchImpl, () => {}, () => {}, { vision: !!image });
    const out = { ok: true, mode, ...(kmode ? { kmode } : {}) };
    if (mode === "session") {
      const ss = P.parseSession(r.text);
      if (!ss.explain || !ss.items.length) throw new Error("bad_json");
      Object.assign(out, ss);
      if (med && explain !== "en") out.explain = fixArabic(ss.explain, fileText() || context);
    } else if (mode === "map") { out.map = P.parseMap(r.text); if (!out.map) throw new Error("bad_json"); }
    else if (json_) { out.items = P.parseItems(r.text, mode); if (!out.items.length) throw new Error("bad_json"); }
    else { const chk = P.checkCitations(r.text, reg.size); out.answer = chk.text; out.sources = reg.cards().filter((c) => chk.cited.has(c.n)); }
    if (doc) { out.file = "api/file/" + doc.id; out.course = doc.courseId; }
    await hold.settle("committed");
    out.quota = await quotaNow(env, uid, now);
    later(sync());
    return json(out);
  } catch (e) {
    console.error("assistant", String(e && e.message).slice(0, 200));
    await hold.settle("released");
    return gone(e) ? fail("ai_quota", 429, GONE) : fail("ai_failed", 502, AI_DOWN);
  }
}
