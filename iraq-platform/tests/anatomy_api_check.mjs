// node --no-warnings tests/anatomy_api_check.mjs — «مختبر التشريح»: حفظ التقدّم في الحساب واستعادته (D1 وهمية، بيانات وهمية).
import { readFileSync } from "node:fs";
import { handleAuth } from "../functions/_lib/auth.js";
import { handleAnatomy } from "../functions/_lib/anatomy.js";
import { createMockD1 } from "./mock_d1.mjs";
import { mint, fakeFetch, CLIENT_ID } from "./google_token.mjs";

let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const env = { DB: createMockD1(), GOOGLE_CLIENT_ID: CLIENT_ID, ADMIN_EMAILS: "boss@x.com" };
for (const f of ["0003_multi_university", "0013_student_verification", "0029_anatomy"]) env.DB._db.exec(readFileSync(new URL("../migrations/" + f + ".sql", import.meta.url), "utf8"));
env.DB._db.exec("INSERT INTO universities (id, slug, name_ar) VALUES (1,'u','جامعة'); INSERT INTO colleges (id, university_id, slug, name_ar) VALUES (1,1,'medicine','كلية الطب'),(2,1,'dentistry','كلية طب الأسنان'),(3,1,'x1','كلية الطب'); INSERT INTO departments (id, college_id, name_ar) VALUES (1,1,'طب عام'),(2,2,'أسنان'),(3,3,'طب'); INSERT INTO stages (id, department_id, number) VALUES (1,1,1),(2,2,1),(3,3,1),(4,1,2);");
const O = "https://medixa.test";
const call = async (method, path, body, cookie, headers = {}) => {
  const h = { "content-type": "application/json", origin: O, ...(cookie ? { cookie } : {}), ...headers };
  const req = new Request(O + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const res = path.startsWith("/api/auth") ? await handleAuth(req, env, { fetch: fakeFetch }) : await handleAnatomy(req, env);
  const sc = res.headers.get("set-cookie");
  return { status: res.status, body: await res.json().catch(() => ({})), cookie: sc ? sc.split(";")[0] : null };
};
const STAGE_OF = { 1: 1, 2: 2, 3: 3 };
const login = async (sub, email, college, verified = true) => {
  const c = (await call("POST", "/api/auth/google", { credential: await mint({ sub, email }) })).cookie;
  if (college) { const u = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first(); await env.DB.prepare("INSERT OR REPLACE INTO user_profile (user_id, college_id, stage_id) VALUES (?, ?, ?)").bind(u.id, college, STAGE_OF[college]).run(); if (verified) await env.DB.prepare("INSERT OR REPLACE INTO student_verification (user_id, stage_id, verified_by, verified_at) VALUES (?, ?, ?, 1)").bind(u.id, STAGE_OF[college], u.id).run(); }
  return c;
};

ok(await handleAnatomy(new Request(O + "/api/other"), env) === null, "other paths ignored");
ok((await call("GET", "/api/anatomy/progress")).status === 401, "guest → 401");

const FIX = JSON.parse(readFileSync(new URL("./fixtures/anatomy_progress_v1.json", import.meta.url), "utf8"));
const a1 = await login("sub-anat-1", "alpha@x.com", 1); // الجهاز الأول (كلية الطب)
ok(!!a1, "login device 1");
let r = await call("GET", "/api/anatomy/progress", null, a1);
ok(r.status === 200 && r.body.snapshot === null && r.body.revision === 0, "empty at start");
r = await call("PUT", "/api/anatomy/progress", { snapshot: FIX, revision: 0 }, a1);
ok(r.status === 200 && r.body.revision === 1, "first save → revision 1");

const a2 = await login("sub-anat-1", "alpha@x.com"); // جلسة ثانية للحساب نفسه
ok(a2 && a2 !== a1, "second session");
r = await call("GET", "/api/anatomy/progress", null, a2);
ok(r.status === 200 && JSON.stringify(r.body.snapshot) === JSON.stringify(FIX) && r.body.revision === 1, "second session restores the same progress");

const next = structuredClone(FIX); next.regions.hand.levels[1] = { clearedOn: "2026-12-05", stars: [true, false, false] };
r = await call("PUT", "/api/anatomy/progress", { snapshot: next, revision: 1 }, a2);
ok(r.status === 200 && r.body.revision === 2, "update with current revision");
r = await call("PUT", "/api/anatomy/progress", { snapshot: FIX, revision: 1 }, a1);
ok(r.status === 409, "stale device → 409, nothing overwritten");
r = await call("GET", "/api/anatomy/progress", null, a1);
ok(r.body.snapshot.regions.hand.levels[1].clearedOn === "2026-12-05", "newer progress kept");

const b = await login("sub-anat-2", "beta@x.com", 3); // اسم الكلية «كلية الطب» بوسم مختلف
r = await call("GET", "/api/anatomy/progress", null, b);
ok(r.body.snapshot === null, "another student sees nothing of alpha");

ok((await call("PUT", "/api/anatomy/progress", { snapshot: FIX, revision: 0 }, b, { origin: "https://evil.test" })).status === 403, "cross-origin PUT → 403");
ok((await call("PUT", "/api/anatomy/progress", { snapshot: { regions: [] }, revision: 0 }, b)).status === 400, "bad snapshot → 400");
const big = { regions: { x: { pad: "x".repeat(260000) } } };
ok((await call("PUT", "/api/anatomy/progress", { snapshot: big, revision: 0 }, b)).status === 413, "too large → 413");

// تقييد الطب فقط
ok((await call("GET", "/api/anatomy/access")).status === 401, "guest access → 401");
ok((await call("GET", "/api/anatomy/access", null, a1)).body.ok === true, "medicine (slug) allowed");
ok((await call("GET", "/api/anatomy/access", null, b)).body.ok === true, "medicine (name) allowed");
const dent = await login("sub-anat-3", "dent@x.com", 2);
for (const [m, p2] of [["GET", "/api/anatomy/access"], ["GET", "/api/anatomy/progress"]]) ok((await call(m, p2, null, dent)).status === 403, "dentistry blocked " + p2);
ok((await call("PUT", "/api/anatomy/progress", { snapshot: FIX, revision: 0 }, dent)).status === 403, "dentistry cannot save");
const none = await login("sub-anat-4", "none@x.com");
ok((await call("GET", "/api/anatomy/access", null, none)).status === 403, "no college → 403");
// الاختيار الذاتي لا يكفي: طالب اختار «الطب» ولم يؤكده ممثل لا يفتح المختبر ولا يحفظ فيه
const fake = await login("sub-anat-6", "fake@x.com", 1, false);
r = await call("GET", "/api/anatomy/access", null, fake);
ok(r.status === 403 && r.body.error === "confirmation_required", "self-selected medicine without rep confirmation → confirmation_required");
ok((await call("GET", "/api/anatomy/progress", null, fake)).status === 403, "unconfirmed cannot read progress");
ok((await call("PUT", "/api/anatomy/progress", { snapshot: FIX, revision: 0 }, fake)).status === 403, "unconfirmed cannot save");
{ const u = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind("fake@x.com").first();
  await env.DB.prepare("INSERT INTO student_verification (user_id, stage_id, verified_by, verified_at) VALUES (?, 1, ?, 1)").bind(u.id, u.id).run();
  ok((await call("GET", "/api/anatomy/access", null, fake)).body.ok === true, "rep confirmation opens the lab");
  await env.DB.prepare("UPDATE user_profile SET stage_id = 4 WHERE user_id = ?").bind(u.id).run();
  ok((await call("GET", "/api/anatomy/access", null, fake)).body.error === "confirmation_required", "confirmation is void after changing stage"); }
r = await call("GET", "/api/anatomy/access", null, dent);
ok(r.body.error === "medicine_only", "dentistry reports medicine_only");
const boss = await login("sub-anat-5", "boss@x.com");
ok((await call("GET", "/api/anatomy/access", null, boss)).body.ok === true, "admin allowed");

console.log(fails ? `ANATOMY API FAILED: ${fails}/${n}` : `ANATOMY API OK: ${n} checks`);
process.exit(fails ? 1 : 0);
