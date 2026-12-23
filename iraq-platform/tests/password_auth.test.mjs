// الدخول بكلمة المرور بجانب Google: البريد المكتوب غير مُتحقَّق منه ولا يمنح أي صلاحية ولا يمس حساب غيره.
import test from "node:test";
import assert from "node:assert/strict";
import { handleAuth, currentUser } from "../functions/_lib/auth.js";
import { isAdminUser, isGlobalAdmin, policy } from "../functions/_lib/scope.js";
import { handleAdminWorkspace } from "../functions/_lib/admin-workspace.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";
import { mint, fakeFetch, CLIENT_ID } from "./google_token.mjs";

const O = "https://example.test", PW = "سر طويل 2026";
const cookieOf = (res) => ((res.headers.get("set-cookie") || "").match(/ms_session=([0-9a-f]{64})/) || [])[1] || "";

async function setup() {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB, GOOGLE_CLIENT_ID: CLIENT_ID, ADMIN_EMAILS: "owner@example.test, boss@example.test" };
  let clock = Date.now();
  const call = (path, body, { cookie, ip = "1.1.1.1", origin = O, headers = {} } = {}) => handleAuth(new Request(O + path, {
    method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(origin ? { origin } : {}), ...(cookie ? { cookie: "ms_session=" + cookie } : {}), ...headers }
  }), env, { ip, now: () => clock, fetch: fakeFetch });
  const as = (id, path, body) => handleAuth(signedRequest(sql, path, id, body), env);
  const google = async (sub, email, name = "طالب Google") => call("/api/auth/google", { credential: await mint({ sub, email, name }) });
  const register = (login, password = PW, name = "طالب جديد", o) => call("/api/auth/register", { login, password, name }, o);
  const login = (login, password = PW, o) => call("/api/auth/login", { login, password }, o);
  const me = async (cookie) => (await (await call("/api/auth/me", undefined, { cookie })).json()).user;
  return { env, sql, call, as, google, register, login, me, tick: (ms) => { clock += ms; } };
}

test("register, sign in, and what the account sees about itself", async () => {
  const t = await setup();
  const r = await t.register("Ali.Kareem");
  assert.equal(r.status, 200);
  const u = await t.me(cookieOf(r));
  assert.deepEqual([u.method, u.login, u.email, u.role, u.admin], ["password", "ali.kareem", "", "student", false]);
  assert.equal((await t.login("ALI.KAREEM ")).status, 200);
  const row = t.sql.prepare("SELECT * FROM password_credentials").get();
  assert.equal(row.iterations, 100000);
  assert.ok(row.hash.length === 64 && row.salt.length === 32 && !JSON.stringify(row).includes(PW));
  for (const [l, p, n, e] of [["ab", PW, "علي", "bad_login"], ["x y@z.com", PW, "علي", "bad_login"], ["a@b.invalid", PW, "علي", "bad_login"], ["omar1", "short", "علي", "weak_password"],
    ["omar1", "12345678", "علي", "common_password"], ["omar12345", "omar12345", "علي", "common_password"], ["omar1", PW, "ع", "bad_name"]]) {
    const x = await t.register(l, p, n);
    assert.equal(x.status, 400); assert.equal((await x.json()).error, e, l + "/" + p);
  }
});

test("an unverified email never becomes admin, even when ADMIN_EMAILS changes later", async () => {
  const t = await setup();
  const refused = await t.register("Boss@example.test");
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error, "login_taken");
  const ok = await t.register("later@example.test");
  assert.equal(ok.status, 200);
  t.env.ADMIN_EMAILS += ", later@example.test";
  const u = await currentUser(new Request(O, { headers: { cookie: "ms_session=" + cookieOf(ok) } }), t.env);
  assert.match(u.email, /^pw-\d+@password\.invalid$/);
  assert.equal(isAdminUser(u, t.env), false);
  assert.equal(await isGlobalAdmin(u, t.env), false);
  t.env.ADMIN_EMAILS += ", " + u.email;
  assert.equal(isAdminUser(u, t.env), false, "العنوان الداخلي لا يمنح شيئاً حتى لو كُتب في الإعداد");
  assert.equal((await t.call("/api/auth/users", undefined, { cookie: cookieOf(ok) })).status, 403);
  assert.equal((await t.call("/api/auth/global-admins", undefined, { cookie: cookieOf(ok) })).status, 403);
  const grant = await t.as(1, "/api/auth/global-admins", { user_id: u.id, action: "grant" });
  assert.equal(grant.status, 409, "لا تفويض عام لحساب كلمة مرور");
});

test("assigning a representative by email never reaches a password account that typed that email", async () => {
  const t = await setup();
  const r = await t.register("newrep@example.test");
  const id = (await t.me(cookieOf(r))).id;
  assert.equal((await t.as(1, "/api/auth/scope", { email: "newrep@example.test", type: "department", id: 1, level: "rep", action: "add" })).status, 404);
  await handleAdminWorkspace(signedRequest(t.sql, "/api/admin/stage-rep", 1, { stage_id: 11, expected_user_id: 0, user_email: "newrep@example.test" }), t.env);
  assert.equal(t.sql.prepare("SELECT COUNT(*) n FROM scopes WHERE user_id=?").get(id).n, 0);
  assert.equal((await policy(t.env, { id, email: "", active: 1 })).scopes.length, 0);
});

test("password and Google accounts with the same address never mix, in either order", async () => {
  const t = await setup();
  // حساب Google قائم: لا يُسجَّل بريده ولا يُدخل إليه بكلمة مرور، والرد لا يميّز السبب
  assert.equal((await t.google("g-1", "sara@example.test")).status, 200);
  assert.deepEqual(await (await t.register("sara@example.test")).json(), { ok: false, error: "login_taken" });
  assert.equal((await t.login("sara@example.test")).status, 401);
  // العكس: مهاجم سجّل البريد أولاً، ثم دخل صاحبه الحقيقي عبر Google
  const attacker = await t.register("victim@example.test", PW, "مهاجم");
  const attackerId = (await t.me(cookieOf(attacker))).id;
  await t.call("/api/sync", undefined, { cookie: cookieOf(attacker) });
  t.sql.prepare("INSERT INTO user_data(user_id,k,v,t) VALUES(?,'ms.fav','[\"x\"]',1)").run(attackerId);
  const owner = await t.google("g-2", "victim@example.test", "الضحية");
  const real = await t.me(cookieOf(owner));
  assert.notEqual(real.id, attackerId);
  assert.equal(real.method, "google");
  assert.deepEqual((await (await t.call("/api/sync", undefined, { cookie: cookieOf(owner) })).json()).data, {});
  assert.equal((await t.me(cookieOf(attacker))).id, attackerId, "جلسة المهاجم تبقى على حسابه هو");
  const again = await t.login("victim@example.test");
  assert.equal((await t.me(cookieOf(again))).id, attackerId, "كلمة المرور لا تفتح حساب Google");
  assert.equal(t.sql.prepare("SELECT COUNT(*) n FROM users WHERE email='victim@example.test'").get().n, 1);
});

test("wrong login and wrong password look the same; attempts are limited per account and per address", async () => {
  const t = await setup();
  await t.register("mariam");
  const a = await t.login("mariam", "wrong password"), b = await t.login("nobody", "wrong password");
  assert.deepEqual([a.status, await a.text()], [b.status, await b.text()]);
  for (let i = 0; i < 7; i++) assert.equal((await t.login("mariam", "wrong " + i)).status, 401);
  assert.equal((await t.login("mariam")).status, 429, "الصحيحة أيضاً مرفوضة بعد الحد");
  assert.equal((await t.login("mariam", PW, { ip: "2.2.2.2" })).status, 200, "صاحب الحساب من شبكة أخرى لا يُقفل عليه");
  t.tick(16 * 60000);
  assert.equal((await t.login("mariam")).status, 200, "ينتهي الحد بعد ربع ساعة");
  // هجوم موزّع على حساب واحد
  let blocked = 0;
  for (let i = 0; i < 45; i++) if ((await t.login("mariam", "no", { ip: "9.9.9." + i })).status === 429) blocked++;
  assert.equal(blocked, 5);
  // محاولات متزامنة لا تتجاوز الحد
  t.tick(16 * 60000);
  const many = await Promise.all(Array.from({ length: 20 }, () => t.login("mariam", "no", { ip: "7.7.7.7" })));
  assert.equal(many.filter((r) => r.status === 401).length, 8);
  // لا يُحفظ عنوان الشبكة ولا الاسم في جدول المحاولات
  assert.ok(t.sql.prepare("SELECT k FROM pw_attempts").all().every((r) => /^[0-9a-f]{64}$/.test(r.k)));
});

test("mass registration from one address is limited, and concurrent sign-ups cannot share a login", async () => {
  const t = await setup();
  const two = await Promise.all([t.register("twins"), t.register("twins")]);
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
  let last = 0;
  for (let i = 0; i < 30; i++) last = (await t.call("/api/auth/register", { login: "twins", password: PW, name: "علي" })).status;
  assert.equal(last, 429);
});

test("the owner changes the password: current one required, every other session ends", async () => {
  const t = await setup();
  const first = cookieOf(await t.register("hussein")), second = cookieOf(await t.login("hussein"));
  const change = (body, cookie = first) => t.call("/api/auth/password", body, { cookie });
  assert.equal((await change({ current: "bad", next: "كلمة أخرى 1" })).status, 403);
  assert.equal((await (await change({ current: PW, next: PW })).json()).error, "same_password");
  assert.equal((await (await change({ current: PW, next: "short" })).json()).error, "weak_password");
  const ok = await change({ current: PW, next: "كلمة أخرى 1" });
  assert.equal(ok.status, 200);
  assert.equal(await t.me(second), undefined);
  assert.equal(await t.me(first), undefined, "الجلسة القديمة نفسها استُبدلت");
  assert.equal((await t.me(cookieOf(ok))).login, "hussein");
  assert.equal((await t.login("hussein")).status, 401);
  assert.equal((await t.login("hussein", "كلمة أخرى 1")).status, 200);
  assert.equal((await t.as(3, "/api/auth/password", { current: "x", next: "كلمة أخرى 1" })).status, 400, "حساب Google بلا كلمة مرور");
});

test("forgotten password: only a global admin resets it, sessions end, and the student must change it", async () => {
  const t = await setup();
  const c = cookieOf(await t.register("zainab")), id = (await t.me(c)).id;
  t.sql.prepare("INSERT INTO user_profile(user_id,college_id,stage_id) VALUES(?,1,11)").run(id);
  assert.equal((await t.as(2, "/api/auth/password/reset", { id })).status, 403, "ممثل الجامعة لا يفتح حساب طالب");
  assert.equal((await t.as(1, "/api/auth/password/reset", { id: 3 })).status, 409, "حساب Google");
  const r = await t.as(1, "/api/auth/password/reset", { id }), d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.login, "zainab"); assert.equal(d.temp.length, 12);
  assert.equal(await t.me(c), undefined);
  assert.equal((await t.login("zainab")).status, 401);
  const inn = await t.login("zainab", d.temp);
  assert.equal((await inn.clone().json()).user.must_change, true);
  const ch = await t.call("/api/auth/password", { current: d.temp, next: "كلمة جديدة 9" }, { cookie: cookieOf(inn) });
  assert.equal((await t.me(cookieOf(ch))).must_change, false);
  assert.equal(t.sql.prepare("SELECT action,target_user_id FROM scope_audit ORDER BY id DESC").get().action, "password_reset");
  const list = await (await t.as(1, "/api/auth/users")).json();
  assert.deepEqual(list.users.filter((u) => u.method === "password").map((u) => u.login), ["zainab"]);
});

test("login CSRF, suspension, sign out other devices, and deletion", async () => {
  const t = await setup();
  assert.equal((await t.register("noor", PW, "نور", { origin: "https://evil.test" })).status, 403);
  assert.equal((await t.register("noor", PW, "نور", { origin: "" })).status, 403, "بلا Origin ولا Sec-Fetch-Site");
  const a = cookieOf(await t.register("noor", PW, "نور")), b = cookieOf(await t.login("noor")), id = (await t.me(a)).id;
  assert.equal((await (await t.call("/api/auth/sessions/revoke", {}, { cookie: a })).json()).revoked, 1);
  assert.equal(await t.me(b), undefined);
  assert.ok(await t.me(a));
  await t.as(1, "/api/auth/user", { id, active: false });
  assert.equal((await t.login("noor", "wrong one")).status, 401, "الإيقاف لا يظهر إلا لمن يعرف كلمة المرور");
  assert.equal((await t.login("noor")).status, 403);
  await t.as(1, "/api/auth/user", { id, active: true });
  const c = cookieOf(await t.login("noor"));
  assert.equal((await t.call("/api/auth/delete", { confirm: "DELETE" }, { cookie: c })).status, 403);
  assert.equal((await t.call("/api/auth/delete", { confirm: "DELETE", password: PW }, { cookie: c })).status, 200);
  assert.equal(t.sql.prepare("SELECT COUNT(*) n FROM password_credentials").get().n, 0);
  assert.equal((await t.register("noor", PW, "نور آخر")).status, 200, "اسم الدخول يعود متاحاً");
});

test("usage time is capped by the time that really passed", async () => {
  const t = await setup();
  const c = cookieOf(await t.register("activeone")), ping = (site, study) => t.call("/api/auth/ping", { site, study }, { cookie: c });
  await ping(99999, 99999);
  t.tick(60000); await ping(300, 100);
  await ping(300, 300);
  const row = t.sql.prepare("SELECT site_s, study_s FROM user_activity").get();
  assert.deepEqual([row.site_s, row.study_s], [390, 390]);
  assert.equal((await ping("x", 1)).status, 400);
});
