/* مركز الحسابات وبلاغات المشكلات: الصلاحيات والعزل بين الأقسام وما لا يظهر أبداً. */
import test from "node:test";
import assert from "node:assert/strict";
import { handleAdminCenter, csvCell } from "../functions/_lib/admin_center.js";
import { handleProblemReports } from "../functions/_lib/problem_reports.js";
import { handleAuth } from "../functions/_lib/auth.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

/* 1 مشرف · 2 ممثل المرحلة 11 · 9 ممثل القسم 2 · 5 و6 طالبا المرحلة 11 · 7 المرحلة 12 · 8 القسم 2 */
function fx() {
  const { DB, sql } = database(); seedAcademic(sql);
  sql.exec(`DELETE FROM scopes; UPDATE users SET active=1, name='U'||id;
    INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','five@t','أحمد فاطمة','student',1,1),(6,'6','six@t','=cmd','student',1,1),(7,'7','seven@t','زينب','student',1,1),(8,'8','eight@t','عمر','student',1,1),(9,'9','nine@t','ممثل ثان','student',1,1);
    INSERT INTO user_profile (user_id,college_id,stage_id) VALUES (5,1,11),(6,1,11),(7,1,12),(8,2,21);
    INSERT INTO student_verification (user_id,stage_id,verified_by,verified_at) VALUES (5,11,1,1);
    INSERT INTO scopes (user_id,type,node_id,level) VALUES (2,'stage',11,'rep'),(9,'department',2,'rep'),(7,'department',1,'uploader');`);
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  const go = (handler, base) => async (who, path, body, origin, ip) => { const r = await handler(signedRequest(sql, base + path, who, body, origin), env, { ip }); return { status: r.status, d: r.headers.get("content-type").includes("json") ? await r.json() : await r.text() }; };
  return { sql, env, center: go(handleAdminCenter, "/api/admin/center/"), rep: go(handleProblemReports, "/api/problem-reports"), act: go(handleAdminCenter, "/api/activity") };
}
const idsOf = (r) => r.d.items.map((x) => x.id).sort();

test("القائمة: المشرف يرى الكل ويصفّي ويبحث في الخادم", async () => {
  const f = fx();
  const all = await f.center(1, "accounts"); assert.equal(all.d.total, 9); assert.equal(all.d.full, true); assert.ok(all.d.items[0].email);
  assert.deepEqual(idsOf(await f.center(1, "accounts?role=rep")), [2, 9]); assert.deepEqual(idsOf(await f.center(1, "accounts?role=uploader")), [7]); assert.deepEqual(idsOf(await f.center(1, "accounts?role=admin")), [1]);
  assert.deepEqual(idsOf(await f.center(1, "accounts?type=department&id=2")), [8]);
  assert.deepEqual(idsOf(await f.center(1, "accounts?q=" + encodeURIComponent("احمد فاطمه"))), [5]); assert.deepEqual(idsOf(await f.center(1, "accounts?q=%25")), []); assert.deepEqual(idsOf(await f.center(1, "accounts?q=EIGHT")), [8]);
  assert.deepEqual(idsOf(await f.center(1, "accounts?membership=verified")), [5]);
  f.sql.exec("UPDATE users SET active=0 WHERE id=8"); assert.deepEqual(idsOf(await f.center(1, "accounts?status=suspended")), [8]);
});

test("الممثل: طلاب نطاقه فقط، بلا بريد ولا نشاط مفصّل، ولا أي فعل آخر", async () => {
  const f = fx();
  const r = await f.center(2, "accounts?type=stage&id=11"); assert.deepEqual(idsOf(r), [5, 6]);
  assert.deepEqual(Object.keys(r.d.items[0]).sort(), ["avatar_at", "department", "id", "last_day", "name", "stage", "verified"]);
  assert.deepEqual(idsOf(await f.center(2, "accounts?type=stage&id=11&q=five")), [], "البحث بالبريد لا يعمل للممثل");
  for (const p of ["accounts", "accounts?type=stage&id=12", "accounts?type=department&id=1", "accounts?type=stage&id=21", "account?user_id=5", "account?user_id=5&type=stage&id=12", "stats", "audit", "export", "export?type=stage&id=11", "push"]) assert.equal((await f.center(2, p)).status, 403, p);
  assert.equal((await f.center(2, "account?user_id=8&type=stage&id=11")).status, 404); assert.equal((await f.center(2, "account?user_id=7&type=stage&id=11")).status, 404);
  assert.deepEqual(Object.keys((await f.center(2, "account?user_id=5&type=stage&id=11")).d).sort(), ["account", "full", "ok"]);
  assert.deepEqual(idsOf(await f.center(9, "accounts?type=department&id=2")), [8]); assert.equal((await f.center(9, "accounts?type=department&id=1")).status, 403);
  assert.equal((await f.center(2, "signout", { id: 5 })).status, 403);
  for (const who of [5, 7]) assert.equal((await f.center(who, "accounts?type=stage&id=11")).status, 403);
  assert.equal((await f.center(0, "accounts")).status, 401);
});

test("النشاط: الوقت بين نبضتين متتاليتين فقط، والتكرار لا يزيده", async () => {
  const f = fx(), real = Date.now; let t = Date.UTC(2026, 11, 1, 9);
  try {
    Date.now = () => t; const at = async (ms, mode) => { t += ms; signedRequest(f.sql, "/", 5); assert.equal((await f.act(5, "", { mode })).status, 200); };
    await at(0, "site"); await at(10000, "site"); await at(290000, "study"); await at(1000, "study"); await at(3600000, "site"); await at(300000, "site");
    assert.deepEqual({ ...f.sql.prepare("SELECT site_s,study_s FROM user_activity WHERE user_id=5").get() }, { site_s: 600, study_s: 300 });
    assert.equal((await f.act(0, "", {})).status, 401); assert.equal((await f.act(5, "", {}, "https://evil.test")).status, 403);
  } finally { Date.now = real; }
});

test("التفاصيل: أعداد وتواريخ، ولا درجة ولا رسالة ولا نص كتبه الطالب", async () => {
  const f = fx();
  f.sql.exec(`INSERT INTO user_data (user_id,k,v,t) VALUES (5,'ms.read','{"s11":[1,2],"s12":[3]}',1),(5,'ms.tasks','[{"t":"SECRET-TASK"}]',1);
    INSERT INTO dm_messages (sender_id,a_id,b_id,body,created_at) VALUES (5,5,6,'SECRET-DM',1); INSERT INTO pdf_notes (user_id,doc,k,d,t) VALUES (5,'d','ink:1','SECRET-NOTE',1);`);
  const r = await f.center(1, "account?user_id=5"); assert.equal(r.status, 200);
  assert.deepEqual(r.d.counts, { sessions: 0, devices: 0, lectures: 3, notes: 1 }); assert.doesNotMatch(JSON.stringify(r.d), /SECRET|grade/i);
  assert.equal((await f.center(1, "account?user_id=999")).status, 404);
  assert.equal((await f.center(1, "account?user_id=2")).d.scopes[0].label.includes("المرحلة"), true);
});

test("إنهاء الجلسات والسجل والتصدير", async () => {
  const f = fx(); await f.act(5, "", {});
  assert.equal((await f.center(1, "signout", { id: 5 })).d.ended, 1); assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM sessions WHERE user_id=5").get().n, 0);
  f.sql.exec("INSERT INTO global_admins VALUES (8,1,1,1)");
  assert.equal((await f.center(8, "signout", { id: 1 })).status, 409, "المفوَّض لا يُخرج المالك");
  const e = await f.center(1, "export?q=cmd"); assert.match(e.d, /"'=cmd"/); assert.equal(csvCell('a"b'), '"a""b"'); assert.doesNotMatch(e.d, /five@t/);
  assert.equal((await handleAuth(signedRequest(f.sql, "/api/auth/user", 1, { id: 6, active: false }), f.env)).status, 200);
  assert.deepEqual((await f.center(1, "audit")).d.items.map((x) => x.action), ["account_suspended", "export", "signout_all"]);
  const s = await f.center(1, "stats"); assert.equal(s.d.accounts, 9); assert.equal(s.d.suspended, 1); assert.equal(s.d.week, 1);
});

test("إشعار المجموعة: النطاق في الخادم، والمؤكَّدون فقط، وبلا مفاتيح رسالة صادقة", async () => {
  const f = fx(); assert.equal((await f.center(1, "notify", { title: "x" })).status, 503);
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  f.env.VAPID_PUBLIC_KEY = Buffer.from(await crypto.subtle.exportKey("raw", kp.publicKey)).toString("base64url"); f.env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey("jwk", kp.privateKey)).d;
  for (const u of [5, 6, 7, 8]) f.sql.exec(`INSERT INTO sessions VALUES ('h${u}',${u},99999999999999); INSERT INTO push_subs (endpoint,p256dh,auth,user_id,session_hash,created_at) VALUES ('https://fcm.googleapis.com/${u}','a','b',${u},'h${u}',1)`);
  const pre = async (who, b) => (await f.center(who, "notify", { title: "x", preview: true, ...b }));
  assert.equal((await pre(1, {})).d.devices, 4); assert.equal((await pre(2, { type: "stage", id: 11 })).d.devices, 1); assert.equal((await pre(1, { user_id: 8 })).d.devices, 1);
  for (const b of [{}, { type: "stage", id: 12 }, { type: "department", id: 1 }, { user_id: 5 }, { type: "stage", id: 11, user_id: 8 }]) assert.equal((await pre(2, b)).status, 403, JSON.stringify(b));
});

test("البلاغ: المكان من الخادم، والحد، والزائر بلا عنوان محفوظ", async () => {
  const f = fx();
  assert.equal((await f.rep(5, "", { category: "content", body: "ملف ناقص", stage_id: 21, page: "https://x.test/course.html?id=s11&inv=SECRET" })).status, 200);
  const r = f.sql.prepare("SELECT * FROM problem_reports").get(); assert.equal(r.stage_id, 11); assert.equal(r.department_id, 1); assert.equal(r.page, "/course.html?id=s11"); assert.equal(r.ip_hash, null);
  assert.equal((await f.rep(5, "", { body: "abc" })).d.error, "too_short"); assert.equal((await f.rep(5, "", { body: "صحيح هنا" }, "https://evil.test")).status, 403);
  for (let i = 0; i < 4; i++) await f.rep(5, "", { body: "بلاغ رقم " + i });
  assert.equal((await f.rep(5, "", { body: "زائد عن الحد" })).status, 429);
  const g = await Promise.all(Array.from({ length: 8 }, () => f.rep(0, "", { body: "زائر يكتب" }, undefined, "10.0.0.1"))); assert.equal(g.filter((x) => x.status === 200).length, 5);
  assert.equal((await f.rep(0, "", { body: "زائر آخر" }, undefined, "10.0.0.2")).status, 200); assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM problem_reports").all()), /10\.0\.0/);
  f.sql.exec("UPDATE problem_reports SET created_at=1 WHERE ip_hash IS NOT NULL"); await f.rep(6, "", { body: "ينظف القديم" }); assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM problem_reports WHERE ip_hash IS NOT NULL").get().n, 0);
});

test("من يقرأ البلاغ: الممثل لمحتوى نطاقه فقط وبلا هوية، والرد يصل لصاحبه", async () => {
  const f = fx();
  const mk = async (who, category) => (await f.rep(who, "", { category, body: "نص البلاغ " + who + category, contact: "077-CONTACT" })).d.id;
  const a = await mk(5, "content"), staff = await mk(5, "staff"), b = await mk(7, "content"), c = await mk(8, "content");
  const r = await f.rep(2, "/admin?type=stage&id=11"); assert.deepEqual(idsOf(r), [a]); assert.equal(r.d.full, false); assert.deepEqual(r.d.counts, { open: 1, done: 0 });
  assert.doesNotMatch(JSON.stringify(r.d), /CONTACT|five@t|أحمد|user_id/);
  assert.equal((await f.rep(2, "/admin")).status, 403); assert.equal((await f.rep(2, "/admin?type=stage&id=12")).status, 403); assert.equal((await f.rep(5, "/admin?type=stage&id=11")).status, 403);
  for (const id of [staff, b, c]) assert.equal((await f.rep(2, "/admin/update", { id, status: "done" })).status, 404);
  assert.equal((await f.rep(5, "/admin/update", { id: a, status: "done" })).status, 403); assert.equal((await f.rep(2, "/admin/delete", { id: a })).status, 403);
  assert.equal((await f.rep(2, "/admin/update", { id: a, note: "أُضيف الملف", status: "done" })).status, 200);
  assert.deepEqual((await f.rep(5, "/mine")).d.items.map((x) => [x.id, x.status, x.note]), [[staff, "open", ""], [a, "done", "أُضيف الملف"]]);
  assert.deepEqual((await f.rep(7, "/mine")).d.items.map((x) => x.id), [b]);
  assert.deepEqual(idsOf(await f.rep(1, "/admin?status=open")), [staff, b, c]); assert.equal((await f.rep(1, "/admin")).d.items.at(-1).email, "five@t"); assert.deepEqual(idsOf(await f.rep(9, "/admin?type=department&id=2")), [c]);
  assert.equal((await f.rep(1, "/admin/delete", { id: c })).status, 200); assert.equal((await f.rep(8, "/mine")).d.items.length, 0);
  // حذف الحساب يجهّل بلاغاته
  assert.equal((await handleAuth(signedRequest(f.sql, "/api/auth/delete", 5, { confirm: "DELETE" }), f.env)).status, 200);
  assert.deepEqual({ ...f.sql.prepare("SELECT user_id,name,contact,ua FROM problem_reports WHERE id=?").get(a) }, { user_id: null, name: null, contact: null, ua: null });
});
