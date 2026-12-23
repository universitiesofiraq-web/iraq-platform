/* إشعارات الهاتف: التشفير يُفكّ بتنفيذ مستقل (node:crypto)، والجمهور والعزل والطابور على مخطط القاعدة الحقيقي. */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { b64u, unb64u, vapidHeader, notify, enqueue, drain, handlePush, validEndpoint, audienceCount } from "../functions/_lib/push.js";
import { lectureNotice, withUploadNotice, DEDUPE_WINDOW } from "../functions/_lib/upload_notify.js";
import { handleAuth } from "../functions/_lib/auth.js";
import { handleAdminWorkspace } from "../functions/_lib/admin-workspace.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const kp = await crypto.webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const KEYS = { VAPID_PUBLIC_KEY: b64u(await crypto.webcrypto.subtle.exportKey("raw", kp.publicKey)), VAPID_PRIVATE_KEY: (await crypto.webcrypto.subtle.exportKey("jwk", kp.privateKey)).d };
const FCM = "https://fcm.googleapis.com/fcm/send/";

function decrypt(body, ecdh, auth) {
  body = Buffer.from(body);
  const salt = body.subarray(0, 16), as = body.subarray(21, 86), ct = body.subarray(86);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ecdh.getPublicKey(), as]), 32));
  const d = crypto.createDecipheriv("aes-128-gcm", Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16)), Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12)));
  d.setAuthTag(ct.subarray(-16));
  const pt = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  assert.equal(pt.at(-1), 2);
  return JSON.parse(pt.subarray(0, -1).toString("utf8"));
}

/* 5 و6 طالبان في المرحلة 11 (6 غير مؤكد)، 7 في المرحلة 12، 8 في قسم آخر */
async function fx(extra = {}) {
  const { DB, sql } = database(); seedAcademic(sql);
  sql.exec(`INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1),(2,'registered',1,NULL,1,1);
    INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','a@t','أ','student',1,0),(6,'6','b@t','ب','student',1,0),(7,'7','c@t','ج','student',1,0),(8,'8','d@t','د','student',1,0);
    INSERT INTO user_profile (user_id,college_id,stage_id) VALUES (5,1,11),(6,1,11),(7,1,12),(8,2,21);
    INSERT INTO student_verification (user_id,stage_id,verified_by,verified_at) VALUES (5,11,1,1);`);
  const env = { DB, ADMIN_EMAILS: "owner@example.test", ...KEYS, ...extra };
  const devices = new Map(), box = [], status = {};
  const fetchImpl = async (url, o) => {
    const dev = devices.get(url);
    box.push({ who: dev.who, url, headers: o.headers, msg: decrypt(o.body, dev.ecdh, dev.auth) });
    return new Response(null, { status: status[url] || 201 });
  };
  const call = (who, path, body) => handlePush(signedRequest(sql, "/api/push/" + path, who, body), env, { pushFetch: fetchImpl });
  const add = async (who, name = "u" + who, host = FCM) => {
    const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
    const auth = crypto.randomBytes(16), endpoint = host + name;
    devices.set(endpoint, { who, ecdh, auth });
    const r = await call(who, "subscribe", { endpoint, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } });
    return { r, endpoint, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } };
  };
  const send = (m) => notify(env, { kind: "lecture", title: "ع", body: "ن", url: "x.html", tag: "t" + Math.random(), ...m }, fetchImpl);
  const got = () => box.splice(0).map((b) => b.who).sort();
  return { sql, env, call, add, send, got, box, status, fetchImpl, DB };
}

test("VAPID: توقيع يتحقق بالمفتاح العام، والجمهور عنوان الخدمة", async () => {
  const h = await vapidHeader(KEYS, FCM + "x", 1_700_000_000_000);
  const m = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
  assert.equal(JSON.parse(Buffer.from(unb64u(m[2]))).aud, "https://fcm.googleapis.com");
  assert.ok(await crypto.webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, unb64u(m[3]), new TextEncoder().encode(m[1] + "." + m[2])));
});

test("عنوان الاشتراك: خدمات الإشعارات المعروفة فقط (SSRF)", async () => {
  for (const ok of [FCM + "a", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/Q", "https://wns2-par02p.notify.windows.com/w/?token=1"]) assert.ok(validEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://127.0.0.1/", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", "https://a@web.push.apple.com/", "https://evilpush.apple.com/", "https://notify.windows.com/", "https://example.test/", 5]) assert.ok(!validEndpoint(bad), String(bad));
  const f = await fx();
  assert.equal((await f.add(5, "x", "https://evil.test/")).r.status, 400);
  assert.equal((await f.call(0, "subscribe", {})).status, 401);
  const foreign = signedRequest(f.sql, "/api/push/subscribe", 5, {}, "https://evil.test");
  assert.equal((await handlePush(foreign, f.env)).status, 403);
});

test("الجمهور من ملف الطالب: لا يصل إشعار مرحلة أو قسم إلى غيرها", async () => {
  const f = await fx();
  for (const u of [5, 6, 7, 8]) assert.equal((await f.add(u)).r.status, 200);
  await f.send({ audience: { stage_ids: [11] } }); assert.deepEqual(f.got(), [5, 6]);
  await f.send({ audience: { department_id: 1 }, exclude: 7 }); assert.deepEqual(f.got(), [5, 6]);
  await f.send({ audience: { department_id: 2 } }); assert.deepEqual(f.got(), [8]);
  await f.send({ kind: "grade", audience: { user_ids: [7, 7, 999] } }); assert.deepEqual(f.got(), [7]);
  await f.send({ kind: "announcement", audience: { stage_ids: [11] } }); assert.deepEqual(f.got(), [5], "تبليغ المرحلة للمؤكَّد فقط");
  await f.send({ audience: {} }); await f.send({ kind: "bad", audience: { all: true } }); assert.deepEqual(f.got(), []);
  f.sql.exec("UPDATE users SET active=0 WHERE id=5"); await f.send({ audience: { stage_ids: [11] } }); assert.deepEqual(f.got(), [6]);
});

test("محتوى الإشعار: رابط داخلي فقط ونص محدود", async () => {
  const f = await fx(); await f.add(5);
  await f.send({ audience: { user_ids: [5] }, title: "عنوان", url: "https://evil.test/" });
  assert.equal(f.box[0].msg.title, "عنوان"); assert.equal(f.box[0].msg.url, "platform.html");
  assert.match(f.box[0].headers.topic, /^[0-9a-f]{32}$/);
  await f.send({ audience: { user_ids: [5] }, title: "ط".repeat(900), body: "ب".repeat(900), url: "//evil.test" });
  assert.equal(f.box[1].msg.body.length, 240); assert.equal(f.box[1].msg.url, "platform.html");
});

test("التفضيلات لكل نوع، وكتم مادة", async () => {
  const f = await fx(); await f.add(5); await f.add(6);
  const r = await (await f.call(5, "prefs", { kinds: { lecture: false }, muted_subjects: [] })).json();
  assert.equal(r.kinds.lecture, false); assert.equal(r.kinds.exam, true); assert.deepEqual(r.subjects.map((s) => s.id), [11]); assert.equal(r.devices, 1);
  await f.send({ audience: { stage_ids: [11] } }); assert.deepEqual(f.got(), [6]);
  await f.call(6, "prefs", { kinds: {}, muted_subjects: [11, "x", -1] });
  await f.send({ audience: { stage_ids: [11] }, subject_id: 11 }); assert.deepEqual(f.got(), []);
  await f.send({ audience: { stage_ids: [11] }, subject_id: 12 }); assert.deepEqual(f.got(), [6]);
});

test("جهاز مشترك: الخروج أو دخول حساب آخر يوقف إشعارات الحساب السابق", async () => {
  const f = await fx(); const a = await f.add(5);
  await f.send({ kind: "message", audience: { user_ids: [5] } }); assert.deepEqual(f.got(), [5]);
  assert.equal((await handleAuth(signedRequest(f.sql, "/api/auth/logout", 5, {}), f.env)).status, 200);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM push_subs").get().n, 0);
  await f.send({ kind: "message", audience: { user_ids: [5] } }); assert.deepEqual(f.got(), []);
  // نفس المتصفح (نفس العنوان) يُربط بالحساب الجديد
  await f.add(5); await f.call(6, "subscribe", { endpoint: a.endpoint, keys: a.keys });
  assert.deepEqual(f.sql.prepare("SELECT user_id FROM push_subs").all().map((r) => r.user_id), [6]);
  // إلغاء اشتراك غيره لا يعمل؛ وانتهاء الجلسة يوقف الإرسال
  await f.call(5, "unsubscribe", { endpoint: a.endpoint });
  assert.equal(await audienceCount(f.env, { kind: "message", audience: { user_ids: [6] } }), 1);
  f.sql.exec("UPDATE sessions SET expires_at=1 WHERE user_id=6");
  assert.equal(await audienceCount(f.env, { kind: "message", audience: { user_ids: [6] } }), 0);
});

test("الطابور: دفعات محدودة بلا تكرار ولا نقص، ومع التزامن", async () => {
  const f = await fx({ PUSH_BATCH: "3" });
  for (let i = 0; i < 8; i++) await f.add(5, "d" + i);
  const r = await f.send({ audience: { user_ids: [5] } });
  assert.equal(r.sent, 3); assert.equal(r.more, true);
  await Promise.all([drain(f.env, { fetchImpl: f.fetchImpl }), drain(f.env, { fetchImpl: f.fetchImpl })]);
  for (let i = 0; i < 4; i++) await drain(f.env, { fetchImpl: f.fetchImpl });
  assert.equal(f.box.length, 8); assert.equal(new Set(f.box.map((b) => b.url)).size, 8);
  const d = await (await f.call(6, "drain", {})).json(); assert.equal(d.more, false); assert.equal(d.job, undefined);
  assert.deepEqual({ ...f.sql.prepare("SELECT sent,done FROM push_jobs").get() }, { sent: 8, done: 1 });
});

test("الطابور: 45 جهازاً تبقى تحت 50 طلباً خارجياً في كل استدعاء", async () => {
  const f = await fx({ PUSH_BATCH: "9999" });
  f.sql.exec("INSERT INTO sessions VALUES ('h',5,99999999999999)");
  const key = crypto.createECDH("prime256v1"); key.generateKeys();
  for (let i = 0; i < 45; i++) f.sql.prepare("INSERT INTO push_subs (endpoint,p256dh,auth,user_id,session_hash,created_at) VALUES (?,?,?,5,'h',1)").run(FCM + "m" + i, b64u(key.getPublicKey()), b64u(crypto.randomBytes(16)));
  let n = 0; const fetchImpl = async () => { n++; return new Response(null, { status: 201 }); };
  await notify(f.env, { kind: "exam", title: "ع", audience: { all: true } }, fetchImpl);
  assert.equal(n, 40);
});

test("منع التكرار وتجميع الوسم، وحذف الاشتراك المنتهي، وبلا مفاتيح لا شيء", async () => {
  const f = await fx(); const a = await f.add(5);
  const m = { kind: "exam", title: "امتحان", body: "x", tag: "e", audience: { user_ids: [5] } };
  assert.equal((await notify(f.env, m, f.fetchImpl)).sent, 1);
  assert.equal((await notify(f.env, m, f.fetchImpl)).sent, 0);
  const one = await enqueue(f.env, { ...m, body: "y" }), two = await enqueue(f.env, { ...m, body: "z" });
  assert.equal(one.id, two.id); f.box.length = 0;
  await drain(f.env, { fetchImpl: f.fetchImpl }); assert.deepEqual(f.box.map((b) => b.msg.body), ["z"]);
  f.status[a.endpoint] = 410; await f.send({ audience: { user_ids: [5] } });
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM push_subs").get().n, 0);
  assert.deepEqual(await notify({ DB: f.DB }, m), { sent: 0 });
  assert.equal((await handlePush(signedRequest(f.sql, "/api/push/prefs", 5), { DB: f.DB })).status, 503);
  const broken = { ...f.env, DB: { prepare() { throw new Error("x"); } } };
  const err = console.error; console.error = () => {}; try { assert.deepEqual(await notify(broken, m), { sent: 0 }); } finally { console.error = err; }
});

test("المفرّغ الخارجي يحتاج سرّه، وزر الاختبار لأجهزة صاحبه وبحدّ", async () => {
  const f = await fx({ PUSH_DRAIN_KEY: "0123456789abcdefXY" }); await f.add(5); await f.add(6);
  const req = (k) => new Request("https://example.test/api/push/drain", { method: "POST", headers: { "x-push-drain-key": k } });
  assert.equal((await handlePush(req("0123456789abcdefXY"), f.env)).status, 200);
  assert.equal((await handlePush(req("wrong"), f.env)).status, 403);
  assert.equal((await (await f.call(5, "test", {})).json()).sent, 1); assert.deepEqual(f.got(), [5]);
  assert.equal((await f.call(5, "test", {})).status, 429);
});

const entry = (o = {}) => ({ id: "i" + Math.random(), kind: "file", type: "lecture", courseId: "s11", number: 1, title: "مقدمة", label: "ملزمة", status: "approved", ...o });
test("إشعار المحاضرة: للمنشور فقط، مجمّع، وبلا تكرار", async () => {
  const f = await fx(), T = Date.now();
  const a = await lectureNotice(f.env, entry({ uploadedBy: 9 }), T);
  assert.deepEqual(a.audience, { stage_ids: [11] }); assert.equal(a.exclude, 9); assert.equal(a.subject_id, 11);
  assert.match(a.title, /محاضرة جديدة · مادة أولى/); assert.match(a.url, /course\.html\?id=s11&dept=1&stage=1#lec-1/);
  assert.equal(await lectureNotice(f.env, entry(), T + 1000), null);
  assert.match((await lectureNotice(f.env, entry({ number: 2 }), T + 2000)).body, /المحاضرات 1 و2/);
  assert.ok(await lectureNotice(f.env, entry(), T + DEDUPE_WINDOW + 5000));
  for (const e of [entry({ number: 5, status: "pending" }), entry({ number: 6, showInLatest: false }), entry({ courseId: "anatomy" }), entry({ courseId: "s21" }), entry({ courseId: "s999" })]) assert.equal(await lectureNotice(f.env, e, T), null);
});

test("خطاف الرفع: المعلّق لا يُشعر، والموافقة تُشعر مرة، والرد لا يتغيّر", async () => {
  const f = await fx(), e = entry({ id: "e1", status: "pending" });
  const put = (x) => f.sql.prepare("INSERT OR REPLACE INTO upload_manifest(id,course_id,json) VALUES(?,?,?)").run(x.id, x.courseId, JSON.stringify(x));
  const jobs = () => f.sql.prepare("SELECT COUNT(*) n FROM push_jobs").get().n;
  const go = async (path, body, run) => { const w = []; const r = await withUploadNotice(new Request("https://example.test/api/" + path, { method: "POST", body: JSON.stringify(body) }), f.env, (p) => w.push(p), run); await Promise.all(w); return r; };
  const ok = (b) => Response.json({ ok: true, ...b });
  await go("finish", {}, async () => { put(e); return ok({ entry: e, status: "pending" }); }); assert.equal(jobs(), 0);
  await go("review", { id: "e1", action: "approve" }, async () => new Response("{}", { status: 403 })); assert.equal(jobs(), 0);
  const r = await go("review", { id: "e1", action: "approve" }, async () => { put({ ...e, status: "approved" }); return ok(); });
  assert.deepEqual(await r.json(), { ok: true }); assert.equal(jobs(), 1);
  await go("review", { id: "e1", action: "approve" }, async () => ok()); assert.equal(jobs(), 1);
  await go("link", {}, async () => { const l = entry({ id: "l1", number: 3, kind: "link" }); put(l); return ok({ entry: l, status: "approved" }); }); assert.equal(jobs(), 2);
});

test("التبليغات: العام للجميع، وتبليغ المرحلة لمؤكَّديها، والناشر يرى العدد", async () => {
  const f = await fx(); for (const u of [5, 6, 8]) await f.add(u);
  const w = [], real = globalThis.fetch; globalThis.fetch = f.fetchImpl;
  try {
    const waitUntil = (p) => w.push(p);
    const r = await (await handleAuth(signedRequest(f.sql, "/api/announcements", 1, { title: "عطلة", body: "غداً" }), f.env, { waitUntil })).json();
    await Promise.all(w.splice(0)); assert.equal(r.push.devices, 3); assert.deepEqual(f.got(), [5, 6, 8]);
    assert.deepEqual((await (await f.call(1, "drain", { job: r.push.job })).json()).job, { sent: 3, failed: 0, done: true });
    const s = await (await handleAdminWorkspace(signedRequest(f.sql, "/api/admin/stage-announcements?stage_id=11", 2, { title: "درس", body: "" }), f.env, { waitUntil })).json();
    await Promise.all(w); assert.equal(s.push.devices, 1); assert.deepEqual(f.got(), [5]);
    const del = (stage, id) => handleAdminWorkspace(signedRequest(f.sql, "/api/admin/stage-announcements?stage_id=" + stage, 2, { action: "delete", id }), f.env);
    assert.equal((await del(21, s.id)).status, 403); assert.equal((await del(12, s.id)).status, 404); assert.equal((await del(11, s.id)).status, 200);
  } finally { globalThis.fetch = real; }
});
