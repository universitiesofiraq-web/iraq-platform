// functions/_lib/assistant_kb.js — بحث المساعد في محاضرات مرحلة الطالب (منقول من kb.js في ميدكسا، فوق فهرس القسم الموجود).
// العزل: كل دالة تأخذ «نطاقاً» يبنيه الخادم (studyScope) من ملف الطالب الشخصي، ولا بحث بلا نطاق.
//   نطاق فارغ = لا نتائج. لا رجوع إلى بحث أوسع أبداً، وكل نتيجة تُطابَق مع قائمة الملفات المنشورة الآن قبل إرجاعها.
// النص الأصلي في ai_dept_chunks، وكلماته في ai_index_fts، وبصمة معناه في ai_index_vec. الملفات الخاصة لا تصل إلى هنا.
// الفهرسة تلقائية: ملف واحد بعد كل سؤال، يقرؤه الخادم من PDF نفسه (Workers AI toMarkdown)، أو النص الذي فهرسه ممثل القسم.
import { readUploads } from "./d1manifest.js";
import { indexDeptFile, courseOf } from "./study_dept.js";
import { studentContext } from "./student.js";
import { handle } from "../../netlify/lib/core.mjs";
import { kvStore } from "./kvstore.js";

const THROTTLE_MS = 2 * 60 * 1000;
const MAX_TRIES = 3;
const MAX_PDF = 20 * 1024 * 1024;
const MAX_SUBJECTS = 60;
const marks = (n) => Array.from({ length: n }, () => "?").join(",");

/* ---------- النطاق ---------- */
// { ctx, subjects: Map("s1" → {name, en, professor, term}), files: Map(id → {course, number, title, type}) }
export async function studyScope(env, user, ctx) {
  if (ctx === undefined) ctx = await studentContext(env, user);
  const empty = { ctx: ctx || null, subjects: new Map(), files: new Map() };
  if (!ctx) return empty;
  const subj = (await env.DB.prepare(
    "SELECT sb.id, sb.name_ar, sb.name_en, sb.professor, t.number AS term FROM subjects sb JOIN terms t ON t.id = sb.term_id WHERE t.stage_id = ? ORDER BY t.number, sb.id LIMIT ?"
  ).bind(ctx.stage_id, MAX_SUBJECTS).all()).results || [];
  for (const s of subj) empty.subjects.set("s" + s.id, { name: s.name_ar, en: s.name_en || "", professor: s.professor || "", term: s.term });
  if (!subj.length) return empty;
  let list = [];
  try { list = await readUploads(env); } catch { /* القائمة غير متاحة الآن: بلا ملفات */ }
  for (const e of list) {
    const c = courseOf(e);
    if (!e || !e.id || e.kind === "link" || e.draft || !empty.subjects.has(c) || (e.status && e.status !== "approved")) continue;
    empty.files.set(String(e.id), { course: c, number: Number.isInteger(e.number) ? e.number : null, title: String(e.title || e.label || "").slice(0, 200), type: ["exam", "quiz"].includes(e.type) ? e.type : "lecture", size: Number(e.size) || 0 });
  }
  return empty;
}
// يضيّق النطاق إلى مادة من مواد الطالب نفسها؛ مادة ليست له = null (لا توسيع)
export const narrow = (scope, course) => (course && scope.subjects.has(course) ? { ...scope, subjects: new Map([[course, scope.subjects.get(course)]]) } : null);
const coursesOf = (scope) => [...scope.subjects.keys()];

/* ---------- الكلمات ---------- */
export const normText = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/[\u064b-\u0652\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/[ىی]/g, "ي").replace(/ة/g, "ه").replace(/ک/g, "ك");
const STOP = new Set(normText("the and for with that this what which how why when where who are was were does did can could should would about from into your you have has had not but all any its his her their them they then than also more most less very much many some such only just like explain tell give list define describe difference between lecture page please " +
  "ما هو هي هل في من على عن إلى الى مع أو او ثم لا لم لن كيف لماذا متى أين اين ماذا الذي التي هذا هذه ذلك تلك كان كانت يكون عند بين كل بعض أي اي اشرح اشرحي لي عن ممكن أريد اريد شو ايش وش شنو شلون ليش المحاضرة محاضرة الصفحة").split(" "));
export function keywords(text) {
  const out = [];
  for (const raw of normText(text).match(/[a-z][a-z0-9-]{1,}|[\u0621-\u064a\u067e\u0686\u0698\u06af]{3,}/g) || []) {
    const w = raw.replace(/^-+|-+$/g, "");
    if (w.length < 3 || STOP.has(w)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, 14);
}
export const latinCount = (words) => words.filter((w) => /^[a-z]/.test(w)).length;
// كلمة عربية تُبحث بلا «ال» و«و/ب/ل» الملتصقة أيضاً («بالعقد» تجد «العقد»)
function matchOf(words) {
  const set = new Set();
  for (const w of words) {
    set.add(w);
    if (/^[\u0621-\u06ff]/.test(w)) { const bare = w.replace(/^(?:وال|بال|كال|فال|لل|ال)/, ""); if (bare.length >= 3 && bare !== w) { set.add(bare); set.add("ال" + bare); } else if (w.length >= 3) set.add("ال" + w); }
  }
  return [...set].slice(0, 30).map((w) => '"' + w.replace(/"/g, "") + '"' + (w.length >= 4 ? "*" : "")).join(" OR ");
}

/* ---------- استخراج نص PDF على الخادم ---------- */
export function defaultDeps(env) {
  const deps = {};
  if (env.LECTURES) {
    const store = kvStore(env.LECTURES);
    deps.file = async (id) => {
      const res = await handle(new Request("https://kb.local/api/file/" + id), { store, manifest: { read: () => readUploads(env) }, env: (k) => env[k], ip: "", now: () => Date.now() });
      if (!res.ok) throw new Error("file " + res.status);
      return res.arrayBuffer();
    };
  }
  if (env.AI && typeof env.AI.toMarkdown === "function") {
    deps.toText = async (name, buf) => {
      const doc = { name, blob: new Blob([buf], { type: "application/pdf" }) };
      let out;
      try { out = await env.AI.toMarkdown(doc, { conversionOptions: { pdf: { metadata: false } } }); }
      catch { out = await env.AI.toMarkdown(doc); }
      const r = Array.isArray(out) ? out[0] : out;
      if (!r || r.format === "error") throw new Error("convert failed");
      return String(r.data || "");
    };
  }
  return deps;
}
export function splitPages(md) {
  const text = String(md || "").replace(/\r/g, ""), re = /^#{1,6}\s*Page\s+(\d+)\s*$/gim, at = [];
  let m;
  while ((m = re.exec(text))) at.push({ n: Number(m[1]), from: m.index, end: m.index + m[0].length });
  const clean = (s) => s.replace(/^#{1,6}\s*(Metadata|Contents)\s*$/gim, " ").replace(/^- [A-Za-z]+=.*$/gm, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (!at.length) { const t = clean(text); return t ? [{ n: 0, text: t }] : []; }
  return at.map((k, i) => ({ n: k.n, text: clean(text.slice(k.end, i + 1 < at.length ? at[i + 1].from : text.length)) })).filter((p) => p.text);
}

/* ---------- الفهرسة ---------- */
const dropIndex = (env, id) => [
  env.DB.prepare("DELETE FROM ai_index_fts WHERE file_id = ?").bind(id),
  env.DB.prepare("DELETE FROM ai_index_vec WHERE file_id = ?").bind(id)
];
// يطابق فهرس مواد هذه المرحلة مع الملفات المنشورة: جديد ← ينتظر، تغيّر عنوانه ← يُحدَّث، أُزيل ← يُحذف نصه أيضاً
async function reconcile(env, scope) {
  const courses = coursesOf(scope), key = "d" + scope.ctx.department_id;
  const have = new Map(((await env.DB.prepare("SELECT file_id, course_id, number, title, utype, sig FROM ai_index_files WHERE course_id IN (" + marks(courses.length) + ")").bind(...courses).all()).results || []).map((r) => [r.file_id, r]));
  // نص فهرسه ممثل القسم (أو أعاد فهرسته): تاريخه جزء من البصمة فيُبنى الفهرس من جديد
  const typed = new Map(((await env.DB.prepare("SELECT file_id, indexed_by, indexed_at FROM ai_dept_files WHERE department_key = ?").bind(key).all()).results || []).map((r) => [r.file_id, r]));
  const fresh = [], moved = [], stmts = [];
  for (const [id, f] of scope.files) {
    const t = typed.get(id), sig = f.size + ":" + (t && t.indexed_by !== "auto" ? t.indexed_at : "auto"), old = have.get(id);
    // تغيّر الاسم فقط: النص المستخرج نفسه يكفي (k = reuse)
    const row = { id, c: f.course, n: f.number, t: f.title, u: f.type, s: sig, k: old && old.sig === sig ? "reuse" : null };
    if (!old || old.sig !== sig || old.course_id !== f.course || old.title !== f.title) fresh.push(row);
    else if (old.number !== f.number || old.utype !== f.type) moved.push(row);
  }
  const pick = "SELECT json_extract(value,'$.id'), json_extract(value,'$.c'), json_extract(value,'$.n'), json_extract(value,'$.t'), json_extract(value,'$.u'), json_extract(value,'$.s'), json_extract(value,'$.k') FROM json_each(?) WHERE true";
  if (fresh.length) stmts.push(env.DB.prepare("INSERT INTO ai_index_files(file_id, course_id, number, title, utype, sig, error) " + pick + " ON CONFLICT(file_id) DO UPDATE SET course_id=excluded.course_id, number=excluded.number, title=excluded.title, utype=excluded.utype, sig=excluded.sig, status='pending', tries=0, next_try_at=0, error=excluded.error").bind(JSON.stringify(fresh)));
  if (moved.length) stmts.push(env.DB.prepare("INSERT INTO ai_index_files(file_id, course_id, number, title, utype, sig, error) " + pick + " ON CONFLICT(file_id) DO UPDATE SET number=excluded.number, utype=excluded.utype").bind(JSON.stringify(moved)));
  const gone = [...have.keys()].filter((id) => !scope.files.has(id)).slice(0, 5); // بضعة ملفات كل مرة: البحث يتجاهل المحذوف فوراً على أي حال
  for (const id of gone) stmts.push(...dropIndex(env, id), env.DB.prepare("DELETE FROM ai_index_files WHERE file_id = ?").bind(id),
    env.DB.prepare("DELETE FROM ai_dept_chunks WHERE department_key = ? AND file_id = ?").bind(key, id), env.DB.prepare("DELETE FROM ai_dept_files WHERE department_key = ? AND file_id = ?").bind(key, id));
  if (stmts.length) await env.DB.batch(stmts);
  return { added: fresh.length, removed: gone.length, updated: moved.length };
}

export async function indexOne(env, scope, deps, doc, now) {
  const f = scope.files.get(doc.file_id), key = "d" + scope.ctx.department_id;
  // حجز الملف حتى لا تقرأه نسختان من الخادم معاً
  const got = await env.DB.prepare("UPDATE ai_index_files SET status='working', next_try_at=? WHERE file_id=? AND status IN ('pending','retry')").bind(now + 10 * 60000, doc.file_id).run();
  if (got && got.meta && got.meta.changes === 0) return "busy";
  const read = async () => (await env.DB.prepare("SELECT id, page_number AS p, content AS t FROM ai_dept_chunks WHERE department_key = ? AND file_id = ? ORDER BY page_number, chunk_index").bind(key, doc.file_id).all()).results || [];
  try {
    const typed = await env.DB.prepare("SELECT indexed_by FROM ai_dept_files WHERE department_key = ? AND file_id = ?").bind(key, doc.file_id).first();
    let rows = typed && (typed.indexed_by !== "auto" || doc.error === "reuse") ? await read() : [];
    if (!rows.length) {
      if (!deps.file || !deps.toText) { // لا استخراج على الخادم: ينتظر فهرسة ممثل القسم
        await env.DB.prepare("UPDATE ai_index_files SET status='retry', error='no_extractor', next_try_at=? WHERE file_id=?").bind(now + 6 * 3600000, doc.file_id).run();
        return "waiting";
      }
      if (f.size > MAX_PDF) throw new Error("too_large");
      const pages = splitPages(await deps.toText("lecture.pdf", await deps.file(doc.file_id)));
      await indexDeptFile(env, { deptKey: key, fileId: doc.file_id, subject: scope.subjects.get(f.course).name, title: f.title, pages, by: "auto", now });
      rows = await read();
    }
    const stmts = dropIndex(env, doc.file_id), title = normText(f.title);
    for (let i = 0; i < rows.length; i += 300) stmts.push(env.DB.prepare("INSERT INTO ai_index_fts(body, title, chunk_id, file_id, course_id) SELECT json_extract(value,'$.b'), ?, json_extract(value,'$.id'), ?, ? FROM json_each(?)").bind(title, doc.file_id, f.course, JSON.stringify(rows.slice(i, i + 300).map((r) => ({ id: r.id, b: normText(r.t) })))));
    stmts.push(env.DB.prepare("UPDATE ai_index_files SET status=?, pages=?, error=?, indexed_at=? WHERE file_id=?").bind(rows.length ? "indexed" : "empty", new Set(rows.map((r) => r.p)).size, rows.length ? null : "no_text", now, doc.file_id));
    await env.DB.batch(stmts);
    return rows.length ? "indexed" : "empty";
  } catch (e) {
    const tries = (doc.tries || 0) + 1;
    await env.DB.prepare("UPDATE ai_index_files SET status=?, tries=?, error=?, next_try_at=? WHERE file_id=?").bind(tries >= MAX_TRIES ? "failed" : "retry", tries, String((e && e.message) || e).slice(0, 80), now + tries * 10 * 60000, doc.file_id).run();
    return "failed";
  }
}

// يُستدعى بعد الرد على كل سؤال: مرة كل دقيقتين لكل مرحلة، وملف واحد في المرة
export async function syncIndex(env, scope, { now = Date.now(), deps, force = false, maxDocs = 1, retry = false } = {}) {
  if (!env.DB || !scope.ctx || !scope.subjects.size) return { skipped: "no_scope" };
  deps = deps || defaultDeps(env);
  try {
    const k = "stage:" + scope.ctx.stage_id;
    const lock = await env.DB.prepare("INSERT INTO ai_index_sync(k, at) VALUES(?1, ?2) ON CONFLICT(k) DO UPDATE SET at = ?2 WHERE at < ?3").bind(k, now, force ? now + 1 : now - THROTTLE_MS).run();
    if (lock && lock.meta && lock.meta.changes === 0) return { skipped: "throttled" };
    const rec = await reconcile(env, scope), courses = coursesOf(scope), inC = marks(courses.length);
    if (retry) await env.DB.prepare("UPDATE ai_index_files SET status='retry', tries=0, next_try_at=0 WHERE status IN ('failed','retry') AND course_id IN (" + inC + ")").bind(...courses).run();
    const due = (await env.DB.prepare("SELECT file_id, tries, error FROM ai_index_files WHERE course_id IN (" + inC + ") AND status IN ('pending','retry') AND next_try_at <= ? ORDER BY tries, number LIMIT ?").bind(...courses, now, maxDocs).all()).results || [];
    const done = [];
    for (const d of due) if (scope.files.has(d.file_id)) done.push(await indexOne(env, scope, deps, d, now));
    const embedded = await embedPending(env, scope, { max: deps.embedMax || 48, embedFn: deps.embed });
    // ملف علق في «working» لأن الخادم انقطع يعود للانتظار
    await env.DB.prepare("UPDATE ai_index_files SET status='retry' WHERE status='working' AND next_try_at <= ? AND course_id IN (" + inC + ")").bind(now, ...courses).run();
    return { ...rec, indexed: done, embedded };
  } catch (e) {
    console.error("assistant index", String(e && e.message).slice(0, 160));
    return { error: "sync_failed" };
  }
}

export async function indexStatus(env, scope) {
  const out = { files: scope.files.size, indexed: 0, waiting: 0, failed: 0, noText: 0, items: [] };
  if (!scope.subjects.size) return out;
  const courses = coursesOf(scope);
  const rows = (await env.DB.prepare("SELECT file_id, course_id, number, title, status, pages, error FROM ai_index_files WHERE course_id IN (" + marks(courses.length) + ") ORDER BY course_id, number LIMIT 400").bind(...courses).all()).results || [];
  const seen = new Map(rows.map((r) => [r.file_id, r]));
  for (const [id, f] of scope.files) {
    const r = seen.get(id), st = r ? r.status : "pending";
    if (st === "indexed") out.indexed++; else if (st === "failed") out.failed++; else if (st === "empty") out.noText++; else out.waiting++;
    out.items.push({ id, course: scope.subjects.get(f.course).name, number: f.number, title: f.title, status: st, pages: r ? r.pages : 0 });
  }
  return out;
}
export async function hasIndexed(env, scope) {
  if (!scope.subjects.size) return false;
  const c = coursesOf(scope);
  try { return !!(await env.DB.prepare("SELECT 1 AS x FROM ai_index_files WHERE status='indexed' AND course_id IN (" + marks(c.length) + ") LIMIT 1").bind(...c).first()); } catch { return false; }
}

/* ---------- البحث ---------- */
// آخر بوابة: الملف منشور الآن في مادة ضمن النطاق، والمادة من القائمة لا من الفهرس
const admit = (scope, rows, utype) => rows.map((r) => {
  const f = scope.files.get(r.file_id);
  return f && scope.subjects.has(f.course) && (!utype || f.type === utype)
    ? { rid: Number(r.rid), docId: r.file_id, courseId: f.course, number: f.number, title: f.title, type: f.type, page: Number(r.page) || null, text: r.text } : null;
}).filter(Boolean);
const ROW = "SELECT f.rowid AS rid, f.file_id, c.page_number AS page, c.content AS text FROM ai_index_fts f JOIN ai_dept_chunks c ON c.id = f.chunk_id WHERE ";

export async function searchWords(env, scope, words, { limit = 14, utype = null } = {}) {
  words = (words || []).filter(Boolean).slice(0, 14);
  const courses = coursesOf(scope);
  if (!words.length || !courses.length) return [];
  let rows;
  try { rows = (await env.DB.prepare("SELECT x.rid, x.file_id, c.page_number AS page, c.content AS text FROM (SELECT rowid AS rid, file_id, chunk_id, bm25(ai_index_fts, 1.0, 2.5) AS s FROM ai_index_fts WHERE ai_index_fts MATCH ? AND course_id IN (" + marks(courses.length) + ") ORDER BY s LIMIT 40) x JOIN ai_dept_chunks c ON c.id = x.chunk_id ORDER BY x.s").bind(matchOf(words), ...courses).all()).results || []; }
  catch { return []; }
  return admit(scope, rows, utype).slice(0, limit * 2);
}

const BITS = 1024;
const vectorsOn = (env) => !!env.AI && String(env.KB_VECTORS || "1") !== "0";
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
const unb64 = (str) => { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
export function toBits(vec) {
  const u = new Uint8Array(BITS / 8);
  for (let i = 0; i < BITS && i < vec.length; i++) if (vec[i] > 0) u[i >> 3] |= 1 << (i & 7);
  return b64(u);
}
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
export function bitSim(a, b) { // 1 = متطابقتان
  const x = new Uint32Array(a.buffer, a.byteOffset, a.length >> 2), y = new Uint32Array(b.buffer, b.byteOffset, b.length >> 2);
  let d = 0; for (let i = 0; i < x.length; i++) d += pop(x[i] ^ y[i]);
  return 1 - d / BITS;
}
async function embedTexts(env, texts, embedFn, ms = 4000) {
  if (embedFn) return embedFn(texts);
  const out = await Promise.race([env.AI.run(env.CF_AI_EMBED_MODEL || "@cf/baai/bge-m3", { text: texts }), new Promise((ok) => setTimeout(() => ok(null), ms))]);
  const data = out && (Array.isArray(out.data) ? out.data : Array.isArray(out.response) ? out.response : null);
  return data && data.length === texts.length ? data : null;
}
async function embedPending(env, scope, { max = 48, embedFn = null } = {}) {
  if (!embedFn && !vectorsOn(env)) return 0;
  const courses = coursesOf(scope);
  try {
    const rows = (await env.DB.prepare(ROW + "f.course_id IN (" + marks(courses.length) + ") AND f.rowid NOT IN (SELECT rid FROM ai_index_vec) LIMIT ?").bind(...courses, max).all()).results || [];
    if (!rows.length) return 0;
    const of = (r) => scope.files.get(r.file_id);
    const live = rows.filter(of);
    if (!live.length) return 0;
    const vecs = await embedTexts(env, live.map((r) => (of(r).title + ". " + r.text).slice(0, 1600)), embedFn, 20000);
    if (!vecs) return 0;
    await env.DB.prepare("INSERT OR REPLACE INTO ai_index_vec(rid, file_id, course_id, bits) SELECT json_extract(value,'$.r'), json_extract(value,'$.f'), json_extract(value,'$.c'), json_extract(value,'$.b') FROM json_each(?)")
      .bind(JSON.stringify(live.map((r, i) => ({ r: Number(r.rid), f: r.file_id, c: of(r).course, b: toBits(vecs[i]) })))).run();
    return live.length;
  } catch (e) { console.error("assistant embed", String(e && e.message).slice(0, 120)); return 0; }
}
export async function searchMeaning(env, scope, query, { limit = 14, utype = null, embedFn = null } = {}) {
  const courses = coursesOf(scope);
  if ((!embedFn && !vectorsOn(env)) || !String(query || "").trim() || !courses.length) return [];
  try {
    const any = await env.DB.prepare("SELECT 1 AS x FROM ai_index_vec WHERE course_id IN (" + marks(courses.length) + ") LIMIT 1").bind(...courses).first();
    if (!any) return [];
    const [qv] = (await embedTexts(env, [String(query).slice(0, 600)], embedFn)) || [];
    if (!qv) return [];
    const q = unb64(toBits(qv));
    const rows = (await env.DB.prepare("SELECT rid, bits FROM ai_index_vec WHERE course_id IN (" + marks(courses.length) + ") LIMIT 6000").bind(...courses).all()).results || [];
    const top = rows.map((r) => ({ rid: Number(r.rid), sim: bitSim(q, unb64(r.bits)) })).sort((a, b) => b.sim - a.sim).slice(0, limit).filter((x) => x.sim > 0.55);
    if (!top.length) return [];
    const got = admit(scope, (await env.DB.prepare(ROW + "f.rowid IN (" + marks(top.length) + ")").bind(...top.map((x) => x.rid)).all()).results || [], utype);
    const by = new Map(got.map((r) => [r.rid, r]));
    return top.map((x) => by.get(x.rid)).filter(Boolean);
  } catch (e) { console.error("assistant vector", String(e && e.message).slice(0, 120)); return []; }
}

// الكلمات والمعنى معاً مدمجان بترتيب الرتب (RRF)، ومقطعان على الأكثر من الملف نفسه
export async function hybridSearch(env, scope, { terms = [], query = "", utype = null, limit = 14, embedFn = null } = {}) {
  const lists = await Promise.all([searchWords(env, scope, terms, { limit, utype }), searchMeaning(env, scope, query, { limit, utype, embedFn })]);
  const score = new Map(), item = new Map();
  lists.forEach((list) => list.forEach((x, i) => { score.set(x.rid, (score.get(x.rid) || 0) + 1 / (60 + i)); if (!item.has(x.rid)) item.set(x.rid, x); }));
  const per = {}, out = [];
  for (const rid of [...score.keys()].sort((a, b) => score.get(b) - score.get(a))) {
    const x = item.get(rid); per[x.docId] = (per[x.docId] || 0) + 1;
    if (per[x.docId] > 2) continue;
    out.push(x); if (out.length >= limit) break;
  }
  return out;
}

export async function rerank(env, query, items, topK = 6) {
  if (!env.AI || !items.length || !String(query || "").trim()) return items.slice(0, topK);
  try {
    const run = env.AI.run(env.CF_AI_RERANK_MODEL || "@cf/baai/bge-reranker-base", {
      query: String(query).slice(0, 500), contexts: items.map((x) => ({ text: ((x.title ? x.title + ". " : "") + x.text).slice(0, 900) })), top_k: Math.min(topK, items.length)
    });
    const out = await Promise.race([run, new Promise((ok) => setTimeout(() => ok(null), 1500))]);
    const list = Array.isArray(out) ? out : out && Array.isArray(out.response) ? out.response : null;
    if (!list || !list.length) return items.slice(0, topK);
    const seen = new Set(), res = [];
    for (const r of list.slice().sort((a, b) => b.score - a.score)) {
      const i = Number(r.id), sc = Number(r.score), p = sc >= 0 && sc <= 1 ? sc : 1 / (1 + Math.exp(-sc));
      if (Number.isInteger(i) && items[i] && !seen.has(i)) { seen.add(i); res.push(Number.isFinite(p) ? { ...items[i], score: p } : items[i]); }
    }
    for (let i = 0; i < items.length && res.length < topK; i++) if (!seen.has(i)) res.push(items[i]);
    return res.slice(0, topK);
  } catch { return items.slice(0, topK); }
}

// يبحث ويرتّب، وإن كانت النتيجة ضعيفة يبحث مرة ثانية بكلمات أخرى. weak = محاضرات الطالب لا تجيب السؤال
export async function retrieve(env, scope, { query = "", words = [], utype = null, topK = 6, expand = null, embedFn = null } = {}) {
  const run = async (w) => rerank(env, query || w.join(" "), await hybridSearch(env, scope, { terms: w, query, utype, embedFn }), topK);
  const best = (l) => (l.length ? (l[0].score == null ? 1 : l[0].score) : 0), min = Number(env.KB_MIN_SCORE) > 0 ? Number(env.KB_MIN_SCORE) : 0.2;
  let items = await run(words), corrected = false;
  if (expand && best(items) < min) {
    const more = ((await expand(env, query).catch(() => [])) || []).filter((w) => !words.includes(w));
    if (more.length) { const again = await run([...more, ...words]); if (best(again) > best(items)) { items = again; corrected = true; } }
  }
  const kept = items.filter((x) => x.score == null || x.score >= min * 0.5);
  return { items: kept.length ? kept : items.slice(0, 2), weak: best(items) < min, corrected };
}

/* ---------- قراءة محاضرة وقائمتها (أدوات المساعد) ---------- */
export async function docInfo(env, scope, id) {
  const f = scope.files.get(id);
  if (!f || !scope.subjects.has(f.course)) return null;
  const r = await env.DB.prepare("SELECT status, pages FROM ai_index_files WHERE file_id = ?").bind(id).first();
  return { id, courseId: f.course, number: f.number, title: f.title, type: f.type, status: r ? r.status : "pending", pages: r ? r.pages : 0 };
}
export async function readDoc(env, scope, id, from = null, to = null, maxChars = 9000) {
  if (!(await docInfo(env, scope, id))) return { text: "", truncated: false };
  const rows = (await env.DB.prepare("SELECT page_number AS p, content AS t FROM ai_dept_chunks WHERE department_key = ? AND file_id = ? AND page_number BETWEEN ? AND ? ORDER BY page_number, chunk_index LIMIT 600")
    .bind("d" + scope.ctx.department_id, id, from || 0, to || 100000).all()).results || [];
  const out = []; let used = 0, last = null, cut = false;
  for (const r of rows) {
    const piece = String(r.t).slice(0, Math.max(0, maxChars - used));
    if (!piece) { cut = true; break; }
    out.push((r.p && r.p !== last ? "[p." + r.p + "] " : "") + piece);
    used += piece.length; last = r.p;
  }
  return { text: out.join("\n"), truncated: cut || used >= maxChars };
}
export async function listDocs(env, scope, { limit = 80, utype = null } = {}) {
  const courses = coursesOf(scope);
  if (!courses.length) return [];
  const rows = (await env.DB.prepare("SELECT file_id, status, pages FROM ai_index_files WHERE status='indexed' AND course_id IN (" + marks(courses.length) + ") ORDER BY course_id, number LIMIT 400").bind(...courses).all()).results || [];
  return rows.map((r) => { const f = scope.files.get(r.file_id); return f && scope.subjects.has(f.course) && (!utype || f.type === utype) ? { id: r.file_id, courseId: f.course, number: f.number, title: f.title, type: f.type, pages: r.pages } : null; }).filter(Boolean).slice(0, limit);
}
export async function countMentions(env, scope, words) {
  const exams = [...scope.files].filter(([, f]) => f.type === "exam" && scope.subjects.has(f.course)).map(([id]) => id).slice(0, 40);
  if (!exams.length || !words.length) return 0;
  try { return Number(((await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_index_fts WHERE ai_index_fts MATCH ? AND file_id IN (" + marks(exams.length) + ")").bind(matchOf(words), ...exams).first()) || {}).n || 0); } catch { return 0; }
}
