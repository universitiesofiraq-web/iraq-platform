// بوت تلغرام: خامل بلا رمز، السر، الربط برمز واحد، العزل بين المراحل، المراجعة، الحصص، الأزرار. تلغرام وهمي، بلا شبكة.
import test from "node:test";
import assert from "node:assert/strict";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";
import { tinyPdf } from "./helpers/pdf.mjs";
import { handleTelegram, hookSecret, matchSubject, QUOTA } from "../functions/_lib/telegram.js";
import { resetManifestCache } from "../functions/_lib/d1manifest.js";
import { onRequest as middleware } from "../functions/_middleware.js";

const TOKEN = "123456:TEST-token-not-real";
const PDF = tinyPdf();
function memKv() {
  const m = new Map();
  return { m, async get(k, t) { const v = m.has(k) ? m.get(k).v : null; return v !== null && t === "json" ? JSON.parse(v) : v; },
    async getWithMetadata(k) { const e = m.get(k); return e ? { value: e.v, metadata: e.meta } : { value: null }; },
    async put(k, v, o = {}) { m.set(k, { v, meta: o.metadata }); }, async delete(k) { m.delete(k); } };
}
// 1 مشرف عام · 2 ممثل جامعة 1 · 3 طالب · 10 ممثل المرحلة 11 · 11 رافع قسم 1 · 12 ممثل قسم 2
async function setup(extra = {}) {
  resetManifestCache();
  const { DB, sql } = database(); seedAcademic(sql);
  sql.exec(`INSERT INTO users (id,google_sub,email,name,active,created_at) VALUES (10,'g10','a@e.t','ممثل المرحلة',1,0),(11,'g11','b@e.t','رافع',1,0),(12,'g12','c@e.t','ممثل خارجي',1,0);
    INSERT INTO scopes (user_id,type,node_id,level) VALUES (10,'stage',11,'rep'),(11,'department',1,'uploader'),(12,'department',2,'rep');
    INSERT INTO subjects (id,term_id,name_ar,name_en) VALUES (30,11,'الدوائر الكهربائية','Electric Circuits'),(31,11,'ميكانيك الموائع','Fluid Mechanics');`);
  const kv = memKv(), env = { DB, LECTURES: kv, ADMIN_EMAILS: "owner@example.test", TELEGRAM_BOT_TOKEN: TOKEN, ...extra };
  const calls = [], state = { file: PDF, now: Date.now() };
  const fake = async (url, o) => {
    const method = String(url).split("/").pop(), b = o && o.body ? JSON.parse(o.body) : null;
    if (String(url).includes("/file/bot")) return state.file ? new Response(state.file) : new Response("", { status: 500 });
    calls.push({ method, b });
    const result = { getMe: { username: "test_bot", can_read_all_group_messages: true }, getFile: { file_path: "documents/f.pdf" }, getWebhookInfo: { url: "" } }[method] || true;
    return Response.json({ ok: true, result });
  };
  const opts = { fetch: fake, now: () => state.now };
  const api = async (who, path, body, origin) => { const r = await handleTelegram(signedRequest(sql, "/api/telegram/" + path, who, body, origin), env, opts); return { status: r.status, d: await r.json() }; };
  const secret = await hookSecret(TOKEN);
  const hook = (update, s = secret) => handleTelegram(new Request("https://example.test/api/telegram/hook", { method: "POST", headers: { "x-telegram-bot-api-secret-token": s }, body: JSON.stringify(update) }), env, opts);
  let mid = 0;
  const say = (chat, from, text) => hook({ message: { message_id: ++mid, chat, from, text } });
  const doc = (chat, from, name, uid, more = {}) => hook({ message: { message_id: ++mid, chat, from, caption: more.caption, document: { file_id: "F" + uid, file_unique_id: uid, file_name: name, mime_type: "application/pdf", file_size: 500, ...more.doc } } });
  const press = (from, data) => hook({ callback_query: { id: "1", from: { id: from }, data, message: { message_id: 1, chat: { id: from, type: "private" } } } });
  const list = () => sql.prepare("SELECT json FROM upload_manifest ORDER BY seq").all().map((r) => JSON.parse(r.json));
  const G = { id: -100500, type: "supergroup", title: "مجموعة المرحلة" }, P = (id) => ({ id, type: "private" });
  const linkGroup = async (who = 10, stage = 11, chat = G, subject_id) => { const r = await api(who, "code", { stage_id: stage, kind: "group", subject_id }); await say(chat, { id: 999 }, "/start@test_bot " + r.d.code); return r; };
  const linkAccount = async (who = 10, tg = 700, stage = 11) => { const r = await api(who, "code", { stage_id: stage, kind: "account" }); await say(P(tg), { id: tg, first_name: "Rep" }, "/start " + r.d.code); return r; };
  return { sql, env, kv, api, hook, say, doc, press, list, calls, state, G, P, linkGroup, linkAccount };
}

test("خامل بلا رمز، والسر مطلوب، وhook مفتوح في بوابة الدخول وحده", async () => {
  const off = await setup({ TELEGRAM_BOT_TOKEN: undefined });
  assert.equal((await off.api(1, "status")).status, 503);
  assert.equal((await off.hook({})).status, 503);
  const s = await setup();
  assert.equal((await s.hook({}, "")).status, 401);
  assert.equal((await s.hook({}, "x".repeat(64))).status, 401);
  assert.equal((await s.hook({})).status, 200);
  const gate = async (path) => (await middleware({ request: new Request("https://example.test" + path, { method: "POST" }), env: { ...s.env, REQUIRE_LOGIN: "1" }, next: async () => new Response("next", { status: 299 }) })).status;
  assert.equal(await gate("/api/telegram/hook"), 299);
  assert.equal(await gate("/api/telegram/status"), 401);
});

test("الصلاحيات: الطالب والرافع خارجها، والممثل في مرحلته فقط", async () => {
  const s = await setup();
  assert.equal((await s.api(0, "status")).status, 401);
  assert.equal((await s.api(3, "status")).status, 403);
  assert.equal((await s.api(11, "code", { stage_id: 11, kind: "group" })).status, 403);
  assert.equal((await s.api(12, "code", { stage_id: 11, kind: "group" })).status, 403);
  assert.equal((await s.api(12, "status?stage_id=11")).status, 403);
  assert.equal((await s.api(10, "webhook", {})).status, 403);
  assert.equal((await s.api(1, "webhook", {})).status, 200);
  assert.equal(s.calls.find((c) => c.method === "setWebhook").b.secret_token.length, 64);
  assert.equal((await s.api(10, "code", { stage_id: 11, kind: "group" }, "https://evil.test")).status, 403);
  assert.equal((await s.api(10, "code", { stage_id: 11, kind: "group", subject_id: 21 })).status, 400);
  await s.linkGroup();
  assert.equal((await s.api(12, "group", { chat_id: s.G.id, auto_publish: true })).status, 403);
  assert.equal((await s.api(12, "unlink", { chat_id: s.G.id })).status, 403);
});

test("رمز الربط لمرة واحدة وبمدة، ولا يُخزَّن نصه", async () => {
  const s = await setup(), r = await s.linkGroup();
  assert.match(r.d.link, /startgroup=/);
  assert.equal(s.sql.prepare("SELECT stage_id FROM telegram_groups WHERE chat_id=?").get(s.G.id).stage_id, 11);
  await s.say({ id: -2, type: "group", title: "أخرى" }, { id: 5 }, "/link " + r.d.code);
  assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM telegram_groups").get().n, 1);
  const c = await s.api(10, "code", { stage_id: 11, kind: "group" });
  assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM telegram_codes WHERE code_hash=?").get(c.d.code).n, 0);
  s.state.now += 16 * 60 * 1000;
  await s.say({ id: -3, type: "group" }, { id: 5 }, "/link " + c.d.code);
  await s.say(s.P(5), { id: 5 }, "/start " + c.d.code);
  assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM telegram_groups").get().n, 1);
  assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM telegram_accounts").get().n, 0);
});

test("ملف المجموعة: قائمة الرفع نفسها، معلّقاً، ولا يتكرر، ومجموعة غير مربوطة تُهمل", async () => {
  const s = await setup();
  await s.doc(s.G, { id: 5, first_name: "طالب" }, "Electric Circuits lec 3 Ohm law.pdf", "u1");
  assert.equal(s.list().length, 0);
  await s.linkGroup();
  for (let i = 0; i < 2; i++) await s.doc(s.G, { id: 5, first_name: "طالب" }, "Electric Circuits lec 3 Ohm law.pdf", "u1");
  const [e, ...rest] = s.list();
  assert.equal(rest.length, 0);
  assert.equal(e.courseId, "s30"); assert.equal(e.number, 3); assert.equal(e.status, "pending"); assert.equal(e.uploadedBy, 10);
  assert.ok(s.kv.m.has(e.chunkPrefix + "/000"));
  await s.say(s.G, { id: 5 }, "سلام"); // رسالة عادية: لا شيء
  s.state.file = new TextEncoder().encode("not a pdf");
  await s.doc(s.G, { id: 5 }, "Electric Circuits lec 4.pdf", "u2");
  assert.equal(s.list().length, 1);
  const st = await s.api(10, "status?stage_id=11");
  assert.equal(st.d.files[0].error, "not_pdf"); assert.equal(st.d.groups.length, 1);
  assert.ok(!JSON.stringify(st.d).includes("Fu2"));
});

test("النشر التلقائي بقرار المسؤول، وسحب الصلاحية يوقف المجموعة", async () => {
  const s = await setup(); await s.linkGroup();
  assert.equal((await s.api(10, "group", { chat_id: s.G.id, auto_publish: true })).status, 200);
  await s.doc(s.G, { id: 5 }, "Fluid Mechanics lecture 2.pdf", "a1");
  assert.equal(s.list()[0].status, "approved");
  s.sql.exec("DELETE FROM scopes WHERE user_id=10");
  await s.doc(s.G, { id: 5 }, "Fluid Mechanics lecture 3.pdf", "a2");
  assert.equal(s.list().length, 1);
});

test("ملف مجهول: سؤال للمسؤول المربوط، ثم المادة والرقم بالأزرار، ثم النشر والنقل والحذف", async () => {
  const s = await setup(); await s.linkGroup(); await s.linkAccount();
  await s.doc(s.G, { id: 5 }, "scan0001.pdf", "b1");
  const ask = s.calls.filter((c) => c.method === "sendMessage" && c.b.chat_id === 700).pop();
  const btn = ask.b.reply_markup.inline_keyboard.flat().map((x) => x.callback_data);
  const id = btn[0].split(":")[1];
  assert.ok(btn.includes(`c:${id}:30`) && !btn.includes(`c:${id}:21`));
  await s.press(701, `c:${id}:30`); // حساب غير مربوط
  assert.equal(s.sql.prepare("SELECT subject_id FROM telegram_files").get().subject_id, null);
  await s.press(700, `c:${id}:21`); // مادة مرحلة أخرى
  assert.equal(s.sql.prepare("SELECT subject_id FROM telegram_files").get().subject_id, null);
  await s.press(700, `c:${id}:30`); await s.press(700, `n:${id}:7`); await s.press(700, `n:${id}:8`);
  assert.equal(s.list().length, 1); assert.equal(s.list()[0].number, 7); assert.equal(s.list()[0].status, "pending");
  await s.press(700, `p:${id}`); assert.equal(s.list()[0].status, "approved");
  await s.press(700, `v:${id}:31`); assert.equal(s.list()[0].courseId, "s31");
  s.sql.exec("DELETE FROM scopes WHERE user_id=10");
  await s.press(700, `u:${id}`); assert.equal(s.list().length, 1);
  s.sql.exec("INSERT INTO scopes (user_id,type,node_id,level) VALUES (10,'stage',11,'rep')");
  await s.press(700, `u:${id}`); assert.equal(s.list().length, 0); assert.equal(s.kv.m.size, 0);
});

test("ما يرسله المسؤول إلى البوت يُنشر بصلاحيته، والغريب يُهمل", async () => {
  const s = await setup(); await s.linkAccount();
  await s.doc(s.P(9), { id: 9 }, "Electric Circuits lec 1.pdf", "c0"); assert.equal(s.list().length, 0);
  await s.doc(s.P(700), { id: 700 }, "Electric Circuits lec 1.pdf", "c1"); assert.equal(s.list()[0].status, "approved");
});

test("الإكمال من الصفحة، والحصة اليومية، والتعارض", async () => {
  const s = await setup(); await s.linkGroup();
  await s.doc(s.G, { id: 5 }, "scan.pdf", "d1");
  const f = (await s.api(10, "status?stage_id=11")).d.files[0];
  assert.equal((await s.api(12, "resolve", { id: f.id, subject_id: 30, number: 1, title: "x" })).status, 403);
  assert.equal((await s.api(10, "resolve", { id: f.id, subject_id: 21, number: 1 })).status, 400);
  const two = await Promise.all([1, 2].map(() => s.api(10, "resolve", { id: f.id, subject_id: 30, number: 1, title: "Intro" })));
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]); assert.equal(s.list().length, 1); assert.equal(s.list()[0].title, "Intro");
  const ins = s.sql.prepare("INSERT INTO telegram_files (stage_id,file_uid,file_id,chat_id,owner_id,name,status,at) VALUES (11,?,'x',1,10,'n','done',?)");
  for (let i = 0; i < QUOTA.stageDay; i++) ins.run("q" + i, s.state.now);
  await s.doc(s.G, { id: 5 }, "Fluid Mechanics lec 9.pdf", "d9");
  assert.equal(s.list().length, 1); assert.equal((await s.api(10, "status?stage_id=11")).d.files[0].error, "quota");
});

test("المطابقة: واضحة أو لا شيء", () => {
  const S = [{ id: 1, name_ar: "الرياضيات الأولى", name_en: "Mathematics I" }, { id: 2, name_ar: "الفيزياء", name_en: "Physics" }];
  assert.equal(matchSubject("Physics lec 2", S), 2); assert.equal(matchSubject("محاضرة الرياضيات 3", S), 1);
  assert.equal(matchSubject("Physics and Mathematics", S), null); assert.equal(matchSubject("notes", S), null); assert.equal(matchSubject("x", []), null);
});
