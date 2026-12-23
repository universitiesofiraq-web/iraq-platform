// netlify/lib/core.mjs — منطق الرفع كاملاً.
import { checkPdf, pdfRejection } from "./pdfcheck.mjs";
// لا يستورد Netlify مباشرة: يستقبل المخزن والبيئة في deps، فيمكن اختباره محلياً (tests/upload_api_check.mjs).
//
// المسارات (كلها تحت /api/):
//   GET  uploads.js     يعرّف window.UPLOADS؛ تحمّله الصفحات قبل رسم المواد
//   GET  uploads        قائمة المرفوعات JSON (عامة: بلا اسم الرافع)
//   GET|HEAD file/<id>  يعرض ملف PDF مرفوعاً
//   POST check          يتحقق من الرمز
//   POST admin          قائمة المرفوعات كاملة (مع اسم الرافع ووقت الرفع) للمشرفين
//   POST chunk          يستقبل قطعة من الملف (?id=&index=)
//   POST finish         يُنهي الرفع ويضيف المحاضرة إلى القائمة
//   POST link           يضيف رابطاً (اختبار تفاعلي، أسئلة سنوات سابقة، رابط محاضرة) بلا ملف
//   POST edit           يعدّل رقم المحاضرة أو عنوانها أو الاسم الظاهر أو النوع أو الرابط أو خيار أحدث المحاضرات
//   POST abort          يحذف قطع رفع لم يكتمل
//   POST delete         يحذف ملفاً أو رابطاً مرفوعاً
// أنواع المرفوعات (type): lecture = ملف أو رابط محاضرة، quiz = اختبار تفاعلي، exam = أسئلة السنوات السابقة.
// رقم المحاضرة 0 يعني أن العنصر للمادة كلها (يسمح به لـ quiz وexam فقط).
// الرمز يُرسَل في الترويسة x-upload-code، ورموز المساعدين في متغير البيئة UPLOAD_CODES بصيغة: اسم:رمز,اسم:رمز

// يعمل على Netlify وCloudflare وNode بلا ترميزات خاصة: التشفير عبر Web Crypto العام (بلا node:crypto).

export const LIMITS = {
  chunk: 3 * 1024 * 1024,   // أكبر قطعة تقبلها الدالة (المتصفح يرسل 2 ميغا)
  file: 20 * 1024 * 1024,   // أكبر ملف: حد بث الاستجابة في Netlify هو 20 ميغا
  maxChunks: 16,
  chunkTtl: 24 * 3600,      // قطعة رفع لم يكتمل رفعها تُحذف من KV بعد يوم؛ تُثبَّت (بلا انتهاء) عند اكتمال الرفع
  attempts: 8,              // محاولات رمز خاطئة قبل القفل
  lockMs: 15 * 60 * 1000,
  minCode: 8
};

const MANIFEST = "manifest.json";
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COURSE_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TYPES = ["lecture", "quiz", "exam"];
// الصلاحيات حسب النطاق: auth.can(courseId) = إدارة المادة، auth.canUpload(courseId) = رفع إليها (المشرف العام يتجاوز)
const mayManage = async (auth, courseId) => (auth.role === "admin" ? true : auth.can ? !!(await auth.can(courseId)) : false);
const mayUpload = async (auth, courseId) => (auth.role === "admin" ? true : auth.canUpload ? !!(await auth.canUpload(courseId)) : true);
const statusFor = async (auth, courseId) => ((await mayManage(auth, courseId)) ? "approved" : "pending");
const visible = (e) => !e.status || e.status === "approved";
const canReview = (r) => r === "admin" || r === "rep";

const enc = new TextEncoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s))));
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
function safeEqual(a, b) { // مقارنة بزمن ثابت
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const pad = (i) => String(i).padStart(3, "0");
const chunkPrefix = (id, auth, courseId) => auth.userId ? `account-chunks/${auth.userId}/${courseId}/${id}` : `chunks/${id}`;
const chunkKey = (prefix, i) => `${prefix}/${pad(i)}`;
const entryPrefix = (entry) => entry.chunkPrefix || `chunks/${entry.id}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}
const fail = (error, status) => json({ ok: false, error }, status);

export async function parseCodes(raw) {
  const out = [];
  for (const part of String(raw || "").split(/[\n,]+/)) {
    const s = part.trim();
    const i = s.indexOf(":");
    if (!s || i < 1) continue;
    const name = s.slice(0, i).trim();
    const code = s.slice(i + 1).trim();
    if (!name || code.length < LIMITS.minCode) continue; // الرموز القصيرة تُهمل
    out.push({ name, digest: await sha(code) });
  }
  return out;
}

/* التحقق من الرمز مع قفل مؤقت بعد محاولات خاطئة كثيرة (حسب عنوان الجهاز) */
async function authenticate(req, deps) {
  // حساب مسجَّل بدور رافع أو ممثل أو مشرف (يوفّره deps.account على Cloudflare)؛ يُهمل إن أُرسل رمز رفع
  if (deps.account && !req.headers.get("x-upload-code")) {
    const a = await deps.account(req);
    if (a && a.name) return { name: a.name, role: a.role || "uploader", can: a.can, canUpload: a.canUpload, userId: a.userId, stageScoped: a.stageScoped, stageCourses: a.stageCourses };
  }
  const users = await parseCodes(deps.env("UPLOAD_CODES"));
  if (!users.length) return { res: deps.account ? fail("unauthorized", 401) : fail("not_configured", 503) };

  const now = deps.now();
  const key = "attempts/" + hex(await sha(deps.ip || "unknown")).slice(0, 32);
  const rec = await deps.store.get(key, { type: "json" });
  const active = rec && now - rec.first < LIMITS.lockMs ? rec : null;
  if (active && active.count >= LIMITS.attempts) return { res: fail("locked", 429) };

  const given = await sha(req.headers.get("x-upload-code") || "");
  let found = null;
  for (const u of users) if (safeEqual(u.digest, given)) found = u; // بلا خروج مبكر

  if (!found) {
    await deps.store.set(key, JSON.stringify({ count: (active ? active.count : 0) + 1, first: active ? active.first : now }));
    return { res: fail("bad_code", 401) };
  }
  if (rec) await deps.store.delete(key);
  // Legacy upload codes are upload-only, not site-wide administrative credentials.
  // They still allow uploads to enter the review queue; migrate to scoped accounts.
  return { name: found.name, role: "uploader" };
}

async function readManifest(deps) {
  if (deps.manifest) return deps.manifest.read();
  const m = await deps.store.get(MANIFEST, { type: "json" });
  return Array.isArray(m) ? m : [];
}

/* تعديل القائمة بكتابة مشروطة؛ إن كتب مساعدان معاً يعيد الثاني المحاولة بدل أن يضيع ملف */
async function updateManifest(deps, mutate) {
  if (deps.manifest) return deps.manifest.update(mutate);
  for (let i = 0; i < 6; i++) {
    const cur = await deps.store.getWithMetadata(MANIFEST, { type: "json" });
    const list = cur && Array.isArray(cur.data) ? cur.data : [];
    const next = mutate(list);
    const opts = cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true };
    const r = await deps.store.set(MANIFEST, JSON.stringify(next), opts);
    if (r && r.modified === false) { await sleep(60 * (i + 1)); continue; }
    return next;
  }
  throw new Error("manifest_busy");
}

// الإدخالات القديمة بلا kind وtype: ملف PDF ومحاضرة. showInLatest غير محدد = القرار للموقع حسب كورس المادة.
const publicEntry = (e) => {
  const out = { id: e.id, courseId: e.courseId, number: e.number, title: e.title, label: e.label, size: e.size, added: e.added };
  out.kind = e.kind === "link" ? "link" : "file";
  out.type = TYPES.includes(e.type) ? e.type : "lecture";
  if (out.kind === "link") out.url = e.url;
  if (typeof e.showInLatest === "boolean") out.showInLatest = e.showInLatest;
  return out;
};
// للمشرفين فقط: يضيف اسم الرافع ووقت الرفع
const adminEntry = (e) => ({ ...publicEntry(e), status: e.status || "approved", filename: e.filename || "", by: e.by || "", at: e.at || "" });

function cleanText(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function cleanUrl(v) {
  const s = String(v == null ? "" : v).trim();
  if (!s || s.length > 500 || /[\u0000-\u001f\u007f\s]/.test(s)) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch (e) { return ""; }
}
const flag = (v) => (v === true ? true : v === false ? false : undefined);
function cleanFilename(v) {
  let n = cleanText(v, 120).replace(/[\\/:*?"<>|]/g, "_");
  if (!/\.pdf$/i.test(n)) n = (n || "lecture") + ".pdf";
  return n;
}
const today = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Baghdad" });

async function readJson(req) {
  try {
    const text = await req.text();
    if (text.length > 10000) return null;
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : null;
  } catch (e) { return null; }
}

async function dropChunks(deps, prefix, n) {
  for (let i = 0; i < n; i++) await deps.store.delete(chunkKey(prefix, i));
}

/* ---------- المسارات العامة ---------- */
async function publicUploads(deps) {
  const list = (await readManifest(deps)).filter(visible);
  if (!deps.activeCourses) return list.map(publicEntry);
  const active = await deps.activeCourses(list.map(e => e.courseId));
  return list.filter(e => active.has(e.courseId)).map(publicEntry);
}

async function uploadsJs(deps) {
  try {
    const list = await publicUploads(deps);
    return new Response("window.UPLOADS = " + JSON.stringify(list) + ";\n", {
      headers: {
        "content-type": "application/javascript; charset=utf-8",
        "cache-control": "public, max-age=0, must-revalidate",
        "netlify-cdn-cache-control": "public, s-maxage=30, stale-while-revalidate=300"
      }
    });
  } catch (e) {
    // أي عطل: قائمة فارغة حتى لا تتعطل صفحات الموقع
    return new Response("window.UPLOADS = [];\n", {
      headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" }
    });
  }
}

async function serveFile(id, method, deps, req) {
  const entry = (await readManifest(deps)).find((e) => e.id === id);
  if (!entry || entry.kind === "link") return fail("not_found", 404);
  const publicFile = visible(entry) && (!deps.activeCourses || (await deps.activeCourses([entry.courseId])).has(entry.courseId));
  if (!publicFile) {
    const a = deps.account && (await deps.account(req));
    if (!a || !(await mayManage(a, entry.courseId))) return fail("not_found", 404);
  }
  const headers = {
    "content-type": "application/pdf",
    "content-disposition": `inline; filename="lecture.pdf"; filename*=UTF-8''${encodeURIComponent(entry.filename || "lecture.pdf")}`,
    "content-length": String(entry.size),
    "cache-control": publicFile ? "public, max-age=0, must-revalidate" : "private, no-store",
    "x-content-type-options": "nosniff",
    /* المحتوى لا يتغيّر لنفس المعرّف (الاستبدال = حذف ثم رفع بمعرّف جديد): بصمة ثابتة تسمح للجهاز بأن يسأل
       «هل تغيّر؟» فيأتيه 304 بلا تنزيل الملف ولا قراءة أجزائه من التخزين (2026-11-19) */
    etag: `"${id}-${entry.size}"`
  };
  if (method === "HEAD") return new Response(null, { status: 200, headers });
  const inm = (req && req.headers.get("if-none-match")) || "";
  if (inm && inm.split(",").some((t) => t.trim().replace(/^W\//, "") === headers.etag)) {
    const { "content-length": _len, ...rest } = headers;
    return new Response(null, { status: 304, headers: rest });
  }

  let i = 0;
  const stream = new ReadableStream({
    async pull(controller) {
      if (i >= entry.chunks) { controller.close(); return; }
      const buf = await deps.store.get(chunkKey(entryPrefix(entry), i++), { type: "arrayBuffer" });
      if (!buf) { controller.error(new Error("missing_chunk")); return; }
      controller.enqueue(new Uint8Array(buf));
    }
  });
  return new Response(stream, { status: 200, headers });
}

/* ---------- المسارات التي تحتاج رمزاً ---------- */
async function receiveChunk(req, url, deps, auth) {
  const id = url.searchParams.get("id") || "";
  const idx = Number(url.searchParams.get("index"));
  if (!ID_RE.test(id) || !Number.isInteger(idx) || idx < 0 || idx >= LIMITS.maxChunks) return fail("bad_request", 400);
  const courseId = url.searchParams.get("courseId") || "";
  if ((auth.stageScoped && !courseId) || (courseId && (!COURSE_RE.test(courseId) || !(await mayUpload(auth, courseId))))) {
    return fail("forbidden", 403);
  }
  if ((await readManifest(deps)).some((entry) => entry.id === id)) return fail("already_completed", 409);
  const prefix = chunkPrefix(id, auth, courseId);
  const buf = await req.arrayBuffer();
  if (buf.byteLength === 0) return fail("bad_request", 400);
  if (buf.byteLength > LIMITS.chunk) return fail("too_big", 413);
  if (idx === 0 && new TextDecoder("latin1").decode(new Uint8Array(buf, 0, Math.min(5, buf.byteLength))) !== "%PDF-") return fail("not_pdf", 400);
  await deps.store.set(chunkKey(prefix, idx), buf, { metadata: { size: buf.byteLength }, expirationTtl: LIMITS.chunkTtl });
  return json({ ok: true });
}

// تثبيت قطعة مكتملة (إعادة كتابتها بلا انتهاء). Cloudflare KV يقبل كتابة واحدة في الثانية للمفتاح نفسه،
// والقطعة الأخيرة كُتبت للتو، فنعيد المحاولة بعد انتظار يزيد على ثانية بدل إفشال الرفع.
const PIN_TRIES = 4;
const PIN_WAIT_MS = 1100;
async function pinChunk(deps, key, bytes) {
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await deps.store.set(key, bytes.buffer, { metadata: { size: bytes.length } });
    } catch (e) {
      if (attempt >= PIN_TRIES) throw e;
      await sleep(PIN_WAIT_MS * attempt);
    }
  }
}

async function finish(req, deps, who, auth) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const id = String(b.id || "");
  const n = Number(b.chunks);
  const courseId = String(b.courseId || "");
  const number = b.number === undefined || b.number === null || b.number === "" ? 0 : Number(b.number);
  const type = b.type === undefined ? "lecture" : String(b.type);
  const filename = cleanFilename(b.filename);
  const label = cleanText(b.label, 120) || filename.replace(/\.pdf$/i, "");
  if (!ID_RE.test(id) || !Number.isInteger(n) || n < 1 || n > LIMITS.maxChunks ||
      !COURSE_RE.test(courseId) || !TYPES.includes(type) || !Number.isInteger(number) || number < 0 || number > 999) {
    return fail("bad_request", 400);
  }
  if (!shapeOk(type, number, cleanText(b.title, 200))) return fail("bad_request", 400);
  if (!(await mayUpload(auth, courseId))) return fail("forbidden", 403);
  const title = number > 0 ? cleanText(b.title, 200) : "";
  const showInLatest = number > 0 ? flag(b.showInLatest) : undefined;

  const already = (await readManifest(deps)).find((e) => e.id === id);
  if (already) {
    if (already.courseId !== courseId || (auth.userId && already.uploadedBy !== auth.userId)) return fail("already_completed", 409);
    return json({ ok: true, entry: publicEntry(already), status: already.status || "approved" });
  }

  // Existing clients without a course on chunk requests may finish in their own account namespace.
  let prefix = chunkPrefix(id, auth, courseId);
  if (auth.userId && !auth.stageScoped && !(await deps.store.getMetadata(chunkKey(prefix, 0)))) {
    prefix = chunkPrefix(id, auth, "");
  }

  let size = 0;
  for (let i = 0; i < n; i++) {
    const m = await deps.store.getMetadata(chunkKey(prefix, i));
    if (!m) return fail("missing_chunk", 400);
    size += Number(m.metadata && m.metadata.size) || 0;
  }
  if (size > LIMITS.file) { await dropChunks(deps, prefix, n); return fail("too_big", 413); }
  if (size < 1) return fail("bad_request", 400);
  // فحص بنيوي للملف المجمّع قبل تسجيله: لا يُعتمد ملف مزيف أو مبتور (والترويسة وحدها لا تكفي)
  const parts = [];
  for (let i = 0; i < n; i++) {
    const c = await deps.store.get(chunkKey(prefix, i), { type: "arrayBuffer" });
    if (!c) { await dropChunks(deps, prefix, n); return fail("missing_chunk", 400); }
    parts.push(new Uint8Array(c));
  }
  const whole = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  let off = 0;
  for (const p of parts) { whole.set(p, off); off += p.length; }
  const verdict = checkPdf(whole);
  if (!verdict.ok) {
    await dropChunks(deps, prefix, n);
    return json(pdfRejection(verdict), 400);
  }

  // الرفع اكتمل وصحّ: أعد كتابة القطع بلا انتهاء كي لا يختفي الملف المنشور بعد انقضاء مهلة القطع غير المكتملة
  for (let i = 0; i < n; i++) await pinChunk(deps, chunkKey(prefix, i), parts[i]);

  const entry = { id, kind: "file", type, courseId, number, title, label, filename, size, chunks: n, added: today(deps.now()), at: new Date(deps.now()).toISOString(), by: who, status: await statusFor(auth, courseId) };
  if (showInLatest !== undefined) entry.showInLatest = showInLatest;
  if (auth.userId) {
    entry.uploadedBy = auth.userId;
    entry.chunkPrefix = prefix;
  }
  const saved = (await updateManifest(deps, (list) => list.some((existing) => existing.id === id) ? list : list.concat([entry])))
    .find((existing) => existing.id === id);
  if (saved.courseId !== courseId || (auth.userId && saved.uploadedBy !== auth.userId)) return fail("already_completed", 409);
  return json({ ok: true, entry: publicEntry(saved), status: saved.status || "approved" });
}

// الشكل المقبول: المحاضرة (lecture) تحتاج رقماً من 1، والرقم 0 (للمادة كلها) لـ quiz وexam فقط، وأي رقم فوق 0 يحتاج عنواناً
function shapeOk(type, number, title) {
  if (type === "lecture" && number < 1) return false;
  if (number > 0 && !title) return false;
  return true;
}

/* رابط بلا ملف: اختبار تفاعلي أو أسئلة سنوات سابقة أو رابط محاضرة */
async function addLink(req, deps, who, auth) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const courseId = String(b.courseId || "");
  const number = b.number === undefined || b.number === null || b.number === "" ? 0 : Number(b.number);
  const type = b.type === undefined ? "quiz" : String(b.type);
  const title = cleanText(b.title, 200);
  const label = cleanText(b.label, 120);
  const url = cleanUrl(b.url);
  if (!COURSE_RE.test(courseId) || !TYPES.includes(type) || !Number.isInteger(number) || number < 0 || number > 999 || !label) {
    return fail("bad_request", 400);
  }
  if (!url) return fail("bad_url", 400);
  if (!shapeOk(type, number, title)) return fail("bad_request", 400);
  if (!(await mayUpload(auth, courseId))) return fail("forbidden", 403);
  const id = crypto.randomUUID();
  const entry = { id, kind: "link", type, courseId, number, title: number > 0 ? title : "", label, url, size: 0, chunks: 0, added: today(deps.now()), at: new Date(deps.now()).toISOString(), by: who, status: await statusFor(auth, courseId) };
  const showInLatest = number > 0 ? flag(b.showInLatest) : undefined;
  if (showInLatest !== undefined) entry.showInLatest = showInLatest;
  await updateManifest(deps, (list) => list.concat([entry]));
  return json({ ok: true, entry: publicEntry(entry), status: entry.status });
}

/* تعديل بيانات عنصر مرفوع. عنوان المحاضرة يُطبَّق على كل المرفوعات التي لها المادة والرقم نفسه */
async function edit(req, deps) {
  const b = await readJson(req);
  const id = b && String(b.id || "");
  if (!id || !ID_RE.test(id)) return fail("bad_request", 400);
  const cur = (await readManifest(deps)).find((e) => e.id === id);
  if (!cur) return fail("not_found", 404);

  const next = { ...cur };
  if (b.number !== undefined) {
    const n = b.number === null || b.number === "" ? 0 : Number(b.number);
    if (!Number.isInteger(n) || n < 0 || n > 999) return fail("bad_request", 400);
    next.number = n;
  }
  if (b.type !== undefined) {
    if (!TYPES.includes(String(b.type))) return fail("bad_request", 400);
    next.type = String(b.type);
  }
  if (b.label !== undefined) {
    next.label = cleanText(b.label, 120);
    if (!next.label) return fail("bad_request", 400);
  }
  if (b.title !== undefined) next.title = cleanText(b.title, 200);
  if (b.url !== undefined) {
    if (cur.kind !== "link") return fail("bad_request", 400);
    next.url = cleanUrl(b.url);
    if (!next.url) return fail("bad_url", 400);
  }
  if (b.showInLatest !== undefined) {
    const f = flag(b.showInLatest);
    if (f === undefined) delete next.showInLatest; else next.showInLatest = f;
  }
  next.type = TYPES.includes(next.type) ? next.type : "lecture";
  if (next.number === 0) { next.title = ""; delete next.showInLatest; }
  if (!shapeOk(next.type, next.number, next.title)) return fail("bad_request", 400);

  await updateManifest(deps, (list) => list.map((e) => {
    if (e.id === id) return next;
    if (b.title !== undefined && next.number > 0 && e.courseId === next.courseId && e.number === next.number) return { ...e, title: next.title };
    return e;
  }));
  return json({ ok: true, entry: adminEntry(next) });
}

async function remove(req, deps) {
  const b = await readJson(req);
  const id = b && String(b.id || "");
  if (!id || !ID_RE.test(id)) return fail("bad_request", 400);
  const entry = (await readManifest(deps)).find((e) => e.id === id);
  if (!entry) return fail("not_found", 404);
  await updateManifest(deps, (list) => list.filter((e) => e.id !== id));
  if (entry.kind !== "link") await dropChunks(deps, entryPrefix(entry), entry.chunks);
  return json({ ok: true });
}

async function abort(req, deps, auth) {
  const b = await readJson(req);
  const id = b && String(b.id || "");
  if (!id || !ID_RE.test(id)) return fail("bad_request", 400);
  const courseId = String(b.courseId || "");
  if ((auth.stageScoped && !courseId) || (courseId && (!COURSE_RE.test(courseId) || !(await mayUpload(auth, courseId))))) {
    return fail("forbidden", 403);
  }
  const inList = (await readManifest(deps)).some((e) => e.id === id);
  if (!inList) await dropChunks(deps, chunkPrefix(id, auth, courseId), LIMITS.maxChunks);
  return json({ ok: true });
}

const REPORTS = "reports.json";
async function readReports(deps) {
  const m = await deps.store.get(REPORTS, { type: "json" });
  return Array.isArray(m) ? m : [];
}
const REPORT_LIMIT = { perHour: 10, open: 500, keep: 500 };
async function addReport(req, deps) {
  const b = await readJson(req);
  const id = b && String(b.id || "");
  const reason = cleanText(b && b.reason, 300);
  if (!id || !ID_RE.test(id) || !reason) return fail("bad_request", 400);
  // البلاغ عام (بلا حساب)، لذلك: حدّ لكل جهاز في الساعة، وعن ملف موجود فقط.
  const now = deps.now();
  const key = "report-rate/" + hex(await sha(deps.ip || "unknown")).slice(0, 32);
  const rate = await deps.store.get(key, { type: "json" });
  const win = rate && now - rate.first < 3600 * 1000 ? rate : null;
  if (win && win.count >= REPORT_LIMIT.perHour) return fail("slow_down", 429);
  if (!(await readManifest(deps)).some((e) => e.id === id)) return fail("not_found", 404);
  let list = await readReports(deps);
  if (list.filter((r) => r.open).length >= REPORT_LIMIT.open) return fail("busy", 503);
  list.push({ rid: crypto.randomUUID(), id, reason, at: new Date(now).toISOString(), open: true });
  // البلاغات المغلقة القديمة تُحذف أولاً كي لا يمتلئ السجل فيتوقف الإبلاغ نهائياً.
  if (list.length > REPORT_LIMIT.keep) {
    let extra = list.length - REPORT_LIMIT.keep;
    list = list.filter((r) => r.open || extra-- <= 0);
  }
  await deps.store.set(REPORTS, JSON.stringify(list));
  await deps.store.set(key, JSON.stringify({ count: (win ? win.count : 0) + 1, first: win ? win.first : now }), { expirationTtl: 3600 });
  return json({ ok: true });
}
async function reportDone(req, deps) {
  const b = await readJson(req);
  const rid = b && String(b.rid || "");
  if (!rid) return fail("bad_request", 400);
  const list = (await readReports(deps)).map((r) => (r.rid === rid ? { ...r, open: false } : r));
  await deps.store.set(REPORTS, JSON.stringify(list));
  return json({ ok: true });
}
async function targetEntry(req, deps) {
  const b = await readJson(req.clone());
  const id = b && String(b.id || "");
  if (!id || !ID_RE.test(id)) return null;
  return (await readManifest(deps)).find((e) => e.id === id) || null;
}
async function review(req, deps) {
  const b = await readJson(req);
  const id = b && String(b.id || "");
  if (!id || !ID_RE.test(id) || !["approve", "reject"].includes(b.action)) return fail("bad_request", 400);
  let found = false;
  await updateManifest(deps, (list) => {
    found = false;
    return list.map((e) => (e.id !== id ? e : (found = true, { ...e, status: b.action === "approve" ? "approved" : "rejected" })));
  });
  return found ? json({ ok: true }) : fail("not_found", 404);
}

export async function handle(req, deps) {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/?/, "");
    const method = req.method;

    if (method === "GET" && path === "uploads.js") return await uploadsJs(deps);
    if (method === "GET" && path === "uploads") return json({ ok: true, items: await publicUploads(deps) });
    const fm = path.match(/^file\/([0-9a-f-]{36})$/);
    if (fm && (method === "GET" || method === "HEAD")) return await serveFile(fm[1], method, deps, req);

    if (method === "POST" && path === "report") return await addReport(req, deps);

    if (method === "POST" && ["check", "admin", "chunk", "finish", "link", "edit", "abort", "delete", "review", "reports", "reportdone"].includes(path)) {
      const auth = await authenticate(req, deps);
      if (auth.res) return auth.res;
      if (path === "check") return json({ ok: true, name: auth.name });
      if (["admin", "edit", "delete", "review", "reports", "reportdone"].includes(path) && !canReview(auth.role)) return fail("forbidden", 403);
      if (["review", "edit", "delete"].includes(path)) { // لكل عنصر: يجب أن يدير المستخدم مادته
        const t = await targetEntry(req, deps);
        if (!t) return fail("not_found", 404);
        if (!(await mayManage(auth, t.courseId))) return fail("forbidden", 403);
      }
      if (path === "review") return await review(req, deps);
      let stageCourses;
      if (path === "admin" || path === "reports") {
        const body = await readJson(req.clone());
        if (body?.stage_id !== undefined) {
          if (!Number.isSafeInteger(body.stage_id) || body.stage_id < 1) return fail("bad_request", 400);
          stageCourses = await auth.stageCourses?.(body.stage_id);
          if (!stageCourses) return fail("forbidden", 403);
        }
      }
      const canList = (courseId) => stageCourses ? stageCourses.has(courseId) : mayManage(auth, courseId);
      if (path === "reports") {
        const list = await readManifest(deps), course = new Map(list.map((e) => [e.id, e.courseId])), items = [];
        for (const r of await readReports(deps)) if (course.has(r.id) && (await canList(course.get(r.id)))) items.push(r);
        return json({ ok: true, items });
      }
      if (path === "reportdone") {
        const rb = await readJson(req.clone());
        const rid = String((rb && rb.rid) || "");
        const rep = (await readReports(deps)).find((r) => r.rid === rid);
        const ent = rep && (await readManifest(deps)).find((e) => e.id === rep.id);
        if (!ent) return fail("not_found", 404);
        if (!(await mayManage(auth, ent.courseId))) return fail("forbidden", 403);
        return await reportDone(req, deps);
      }
      if (path === "admin") {
        const out = [];
        for (const e of await readManifest(deps)) if (await canList(e.courseId)) out.push(adminEntry(e));
        return json({ ok: true, items: out });
      }
      if (path === "chunk") return await receiveChunk(req, url, deps, auth);
      if (path === "finish") return await finish(req, deps, auth.name, auth);
      if (path === "link") return await addLink(req, deps, auth.name, auth);
      if (path === "edit") return await edit(req, deps);
      if (path === "abort") return await abort(req, deps, auth);
      return await remove(req, deps);
    }
    return fail("not_found", 404);
  } catch (e) {
    if (e && e.message === "manifest_busy") return fail("busy", 503);
    console.error("upload api error", e);
    return fail("server", 500);
  }
}

/* ---------- للوحدات الأخرى (بوت تلغرام، أدوات المواد): المستدعي يفحص الصلاحية ويحدد الحالة ---------- */

/* يحفظ PDF كاملاً عبر الفحص والقطع والقائمة نفسها. يعيد { entry } أو { error } */
export async function importPdf(deps, { bytes, courseId, number, type, title, label, filename, by, userId, status }) {
  title = number > 0 ? cleanText(title, 200) : "";
  if (!COURSE_RE.test(courseId) || !TYPES.includes(type) || !Number.isInteger(number) || number < 0 || number > 999 || !shapeOk(type, number, title)) return { error: "bad_request" };
  if (!bytes.length) return { error: "bad_request" };
  if (bytes.length > LIMITS.file) return { error: "too_big" };
  if (!checkPdf(bytes).ok) return { error: "not_pdf" };
  const id = crypto.randomUUID(), prefix = chunkPrefix(id, { userId }, courseId), chunks = Math.ceil(bytes.length / LIMITS.chunk);
  try {
    for (let i = 0; i < chunks; i++) {
      const part = bytes.slice(i * LIMITS.chunk, (i + 1) * LIMITS.chunk);
      await deps.store.set(chunkKey(prefix, i), part.buffer, { metadata: { size: part.length } });
    }
    const entry = { id, kind: "file", type, courseId, number, title, label: cleanText(label, 120), filename: cleanFilename(filename), size: bytes.length, chunks,
      added: today(deps.now()), at: new Date(deps.now()).toISOString(), by: cleanText(by, 80), status: status === "approved" ? "approved" : "pending", uploadedBy: userId, chunkPrefix: prefix };
    await updateManifest(deps, (list) => list.concat([entry]));
    return { entry };
  } catch (e) {
    await dropChunks(deps, prefix, chunks).catch(() => {});
    throw e;
  }
}

/* يعدّل عنصراً في القائمة ويعيده، أو null إن لم يوجد */
export async function patchEntry(deps, id, patch) {
  let out = null;
  await updateManifest(deps, (list) => list.map((e) => (e.id === id ? (out = { ...e, ...patch }) : e)));
  return out;
}

/* يحذف العناصر التي يختارها pick وقطع ملفاتها. max يحد الكتابات في الطلب الواحد؛ يعيد { removed, left } */
export async function dropEntries(deps, pick, max = 10) {
  const all = (await readManifest(deps)).filter(pick), batch = all.slice(0, max), ids = new Set(batch.map((e) => e.id));
  if (batch.length) await updateManifest(deps, (list) => list.filter((e) => !ids.has(e.id)));
  for (const e of batch) if (e.kind !== "link") await dropChunks(deps, entryPrefix(e), e.chunks);
  return { removed: batch.length, left: all.length - batch.length };
}
