// /api/catalog/fixdepts: نتائج المعاينة والتنفيذ مثبّتة على حالة متنوعة، وعدد الاستعلامات لا يكبر مع عدد الأقسام الوهمية.
// بيانات وهمية فقط.
import test from "node:test";
import assert from "node:assert/strict";
import { handleCatalog } from "../functions/_lib/catalog.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

// يعدّ رحلات قاعدة البيانات: كل first/all/run استعلام، وكل batch رحلة واحدة.
function counting(DB) {
  const stats = { queries: 0 };
  return {
    stats,
    DB: {
      prepare(q) {
        const s = DB.prepare(q);
        for (const m of ["first", "all", "run"]) { const f = s[m].bind(s); s[m] = (...a) => { stats.queries++; return f(...a); }; }
        return s;
      },
      async batch(list) { stats.queries++; return DB.batch(list); }
    }
  };
}

function setup(seed) {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec(`DELETE FROM scopes; DELETE FROM subjects; DELETE FROM terms; DELETE FROM stages; DELETE FROM departments; DELETE FROM colleges; DELETE FROM universities;
    INSERT INTO universities (id,slug,name_ar) VALUES (1,'b','جامعة وهمية');`);
  seed(sql);
  const counted = counting(DB);
  const env = { DB: counted.DB, ADMIN_EMAILS: "owner@example.test" };
  const call = async (method) => {
    const req = signedRequest(sql, "/api/catalog/fixdepts", 1, method === "POST" ? {} : undefined);
    counted.stats.queries = 0;
    const res = await handleCatalog(req, env);
    return { status: res.status, body: await res.json(), queries: counted.stats.queries };
  };
  return { sql, call };
}

const rich = (sql) => sql.exec(`
  INSERT INTO colleges (id,university_id,slug,name_ar) VALUES
    (1,1,'m','كلية الطب'),(2,1,'e','كلية الهندسة'),(3,1,'p','كلية الصيدلة'),(4,1,'s','كلية العلوم'),(5,1,'n','كلية التمريض');
  INSERT INTO departments (id,college_id,name_ar) VALUES
    (1,1,'المرحلة الأولى'),(2,1,'المرحلة الثانية'),(3,1,'المرحلة الثالثة'),
    (4,2,'الميكانيك'),
    (5,3,'الصيدلة'),(6,3,'المرحلة الأولى'),(7,3,'المرحلة الثانية'),(8,3,'المرحلة الثالثة'),
    (9,4,'الكيمياء'),(10,4,'الفيزياء'),(11,4,'المرحلة الأولى'),
    (12,5,'المرحلة الرابعة'),(13,5,' المرحلة الخامسة ');
  INSERT INTO stages (id,department_id,number) VALUES
    (11,1,1),(12,2,2),(13,3,3),(14,3,1),(41,4,1),(51,5,1),(61,6,1),(71,7,2),(111,11,1),(121,12,4);
  INSERT INTO scopes (user_id,type,node_id,level) VALUES (2,'department',8,'rep'),(2,'stage',11,'rep');
  INSERT INTO invitations (code,type,node_id,created_by,created_at) VALUES ('INV13','department',13,1,0);`);

const departments = (sql) => sql.prepare("SELECT id, college_id, name_ar FROM departments ORDER BY id").all().map((r) => ({ ...r }));
const stages = (sql) => sql.prepare("SELECT id, department_id FROM stages ORDER BY id").all().map((r) => [r.id, r.department_id]);

test("fixdepts preview: exact plan on a varied catalog, no writes", async () => {
  const { sql, call } = setup(rich);
  const before = [departments(sql), stages(sql)];
  const r = await call("GET");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    ok: true, preview: true, colleges: [
      { college_id: 1, college: "كلية الطب", target: "الطب العام (جديد)", create: true, real_departments: 0, stages_to_move: [1, 2, 3], conflicts: [1], fake_departments: ["المرحلة الأولى", "المرحلة الثانية", "المرحلة الثالثة"] },
      { college_id: 3, college: "كلية الصيدلة", target: "الصيدلة", create: false, real_departments: 1, stages_to_move: [2], conflicts: [1], fake_departments: ["المرحلة الأولى", "المرحلة الثانية", "المرحلة الثالثة"] },
      { college_id: 4, college: "كلية العلوم", target: "العلوم (جديد)", create: true, real_departments: 2, stages_to_move: [1], conflicts: [], fake_departments: ["المرحلة الأولى"] },
      { college_id: 5, college: "كلية التمريض", target: "التمريض (جديد)", create: true, real_departments: 0, stages_to_move: [4], conflicts: [], fake_departments: ["المرحلة الرابعة", " المرحلة الخامسة "] }
    ]
  });
  assert.deepEqual([departments(sql), stages(sql)], before);
});

test("fixdepts apply: exact final catalog on a varied catalog", async () => {
  const { sql, call } = setup(rich);
  const r = await call("POST");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, moved_stages: 5, created_departments: 2, removed_fake_departments: 4 });
  assert.deepEqual(departments(sql), [
    { id: 3, college_id: 1, name_ar: "المرحلة الثالثة" },
    { id: 4, college_id: 2, name_ar: "الميكانيك" },
    { id: 5, college_id: 3, name_ar: "الصيدلة" },
    { id: 6, college_id: 3, name_ar: "المرحلة الأولى" },
    { id: 8, college_id: 3, name_ar: "المرحلة الثالثة" },
    { id: 9, college_id: 4, name_ar: "الكيمياء" },
    { id: 10, college_id: 4, name_ar: "الفيزياء" },
    { id: 11, college_id: 4, name_ar: "المرحلة الأولى" },
    { id: 13, college_id: 5, name_ar: " المرحلة الخامسة " },
    { id: 14, college_id: 1, name_ar: "الطب العام" },
    { id: 15, college_id: 5, name_ar: "التمريض" }
  ]);
  assert.deepEqual(stages(sql), [[11, 14], [12, 14], [13, 14], [14, 3], [41, 4], [51, 5], [61, 6], [71, 5], [111, 11], [121, 15]]);
  assert.deepEqual((await call("POST")).body, { ok: true, moved_stages: 0, created_departments: 0, removed_fake_departments: 0 }, "second run is a no-op");
});

// N كلية، في كل منها 3 أقسام وهمية بمرحلتين لكل قسم وقسم حقيقي واحد.
const scaled = (n) => (sql) => {
  for (let c = 1; c <= n; c++) {
    sql.prepare("INSERT INTO colleges (id,university_id,slug,name_ar) VALUES (?,1,?,?)").run(c, "c" + c, "كلية رقم " + c);
    sql.prepare("INSERT INTO departments (id,college_id,name_ar) VALUES (?,?,?)").run(c * 10, c, "قسم حقيقي " + c);
    ["الأولى", "الثانية", "الثالثة"].forEach((name, i) => {
      const d = c * 10 + i + 1;
      sql.prepare("INSERT INTO departments (id,college_id,name_ar) VALUES (?,?,?)").run(d, c, "المرحلة " + name);
      sql.prepare("INSERT INTO stages (id,department_id,number) VALUES (?,?,?)").run(d * 10 + 1, d, i * 2 + 1);
      sql.prepare("INSERT INTO stages (id,department_id,number) VALUES (?,?,?)").run(d * 10 + 2, d, i * 2 + 2);
    });
  }
};

// الاستعلامات تكبر فقط بعدد الدفعات: IN بـ80 معرّفاً لكل استعلام، والكتابة بـ40 جملة لكل batch.
const chunks = (n, size) => Math.ceil(n / size);
// 2 كلية: 6 أقسام وهمية + 2 هدف = 8 معرّفات؛ 25 كلية: 75 + 25 = 100.
const readExtra = chunks(100, 80) - chunks(8, 80);

test("fixdepts preview: queries grow per IN chunk, not per fake department", async () => {
  const small = await setup(scaled(2)).call("GET");
  const large = await setup(scaled(25)).call("GET");
  assert.equal(large.body.colleges.length, 25);
  assert.equal(large.queries - small.queries, readExtra, `preview queries: ${small.queries} for 2 colleges vs ${large.queries} for 25`);
});

test("fixdepts apply: queries grow per batch, not per moved stage", async () => {
  const smallEnv = setup(scaled(2)), largeEnv = setup(scaled(25));
  const small = await smallEnv.call("POST"), large = await largeEnv.call("POST");
  assert.equal(large.body.moved_stages, 150);
  assert.equal(large.body.removed_fake_departments, 75);
  // 150 مقابل 12 نقلاً، و75 مقابل 6 حذفاً؛ وعدّ الاستخدام 3 استعلامات IN على 75 مقابل 6 معرّفات
  const extra = readExtra + (chunks(150, 40) - chunks(12, 40)) + (chunks(75, 40) - chunks(6, 40)) + 3 * (chunks(75, 80) - chunks(6, 80));
  assert.equal(large.queries - small.queries, extra, `apply queries: ${small.queries} for 2 colleges vs ${large.queries} for 25`);
  assert.equal(largeEnv.sql.prepare("SELECT COUNT(*) AS n FROM stages WHERE department_id % 10 = 0").get().n, 150);
});
