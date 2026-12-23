import test from "node:test";
import assert from "node:assert/strict";
import { handleTimetable, expand, findConflicts, parseAiRows, normTime } from "../functions/_lib/timetable.js";
import { handleExams } from "../functions/_lib/exams.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const NOW = Date.parse("2026-10-18T08:00:00Z");
const RANGE = "/api/timetable?from=2026-10-18&to=2026-10-24";
// 3: طالب مرحلة 11 · 5: طالب القسم الثاني (21) · 6: ممثل المرحلة 11 · 7: ممثل المرحلة 12 · 2: ممثل الجامعة 1 · 1: المشرف العام · 8: بلا مرحلة
function fx(extra = {}) {
  const { DB, sql } = database(); seedAcademic(sql);
  sql.exec(`UPDATE users SET role='student';
    INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','b@e.t','ب','student',1,0),(6,'6','r1@e.t','ممثل','student',1,0),(7,'7','r2@e.t','ممثل٢','student',1,0),(8,'8','n@e.t','بلا','student',1,0);
    INSERT INTO user_profile (user_id,stage_id) VALUES (3,11),(5,21),(6,11),(7,12);
    INSERT INTO scopes (user_id,type,node_id,level) VALUES (6,'stage',11,'rep'),(7,'stage',12,'rep');
    INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1),(2,'active',1,1,1,1);`);
  const env = { DB, ADMIN_EMAILS: "owner@example.test", ...extra };
  const run = (h) => async (who, path, body) => { const r = await h(signedRequest(sql, path, who, body), env, { now: () => NOW }); return { status: r.status, ...(await r.json()) }; };
  const tt = run(handleTimetable);
  return { sql, env, tt, ex: run(handleExams), admin: (who, action, stage, body) => tt(who, "/api/timetable/admin/" + action + "?stage_id=" + stage, body) };
}
const L = (o) => ({ subject: "الدوائر الكهربائية", topic: "قانون أوم", lecturer: "د. أحمد", room: "A", repeat: "weekly", weekday: 1, start: "09:00", end: "10:30", ...o });

test("الجدول: الزائر مرفوض، والطالب لا يقرأ إلا مرحلته، ولا يدير شيئاً", async () => {
  const { tt, admin } = fx();
  assert.equal((await tt(0, RANGE)).status, 401);
  assert.equal((await tt(8, RANGE)).error, "no_stage");
  assert.equal((await tt(3, RANGE)).stage.id, 11);
  for (const other of [12, 21, 999]) assert.equal((await tt(3, RANGE + "&stage_id=" + other)).status, 403);
  const a = await tt(3, "/api/timetable/access");
  assert.deepEqual([a.allowed, a.staff, a.canManage, a.stage.number], [true, false, false, 1]);
  assert.equal((await tt(0, "/api/timetable/access")).signedIn, false);
  for (const act of ["save", "delete", "publish", "exception", "import", "check", "copyweek"]) {
    assert.equal((await admin(3, act, 11, { id: 1 })).status, 403, act);
    assert.equal((await admin(0, act, 11, { id: 1 })).status, 401, act);
  }
  assert.equal((await admin(3, "list", 11)).status, 403);
  assert.equal((await tt(3, "/api/timetable/admin/stages")).status, 403);
  assert.equal((await tt(3, "/api/timetable?from=2026-10-18&to=2027-10-18")).status, 400);
});

test("الجدول: عزل المسؤولين بين المراحل والأقسام", async () => {
  const { admin, tt, sql, env } = fx();
  assert.equal((await admin(7, "save", 11, L())).status, 403);
  assert.equal((await admin(6, "save", 21, L())).status, 403);
  assert.equal((await admin(2, "save", 21, L())).status, 403);
  const id = (await admin(6, "save", 11, L())).id;
  assert.equal(id, 1);
  // معرّف محاضرة من مرحلة أخرى لا يُمس عبر مرحلة أديرها
  assert.equal((await admin(7, "save", 12, L({ id }))).status, 404);
  assert.equal((await admin(7, "delete", 12, { id })).status, 404);
  assert.equal((await admin(7, "publish", 12, { ids: [id] })).changed, 0);
  assert.equal((await admin(7, "exception", 12, { lecture_id: id, date: "2026-10-19", action: "cancel" })).status, 404);
  assert.equal((await tt(6, "/api/timetable/admin/save", L())).error, "stage_required");
  assert.equal((await admin(2, "publish", 11, {})).changed, 1);
  assert.equal((await tt(3, RANGE)).items.length, 1);
  assert.equal((await tt(5, RANGE)).items.length, 0);
  assert.deepEqual((await tt(6, "/api/timetable/admin/stages")).items.map((x) => x.id), [11]);
  assert.deepEqual((await tt(2, "/api/timetable/admin/stages")).items.map((x) => x.id), [11, 12]);
  assert.equal((await tt(2, "/api/timetable/admin/stages?q=" + encodeURIComponent("%"))).items.length, 0);
  assert.equal((await tt(1, "/api/timetable/admin/stages")).items.length, 0);
  assert.equal((await tt(1, "/api/timetable/admin/stages?q=" + encodeURIComponent("ثان"))).items.length, 1);
  const evil = await handleTimetable(signedRequest(sql, "/api/timetable/admin/save?stage_id=11", 6, L(), "https://evil.test"), env);
  assert.equal(evil.status, 403);
});

test("الجدول: التحقق والمسودات والتعارض والاستثناءات والحذف", async () => {
  const { admin, tt, sql } = fx(), rep = (a, b) => admin(6, a, 11, b), items = async (r = RANGE) => (await tt(3, r)).items;
  assert.equal((await rep("save", L({ end: "08:00" }))).error, "end_before_start");
  assert.equal((await rep("save", L({ subject: " " }))).error, "subject_required");
  await rep("save", L());
  assert.equal((await items()).length, 0);
  assert.equal((await rep("publish", {})).changed, 1);
  assert.equal((await items())[0].date, "2026-10-19");
  assert.equal((await items("/api/timetable?from=2026-10-18&to=2026-11-07")).length, 3);
  let r = await rep("save", L({ subject: "رسم هندسي", start: "10:00", end: "11:00", room: "B" }));
  assert.equal(r.status, 409); assert.equal(r.conflicts[0].kind, "time");
  assert.equal((await rep("save", L({ subject: "رسم هندسي", start: "10:30", end: "12:00", publish: true }))).status, 200);
  assert.equal((await rep("exception", { lecture_id: 1, date: "2026-10-20", action: "cancel" })).error, "not_on_date");
  await rep("exception", { lecture_id: 1, date: "2026-10-19", action: "cancel", note: "عطلة" });
  assert.equal((await items()).find((x) => x.lecture === 1).state, "cancelled");
  await rep("exception", { lecture_id: 1, date: "2026-10-19", action: "move", new_date: "2026-10-28", new_start: "13:00", new_end: "14:00" });
  assert.equal((await items()).find((x) => x.lecture === 1).state, "moved");
  assert.ok((await items("/api/timetable?from=2026-10-28&to=2026-10-28")).some((x) => x.state === "rescheduled" && x.start === "13:00"));
  await rep("exception", { lecture_id: 1, date: "2026-10-19", action: "clear" });
  assert.equal((await items()).find((x) => x.lecture === 1).state, "normal");
  assert.equal((await rep("publish", { unpublish: true })).status, 400);
  assert.equal((await rep("delete", { id: 1 })).status, 200);
  assert.equal((await rep("delete", { id: 1 })).status, 404);
  assert.ok(sql.prepare("SELECT COUNT(*) n FROM scope_audit WHERE action LIKE 'timetable_%' AND node_id=11").get().n >= 6);
});

test("الجدول: نقل محاضرة لمرة واحدة إلى خارج أسبوعها يظهر في الأسبوع الجديد", async () => {
  const { admin, tt } = fx(), rep = (a, b) => admin(6, a, 11, b);
  await rep("save", L({ repeat: "once", date: "2026-10-20", publish: true }));
  await rep("exception", { lecture_id: 1, date: "2026-10-20", action: "move", new_date: "2026-10-27" });
  assert.equal((await tt(3, "/api/timetable?from=2026-10-25&to=2026-10-31")).items[0].state, "rescheduled");
});

test("الجدول: الاستيراد ونسخ الأسبوع", async () => {
  const { admin } = fx(), rep = (a, b) => admin(6, a, 11, b);
  const rows = [L({ weekday: 3, start: "11:00", end: "12:30" }), L({ subject: "رياضيات", weekday: 3, start: "12:00", end: "13:00" }), { subject: "" }];
  let r = await rep("check", { rows });
  assert.equal(r.errors[0].row, 2); assert.equal(r.conflicts[0].kind, "room");
  assert.equal((await rep("import", { rows })).error, "invalid_rows");
  assert.equal((await rep("import", { rows: rows.slice(0, 2) })).status, 409);
  r = await rep("import", { rows: rows.slice(0, 1) });
  assert.deepEqual([r.count, r.status], [1, "draft"]);
  await rep("save", L({ repeat: "once", date: "2026-10-19" }));
  r = await rep("copyweek", { from: "2026-10-17" });
  assert.deepEqual([r.copied, r.skipped], [1, 0]);
  assert.equal((await rep("copyweek", { from: "2026-10-17" })).skipped, 1);
  assert.equal((await rep("copyweek", { from: "2025-10-17" })).error, "nothing_to_copy");
});

test("الجدول: قراءة الصور تحتاج ربط AI ولها حصة يومية لكل مرحلة", async () => {
  const send = async (env, sql) => { const base = signedRequest(sql, "/x", 6), fd = new FormData(); fd.append("file", new Blob([new Uint8Array(4)], { type: "image/png" }), "t.png");
    const r = await handleTimetable(new Request("https://example.test/api/timetable/admin/extract?stage_id=11", { method: "POST", headers: { cookie: base.headers.get("cookie"), origin: "https://example.test" }, body: fd }), env, { now: () => NOW }); return { status: r.status, ...(await r.json()) }; };
  const off = fx(); assert.equal((await send(off.env, off.sql)).error, "ocr_not_configured");
  let calls = 0;
  const on = fx({ AI: { run: async () => { calls++; return { response: '[{"day":"Monday","start":"9:00","end":"10:30","subject":"Circuits"}]' }; } } });
  assert.equal((await send(on.env, on.sql)).rows[0].weekday, 1);
  for (let i = 0; i < 19; i++) await send(on.env, on.sql);
  assert.equal((await send(on.env, on.sql)).status, 429);
  assert.equal(calls, 20);
});

test("الجدول: دوال الوقت والتوسيع", () => {
  assert.equal(normTime("٩:٠٠"), "09:00"); assert.equal(normTime("25:00"), null);
  assert.equal(parseAiRows("no json").length, 0);
  assert.equal(findConflicts([L(), L({ weekday: 2 })]).length, 0);
  assert.ok(expand([{ ...L({ repeat: "once", date: "2026-10-20" }), id: 1 }], [{ lecture_id: 1, date: "2026-10-20", action: "move", new_date: "2026-10-27" }], "2026-10-26", "2026-10-28").some((o) => o.date === "2026-10-27"));
});

test("الامتحانات: صفحة الطالب لمرحلته، والتعديل والتذكير داخل النطاق", async () => {
  const { ex, sql } = fx();
  const body = { department_id: 1, stage: 1, title: "الدوائر", exam_date: "2026-10-25", exam_time: "09:30", place: "2", kind: "practical", note: "أحضر الحاسبة", subject_id: 11 };
  assert.equal((await ex(0, "/api/exams")).status, 401);
  assert.equal((await ex(8, "/api/exams")).error, "no_stage");
  const id = (await ex(6, "/api/exams", body)).id;
  assert.ok(id);
  assert.equal((await ex(6, "/api/exams", { ...body, subject_id: 21 })).error, "bad_subject");
  assert.equal((await ex(6, "/api/exams", { ...body, subject_id: 12 })).error, "bad_subject");
  assert.equal((await ex(6, "/api/exams", { ...body, stage: null, subject_id: null })).status, 403); // كل المراحل: القسم فأعلى
  await ex(2, "/api/exams", { ...body, stage: null, title: "للجميع" });
  const mine = await ex(3, "/api/exams");
  assert.deepEqual(mine.items.map((x) => [x.subject, x.kind, x.course, x.can]), [["الدوائر", "practical", "s11", false], ["للجميع", "practical", "s11", false]]);
  assert.deepEqual((await ex(6, "/api/exams")).items.map((x) => x.can), [true, false]);
  assert.equal((await ex(5, "/api/exams")).items.length, 0);
  assert.equal((await ex(3, "/api/exams?stage_id=12")).status, 403);
  for (const who of [3, 5, 7]) assert.equal((await ex(who, "/api/exams/update", { ...body, id })).status, 403);
  assert.equal((await ex(6, "/api/exams/update", { ...body, id, stage: 2, subject_id: null })).status, 403); // لا ينقله إلى مرحلة لا يديرها
  assert.equal((await ex(6, "/api/exams/update", { ...body, id, exam_date: "2026-10-26", kind: "quiz" })).status, 200);
  assert.equal((await ex(3, "/api/exams")).items.find((x) => x.id === id).kind, "quiz");
  assert.equal((await ex(6, "/api/exams/remind", { id })).status, 200);
  assert.equal((await ex(6, "/api/exams/remind", { id })).status, 429);
  assert.equal((await ex(3, "/api/exams/remind", { id })).status, 403);
  assert.equal((await ex(6, "/api/exams/delete", { id })).status, 200);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM exam_details WHERE exam_id=?").get(id).n, 0);
});

test("الإشعارات: عند النشر أو تعديل المنشور فقط، والمسودة صامتة", async () => {
  const { sql, env } = fx(); let sent = 0;
  const call = (h, path, body) => h(signedRequest(sql, path, 6, body), env, { now: () => NOW, waitUntil: () => { sent++; } });
  const tt = async (action, body) => { sent = 0; const r = await call(handleTimetable, "/api/timetable/admin/" + action + "?stage_id=11", body); assert.equal(r.status, 200, action); return sent; };
  assert.equal(await tt("save", L()), 0);
  assert.equal(await tt("publish", {}), 1);
  assert.equal(await tt("save", L({ id: 1, topic: "عنوان آخر" })), 0); // العنوان وحده لا يستحق إشعاراً
  assert.equal(await tt("save", L({ id: 1, room: "B" })), 1);
  assert.equal(await tt("exception", { lecture_id: 1, date: "2026-10-19", action: "cancel" }), 1);
  const exam = { department_id: 1, stage: 1, title: "امتحان", exam_date: "2026-10-25" };
  sent = 0; await call(handleExams, "/api/exams", exam); assert.equal(sent, 1);
  sent = 0; await call(handleExams, "/api/exams", { ...exam, notify: false }); assert.equal(sent, 0);
});
