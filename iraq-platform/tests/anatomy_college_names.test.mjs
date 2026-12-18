// مختبر التشريح لكليات الطب فقط. التعريف مأخوذ من stages.js (ست مراحل = كلية طب) حتى لا يُعرَّف الطب في مكانين.
import test from "node:test";
import assert from "node:assert/strict";
import { isMedicine } from "../functions/_lib/anatomy.js";
import { database, seedAcademic } from "./helpers/d1.mjs";

const OPEN = [
  "كلية الطب", "كلية الطب العام", "كلية الطب البشري",
  "كلية طب الزهراء", "كلية طب الموصل", "كلية الطب - الحسين", "كلية الطب / جامعة البصرة"
];
const BLOCKED = [
  "كلية طب الأسنان", "كلية الطب البيطري", "كلية التقنيات الطبية", "كلية الصيدلة",
  "كلية الطب الحياتي", "كلية العلوم الطبية التطبيقية", "المعهد الطبي التقني", "كلية الهندسة", "كلية التمريض"
];

test("anatomy lab opens for every medicine college name and for no other college", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec("INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (900,'900','m@example.test','طالب','student',1,0)");
  const student = { id: 900, role: "student" };
  const check = async (name, i) => {
    sql.prepare("INSERT INTO colleges (id,university_id,slug,name_ar) VALUES (?,?,?,?)").run(500 + i, 1, "t" + i, name);
    sql.prepare("INSERT OR REPLACE INTO user_profile (user_id,college_id) VALUES (900,?)").run(500 + i);
    return isMedicine({ DB }, student);
  };
  for (const [i, name] of OPEN.entries()) assert.equal(await check(name, i), true, "يجب أن يفتح: " + name);
  for (const [i, name] of BLOCKED.entries()) assert.equal(await check(name, 100 + i), false, "يجب أن يُمنع: " + name);
});

test("a student with no college profile is blocked", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec("INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (901,'901','n@example.test','طالب','student',1,0)");
  assert.equal(await isMedicine({ DB }, { id: 901, role: "student" }), false);
});
