// Run from iraq-platform/: node --test tests/chat_media_call.test.mjs
// فيديو وملفات الدردشة، وإشارة المكالمات: من يستطيع، ومن يُمنع، ومسح الملفات من KV.
import test from "node:test";
import assert from "node:assert/strict";
import { handleDm } from "../functions/_lib/dm.js";
import { handleGroupChat } from "../functions/_lib/group_chat.js";
import { handleMsgx } from "../functions/_lib/msgx.js";
import { handleCall, RING_MS } from "../functions/_lib/call.js";
import { database } from "./helpers/d1.mjs";

/* 1 ممثل القسم أ (عضو). 2 و3 طالبان في المرحلة 11 (عضوان). 4 قسم ب بمجموعته. 5 زميل قسم 2 في مرحلة أخرى. 6 مشرف عام. */
function fixture() {
  const { DB, sql } = database();
  const q = (s, ...a) => sql.prepare(s).run(...a);
  q("INSERT INTO universities(id,slug,name_ar) VALUES(1,'uni','جامعة')");
  q("INSERT INTO colleges(id,university_id,slug,name_ar) VALUES(1,1,'c','كلية')");
  q("INSERT INTO departments(id,college_id,name_ar) VALUES(1,1,'قسم أ'),(2,1,'قسم ب')");
  for (let i = 1; i <= 6; i++) q("INSERT INTO users(id,google_sub,email,name,created_at) VALUES(?,?,?,?,?)", i, "s" + i, "u" + i + "@x", ["الممثل", "علي", "سارة", "غريب", "حسن", "المشرف"][i - 1] + " محمد", 1);
  q("INSERT INTO stages(id,department_id,number) VALUES(11,1,1),(12,1,2),(21,2,1)");
  q("INSERT INTO user_profile(user_id,college_id,stage_id) VALUES(2,1,11),(3,1,11),(4,1,21),(5,1,12)");
  q("INSERT INTO scopes(user_id,type,node_id,level) VALUES(1,'department',1,'rep')");
  q("INSERT INTO chat_groups(id,stage_id,name,invite_hash,created_by,created_at) VALUES(1,11,'أ','h1',1,1),(2,21,'ب','h2',4,1)");
  q("INSERT INTO chat_members(group_id,user_id,joined_at) VALUES(1,1,1),(1,2,1),(1,3,1),(2,4,1)");
  const env = { DB, GROUP_CHAT_ENABLED: "1", GROUP_CHAT_AUTO: "0", ADMIN_EMAILS: "u6@x" };
  let t = 1e12, n = 0;
  const kv = new Map();
  env.LECTURES = { put: async (k, v) => { kv.set(k, v); }, get: async (k) => kv.get(k) || null, delete: async (k) => { kv.delete(k); } };
  async function run(h, uid, path, body, headers = {}) {
    const raw = body instanceof Uint8Array;
    const req = new Request("https://p.test" + path, body === undefined ? {} : { method: "POST", headers: { origin: "https://p.test", ...(raw ? {} : { "content-type": "application/json" }), ...headers }, body: raw ? body : JSON.stringify(body) });
    t += 5000;
    const r = await h(req, env, { currentUser: async () => (uid ? { id: uid, name: "x", email: "u" + uid + "@x", role: "student", active: 1 } : null), now: () => t });
    const isJson = (r.headers.get("content-type") || "").includes("json");
    return { code: r.status, data: isJson ? await r.json() : null, res: r };
  }
  return { env, sql, kv, later: (ms) => { t += ms; },
    dm: (u, p, b) => run(handleDm, u, "/api/dm/" + p, b), gc: (u, p, b) => run(handleGroupChat, u, "/api/group-chat/" + p, b),
    x: (u, p, b, h) => run(handleMsgx, u, "/api/msgx/" + p, b, h), call: (u, p, b, h) => run(handleCall, u, "/api/call/" + p, b, h) };
}
const PDF = Uint8Array.from([0x25, 0x50, 0x44, 0x46, ...Array(100).fill(1)]);
const MP4 = Uint8Array.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, ...Array(100).fill(2)]);

test("files and video: stored in KV, readable only by the two parties, removed with the message", async () => {
  const f = fixture();
  assert.equal((await f.x(2, "file?n=a.html", PDF)).code, 400, "no HTML");
  assert.equal((await f.x(2, "file?n=a.pdf", MP4)).code, 400, "signature must match the extension");
  const file = await f.x(2, "file?n=" + encodeURIComponent("ملزمة 1.pdf"), PDF);
  assert.equal(file.code, 201);
  const video = await f.x(2, "video?d=4", MP4);
  assert.equal(video.code, 201);
  assert.equal(f.kv.size, 2);
  assert.equal((await f.x(3, "photo/" + file.data.id)).code, 404, "unsent upload is private");
  const sent = await f.dm(2, "send", { peer: 3, media: file.data.id });
  assert.equal(sent.code, 201);
  assert.match(sent.data.item.body, /^\[\[file\]\]/);
  assert.equal((await f.x(3, "photo/" + file.data.id)).code, 200);
  assert.equal((await f.x(1, "photo/" + file.data.id)).code, 404, "representative is not a party");
  assert.equal((await f.dm(2, "delete", { message_id: sent.data.item.id })).code, 200);
  assert.equal(f.kv.size, 1, "deleted with the message");
});

test("group video is limited to the group, and the daily video limit is five", async () => {
  const f = fixture();
  const v = await f.x(2, "video?d=4", MP4);
  assert.equal((await f.gc(2, "send", { room_id: 1, client_id: "client-id-video-0001", media: v.data.id })).code, 201);
  assert.equal((await f.x(3, "photo/" + v.data.id)).code, 200);
  assert.equal((await f.x(4, "photo/" + v.data.id)).code, 404, "another department");
  for (let i = 0; i < 4; i++) assert.equal((await f.x(2, "video", MP4)).code, 201);
  assert.equal((await f.x(2, "video", MP4)).data.error, "video_limit");
});

test("calls: only after the other side replied, never for a third party or a blocked user", async () => {
  const f = fixture();
  const offer = "v=0\r\noffer", answer = "v=0\r\nanswer";
  assert.equal((await f.call(null, "incoming")).code, 401);
  await f.dm(2, "send", { peer: 3, body: "مرحبا" });
  assert.equal((await f.call(2, "start", { peer: 3, offer })).data.error, "no_reply_yet");
  await f.dm(3, "send", { peer: 2, body: "أهلا" });
  assert.equal((await f.call(2, "start", { peer: 3, offer }, { origin: "https://evil.test" })).code, 403);
  const s = await f.call(2, "start", { peer: 3, video: true, offer });
  assert.equal(s.code, 201);
  assert.equal((await f.call(3, "incoming")).data.call.id, s.data.id);
  assert.equal((await f.call(4, "state?id=" + s.data.id)).code, 404);
  assert.equal((await f.call(2, "answer", { id: s.data.id, answer })).code, 400, "caller cannot answer");
  assert.equal((await f.call(3, "answer", { id: s.data.id, answer })).code, 200);
  assert.equal((await f.call(2, "state?id=" + s.data.id)).data.answer, answer);
  await f.call(3, "end", { id: s.data.id });
  const row = f.sql.prepare("SELECT offer, answer FROM dm_calls WHERE id=?").get(s.data.id);
  assert.deepEqual([row.offer, row.answer], [null, null], "network addresses are wiped");
  const s2 = await f.call(2, "start", { peer: 3, offer });
  f.later(RING_MS);
  assert.equal((await f.call(3, "answer", { id: s2.data.id, answer })).code, 409);
  await f.dm(3, "block", { peer: 2 });
  assert.equal((await f.call(2, "start", { peer: 3, offer })).data.error, "cant_message");
});
