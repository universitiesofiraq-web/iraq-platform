// functions/_lib/mine.js — «ملفاتي الخاصة» ودفاتر الطالب (بطلب محمد 2026-12-22).
// منفصلة عن محاضرات الجامعة: لا تدخل قائمة المرفوعات العامة (manifest) ولا ذاكرة المساعد ولا الإشعارات ولا لوحة الإدارة.
// الرؤوس: كل كتابة ترسل X-Reader-Owner (صاحب الصفحة المفتوحة) كما في pdfnotes.js، فلا تكتب صفحة قديمة في حساب دخل بعدها.
// كل استعلام مقيّد بـ user_id صاحب الجلسة؛ ملف غيرك = 404 حتى للمشرف.
//
//   GET    /api/mine                 {files, notebooks, usage}
//   POST   /api/mine/start           {name, size, course?} ← {id, chunk, chunks}
//   PUT    /api/mine/chunk?id=&i=    قطعة من الملف (بايتات)
//   POST   /api/mine/finish          {id}
//   POST   /api/mine/rename          {id, name?, course?}   course = معرّف المادة، أو فارغ
//   POST   /api/mine/delete          {id, doc?}   doc = معرّف كتابته في pdf_notes فتُحذف معه
//   POST   /api/mine/notebooks       {items:[{id, title, created, course?}]} يضيف الناقص إلى الحساب
//   POST   /api/mine/notebook        {id, title?, course?}
//   POST   /api/mine/notebook-delete {id, doc?}
//   GET    /api/mine/file/<id>       الملف نفسه لصاحبه فقط
import { validDoc } from "./pdfnotes.js";
import { sameOriginOrAbsent } from "./origin.js";

const MB = 1024 * 1024;
export const LIMITS = { file: 20 * MB, user: 60 * MB, files: 40, all: 600 * MB, chunk: 2 * MB, dayUser: 40, dayAll: 600, notebooks: 200 };
const STALE = 24 * 3600 * 1000;
const ID = /^[0-9a-f]{32}$/, NB = /^[a-z0-9]{3,20}$/, COURSE = /^s\d{1,12}$/;
const key = (uid, id, i) => "mine/" + uid + "/" + id + "/" + i;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status) => json({ ok: false, error }, status);
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const body = async (req) => { try { const b = await req.json(); return b && typeof b === "object" ? b : null; } catch { return null; } };
const all = async (env, sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results || [];
const one = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).first();
const run = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).run();
const pub = (f) => ({ id: f.id, name: f.name, size: f.size, created: f.created, course: f.course || "" });
const courseOf = (v) => (COURSE.test(String(v)) ? String(v) : "");

async function drop(env, f) {
  if (env.LECTURES) for (let i = 0; i < f.chunks; i++) await env.LECTURES.delete(key(f.user_id, f.id, i));
  await run(env, "DELETE FROM my_files WHERE id = ? AND user_id = ?", f.id, f.user_id);
}
/* حذف الحساب (من صاحبه أو من المشرف): الملفات نفسها ثم بياناتها */
export async function wipeMine(env, userId) {
  try {
    const files = await all(env, "SELECT id, chunks FROM my_files WHERE user_id = ?", userId);
    if (env.LECTURES) await Promise.all(files.flatMap((f) => Array.from({ length: f.chunks }, (_, i) => env.LECTURES.delete(key(userId, f.id, i)))));
    await run(env, "DELETE FROM my_files WHERE user_id = ?", userId);
  } catch { /* الجدول غير موجود بعد، أو تعذر الحذف من KV: تبقى صفوفه ولا يصل إليها أحد (الحساب موقوف) */ }
  for (const t of ["my_notebooks", "my_file_writes"]) { try { await run(env, "DELETE FROM " + t + " WHERE user_id = ?", userId); } catch { /* نفسه */ } }
}

async function list(env, me) {
  const files = await all(env, "SELECT id, name, size, created, course FROM my_files WHERE user_id = ? AND ready = 1 ORDER BY created DESC", me.id);
  const rows = await all(env, "SELECT id, title, created, course, gone FROM my_notebooks WHERE user_id = ? ORDER BY created", me.id);
  const notebooks = rows.filter((n) => !n.gone).map((n) => ({ id: n.id, title: n.title, created: n.created, course: n.course }));
  return json({ ok: true, files: files.map(pub), notebooks, gone: rows.filter((n) => n.gone).map((n) => n.id), usage: { bytes: files.reduce((n, f) => n + f.size, 0), limit: LIMITS.user, file: LIMITS.file } });
}

async function start(req, env, me, now) {
  const b = await body(req), name = clean(b && b.name, 120).replace(/\.pdf$/i, "").trim(), size = b && Number(b.size);
  if (!b || !name || !Number.isInteger(size) || size < 5) return fail("bad_request", 400);
  if (size > LIMITS.file) return fail("too_big", 413);
  for (const f of await all(env, "SELECT id, user_id, chunks FROM my_files WHERE user_id = ? AND ready = 0 AND created < ? LIMIT 2", me.id, now - STALE)) await drop(env, f);
  const u = await one(env, "SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM my_files WHERE user_id = ?", me.id);
  if (u.n >= LIMITS.files || u.s + size > LIMITS.user) return fail("quota", 413);
  const t = await one(env, "SELECT COALESCE(SUM(size), 0) AS s FROM my_files");
  if (t.s + size > LIMITS.all) return fail("full", 507);
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join(""), chunks = Math.ceil(size / LIMITS.chunk);
  await run(env, "INSERT INTO my_files (id, user_id, name, size, chunks, got, ready, created, course) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)", id, me.id, name, size, chunks, now, courseOf(b.course));
  return json({ ok: true, id, chunk: LIMITS.chunk, chunks });
}

async function chunk(req, env, me, url, now) {
  const id = url.searchParams.get("id") || "", i = Number(url.searchParams.get("i"));
  if (!ID.test(id) || !Number.isInteger(i) || i < 0) return fail("bad_request", 400);
  const f = await one(env, "SELECT * FROM my_files WHERE id = ? AND user_id = ? AND ready = 0", id, me.id);
  if (!f) return fail("not_found", 404);
  const want = i < f.chunks - 1 ? LIMITS.chunk : f.size - LIMITS.chunk * (f.chunks - 1);
  if (i >= f.chunks || Number(req.headers.get("content-length") || 0) > LIMITS.chunk) return fail("bad_request", 400);
  const buf = await req.arrayBuffer();
  if (buf.byteLength !== want) return fail("bad_request", 400);
  if (i === 0 && new TextDecoder("latin1").decode(new Uint8Array(buf, 0, 5)) !== "%PDF-") { await drop(env, f); return fail("not_pdf", 400); }
  // خطة KV المجانية نحو 1000 كتابة يومياً مشتركة مع رفع المحاضرات: حدّ لكل طالب وحدّ للجميع
  const day = new Date(now).toISOString().slice(0, 10);
  const w = await one(env, "SELECT COALESCE(SUM(n), 0) AS a, COALESCE(SUM(CASE WHEN user_id = ? THEN n ELSE 0 END), 0) AS m FROM my_file_writes WHERE day = ?", me.id, day);
  if (w.m >= LIMITS.dayUser || w.a >= LIMITS.dayAll) return fail("daily", 429);
  await run(env, "INSERT INTO my_file_writes (user_id, day, n) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET n = n + 1", me.id, day);
  await env.LECTURES.put(key(me.id, id, i), buf);
  await run(env, "UPDATE my_files SET got = got | ? WHERE id = ? AND user_id = ?", 1 << i, id, me.id);
  return json({ ok: true });
}

async function finish(req, env, me) {
  const b = await body(req), id = b && String(b.id || "");
  if (!id || !ID.test(id)) return fail("bad_request", 400);
  const f = await one(env, "SELECT * FROM my_files WHERE id = ? AND user_id = ?", id, me.id);
  if (!f) return fail("not_found", 404);
  if (f.got !== (1 << f.chunks) - 1) return fail("missing_chunk", 409);
  if (!f.ready) await run(env, "UPDATE my_files SET ready = 1 WHERE id = ? AND user_id = ?", id, me.id);
  return json({ ok: true, file: pub(f) });
}

async function file(req, env, me, id) {
  const f = ID.test(id) ? await one(env, "SELECT * FROM my_files WHERE id = ? AND user_id = ? AND ready = 1", id, me.id) : null;
  if (!f) return fail("not_found", 404);
  const headers = { "content-type": "application/pdf", "content-length": String(f.size), "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline; filename*=UTF-8''" + encodeURIComponent(f.name.replace(/[\ud800-\udfff]/g, "") + ".pdf") };
  if (req.method === "HEAD") return new Response(null, { status: 200, headers });
  let i = 0;
  const first = await env.LECTURES.get(key(me.id, id, 0), "arrayBuffer");
  if (!first) return fail("not_ready", 503);
  return new Response(new ReadableStream({
    async pull(c) {
      if (i >= f.chunks) return c.close();
      const buf = i === 0 ? first : await env.LECTURES.get(key(me.id, id, i), "arrayBuffer");
      if (!buf) return c.error(new Error("missing_chunk"));
      i++; c.enqueue(new Uint8Array(buf));
    }
  }), { status: 200, headers });
}

async function notebooks(req, env, me, now) {
  const b = await body(req);
  if (!b || !Array.isArray(b.items) || b.items.length > LIMITS.notebooks) return fail("bad_request", 400);
  // استعلامان فقط مهما كثرت الدفاتر (حد استعلامات الخطة المجانية)
  const have = await all(env, "SELECT id, gone FROM my_notebooks WHERE user_id = ?", me.id), known = new Set(have.map((x) => x.id)), add = [];
  const room = LIMITS.notebooks - have.filter((x) => !x.gone).length;
  if (have.length >= LIMITS.notebooks * 5) return fail("quota", 413);
  for (const x of b.items) {
    const id = x && String(x.id); if (!x || !NB.test(id) || known.has(id) || add.length >= room) continue;
    const c = Number(x.created); known.add(id);
    add.push({ id, title: clean(x.title, 60) || "دفتر", created: c > 0 && c <= now ? Math.floor(c) : now, course: courseOf(x.course) });
  }
  if (add.length) await run(env, "INSERT INTO my_notebooks (user_id, id, title, created, course) SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.title'), json_extract(value, '$.created'), json_extract(value, '$.course') FROM json_each(?) WHERE true ON CONFLICT(user_id, id) DO NOTHING", me.id, JSON.stringify(add));
  return json({ ok: true });
}

/* تعديل دفتر أو حذفه (صاحبه فقط). الحذف يمسح ما كُتب فيه */
async function notebook(req, env, me, del) {
  const b = await body(req), id = b && String(b.id || "");
  const n = id && NB.test(id) ? await one(env, "SELECT * FROM my_notebooks WHERE user_id = ? AND id = ? AND gone = 0", me.id, id) : null;
  if (!n) return fail("not_found", 404);
  if (del) {
    await run(env, "UPDATE my_notebooks SET gone = 1, title = '', course = '' WHERE user_id = ? AND id = ?", me.id, id);
    if (validDoc(b.doc)) await run(env, "DELETE FROM pdf_notes WHERE user_id = ? AND doc = ?", me.id, b.doc);
    return json({ ok: true });
  }
  const title = b.title === undefined ? n.title : clean(b.title, 60), course = b.course === undefined ? n.course : courseOf(b.course);
  if (!title) return fail("bad_request", 400);
  await run(env, "UPDATE my_notebooks SET title = ?, course = ? WHERE user_id = ? AND id = ?", title, course, me.id, id);
  return json({ ok: true, notebook: { id, title, created: n.created, course } });
}

export async function handleMine(req, env, { currentUser, now = Date.now } = {}) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "");
  if (p !== "/api/mine" && !p.startsWith("/api/mine/")) return null;
  if (!env.DB) return fail("not_configured", 503);
  const get = req.method === "GET" || req.method === "HEAD";
  if (!get && !sameOriginOrAbsent(req)) return fail("forbidden", 403);
  const t = now(), me = await currentUser(req, env, t);
  if (!me) return fail("unauthorized", 401);
  const owner = req.headers.get("x-reader-owner");
  if (get ? owner !== null && owner !== String(me.id) : owner !== String(me.id)) return fail("reader_session_changed", 403);
  const op = p.slice("/api/mine".length + 1), post = req.method === "POST";
  try {
    if (get && !op) return await list(env, me);
    if (post && op === "notebooks") return await notebooks(req, env, me, t);
    if (post && (op === "notebook" || op === "notebook-delete")) return await notebook(req, env, me, op === "notebook-delete");
    if (!env.LECTURES) return fail("not_configured", 503);
    if (get && op.startsWith("file/")) return await file(req, env, me, op.slice(5));
    if (post && op === "start") return await start(req, env, me, t);
    if (req.method === "PUT" && op === "chunk") return await chunk(req, env, me, url, t);
    if (post && op === "finish") return await finish(req, env, me);
    if (post && (op === "rename" || op === "delete")) {
      const b = await body(req), id = b && String(b.id || "");
      const f = id && ID.test(id) ? await one(env, "SELECT * FROM my_files WHERE id = ? AND user_id = ?", id, me.id) : null;
      if (!f) return fail("not_found", 404);
      if (op === "delete") {
        await drop(env, f);
        if (validDoc(b.doc)) await run(env, "DELETE FROM pdf_notes WHERE user_id = ? AND doc = ?", me.id, b.doc);
        return json({ ok: true });
      }
      const name = b.name === undefined ? f.name : clean(b.name, 120), course = b.course === undefined ? f.course : courseOf(b.course);
      if (!name) return fail("bad_request", 400);
      await run(env, "UPDATE my_files SET name = ?, course = ? WHERE id = ? AND user_id = ?", name, course, id, me.id);
      return json({ ok: true, file: pub({ ...f, name, course }) });
    }
    return fail("not_found", 404);
  } catch (e) {
    if (/no such table|no such column/i.test(String(e && e.message))) return fail("not_migrated", 503);
    throw e;
  }
}
