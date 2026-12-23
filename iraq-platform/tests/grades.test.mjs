// درجاتي الجامعية: العزل بين الأقسام والطلاب، البصمة بلا رقم، حد المحاولات، التعارض، الصلاحيات. بيانات وهمية فقط.
import test from "node:test";
import assert from "node:assert/strict";
import { handleGrades, normIdentifier, namesAgree, cleanRows, termStats, gradeNumber } from "../functions/_lib/grades.js";
import { handleAuth } from "../functions/_lib/auth.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const SECRET = "test-secret-test-secret-test-secret-00";
// 1 مشرف عام · 2 ممثل جامعة 1 · 10-13 طلاب · 20 ممثل مرحلة · 21 ممثل قسم 1 · 22 رافع قسم 1 · 23 ممثل قسم 3 (الكلية نفسها) · 24 ممثل كلية 2
function setup(extra = {}) {
  const { DB, sql } = database(); seedAcademic(sql);
  const u = sql.prepare("INSERT INTO users (id,google_sub,email,name,active,created_at) VALUES (?,?,?,?,1,0)");
  const names = { 10: "علي حسن كاظم", 11: "Student Eleven", 12: "زينب عباس جواد", 13: "علي حسن", 20: "ممثل مرحلة", 21: "ممثل قسم", 22: "رافع", 23: "ممثل قسم ثالث", 24: "ممثل كلية" };
  for (const id in names) u.run(Number(id), "g" + id, `u${id}@example.test`, names[id]);
  sql.exec(`INSERT INTO departments (id,college_id,name_ar) VALUES (3,1,'قسم ثالث'); INSERT INTO stages (id,department_id,number) VALUES (31,3,1);
    INSERT INTO user_profile (user_id,college_id,stage_id) VALUES (10,1,11),(11,1,11),(12,1,31),(13,1,11);
    INSERT INTO student_verification VALUES (10,11,20,1),(11,11,20,1),(12,31,23,1);
    INSERT INTO scopes (user_id,type,node_id,level) VALUES (20,'stage',11,'rep'),(21,'department',1,'rep'),(22,'department',1,'uploader'),(23,'department',3,'rep'),(24,'college',2,'rep');`);
  const env = { DB, ADMIN_EMAILS: "owner@example.test", GRADES_ENABLED: "1", GRADES_SECRET: SECRET, ...extra };
  const sent = [];
  const api = async (who, path, body, opts = {}) => {
    const r = await handleGrades(signedRequest(sql, "/api/grades/" + path, who, body, opts.origin), env, { notify: async (_e, m) => { sent.push(m); }, ...opts });
    return { status: r.status, d: await r.json(), r };
  };
  const row = (name, identifier, course, grade) => ({ name, identifier, course, grade });
  const sheet = async (who = 21, stage = 11, rows, publish = true, title = "نتائج الكورس الأول") => {
    const up = await api(who, "admin/upload", { stage_id: stage, term: 1, title, rows });
    if (publish && up.d.id) assert.equal((await api(who, "admin/publish", { id: up.d.id, published: true })).status, 200);
    return up;
  };
  return { DB, sql, env, api, row, sheet, sent };
}
const ROWS = (row) => [row("علي حسن كاظم", "2023-1001", "الرياضيات", "80"), row("علي حسن كاظم", "٢٠٢٣١٠٠١", "الفيزياء", "70"),
  row("طالب آخر سري", "20231002", "الرياضيات", "55"), row("طالب آخر سري", "20231002", "الفيزياء", "غائب")];

test("خامل حتى يُفعَّل ويُضبط السر", async () => {
  for (const extra of [{ GRADES_ENABLED: undefined }, { GRADES_SECRET: "" }, { GRADES_SECRET: "short" }]) {
    const { api } = setup(extra);
    for (const [who, path, body] of [[10, "me"], [21, "admin/upload", {}], [undefined, "me"]]) {
      const r = await api(who, path, body);
      assert.equal(r.status, 503); assert.equal(r.d.error, "not_enabled");
    }
  }
});

test("الطالب المؤكد يربط رقمه مرة واحدة ويرى درجاته فقط", async () => {
  const { api, row, sheet, sql } = setup();
  await sheet(21, 11, ROWS(row));
  assert.equal((await api(undefined, "me")).status, 401);
  assert.equal((await api(10, "me")).d.state, "unlinked");
  const c = await api(10, "claim", { identifier: "2023 1001" });
  assert.equal(c.status, 200); assert.equal(c.d.state, "linked");
  assert.equal(c.r.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(c.d.terms[0].rows, [{ course: "الرياضيات", grade: "80" }, { course: "الفيزياء", grade: "70" }]);
  assert.equal(c.d.terms[0].average, 75);
  const text = JSON.stringify((await api(10, "me")).d);
  for (const leak of ["طالب آخر", "\"55\"", "غائب", "20231002", "20231001", "id_hash", "top"]) assert.ok(!text.includes(leak), leak);
  assert.equal((await api(10, "claim", { identifier: "20231002" })).status, 409, "لا رقم ثانياً للحساب نفسه");
  // الرقم لا يُخزَّن في أي جدول
  for (const t of sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    const dump = JSON.stringify(sql.prepare(`SELECT * FROM "${t.name}"`).all().map(Object.values));
    assert.ok(!dump.includes("20231001") && !dump.includes("2023-1001"), t.name);
  }
  assert.match(sql.prepare("SELECT id_hash h FROM grade_people LIMIT 1").get().h, /^[0-9a-f]{64}$/);
});

test("بلا تأكيد الممثل لا ربط ولا درجات، وإلغاء التأكيد يحجبها", async () => {
  const { api, row, sheet, sql } = setup();
  await sheet(21, 11, ROWS(row));
  assert.equal((await api(13, "me")).d.state, "unverified");
  assert.equal((await api(13, "claim", { identifier: "20231001" })).status, 403);
  assert.equal((await api(3, "claim", { identifier: "20231001" })).d.error, "no_stage");
  await api(10, "claim", { identifier: "20231001" });
  sql.exec("DELETE FROM student_verification WHERE user_id=10");
  const me = await api(10, "me");
  assert.equal(me.d.state, "unverified"); assert.equal(me.d.terms, undefined);
});

test("العزل بين الأقسام: رقم قسم آخر لا يُربط، وكشف قسم آخر لا يظهر", async () => {
  const { api, row, sheet, sql } = setup();
  await sheet(21, 11, ROWS(row));
  assert.equal((await api(12, "claim", { identifier: "20231001" })).status, 404, "الرقم في كشف قسم 1 فقط");
  await api(10, "claim", { identifier: "20231001" });
  // قسم آخر في الكلية نفسها يرفع الرقم نفسه: لا يظهر للطالب ولا يستطيع فك ربطه ولا رؤيته
  await sheet(23, 31, [row("اسم مزور", "20231001", "مادة غريبة", "1")]);
  const mine = JSON.stringify((await api(10, "me")).d);
  assert.ok(!mine.includes("مادة غريبة") && !mine.includes("اسم مزور"));
  const pid = sql.prepare("SELECT id FROM grade_people WHERE user_id=10").get().id;
  assert.equal((await api(23, "admin/link", { person_id: pid, action: "unlink" })).status, 404);
  // نقل المرحلة إلى قسم آخر: درجات القسم القديم لا تظهر فيه
  sql.exec("UPDATE user_profile SET stage_id=31 WHERE user_id=10; INSERT OR REPLACE INTO student_verification VALUES (10,31,23,1)");
  const moved = JSON.stringify((await api(10, "me")).d);
  assert.ok(!moved.includes("الرياضيات"));
});

test("المسودة لا تُرى ولا يُربط بها، والنشر يُشعر المربوطين مرة واحدة بلا درجات", async () => {
  const { api, row, sheet, sent } = setup();
  const up = await sheet(21, 11, ROWS(row), false);
  assert.equal(up.status, 201);
  assert.equal((await api(10, "claim", { identifier: "20231001" })).status, 404);
  await api(21, "admin/publish", { id: up.d.id, published: true });
  assert.equal(sent.length, 0, "لا أحد مربوط بعد");
  await api(10, "claim", { identifier: "20231001" });
  const two = await sheet(21, 11, [row("علي حسن كاظم", "20231001", "الكيمياء", "91")], true, "نتائج ثانية");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].audience, { user_ids: [10] }); assert.equal(sent[0].kind, "grade");
  assert.ok(!/91|الكيمياء|نتائج|علي/.test(JSON.stringify(sent[0])));
  await api(21, "admin/publish", { id: two.d.id, published: false });
  assert.ok(!JSON.stringify((await api(10, "me")).d).includes("الكيمياء"));
  await api(21, "admin/publish", { id: two.d.id, published: true });
  assert.equal(sent.length, 1, "إعادة النشر بلا إشعار ثانٍ");
});

test("اختلاف الاسم يعلّق الربط حتى توافق الإدارة، والتعارض يظهر لها", async () => {
  const { api, row, sheet } = setup();
  await sheet(21, 11, ROWS(row));
  const c = await api(11, "claim", { identifier: "20231001" });
  assert.equal(c.d.state, "pending"); assert.ok(!JSON.stringify(c.d).includes("80") && !JSON.stringify(c.d).includes("علي"));
  assert.equal((await api(10, "claim", { identifier: "20231001" })).d.error, "claimed");
  const s = (await api(21, "admin/summary?stage_id=11")).d;
  assert.equal(s.conflicts.length, 1); assert.equal(s.conflicts[0].account, "علي حسن كاظم"); assert.equal(s.conflicts[0].holder, "Student Eleven");
  const p = s.people.find((x) => x.status === "pending");
  assert.ok(!/@|id_hash|"grade"/.test(JSON.stringify(s)));
  assert.equal((await api(20, "admin/link", { person_id: p.id, action: "approve" })).status, 403);
  assert.equal((await api(21, "admin/link", { person_id: p.id, action: "unlink" })).status, 200);
  assert.equal((await api(11, "me")).d.state, "unlinked");
  assert.equal((await api(10, "claim", { identifier: "20231001" })).d.state, "linked", "صاحب الحق يربط بعد الفك");
  const again = await api(11, "claim", { identifier: "20231002" });
  assert.equal(again.d.state, "pending");
  const id = (await api(21, "admin/summary?stage_id=11")).d.people.find((x) => x.status === "pending").id;
  await api(21, "admin/link", { person_id: id, action: "approve" });
  assert.equal((await api(11, "me")).d.state, "linked");
});

test("حد المحاولات: 5 في الساعة و10 في اليوم حتى مع طلبات متوازية", async () => {
  const { api, row, sheet } = setup();
  await sheet(21, 11, ROWS(row));
  const t0 = 1e12, at = (h) => ({ now: () => t0 + h * 3600000 + h });
  const burst = await Promise.all(Array.from({ length: 9 }, (_, i) => api(10, "claim", { identifier: "9999" + i }, at(0))));
  assert.equal(burst.filter((r) => r.status === 404).length, 5); assert.equal(burst.filter((r) => r.status === 429).length, 4);
  assert.equal((await api(10, "claim", { identifier: "20231001" }, at(0))).status, 429, "الصحيح أيضاً بعد القفل");
  for (let i = 0; i < 5; i++) assert.equal((await api(10, "claim", { identifier: "x" }, at(2))).status, 400);
  assert.equal((await api(10, "claim", { identifier: "20231001" }, at(5))).status, 429);
  assert.equal((await api(10, "claim", { identifier: "20231001" }, at(30))).status, 200);
});

test("الصلاحيات: لا ممثل مرحلة ولا رافع ولا ممثل خارج النطاق، والأصل نفسه مطلوب", async () => {
  const { api, row, sheet } = setup();
  const body = { stage_id: 11, term: 1, title: "ت", rows: ROWS(row) };
  for (const who of [10, 20, 22, 23, 24]) assert.equal((await api(who, "admin/upload", body)).status, 403, "u" + who);
  for (const who of [1, 2, 21]) assert.equal((await api(who, "admin/upload", body)).status, 201, "u" + who);
  assert.equal((await api(21, "admin/upload", body, { origin: "https://evil.test" })).status, 403);
  assert.equal((await api(10, "claim", { identifier: "20231001" }, { origin: "https://evil.test" })).status, 403);
  const id = (await sheet(21, 11, ROWS(row))).d.id;
  for (const who of [23, 24]) for (const [a, b] of [["publish", { published: false }], ["settings", { show_top: true }], ["delete", {}]]) assert.equal((await api(who, "admin/" + a, { id, ...b })).status, 404);
  for (const who of [10, 20, 22]) assert.equal((await api(who, "admin/delete", { id })).status, 403);
  for (const who of [10, 20, 22, 23]) assert.equal((await api(who, "admin/summary?stage_id=11")).status, 403);
  assert.deepEqual((await api(21, "admin/stages")).d.items.map((s) => s.id), [11, 12]);
  assert.equal((await api(21, "admin/delete", { id })).status, 200);
});

test("الرفع برمز الطالب المربوط، والقائمة بلا بريد", async () => {
  const { api, row, sheet } = setup();
  await sheet(21, 11, ROWS(row)); await api(10, "claim", { identifier: "20231001" });
  const r = (await api(21, "admin/roster?stage_id=11")).d.students;
  assert.deepEqual(r.map((s) => [s.linked, s.code]), [[false, ""], [true, "D10"]]); assert.ok(!JSON.stringify(r).includes("@"));
  assert.equal((await api(21, "admin/upload", { stage_id: 11, term: 2, title: "ث", rows: [{ code: "D10", course: "الأدب", grade: "88" }] })).status, 201);
  assert.equal((await api(21, "admin/upload", { stage_id: 11, term: 2, title: "ث", rows: [{ code: "D11", course: "الأدب", grade: "88" }] })).d.error, "unknown_code");
  assert.equal((await api(23, "admin/upload", { stage_id: 31, term: 2, title: "ث", rows: [{ code: "D10", course: "الأدب", grade: "88" }] })).d.error, "unknown_code", "رمز طالب قسم آخر");
});

test("قائمة الأوائل مطفأة أصلاً، ولا تظهر لمجموعة صغيرة", async () => {
  const { api, row, sheet } = setup();
  const many = (n) => Array.from({ length: n }, (_, i) => row(i ? "زميل رقم" : "علي حسن كاظم", String(20231001 + i), "الرياضيات", String(90 - i)));
  const small = (await sheet(21, 11, many(19), true, "صغير")).d.id, big = (await sheet(21, 11, many(25), true, "كبير")).d.id;
  await api(10, "claim", { identifier: "20231001" });
  let t = (await api(10, "me")).d.terms; assert.ok(t.every((x) => x.top === undefined) && !JSON.stringify(t).includes("زميل"));
  await api(21, "admin/settings", { id: small, show_top: true }); await api(21, "admin/settings", { id: big, show_top: true });
  t = (await api(10, "me")).d.terms;
  assert.equal(t.find((x) => x.title === "صغير").top, undefined);
  const top = t.find((x) => x.title === "كبير").top;
  assert.equal(top.length, 10); assert.deepEqual(top[0], { rank: 1, name: "علي حسن كاظم", average: 90, me: true });
});

test("حذف الحساب يفك الربط ويمسح المحاولات، وحذف الكشف ينظف", async () => {
  const { api, row, sheet, sql, env } = setup();
  const id = (await sheet(21, 11, ROWS(row))).d.id; await api(10, "claim", { identifier: "20231001" });
  await handleAuth(signedRequest(sql, "/api/auth/delete", 10, { confirm: "DELETE" }), env);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM grade_people WHERE user_id=10").get().n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM grade_attempts WHERE user_id=10").get().n, 0);
  await api(21, "admin/delete", { id });
  assert.equal(sql.prepare("SELECT (SELECT COUNT(*) FROM grade_people)+(SELECT COUNT(*) FROM grade_entries) n").get().n, 0);
});

test("التحقق من الصفوف والأدوات", () => {
  assert.equal(normIdentifier("ab-12٣ 4"), "AB1234"); assert.equal(normIdentifier("abcd"), null); assert.equal(normIdentifier("12"), null);
  assert.ok(namesAgree("علي حسن", "عَلي حَسن كاظم")); assert.ok(!namesAgree("علي محمد", "علي حسن")); assert.ok(!namesAgree("Ali Hasan", "علي حسن"));
  assert.equal(gradeNumber("٧٥٫٥"), 75.5); assert.equal(gradeNumber("غائب"), null);
  const r = (o) => ({ name: "أ ب", identifier: "12345", course: "م", grade: "1", ...o });
  assert.equal(cleanRows([]).error, "empty"); assert.equal(cleanRows([r(), r({ grade: "" })]).error, "invalid_rows");
  assert.equal(cleanRows([r(), r({ course: "ن", name: "ج د" })]).error, "name_mismatch"); assert.equal(cleanRows([r(), r()]).error, "duplicate_rows");
  assert.equal(cleanRows(Array(3001).fill(r())).error, "too_many_rows");
  assert.equal(termStats([{ pid: 1, course: "a", grade: "50" }, { pid: 2, course: "b", grade: "60" }], 1, false).complete, false);
});
