// functions/_lib/grades.js — درجاتي الجامعية (منقولة من ميدكسا ومعاد تصميمها لجامعات كثيرة).
// الكشف يخص مرحلة وكورساً، ويديره المشرف العام أو ممثل قسم/كلية/جامعة يغطي المرحلة (ممثل المرحلة والرافع لا).
// الرقم الجامعي لا يُخزَّن: يتحول فوراً إلى بصمة HMAC-SHA256 بمفتاح GRADES_SECRET مع معرّف الكلية.
// الطالب: يلزم أن يؤكد الممثل عضويته في مرحلته، ثم يكتب رقمه مرة واحدة. إن لم يشبه اسم حسابه الاسم في الكشف
// يبقى الربط معلّقاً حتى توافق الإدارة. لا يرى إلا درجاته، ومن كشوف قسمه الحالي المنشورة فقط.
// خامل ما لم يكن GRADES_ENABLED=1 وGRADES_SECRET (32 حرفاً فأكثر).
//
//   GET  /api/grades/me
//   POST /api/grades/claim            {identifier}
//   GET  /api/grades/admin/stages     ?q=
//   GET  /api/grades/admin/summary    ?stage_id=
//   GET  /api/grades/admin/roster     ?stage_id=   المؤكدون فقط؛ رمز لمن رُبط حسابه يغني عن الرقم
//   POST /api/grades/admin/upload     {stage_id, term, title, rows:[{name, identifier | code, course, grade}]}  مسودة
//   POST /api/grades/admin/publish    {id, published}
//   POST /api/grades/admin/settings   {id, show_top}
//   POST /api/grades/admin/delete     {id}
//   POST /api/grades/admin/link       {person_id, action: approve|unlink}
//   POST /api/grades/admin/dismiss    {id}         إغلاق تنبيه تعارض
import { currentUser } from "./auth.js";
import { policy, audit } from "./scope.js";
import { studentContext } from "./student.js";
import { managedStages, stageRow, posInt } from "./stage_access.js";
import { notify } from "./push.js";
import { sameOriginOrFetchSite } from "./origin.js";
import { serviceErrorResponse } from "./service-errors.js";

const MAX_ROWS = 3000, MAX_BODY = 1200000;
const FAIL_PER_HOUR = 5, FAIL_PER_DAY = 10, HOUR = 3600000;
const TOP_N = 10, TOP_MIN = 20; // لا قائمة أوائل إن قلّ من اكتملت درجاتهم عن 20

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", vary: "Cookie" } });
const fail = (error, status, extra = {}) => json({ ok: false, error, ...extra }, status);
const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const latinDigits = (s) => String(s == null ? "" : s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const rowsOf = async (stmt) => (await stmt.all()).results || [];

async function readJson(req) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) return null;
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return null;
  try {
    const t = await req.text();
    if (t.length > MAX_BODY) return null;
    const v = JSON.parse(t);
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}

/* الرقم الجامعي أو الامتحاني بصيغة واحدة: أرقام لاتينية، أحرف كبيرة، بلا فواصل */
export function normIdentifier(s) {
  const out = latinDigits(String(s == null ? "" : s).slice(0, 80).normalize("NFKC")).toUpperCase().replace(/[أإآٱ]/g, "ا").replace(/[\s\-_./\\]/g, "");
  return /^[A-Z0-9\u0621-\u064a]{4,30}$/.test(out) && /\d/.test(out) ? out : null;
}
const enc = new TextEncoder();
const hmacKey = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
export async function fingerprint(key, collegeId, id) {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("dafatna-grades:v1:" + collegeId + ":" + id)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const studentCode = (userId) => "D" + userId;
const codeToUser = (c) => { const m = /^D(\d{1,9})$/i.exec(latinDigits(c).trim()); return m ? Number(m[1]) : null; };

export function gradeNumber(g) {
  const s = latinDigits(g).trim().replace(/[,٫]/g, ".");
  return /^\d{1,4}(\.\d+)?$/.test(s) ? Number(s) : null;
}

/* هل يتشابه الاسمان؟ كلمتان مشتركتان على الأقل بعد التطبيع. الاسم الناقص أو بلغة أخرى = لا، فيُعلَّق الربط */
export function namesAgree(a, b) {
  const words = (s) => new Set(String(s || "").toLowerCase().replace(/[\u064b-\u0652ـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/(^|\s)عبد\s+/g, "$1عبد").replace(/[^a-z\u0621-\u064a]+/g, " ").trim().split(" ").map((w) => w.replace(/^ال/, "")).filter((w) => w.length > 1));
  const A = words(a), B = words(b);
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n >= 2;
}

/* المعدل وقائمة الأوائل لكورس واحد. entries: [{pid, name, course, grade}] */
export function termStats(entries, mePid, withTop) {
  const courses = [...new Set(entries.map((e) => e.course))], people = new Map();
  for (const e of entries) {
    if (!people.has(e.pid)) people.set(e.pid, { name: e.name || "", m: new Map() });
    const n = gradeNumber(e.grade);
    people.get(e.pid).m.set(e.course, n == null ? null : Math.round(n * 100));
  }
  const sums = [];
  for (const [pid, p] of people) {
    let sum = 0, all = true;
    for (const c of courses) { const v = p.m.get(c); if (v == null) { all = false; break; } sum += v; }
    if (all) sums.push({ pid, name: p.name, sum });
  }
  const avg = (sum) => Math.round(sum / courses.length) / 100;
  const mine = sums.find((s) => s.pid === mePid);
  const out = { complete: !!mine, average: mine ? avg(mine.sum) : null };
  if (withTop && sums.length >= TOP_MIN) {
    sums.sort((a, b) => b.sum - a.sum);
    out.top = [];
    let rank = 0;
    for (let i = 0; i < sums.length; i++) {
      if (!i || sums[i].sum !== sums[i - 1].sum) rank = i + 1;
      if (rank > TOP_N) break;
      out.top.push({ rank, name: sums[i].name, average: avg(sums[i].sum), me: sums[i].pid === mePid });
    }
  }
  return out;
}

/* ---------- الطالب ---------- */
async function myGrades(env, me) {
  const ctx = await studentContext(env, me);
  if (!ctx) return { ok: true, state: "no_stage" };
  const place = { department: ctx.department, college: ctx.college, university: ctx.university, stage: ctx.stage };
  if (!ctx.verified) return { ok: true, state: "unverified", place };
  const person = await env.DB.prepare("SELECT id, status FROM grade_people WHERE user_id=? AND college_id=?").bind(me.id, ctx.college_id).first();
  if (!person) return { ok: true, state: "unlinked", place };
  if (person.status !== "linked") return { ok: true, state: "pending", place };
  const rows = await rowsOf(env.DB.prepare(
    "SELECT s.id AS sid, s.stage_id, st.number AS stage, s.term, s.title, s.published_at, s.show_top, e.name, e.course, e.grade " +
    "FROM grade_entries e JOIN grade_sheets s ON s.id=e.sheet_id JOIN stages st ON st.id=s.stage_id " +
    "WHERE e.person_id=? AND s.published_at IS NOT NULL AND st.department_id=? ORDER BY st.number, s.term, s.created_at, s.id, e.ord LIMIT 600"
  ).bind(person.id, ctx.department_id));
  // الكشوف التي لها المرحلة والكورس والعنوان نفسه نتيجة واحدة (رُفعت على دفعات)
  const groups = new Map();
  for (const r of rows) {
    const key = r.stage_id + "|" + r.term + "|" + r.title;
    if (!groups.has(key)) groups.set(key, { title: r.title, stage: r.stage, term: r.term, at: r.published_at, sheets: new Set(), top: true, rows: [] });
    const g = groups.get(key);
    g.sheets.add(r.sid); g.at = Math.max(g.at, r.published_at); if (!r.show_top) g.top = false;
    g.rows.push({ course: r.course, grade: r.grade });
  }
  const terms = [];
  let budget = 12; // أقصى عدد نتائج يُحسب لها معدل في الطلب الواحد
  for (const g of [...groups.values()].reverse()) {
    const ids = JSON.stringify([...g.sheets]);
    let stats = { complete: false, average: null };
    if (budget-- > 0) {
      if (g.top) {
        stats = termStats(await rowsOf(env.DB.prepare("SELECT person_id AS pid, name, course, grade FROM grade_entries WHERE sheet_id IN (SELECT value FROM json_each(?))").bind(ids)), person.id, true);
      } else { // لا تُقرأ درجات أحد غيره: أسماء المواد فقط لمعرفة اكتمال درجاته
        const all = await rowsOf(env.DB.prepare("SELECT DISTINCT course FROM grade_entries WHERE sheet_id IN (SELECT value FROM json_each(?))").bind(ids));
        const have = new Set(g.rows.map((r) => r.course));
        stats = termStats(g.rows.map((r) => ({ pid: 1, ...r })).concat(all.filter((c) => !have.has(c.course)).map((c) => ({ pid: 1, course: c.course, grade: "" }))), 1, false);
      }
    }
    terms.unshift({ title: g.title, stage: g.stage, term: g.term, at: g.at, rows: g.rows, ...stats });
  }
  return { ok: true, state: "linked", place, name: rows.length ? rows[rows.length - 1].name : "", terms };
}

async function claim(req, env, me, now) {
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  const ctx = await studentContext(env, me);
  if (!ctx) return fail("no_stage", 403);
  if (!ctx.verified) return fail("unverified", 403);
  if (await env.DB.prepare("SELECT 1 AS x FROM grade_people WHERE user_id=? AND college_id=?").bind(me.id, ctx.college_id).first()) return fail("already_linked", 409);
  // تُسجَّل المحاولة قبل الفحص وبشرط العدد داخل الكتابة نفسها، فلا تتجاوز الطلبات المتوازية الحد
  const t = await env.DB.prepare(
    "INSERT INTO grade_attempts (user_id, at, result, stage_id) SELECT ?1, ?2, 'try', ?3 WHERE " +
    "(SELECT COUNT(*) FROM grade_attempts WHERE user_id=?1 AND result<>'ok' AND at>?4)<" + FAIL_PER_HOUR +
    " AND (SELECT COUNT(*) FROM grade_attempts WHERE user_id=?1 AND result<>'ok' AND at>?5)<" + FAIL_PER_DAY
  ).bind(me.id, now, ctx.stage_id, now - HOUR, now - 24 * HOUR).run();
  if (!t.meta.changes) return fail("too_many_attempts", 429);
  const attempt = Number(t.meta.last_row_id);
  const id = normIdentifier(b.identifier);
  if (!id) return fail("bad_identifier", 400);
  const hash = await fingerprint(await hmacKey(env.GRADES_SECRET), ctx.college_id, id);
  // يجب أن يظهر الرقم في كشف منشور لقسم الطالب نفسه
  const person = await env.DB.prepare(
    "SELECT p.id, p.user_id, e.name FROM grade_people p JOIN grade_entries e ON e.person_id=p.id JOIN grade_sheets s ON s.id=e.sheet_id JOIN stages st ON st.id=s.stage_id " +
    "WHERE p.college_id=? AND p.id_hash=? AND s.published_at IS NOT NULL AND st.department_id=? ORDER BY (e.name='') , s.id DESC LIMIT 1"
  ).bind(ctx.college_id, hash, ctx.department_id).first();
  if (!person) return fail("not_found", 404);
  const conflict = async () => {
    await env.DB.prepare("UPDATE grade_attempts SET result='conflict', person_id=? WHERE id=?").bind(person.id, attempt).run();
    return fail("claimed", 409);
  };
  if (person.user_id) return conflict();
  const status = namesAgree(me.name, person.name) ? "linked" : "pending";
  let r;
  try {
    r = await env.DB.prepare("UPDATE grade_people SET user_id=?, status=?, link_stage_id=?, linked_at=? WHERE id=? AND user_id IS NULL").bind(me.id, status, ctx.stage_id, now, person.id).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e && e.message))) return fail("already_linked", 409);
    throw e;
  }
  if (!r.meta.changes) return conflict();
  await env.DB.batch([
    env.DB.prepare("UPDATE grade_attempts SET result='ok', person_id=? WHERE id=?").bind(person.id, attempt),
    env.DB.prepare("DELETE FROM grade_attempts WHERE user_id=? AND result<>'conflict' AND at<?").bind(me.id, now - 7 * 24 * HOUR)
  ]);
  await audit(env, me.id, me.id, "grades_link_" + status, "stage", ctx.stage_id);
  return json(await myGrades(env, me));
}

/* ---------- الإدارة ---------- */
export function cleanRows(rows) {
  if (!Array.isArray(rows)) return { error: "bad_request" };
  if (!rows.length) return { error: "empty" };
  if (rows.length > MAX_ROWS) return { error: "too_many_rows", max: MAX_ROWS };
  const out = [], bad = [];
  rows.forEach((r, i) => {
    const user = codeToUser(r && r.code), id = user ? null : normIdentifier(r && r.identifier);
    const course = clip(r && r.course, 120), grade = clip(r && r.grade, 24), name = clip(r && r.name, 100);
    if ((!id && !user) || !course || !grade) bad.push(i);
    else out.push({ id, user, key: id ? "I" + id : "U" + user, course, grade, name });
  });
  if (bad.length) return { error: "invalid_rows", rows: bad.slice(0, 50), count: bad.length };
  const names = new Map(), seen = new Set(), clash = [], dup = [];
  out.forEach((r, i) => {
    const n = r.name.toLowerCase(), k = r.key + "|" + r.course;
    if (seen.has(k)) dup.push(i); seen.add(k);
    if (!names.get(r.key)) names.set(r.key, n);
    else if (n && names.get(r.key) !== n) clash.push(i);
  });
  if (clash.length) return { error: "name_mismatch", rows: clash.slice(0, 50), count: clash.length };
  if (dup.length) return { error: "duplicate_rows", rows: dup.slice(0, 50), count: dup.length };
  return { value: out };
}

async function upload(b, env, me, stage, now) {
  const title = clip(b.title, 80), term = Number(b.term);
  if (!title) return fail("title_required", 400);
  if (![1, 2, 3].includes(term)) return fail("bad_term", 400);
  const c = cleanRows(b.rows);
  if (c.error) return fail(c.error, 400, { rows: c.rows, count: c.count, max: c.max });
  const users = [...new Set(c.value.filter((r) => r.user).map((r) => r.user))], byUser = new Map();
  if (users.length) { // الرمز صالح لطالب رُبط حسابه وما زال مؤكداً في هذه المرحلة
    for (const f of await rowsOf(env.DB.prepare(
      "SELECT p.user_id, p.id_hash FROM grade_people p JOIN user_profile up ON up.user_id=p.user_id JOIN student_verification v ON v.user_id=p.user_id AND v.stage_id=up.stage_id " +
      "WHERE p.college_id=? AND p.status='linked' AND up.stage_id=? AND p.user_id IN (SELECT value FROM json_each(?))"
    ).bind(stage.college_id, stage.id, JSON.stringify(users)))) byUser.set(f.user_id, f.id_hash);
    const unknown = c.value.flatMap((r, i) => (r.user && !byUser.has(r.user) ? [i] : []));
    if (unknown.length) return fail("unknown_code", 400, { rows: unknown.slice(0, 50), count: unknown.length });
  }
  const key = await hmacKey(env.GRADES_SECRET), memo = new Map(), names = new Map(), entries = [], pairs = new Set(), dup = [];
  for (let i = 0; i < c.value.length; i++) {
    const r = c.value[i];
    let h = r.user ? byUser.get(r.user) : memo.get(r.id);
    if (!h) memo.set(r.id, h = await fingerprint(key, stage.college_id, r.id));
    if (pairs.has(h + r.course)) dup.push(i);
    pairs.add(h + r.course);
    if (r.name || !names.has(h)) names.set(h, r.name);
    entries.push({ h, c: r.course, g: r.grade, o: i });
  }
  memo.clear();
  if (dup.length) return fail("duplicate_rows", 400, { rows: dup.slice(0, 50), count: dup.length });
  for (const e of entries) e.n = names.get(e.h);
  await env.DB.prepare("INSERT OR IGNORE INTO grade_people (college_id, id_hash, created_at) SELECT ?, value, ? FROM json_each(?)")
    .bind(stage.college_id, now, JSON.stringify([...names.keys()])).run();
  const s = await env.DB.prepare("INSERT INTO grade_sheets (stage_id, term, title, student_count, row_count, created_by, created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(stage.id, term, title, names.size, entries.length, me.id, now).run();
  const sheet = Number(s.meta.last_row_id);
  try {
    await env.DB.prepare(
      "INSERT INTO grade_entries (sheet_id, person_id, name, course, grade, ord) SELECT ?, p.id, json_extract(j.value,'$.n'), json_extract(j.value,'$.c'), json_extract(j.value,'$.g'), json_extract(j.value,'$.o') " +
      "FROM json_each(?) j JOIN grade_people p ON p.college_id=? AND p.id_hash=json_extract(j.value,'$.h')"
    ).bind(sheet, JSON.stringify(entries), stage.college_id).run();
  } catch (e) { // لا يبقى كشف ناقص
    await env.DB.prepare("DELETE FROM grade_sheets WHERE id=?").bind(sheet).run();
    throw e;
  }
  await audit(env, me.id, me.id, "grades_upload", "stage", stage.id);
  return json({ ok: true, id: sheet, students: names.size, rows: entries.length }, 201);
}

async function summary(env, stage) {
  const sheets = await rowsOf(env.DB.prepare(
    "SELECT s.id, s.term, s.title, s.student_count, s.row_count, s.show_top, s.published_at, s.created_at, " +
    "(SELECT COUNT(DISTINCT e.person_id) FROM grade_entries e JOIN grade_people p ON p.id=e.person_id WHERE e.sheet_id=s.id AND p.status='linked') AS linked " +
    "FROM grade_sheets s WHERE s.stage_id=? ORDER BY s.created_at DESC, s.id DESC LIMIT 60").bind(stage.id));
  const people = await rowsOf(env.DB.prepare(
    "SELECT p.id, MAX(e.name) AS name, p.status, p.link_stage_id, u.name AS account FROM grade_entries e JOIN grade_sheets s ON s.id=e.sheet_id JOIN grade_people p ON p.id=e.person_id " +
    "LEFT JOIN users u ON u.id=p.user_id WHERE s.stage_id=? GROUP BY p.id ORDER BY (p.status='pending') DESC, name LIMIT 1000").bind(stage.id));
  const conflicts = await rowsOf(env.DB.prepare(
    "SELECT a.id, a.at, u.name AS account, h.name AS holder, (SELECT MAX(e.name) FROM grade_entries e JOIN grade_sheets s ON s.id=e.sheet_id WHERE e.person_id=a.person_id AND s.stage_id=a.stage_id) AS name " +
    "FROM grade_attempts a JOIN users u ON u.id=a.user_id LEFT JOIN grade_people p ON p.id=a.person_id LEFT JOIN users h ON h.id=p.user_id " +
    "WHERE a.stage_id=? AND a.result='conflict' ORDER BY a.id DESC LIMIT 50").bind(stage.id));
  return json({
    ok: true, stage,
    sheets: sheets.map((s) => ({ id: s.id, term: s.term, title: s.title, students: s.student_count, rows: s.row_count, linked: s.linked, show_top: !!s.show_top, published: !!s.published_at, at: s.created_at })),
    people: people.map((p) => ({ id: p.id, name: p.name, status: p.status || "none", account: p.account || "" })),
    conflicts
  });
}

async function roster(env, stage) {
  const rows = await rowsOf(env.DB.prepare(
    "SELECT u.id, u.name, p.status FROM student_verification v JOIN user_profile up ON up.user_id=v.user_id AND up.stage_id=v.stage_id JOIN users u ON u.id=v.user_id AND u.active=1 " +
    "LEFT JOIN grade_people p ON p.user_id=u.id AND p.college_id=? WHERE v.stage_id=? ORDER BY u.name LIMIT 1000").bind(stage.college_id, stage.id));
  return json({ ok: true, students: rows.map((r) => ({ name: r.name, linked: r.status === "linked", code: r.status === "linked" ? studentCode(r.id) : "" })) });
}

const dropOrphans = (env, collegeId) => env.DB.prepare(
  "DELETE FROM grade_people WHERE college_id=? AND user_id IS NULL AND NOT EXISTS (SELECT 1 FROM grade_entries e WHERE e.person_id=grade_people.id)").bind(collegeId);

async function admin(req, env, me, action, now, opts) {
  const pol = await policy(env, me);
  const wide = { ...pol, scopes: pol.scopes.filter((s) => s.level === "rep" && s.type !== "stage") };
  if (!pol.admin && !wide.scopes.length) return fail("forbidden", 403);
  const url = new URL(req.url);
  // المرحلة من القاعدة، والصلاحية من نطاق أوسع من المرحلة نفسها
  const allowed = async (id) => (posInt(id) && (await pol.manage("stage", posInt(id), "stage")) ? stageRow(env, posInt(id)) : null);
  if (req.method === "GET") {
    if (action === "stages") return json({ ok: true, admin: pol.admin, items: await managedStages(env, wide, { q: url.searchParams.get("q") || "" }) });
    if (!["summary", "roster"].includes(action)) return fail("not_found", 404);
    const stage = await allowed(url.searchParams.get("stage_id"));
    if (!stage) return fail("forbidden", 403);
    return action === "summary" ? summary(env, stage) : roster(env, stage);
  }
  if (req.method !== "POST") return fail("not_found", 404);
  const b = await readJson(req);
  if (!b) return fail("bad_request", 400);
  if (action === "upload") {
    const stage = await allowed(b.stage_id);
    return stage ? upload(b, env, me, stage, now) : fail("forbidden", 403);
  }
  if (["publish", "settings", "delete"].includes(action)) {
    const sheet = posInt(b.id) && (await env.DB.prepare("SELECT id, stage_id, notified_at FROM grade_sheets WHERE id=?").bind(posInt(b.id)).first());
    const stage = sheet && (await allowed(sheet.stage_id));
    if (!stage) return fail("not_found", 404); // لا نكشف وجود كشف خارج النطاق
    if (action === "delete") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM grade_entries WHERE sheet_id=?").bind(sheet.id),
        env.DB.prepare("DELETE FROM grade_sheets WHERE id=?").bind(sheet.id),
        dropOrphans(env, stage.college_id)
      ]);
      await audit(env, me.id, me.id, "grades_delete", "stage", stage.id);
      return json({ ok: true });
    }
    if (action === "settings") {
      if (typeof b.show_top !== "boolean") return fail("bad_request", 400);
      await env.DB.prepare("UPDATE grade_sheets SET show_top=? WHERE id=?").bind(b.show_top ? 1 : 0, sheet.id).run();
      await audit(env, me.id, me.id, b.show_top ? "grades_top_on" : "grades_top_off", "stage", stage.id);
      return json({ ok: true });
    }
    if (typeof b.published !== "boolean") return fail("bad_request", 400);
    await env.DB.prepare("UPDATE grade_sheets SET published_at=? WHERE id=?").bind(b.published ? now : null, sheet.id).run();
    await audit(env, me.id, me.id, b.published ? "grades_publish" : "grades_unpublish", "stage", stage.id);
    if (b.published) { // إشعار واحد لكل كشف، بلا أي درجة أو اسم مادة
      const first = await env.DB.prepare("UPDATE grade_sheets SET notified_at=? WHERE id=? AND notified_at IS NULL").bind(now, sheet.id).run();
      if (first.meta.changes) {
        const ids = (await rowsOf(env.DB.prepare(
          "SELECT DISTINCT p.user_id AS id FROM grade_entries e JOIN grade_people p ON p.id=e.person_id JOIN user_profile up ON up.user_id=p.user_id JOIN stages st ON st.id=up.stage_id " +
          "JOIN student_verification v ON v.user_id=up.user_id AND v.stage_id=up.stage_id WHERE e.sheet_id=? AND p.status='linked' AND st.department_id=?").bind(sheet.id, stage.department_id))).map((r) => r.id);
        if (ids.length) {
          const job = (opts.notify || notify)(env, { kind: "grade", title: "درجاتي الجامعية", body: "نُشرت لك درجات جديدة. افتح الصفحة لرؤيتها.", url: "/grades.html", tag: "grades-" + sheet.id, audience: { user_ids: ids } });
          if (opts.waitUntil) opts.waitUntil(job); else await job;
        }
      }
    }
    return json({ ok: true });
  }
  if (action === "link") {
    const p = posInt(b.person_id) && (await env.DB.prepare("SELECT id, college_id, user_id, status, link_stage_id FROM grade_people WHERE id=?").bind(posInt(b.person_id)).first());
    if (!p || !p.user_id || !(await allowed(p.link_stage_id))) return fail("not_found", 404);
    if (b.action === "approve") await env.DB.prepare("UPDATE grade_people SET status='linked' WHERE id=? AND user_id=?").bind(p.id, p.user_id).run();
    else if (b.action === "unlink") {
      await env.DB.batch([
        env.DB.prepare("UPDATE grade_people SET user_id=NULL, status=NULL, link_stage_id=NULL, linked_at=NULL WHERE id=?").bind(p.id),
        env.DB.prepare("DELETE FROM grade_attempts WHERE person_id=? AND result='conflict'").bind(p.id),
        dropOrphans(env, p.college_id)
      ]);
    } else return fail("bad_request", 400);
    await audit(env, me.id, p.user_id, "grades_" + b.action, "stage", p.link_stage_id);
    return json({ ok: true });
  }
  if (action === "dismiss") {
    const a = posInt(b.id) && (await env.DB.prepare("SELECT id, stage_id FROM grade_attempts WHERE id=? AND result='conflict'").bind(posInt(b.id)).first());
    if (!a || !(await allowed(a.stage_id))) return fail("not_found", 404);
    await env.DB.prepare("UPDATE grade_attempts SET result='try' WHERE id=?").bind(a.id).run();
    return json({ ok: true });
  }
  return fail("not_found", 404);
}

export async function handleGrades(req, env, opts = {}) {
  const p = new URL(req.url).pathname.replace(/\/+$/, "");
  if (p !== "/api/grades" && !p.startsWith("/api/grades/")) return null;
  if (req.method !== "GET" && !sameOriginOrFetchSite(req)) return fail("forbidden", 403);
  if (!env.DB || env.GRADES_ENABLED !== "1" || String(env.GRADES_SECRET || "").length < 32) return fail("not_enabled", 503);
  const now = (opts.now || Date.now)();
  try {
    const me = await (opts.currentUser || currentUser)(req, env);
    if (!me) return fail("unauthorized", 401);
    if (p === "/api/grades/me" && req.method === "GET") return json(await myGrades(env, me));
    if (p === "/api/grades/claim" && req.method === "POST") return await claim(req, env, me, now);
    const m = /^\/api\/grades\/admin\/([a-z]+)$/.exec(p);
    return m ? await admin(req, env, me, m[1], now, opts) : fail("not_found", 404);
  } catch (e) {
    return serviceErrorResponse(e);
  }
}
