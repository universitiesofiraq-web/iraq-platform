// تعديل المواد وإخفاؤها وحذفها: الصلاحية، اختفاؤها من كل واجهات الطالب، وبقاؤها للمسؤول، وحذف ملفاتها.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";
import { onRequest } from "../functions/api/[[path]].js";
import { onRequestGet as platform } from "../functions/api/platform.js";
import { d1Manifest, resetManifestCache } from "../functions/_lib/d1manifest.js";

const F = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// 2 ممثل جامعة 1 · 3 طالب · 10 ممثل المرحلة 11 · 11 رافع القسم 1 · 12 ممثل القسم 2
async function setup(files = 1) {
  resetManifestCache();
  const { DB, sql } = database(); seedAcademic(sql);
  sql.exec(readFileSync(new URL("../migrations/qb/0001_question_bank.sql", import.meta.url), "utf8"));
  sql.exec(`INSERT INTO users (id,google_sub,email,name,active,created_at) VALUES (10,'g10','a@e.t','ممثل',1,0),(11,'g11','b@e.t','رافع',1,0),(12,'g12','c@e.t','خارجي',1,0);
    INSERT INTO scopes (user_id,type,node_id,level) VALUES (10,'stage',11,'rep'),(11,'department',1,'uploader'),(12,'department',2,'rep');
    INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1),(2,'active',1,1,1,1);`);
  const m = new Map(), LECTURES = { async get(k, t) { const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; }, async getWithMetadata(k) { return { value: m.get(k) ?? null, metadata: {} }; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } };
  const env = { DB, LECTURES, ADMIN_EMAILS: "owner@example.test", QB_ENABLED: "1" };
  await d1Manifest(DB, LECTURES).update((l) => l.concat(Array.from({ length: files }, (_, i) => ({ id: F(i + 1), kind: "file", type: "lecture", courseId: "s11", number: i + 1, title: "t", label: "l", size: 3, chunks: 1, added: "2026-01-01" }))));
  for (let i = 0; i < files; i++) m.set(`chunks/${F(i + 1)}/000`, new Uint8Array([1, 2, 3]).buffer);
  const api = async (who, path, body, origin) => { const r = await onRequest({ request: signedRequest(sql, "/api/" + path, who, body, origin), env }); const t = await r.text(); try { return { s: r.status, d: JSON.parse(t) }; } catch { return { s: r.status, d: t }; } };
  const plat = async () => (await (await platform({ request: new Request("https://example.test/api/platform?dept=1"), env })).json()).courses.map((c) => c.id);
  return { sql, api, plat, m };
}

test("الصلاحية: ممثل المرحلة ومن فوقه فقط", async () => {
  const { api, sql } = await setup();
  for (const who of [3, 11, 12]) for (const p of ["subjectedit", "subjecthide", "subjectdelete"]) assert.equal((await api(who, "catalog/" + p, { id: 11, name_ar: "x", hidden: true, confirm: true })).s, 403, who + p);
  assert.equal((await api(10, "catalog/subjecthide", { id: 12, hidden: true })).s, 403, "مرحلة أخرى");
  assert.equal((await api(10, "catalog/subjecthide", { id: 11, hidden: true }, "https://evil.test")).s, 403);
  assert.equal((await api(10, "catalog/subjectedit", { id: 11, name_ar: "  " })).s, 400);
  assert.equal((await api(10, "catalog/subjectedit", { id: 11, name_ar: " الاسم  الجديد ", name_en: "New", professor: "" })).s, 200);
  assert.deepEqual({ ...sql.prepare("SELECT name_ar,name_en,professor FROM subjects WHERE id=11").get() }, { name_ar: "الاسم الجديد", name_en: "New", professor: null });
});

test("الإخفاء يزيلها من كل واجهات الطالب ويبقيها للمسؤول، والإظهار يعيدها مع ملفاتها", async () => {
  const { api, plat, sql } = await setup();
  sql.exec("INSERT INTO qb_quizzes (subject_id,title,status,created_by,created_at,updated_at) VALUES (11,'q','published',1,0,0)");
  const student = async () => ({
    platform: (await plat()).includes("s11"), list: (await api(3, "catalog/subjects?department_id=1")).d.items.some((x) => x.id === 11),
    search: (await api(3, "catalog/search?q=" + encodeURIComponent("مادة أولى"))).d.items.length > 0, one: (await api(3, "catalog/subject?id=11")).s === 200,
    uploads: (await api(3, "uploads")).d.items.length > 0, file: (await api(3, "file/" + F(1))).s === 200,
    qb: (await api(3, "qb/subjects")).d.subjects.length > 0
  });
  const all = (v) => ({ platform: v, list: v, search: v, one: v, uploads: v, file: v, qb: v });
  assert.deepEqual(await student(), all(true));
  assert.equal((await api(10, "catalog/subjecthide", { id: 11, hidden: true })).s, 200);
  assert.deepEqual(await student(), all(false));
  assert.equal((await api(0, "catalog/subject?id=11")).s, 404);
  const own = await api(10, "catalog/subject?id=11"); assert.equal(own.s, 200); assert.equal(own.d.item.hidden, true);
  assert.equal((await api(12, "catalog/subject?id=11")).s, 404, "مسؤول قسم آخر");
  assert.equal((await api(10, "file/" + F(1))).s, 200);
  assert.equal((await api(10, "upload-options?subject_id=11")).d.items[0].hidden, true);
  assert.ok((await plat()).includes("s12"), "المواد الأخرى باقية");
  await api(10, "catalog/subjecthide", { id: 11, hidden: false });
  assert.deepEqual(await student(), all(true));
});

test("الحذف: بتأكيد، وعلى دفعات، ويمسح الملفات، ولا يمس بقية المواد", async () => {
  const { api, sql, m } = await setup(7);
  assert.equal((await api(10, "catalog/subjectdelete", { id: 11 })).s, 400);
  const first = await api(10, "catalog/subjectdelete", { id: 11, confirm: true });
  assert.deepEqual([first.d.done, first.d.left], [false, 2]);
  assert.ok(sql.prepare("SELECT 1 FROM hidden_subjects WHERE subject_id=11").get(), "مخفية أثناء الحذف");
  assert.equal((await api(10, "catalog/subjectdelete", { id: 11, confirm: true })).d.done, true);
  assert.equal(m.size, 0); assert.equal(sql.prepare("SELECT COUNT(*) n FROM upload_manifest").get().n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM hidden_subjects").get().n, 0); assert.ok(sql.prepare("SELECT 1 FROM subjects WHERE id=12").get());
});

test("مادة مرتبطة بسجلات أخرى لا تُحذف وتبقى مخفية", async () => {
  const { api, sql } = await setup(0);
  sql.exec("INSERT INTO lectures (subject_id,number,title) VALUES (11,1,'x')");
  const r = await api(10, "catalog/subjectdelete", { id: 11, confirm: true });
  assert.equal(r.s, 409); assert.equal(r.d.error, "in_use"); assert.ok(sql.prepare("SELECT 1 FROM subjects WHERE id=11").get());
});
