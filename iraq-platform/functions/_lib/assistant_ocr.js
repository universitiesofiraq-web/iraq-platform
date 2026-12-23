// functions/_lib/assistant_ocr.js — قراءة الملفات المصوّرة (بلا طبقة نص) بيد مشرف المنصة. منقول من kb.js في ميدكسا.
// خاملة ما لم يضبط المالك KB_OCR=1 و GEMINI_API_KEY. المشرف يختار الملف، فيُرفع إلى Gemini (Files API) ويُقرأ بطلب واحد،
// وينتظر النص في ai_kb_ocr. لا يدخل الفهرس ولا يراه الطلاب إلا حين يحفظه المشرف بعد المراجعة. لا شيء يجري في الخلفية.
//   GET  /api/assistant/kb/ocr[?id=&page=]                 القائمة، أو نص صفحة منتظرة
//   POST /api/assistant/kb/ocr?do=read|save|exclude&id=    ، أو ?do=off (إخراج كل ما قُرئ)
// العزل: الملف يدخل فهرس القسم الذي تتبعه مادته فقط.
import { sameOriginOrAbsent } from "./origin.js";
import { isGlobalAdmin } from "./scope.js";
import { adminAudit } from "./admin_audit.js";
import { defaultDeps, splitPages, indexOne } from "./assistant_kb.js";
import { cutChunks, indexDeptFile } from "./study_dept.js";
import { dayUTC } from "./assistant_usage.js";

export const OCR_FILE_MAX_BYTES = 45 * 1024 * 1024; // حد PDF في Files API 50 ميغا
export const PDF_PAGE_TOKENS = 545; // ما قيس فعلاً في ميدكسا: Gemini يحسب الصفحة نحو 545 كلمة رمزية
export const OCR_PROMPT = "Transcribe this lecture PDF page by page. Before each page write a line exactly like: ## Page N (N = the page number in the file, starting at 1). Then write all text on that page in its original language (Arabic, English or other), including text inside images, tables, labels and diagrams. Write tables as plain rows. Do not translate, summarize, explain or add anything. If a page has no text, write only its heading.";
const MAX_TEXT = 400000;
const GAPI = "https://generativelanguage.googleapis.com";
export const ocrEnabled = (env) => String(env.KB_OCR || "0").trim() === "1" && !!env.GEMINI_API_KEY;
export const ocrCap = (env) => (Number(env.KB_OCR_DAILY) > 0 ? Number(env.KB_OCR_DAILY) : 12); // قراءات في اليوم، تبقى حصة Gemini للطلاب

export async function geminiOcrFile(env, buf, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  if (!env.GEMINI_API_KEY) throw new Error("no_gemini_key");
  if (buf.byteLength > OCR_FILE_MAX_BYTES) throw new Error("too_big_for_ocr");
  const key = { "x-goog-api-key": env.GEMINI_API_KEY };
  const model = env.KB_OCR_MODEL || "gemini-flash-lite-latest", t0 = Date.now();
  let ok = false, tin = 0, tout = 0, name = null;
  try {
    const start = await fetchImpl(GAPI + "/upload/v1beta/files", { method: "POST", headers: { ...key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(buf.byteLength), "X-Goog-Upload-Header-Content-Type": "application/pdf", "content-type": "application/json" }, body: JSON.stringify({ file: { display_name: "lecture" } }) });
    const up = start.ok && start.headers.get("x-goog-upload-url");
    if (!up) throw new Error("ocr upload start HTTP " + start.status);
    const fin = await fetchImpl(up, { method: "POST", headers: { ...key, "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: buf });
    if (!fin.ok) throw new Error("ocr upload HTTP " + fin.status);
    let file = ((await fin.json()) || {}).file || {};
    name = file.name || null;
    for (let i = 0; file.state === "PROCESSING" && i < 20; i++) { await sleep(2000); const g = await fetchImpl(GAPI + "/v1beta/" + name, { headers: key }); if (g.ok) file = await g.json(); }
    if (!file.uri || file.state === "FAILED" || file.state === "PROCESSING") throw new Error("ocr file " + (file.state || "no_uri"));
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), Number(env.KB_OCR_MS) || 240000);
    let res;
    try {
      res = await fetchImpl(GAPI + "/v1beta/models/" + model + ":generateContent", { method: "POST", signal: ctl.signal, headers: { ...key, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ file_data: { mime_type: "application/pdf", file_uri: file.uri } }, { text: OCR_PROMPT }] }], generationConfig: { temperature: 0, maxOutputTokens: 60000 } }) });
    } finally { clearTimeout(timer); }
    if (!res.ok) throw new Error("ocr HTTP " + res.status);
    const j = await res.json();
    tin = Number(j.usageMetadata && j.usageMetadata.promptTokenCount) || 0; tout = Number(j.usageMetadata && j.usageMetadata.candidatesTokenCount) || 0;
    const c = (j.candidates || [])[0] || {};
    const text = ((c.content || {}).parts || []).map((p) => p.text || "").join("");
    ok = true;
    return { text, model, tin, tout, finish: c.finishReason || null, ms: Date.now() - t0 };
  } finally {
    if (name) { try { await fetchImpl(GAPI + "/v1beta/" + name, { method: "DELETE", headers: key }); } catch { /* يُحذف وحده بعد 48 ساعة */ } }
    // يُحسب من حصة Gemini اليومية مثل أي طلب (يظهر في عرض العقد للمشرف)
    try { await env.DB.prepare("INSERT INTO ai_usage (day, provider, model, requests, errors, ms_total, tokens_in, tokens_out, neurons) VALUES (?,?,?,1,?,?,?,?,0) ON CONFLICT(day, provider, model) DO UPDATE SET requests = requests + 1, errors = errors + excluded.errors, ms_total = ms_total + excluded.ms_total, tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out").bind(dayUTC(Date.now()), "gemini", "ocr:" + model, ok ? 0 : 1, Date.now() - t0, tin, tout).run(); } catch { /* الجدول لم يُنشأ */ }
  }
}

// تقرير الجودة: صفحات الملف (تقدير من حساب Gemini) مقابل الصفحات المقروءة، والناقصة أو الفارغة، وعينة من كل صفحة
export function ocrReport(text, tin, finish) {
  const pages = splitPages(text), nums = pages.map((p) => p.n).filter((n) => n > 0);
  const est = tin ? Math.max(0, Math.round((tin - Math.ceil(OCR_PROMPT.length / 4)) / PDF_PAGE_TOKENS)) : null;
  const top = Math.min(2000, Math.max(est || 0, ...nums, 0)), have = new Set(nums), missing = [];
  for (let i = 1; i <= top; i++) if (!have.has(i)) missing.push(i);
  return { filePages: est, pagesRead: pages.length, missing: missing.slice(0, 80), thin: pages.filter((p) => p.text.length < 40).map((p) => p.n).slice(0, 80),
    chars: pages.reduce((s, p) => s + p.text.length, 0), chunks: pages.reduce((s, p) => s + cutChunks(p.text).length, 0), truncated: finish === "MAX_TOKENS", finish: finish || null,
    samples: pages.slice(0, 80).map((p) => ({ p: p.n, n: p.text.length, head: p.text.slice(0, 220) })) };
}

const fileRow = (env, id) => env.DB.prepare("SELECT i.file_id, i.course_id, i.number, i.title, i.utype, i.sig, i.status, i.error, sb.name_ar AS subject, st.department_id FROM ai_index_files i JOIN subjects sb ON 's' || sb.id = i.course_id JOIN terms t ON t.id = sb.term_id JOIN stages st ON st.id = t.stage_id WHERE i.file_id = ?").bind(id).first();
const sizeOf = (row) => Number(String(row.sig || "").split(":")[0]) || 0;
const OCR_BY = "SELECT file_id FROM ai_dept_files WHERE indexed_by LIKE 'ocr:%'";

export async function ocrList(env, now = Date.now()) {
  const rows = (await env.DB.prepare("SELECT i.file_id, i.course_id, i.number, i.title, i.status, i.error, i.pages, sb.name_ar AS subject, d.name_ar AS department, o.created_at AS staged_at, o.ms, o.tokens_in, o.tokens_out, o.finish, o.bytes FROM ai_index_files i JOIN subjects sb ON 's' || sb.id = i.course_id JOIN terms t ON t.id = sb.term_id JOIN stages st ON st.id = t.stage_id JOIN departments d ON d.id = st.department_id LEFT JOIN ai_kb_ocr o ON o.file_id = i.file_id WHERE i.status = 'empty' OR o.file_id IS NOT NULL OR i.file_id IN (" + OCR_BY + ") ORDER BY d.id, i.course_id, i.number LIMIT 200").all()).results || [];
  const used = await env.DB.prepare("SELECT COALESCE(SUM(requests),0) AS n FROM ai_usage WHERE day = ? AND model LIKE 'ocr:%'").bind(dayUTC(now)).first().catch(() => null);
  return { docs: rows.map((r) => ({ id: r.file_id, number: r.number, title: r.title, subject: r.subject, department: r.department, status: r.status, error: r.error, pages: r.pages,
    staged: r.staged_at ? { at: r.staged_at, ms: r.ms, tokensIn: r.tokens_in, tokensOut: r.tokens_out, finish: r.finish, bytes: r.bytes } : null })),
    readsToday: Number((used && used.n) || 0), cap: ocrCap(env), ready: ocrEnabled(env) };
}
// يقرأ ملفاً واحداً ويضعه للمراجعة (لا يدخل الفهرس)
export async function ocrRead(env, deps, id, now = Date.now()) {
  if (!ocrEnabled(env)) return { error: "disabled" };
  const d = await fileRow(env, id);
  if (!d || d.status !== "empty") return { error: "not_found" }; // ما له نص لا يُرسل إلى خدمة خارجية
  const used = await env.DB.prepare("SELECT COALESCE(SUM(requests),0) AS n FROM ai_usage WHERE day = ? AND model LIKE 'ocr:%'").bind(dayUTC(now)).first();
  if (Number(used.n) >= ocrCap(env)) return { error: "daily_cap", readsToday: Number(used.n), cap: ocrCap(env) };
  if (!deps.file) return { error: "no_files" };
  const buf = await deps.file(id);
  const r = await (deps.ocrFile || ((b) => geminiOcrFile(env, b)))(buf);
  await env.DB.prepare("INSERT INTO ai_kb_ocr(file_id, text, model, bytes, ms, tokens_in, tokens_out, finish, created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(file_id) DO UPDATE SET text=excluded.text, model=excluded.model, bytes=excluded.bytes, ms=excluded.ms, tokens_in=excluded.tokens_in, tokens_out=excluded.tokens_out, finish=excluded.finish, created_at=excluded.created_at")
    .bind(id, String(r.text || "").slice(0, MAX_TEXT), r.model || "", buf.byteLength, r.ms || 0, r.tin || 0, r.tout || 0, r.finish || null, now).run();
  return { ok: true, id, title: d.title, subject: d.subject, bytes: buf.byteLength, ms: r.ms, report: ocrReport(r.text, r.tin, r.finish) };
}
export async function ocrPage(env, id, page) {
  const o = await env.DB.prepare("SELECT text, tokens_in, finish FROM ai_kb_ocr WHERE file_id = ?").bind(id).first();
  if (!o) return { error: "not_staged" };
  const pg = splitPages(o.text).find((p) => p.n === Number(page));
  return { ok: true, id, page: Number(page), text: pg ? pg.text : null, report: ocrReport(o.text, o.tokens_in, o.finish) };
}
// يحفظ النص المنتظر في فهرس قسم المادة (يراه طلاب المرحلة مع رقم الصفحة)
export async function ocrSave(env, id, { by, now = Date.now() }) {
  const d = await fileRow(env, id), o = await env.DB.prepare("SELECT text FROM ai_kb_ocr WHERE file_id = ?").bind(id).first();
  if (!d || !o) return { error: "not_staged" };
  const pages = splitPages(o.text);
  if (!pages.some((p) => cutChunks(p.text).length)) return { error: "no_text" };
  const made = await indexDeptFile(env, { deptKey: "d" + d.department_id, fileId: id, subject: d.subject, title: d.title, pages, by: "ocr:" + by, now });
  const sig = sizeOf(d) + ":" + new Date(now).toISOString(); // البصمة نفسها التي يحسبها reconcile للنص المفهرس يدوياً
  await env.DB.batch([
    env.DB.prepare("UPDATE ai_index_files SET status='pending', sig=?, tries=0, next_try_at=0, error='reuse' WHERE file_id=?").bind(sig, id),
    env.DB.prepare("DELETE FROM ai_kb_ocr WHERE file_id=?").bind(id)
  ]);
  const scope = { ctx: { department_id: d.department_id }, subjects: new Map([[d.course_id, { name: d.subject }]]), files: new Map([[id, { course: d.course_id, number: d.number, title: d.title, type: d.utype, size: sizeOf(d) }]]) };
  const status = await indexOne(env, scope, {}, { file_id: id, tries: 0, error: "reuse" }, now);
  return { ok: true, id, chunks: made.chunks, pages: pages.length, status };
}
// يزيل نصاً قُرئ بالصور من الفهرس ويعيد الملف «بلا نص»
async function drop(env, id, mark) {
  const d = await fileRow(env, id);
  if (!d) return false;
  const key = "d" + d.department_id, mine = await env.DB.prepare("SELECT 1 AS x FROM ai_dept_files WHERE department_key = ? AND file_id = ? AND indexed_by LIKE 'ocr:%'").bind(key, id).first();
  const stmts = [env.DB.prepare("DELETE FROM ai_kb_ocr WHERE file_id=?").bind(id)];
  if (mine) stmts.push(env.DB.prepare("DELETE FROM ai_dept_chunks WHERE department_key = ? AND file_id = ?").bind(key, id), env.DB.prepare("DELETE FROM ai_dept_files WHERE department_key = ? AND file_id = ?").bind(key, id),
    env.DB.prepare("DELETE FROM ai_index_fts WHERE file_id = ?").bind(id), env.DB.prepare("DELETE FROM ai_index_vec WHERE file_id = ?").bind(id));
  if (mine || d.status === "empty") stmts.push(env.DB.prepare("UPDATE ai_index_files SET status='empty', pages=0, error=?, sig=? WHERE file_id=?").bind(mark, sizeOf(d) + ":auto", id));
  await env.DB.batch(stmts);
  return true;
}
export const ocrExclude = async (env, id) => ((await drop(env, id, "ocr_excluded")) ? { ok: true, id } : { error: "not_found" });
export async function ocrOff(env) {
  const ids = ((await env.DB.prepare(OCR_BY + " UNION SELECT file_id FROM ai_kb_ocr").all()).results || []).map((r) => r.file_id);
  for (const id of ids.slice(0, 40)) await drop(env, id, "no_text"); // حد استعلامات الطلب الواحد: أعد الضغط إن بقي شيء
  return { ok: true, removed: Math.min(40, ids.length), left: Math.max(0, ids.length - 40) };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
const fail = (error, status) => json({ ok: false, error }, status);
const out = (o) => json(o.error ? { ok: false, ...o } : { ok: true, ...o });
export async function handleOcr(url, req, env, { user, now, deps }) {
  if (!(await isGlobalAdmin(user, env))) return fail("forbidden", 403);
  const id = String(url.searchParams.get("id") || ""), act = url.searchParams.get("do");
  if (id && !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return fail("bad_id", 400);
  if (req.method === "GET") return out(id && url.searchParams.get("page") ? await ocrPage(env, id, url.searchParams.get("page")) : await ocrList(env, now));
  if (req.method !== "POST") return fail("not_found", 404);
  if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
  if (act !== "off" && !id) return fail("bad_id", 400);
  let r;
  try {
    if (act === "off") r = await ocrOff(env);
    else if (act === "read") r = await ocrRead(env, deps || defaultDeps(env), id, now);
    else if (act === "save") r = await ocrSave(env, id, { by: user.id, now });
    else if (act === "exclude") r = await ocrExclude(env, id);
    else return fail("bad_action", 400);
  } catch (e) {
    console.error("assistant ocr", String(e && e.message).slice(0, 160));
    return json({ ok: false, error: "ocr_failed", detail: String((e && e.message) || "").slice(0, 80) });
  }
  if (!r.error) await adminAudit(env, user.id, null, "ai_ocr_" + act, { file: id || null, ...(act === "off" ? { removed: r.removed } : {}) }, now);
  return out(r);
}
