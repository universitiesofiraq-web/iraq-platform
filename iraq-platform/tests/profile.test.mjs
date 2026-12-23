import test from "node:test";
import assert from "node:assert/strict";
import { currentUser, handleAuth } from "../functions/_lib/auth.js";
import { handleProfile } from "../functions/_lib/profile.js";
import { streakOf } from "../functions/_lib/overview.js";
import { ideas, problem, usernameIds, usernamesOf } from "../functions/_lib/username.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const DAY = 864e5;
function setup() {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec("INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','s5@example.test','Ali Hassan','student',1,0),(6,'pw:karrar','pw-6@password.invalid','كرار','student',1,0)");
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  let clock = Date.now();
  const call = async (id, path, body) => { const r = await handleProfile(signedRequest(sql, path, id, body), env, { currentUser: (r, e) => currentUser(r, e), now: () => clock }); return { status: r.status, ...(await r.json()) }; };
  return { sql, env, call, tick: (ms) => { clock += ms; } };
}
const U = "/api/profile/username";

test("username rules, suggestions and reserved names", async () => {
  const bad = { ab: "short", ["a".padEnd(21, "b")]: "long", "علي": "chars", "9ali": "start", "a..b": "dots", "ali_": "dots", "dof.atna": "reserved", student4: "reserved", iraq: "reserved" };
  for (const [n, e] of Object.entries(bad)) assert.equal(problem(n), e === "chars" ? "chars" : e, n);
  assert.equal(problem("dofatna", true), "");
  assert.deepEqual(ideas("محمد", 12), ["st12", "st.12"]);
  const t = setup();
  assert.deepEqual((await t.call(5, U)).suggestions, ["ali.hassan", "ali_hassan", "alih"]);
  assert.equal((await t.call(5, U, { name: "Admin.x" })).error, "reserved");
  assert.equal((await t.call(1, U, { name: "admin.x" })).status, 200, "المشرف العام");
});

test("a username is unique, held for its owner after a change, and never another account's sign-in name", async () => {
  const t = setup();
  assert.equal((await t.call(5, U, { name: "@Ali.H" })).username, "ali.h");
  assert.equal((await t.call(3, U, { name: "ALI.H" })).error, "taken");
  assert.equal((await t.call(5, U, { name: "karrar" })).error, "taken", "اسم دخول حساب آخر");
  assert.equal((await t.call(6, U, { name: "karrar" })).status, 200, "صاحبه نفسه");
  assert.equal((await t.call(5, U, { name: "ali.hh" })).status, 200, "تصحيح خلال دقائق السماح");
  t.tick(3600000);
  assert.equal((await t.call(5, U, { name: "ali.new" })).status, 429);
  t.tick(8 * DAY);
  assert.equal((await t.call(5, U, { name: "ali.new" })).status, 200);
  assert.equal((await t.call(3, U, { name: "ali.hh" })).error, "taken", "محجوز 30 يوماً");
  t.tick(31 * DAY);
  assert.equal((await t.call(3, U, { name: "ali.hh" })).status, 200);
  assert.deepEqual(await usernameIds(t.env, "@ali"), [3, 5]);
  assert.deepEqual({ ...(await usernamesOf(t.env, [3, 5])) }, { 3: "ali.hh", 5: "ali.new" });
  const evil = await handleProfile(signedRequest(t.sql, U, 5, { name: "zzz1" }, "https://evil.test"), t.env, { currentUser });
  assert.equal(evil.status, 403);
});

test("overview returns only the caller's own numbers and his real place in the platform", async () => {
  const t = setup();
  assert.equal((await t.call(0, "/api/profile/overview")).status, 401);
  t.sql.exec("INSERT INTO user_profile(user_id,college_id,stage_id) VALUES (5,1,11),(3,2,21); INSERT INTO student_verification VALUES (5,11,2,1); INSERT INTO pdf_notes VALUES (5,'d1','ink:1','[1,2]',1),(5,'d1','ink:2','[1,2]',1),(3,'d2','ink:1','[1,2]',1); INSERT INTO my_files(id,user_id,name,size,chunks,got,ready,created) VALUES ('f1',5,'a',100,1,1,1,1),('f2',3,'b',500,1,1,1,1)");
  const o = await t.call(5, "/api/profile/overview");
  assert.deepEqual([o.study.university, o.study.college, o.study.department, o.study.stage, o.study.verified], ["جامعة الدليل", "كلية أولى", "قسم أول", 1, true]);
  assert.deepEqual([o.pdf, o.mine.files, o.mine.bytes, o.bank, o.league], [1, 1, 100, null, null]);
  const x = await t.call(3, "/api/profile/overview?user_id=5");
  assert.deepEqual([x.study.department, x.study.verified, x.mine.bytes], ["قسم ثان", false, 500]);
  t.sql.exec("DROP TABLE user_activity");
  assert.equal((await t.call(5, "/api/profile/overview")).activity, null, "قسم ناقص لا يُفشل الصفحة");
});

test("streak counts back from today, or from yesterday before today's first visit", () => {
  const now = Date.parse("2026-12-20T10:00:00Z");
  assert.equal(streakOf(["2026-12-18", "2026-12-19", "2026-12-20"], now), 3);
  assert.equal(streakOf(["2026-12-18", "2026-12-19"], now), 2);
  assert.equal(streakOf(["2026-12-17"], now), 0);
});

test("a tab left open on one account cannot write its data into the account now signed in", async () => {
  const { DB, sql } = database(); seedAcademic(sql);
  const put = (user) => {
    const base = signedRequest(sql, "/api/sync", 3, {});
    return handleAuth(new Request(base.url, { method: "PUT", headers: base.headers, body: JSON.stringify({ user, items: { "ms.fav": { v: ["x"], t: 5 } } }) }), { DB });
  };
  const stale = await put(2);
  assert.equal(stale.status, 409); assert.equal((await stale.json()).error, "account_changed");
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM user_data").get().n, 0);
  assert.equal((await put(3)).status, 200);
  assert.equal(sql.prepare("SELECT user_id FROM user_data").get().user_id, 3);
});
