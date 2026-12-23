// Run from iraq-platform/: node --test tests/messenger.test.mjs
// المراسلة الفورية: كل مسار جديد (انتظار، وسائط، تفاعل، تصويت، بحث، توجيه، حذف من عندي) محصور بأعضاء المجموعة أو طرفَي المحادثة.
import test from "node:test";
import assert from "node:assert/strict";
import { handleDm } from "../functions/_lib/dm.js";
import { handleGroupChat } from "../functions/_lib/group_chat.js";
import { handleMsg } from "../functions/_lib/msg.js";
import { split, plain, stripMarks } from "../functions/_lib/msgcore.js";
import { database } from "./helpers/d1.mjs";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(1)]);
const WEBM = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, ...Array(200).fill(2)]);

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
  async function run(h, uid, path, body, origin = "https://p.test") {
    const raw = body instanceof Uint8Array;
    const req = new Request("https://p.test" + path, body === undefined ? {} : { method: "POST", headers: { origin, ...(raw ? {} : { "content-type": "application/json" }) }, body: raw ? body : JSON.stringify(body) });
    t += 5000;
    const r = await h(req, env, { currentUser: async () => (uid ? { id: uid, name: "x", email: "u" + uid + "@x", role: "student", active: 1 } : null), now: () => t, waitMs: 0 });
    const isJson = (r.headers.get("content-type") || "").includes("json");
    return { code: r.status, data: isJson ? await r.json() : null, res: r };
  }
  const gc = (u, p, b) => run(handleGroupChat, u, "/api/group-chat/" + p, b);
  const say = (u, extra, room = 1) => gc(u, "send", { room_id: room, client_id: "client-id-" + String(++n).padStart(10, "0"), ...extra });
  return { env, q, sql, gc, say, at: () => t, dm: (u, p, b) => run(handleDm, u, "/api/dm/" + p, b), msg: (u, p, b, o) => run(handleMsg, u, "/api/" + p, b, o) };
}
const must = (r, code = 200) => { assert.equal(r.code, code, JSON.stringify(r.data)); return r.data; };

test("wait: version moves on change, and only members or the two parties may wait", async () => {
  const f = fixture();
  const v0 = must(await f.msg(3, "msg/wait?room=1")).v;
  must(await f.say(2, { body: "مرحبا" }), 201);
  assert.ok(must(await f.msg(3, "msg/wait?room=1")).v > v0);
  assert.equal((await f.msg(4, "msg/wait?room=1")).code, 403, "another department");
  assert.equal((await f.msg(5, "msg/wait?room=1")).code, 403, "another stage of the same department");
  assert.equal((await f.msg(null, "msg/wait?room=1")).code, 401);
  assert.equal((await f.msg(4, "msg/wait?peer=2")).code, 404, "no contact allowed: account not revealed");
  f.q("UPDATE user_profile SET stage_id=12 WHERE user_id=3");
  assert.equal((await f.msg(3, "msg/wait?room=1")).code, 403, "membership follows the current stage");
});

test("typing and presence: visible to the other side, never to or from a blocked account", async () => {
  const f = fixture();
  must(await f.dm(2, "send", { peer: 3, body: "س" }), 201);
  must(await f.msg(2, "msg/typing", { peer: 3 }));
  const w = must(await f.msg(3, "msg/wait?peer=2"));
  assert.deepEqual(w.typing, ["علي محمد"]);
  must(await f.dm(3, "block", { peer: 2 }));
  must(await f.msg(2, "msg/typing", { peer: 3 }));
  const after = must(await f.msg(3, "msg/wait?peer=2"));
  assert.deepEqual(after.typing, []); assert.equal(after.lastSeen, undefined);
  assert.equal((await f.msg(4, "msg/typing", { room: 1 })).code, 403);
});

test("group sync: gone, edited, ticks and unread since the last poll", async () => {
  const f = fixture();
  const a = must(await f.say(2, { body: "أولى" }), 201).item, b = must(await f.say(2, { body: "ثانية" }), 201).item;
  const first = must(await f.gc(3, "messages?room_id=1"));
  assert.equal(first.unread, 2);
  must(await f.gc(2, "edit", { room_id: 1, message_id: a.id, body: "معدّلة" }));
  must(await f.gc(2, "delete", { room_id: 1, message_id: b.id }));
  must(await f.gc(3, "read", { room_id: 1, last_read_id: b.id }));
  const next = must(await f.gc(3, `messages?room_id=1&after=${b.id}&since=${first.now}&from=${a.id}`));
  assert.deepEqual(next.gone, [b.id]); assert.equal(next.edited[0].body, "معدّلة"); assert.equal(next.unread, 0);
  const mine = must(await f.gc(2, `messages?room_id=1&after=${b.id}&since=${first.now}&from=${a.id}`));
  assert.equal(mine.ticks[a.id], 1, "one other member read it");
  assert.equal(must(await f.gc(2, "seenby?room_id=1&message_id=" + a.id)).items[0].id, 3);
  assert.equal((await f.gc(3, "seenby?room_id=1&message_id=" + a.id)).code, 403, "readers list is for the sender and staff");
});

test("photos: magic bytes, members only, private no-store, gone with the message", async () => {
  const f = fixture();
  assert.equal((await f.msg(2, "msgx/photo", new TextEncoder().encode("<svg onload=alert(1)>".repeat(5)))).data.error, "bad_image");
  assert.equal((await f.msg(2, "msgx/photo", WEBM)).data.error, "bad_image");
  assert.equal((await f.msg(2, "msgx/voice?d=3", JPEG)).data.error, "bad_audio");
  assert.equal((await f.msg(2, "msgx/photo", new Uint8Array(500 * 1024 + 1).fill(255))).code, 413);
  assert.equal((await f.msg(2, "msgx/photo", JPEG, "https://evil.test")).code, 403);
  const up = must(await f.msg(2, "msgx/photo?w=10&h=20", JPEG), 201), url = "msgx/photo/" + up.id;
  assert.equal((await f.msg(3, url)).code, 404, "not sent yet: only its owner");
  assert.equal((await f.say(3, { media: up.id })).code, 400, "cannot send someone else's upload");
  const m = must(await f.say(2, { media: up.id, body: "صورة السبورة" }), 201).item;
  assert.deepEqual(split(m.body).img, { id: up.id, w: 10, h: 20 });
  const got = await f.msg(3, url);
  assert.equal(got.code, 200);
  assert.equal(got.res.headers.get("cache-control"), "private, no-store"); assert.equal(got.res.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(new Uint8Array(await got.res.arrayBuffer()), JPEG);
  assert.equal((await f.msg(4, url)).code, 404); assert.equal((await f.msg(5, url)).code, 404); assert.equal((await f.msg(6, url)).code, 404, "even the admin, unless reported");
  must(await f.gc(2, "delete", { room_id: 1, message_id: m.id }));
  assert.equal((await f.msg(3, url)).code, 404);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM msg_media_chunks").get().n, 0);
});

test("a deleted but reported photo stays only for the reviewer until the report is closed", async () => {
  const f = fixture();
  const up = must(await f.msg(2, "msgx/photo", JPEG), 201), url = "msgx/photo/" + up.id;
  const m = must(await f.say(2, { media: up.id, body: "مسيئة" }), 201).item;
  must(await f.gc(3, "report", { room_id: 1, message_id: m.id, reason: "إساءة" }));
  must(await f.gc(2, "delete", { room_id: 1, message_id: m.id }));
  assert.equal((await f.msg(3, url)).code, 404); assert.equal((await f.msg(2, url)).code, 404);
  const [r] = must(await f.gc(1, "manage?kind=reports&room_id=1")).items;
  assert.equal(r.media, up.id); assert.ok(r.body.includes("مسيئة"), "archived text shown to staff");
  assert.equal((await f.msg(1, url)).code, 200);
  must(await f.gc(1, "manage", { room_id: 1, action: "dismiss", id: r.id }));
  assert.equal((await f.msg(1, url)).code, 404);
});

test("media quotas: per user per day and total", async () => {
  const f = fixture();
  f.q("INSERT INTO msg_media(id,owner_id,kind,name,mime,size,created_at,scope_kind,scope_ref) VALUES('a',2,'photo','','image/jpeg',?,?,'room','1')", 12 * 1024 * 1024, f.at());
  assert.equal((await f.msg(2, "msgx/photo", JPEG)).data.error, "photo_limit");
  must(await f.msg(3, "msgx/photo", JPEG), 201);
  f.q("UPDATE msg_media SET size=? WHERE id='a'", 200 * 1024 * 1024);
  assert.equal((await f.msg(3, "msgx/photo", JPEG)).code, 507);
});

test("reactions: members and parties only; same emoji again removes it", async () => {
  const f = fixture();
  const m = must(await f.say(2, { body: "س" }), 201).item;
  assert.deepEqual(must(await f.msg(3, "msgx/react", { kind: "room", id: m.id, emoji: "👍" })).rx, [["👍", 1, 1]]);
  assert.equal((await f.msg(4, "msgx/react", { kind: "room", id: m.id, emoji: "👍" })).code, 404);
  assert.equal((await f.msg(3, "msgx/react", { kind: "room", id: m.id, emoji: "<b>" })).code, 400);
  assert.deepEqual(must(await f.gc(2, "messages?room_id=1")).rx[m.id], [["👍", 1, 0]]);
  assert.deepEqual(must(await f.msg(3, "msgx/react", { kind: "room", id: m.id, emoji: "👍" })).rx, []);
  const d = must(await f.dm(2, "send", { peer: 3, body: "خاص" }), 201).item;
  assert.equal((await f.msg(1, "msgx/react", { kind: "dm", id: d.id, emoji: "👍" })).code, 404);
  must(await f.gc(1, "silence", { room_id: 1, user_id: 3, minutes: 5 }));
  assert.equal((await f.msg(3, "msgx/react", { kind: "room", id: m.id, emoji: "🔥" })).data.error, "silenced");
});

test("polls: anonymous, results only after voting, closed by owner or staff", async () => {
  const f = fixture();
  assert.equal((await f.say(2, { poll: { q: "س", o: ["أ"] } })).code, 400);
  const m = must(await f.say(2, { poll: { q: "متى؟", o: ["السبت", "الأحد"] } }), 201).item;
  assert.equal((await f.gc(4, "vote", { room_id: 1, message_id: m.id, opts: [0] })).code, 403);
  assert.equal((await f.gc(4, "vote", { room_id: 2, message_id: m.id, opts: [0] })).code, 404, "message of another room");
  assert.equal((await f.gc(3, "vote", { room_id: 1, message_id: m.id, opts: [0, 1] })).code, 400);
  must(await f.gc(3, "vote", { room_id: 1, message_id: m.id, opts: [1] }));
  const other = must(await f.gc(2, "messages?room_id=1")).polls[m.id];
  assert.equal(other.t, 1); assert.equal(other.n, undefined, "no results before voting");
  assert.deepEqual(must(await f.gc(3, "messages?room_id=1")).polls[m.id].n, [0, 1]);
  assert.equal((await f.gc(3, "closepoll", { room_id: 1, message_id: m.id })).code, 403);
  must(await f.gc(1, "closepoll", { room_id: 1, message_id: m.id }));
  assert.equal((await f.gc(3, "vote", { room_id: 1, message_id: m.id, opts: [0] })).data.error, "poll_closed");
  assert.equal((await f.gc(2, "edit", { room_id: 1, message_id: m.id, body: "x" })).code, 403);
});

test("mentions and members list stay inside the group; forged marker lines are stripped", async () => {
  const f = fixture();
  assert.deepEqual(must(await f.gc(2, "members?room_id=1")).items.map((x) => x.id).sort(), [1, 3]);
  assert.ok(!JSON.stringify(must(await f.gc(2, "members?room_id=1"))).includes("@x"), "no emails");
  assert.equal((await f.gc(4, "members?room_id=1")).code, 403);
  const m = must(await f.say(2, { body: "@سارة محمد @غريب محمد انظرا", mentions: [3, 4] }), 201).item;
  assert.deepEqual(split(m.body).at.u, [[3, "سارة محمد"]]);
  assert.equal(stripMarks('[[img]]{"id":"1"}'), '{"id":"1"}');
  assert.equal(stripMarks("[[poll]][[at]]س"), "س");
});

test("search and older history: scoped, tolerant of Arabic letter forms", async () => {
  const f = fixture();
  const m = must(await f.say(2, { body: "المحاضرة الأولى جاهزة" }), 201).item;
  assert.equal(must(await f.gc(3, "search?room_id=1&q=" + encodeURIComponent("المحاضره الاولي"))).items[0].id, m.id);
  assert.equal((await f.gc(4, "search?room_id=1&q=" + encodeURIComponent("المحاضرة"))).code, 403);
  must(await f.dm(2, "send", { peer: 3, body: "موعد الامتحان" }), 201);
  assert.equal(must(await f.dm(3, "search?peer=2&q=" + encodeURIComponent("امتحان"))).items.length, 1);
  assert.equal(must(await f.dm(5, "search?peer=2&q=" + encodeURIComponent("امتحان"))).items.length, 0, "searches only his own conversation");
});

test("forwarding needs read access to the source; the file is copied", async () => {
  const f = fixture();
  const up = must(await f.msg(2, "msgx/photo", JPEG), 201);
  const m = must(await f.say(2, { media: up.id }), 201).item;
  assert.equal((await f.say(4, { forward: { kind: "room", id: m.id } }, 2)).code, 404, "outsider cannot pull a message out of the group");
  const d = must(await f.dm(3, "send", { peer: 5, forward: { kind: "room", id: m.id } }), 201).item, p = split(d.body);
  assert.equal(p.fw.n, "علي محمد"); assert.notEqual(p.img.id, up.id);
  assert.equal((await f.msg(5, "msgx/photo/" + p.img.id)).code, 200); assert.equal((await f.msg(5, "msgx/photo/" + up.id)).code, 404);
  assert.equal((await f.say(2, { forward: { kind: "dm", id: d.id } })).code, 404, "not a party of that conversation");
  must(await f.gc(2, "delete", { room_id: 1, message_id: m.id }));
  assert.equal((await f.msg(5, "msgx/photo/" + p.img.id)).code, 200, "the copy survives");
  const own = must(await f.say(3, { forward: { kind: "dm", id: d.id } }), 201).item;
  assert.equal((await f.gc(3, "edit", { room_id: 1, message_id: own.id, body: "تزوير" })).code, 403);
});

test("delete for me hides it from me only; clearing a conversation too", async () => {
  const f = fixture();
  const m = must(await f.say(2, { body: "س" }), 201).item;
  must(await f.gc(3, "hide", { room_id: 1, message_id: m.id }));
  assert.equal(must(await f.gc(3, "messages?room_id=1")).items.length, 0); assert.equal(must(await f.gc(1, "messages?room_id=1")).items.length, 1);
  const a = must(await f.dm(2, "send", { peer: 3, body: "أ" }), 201).item; must(await f.dm(2, "send", { peer: 3, body: "ب" }), 201);
  assert.equal((await f.dm(5, "hide", { message_id: a.id })).code, 404);
  must(await f.dm(3, "hide", { message_id: a.id }));
  assert.equal(must(await f.dm(3, "messages?peer=2")).items.length, 1);
  assert.equal(must(await f.msg(3, "msg/unread")).dm, 2);
  must(await f.dm(3, "clear", { peer: 2 }));
  assert.equal(must(await f.dm(3, "threads")).items.length, 0); assert.equal(must(await f.dm(2, "messages?peer=3")).items.length, 2);
  assert.equal(must(await f.msg(3, "msg/unread")).dm, 0);
  must(await f.dm(2, "send", { peer: 3, body: "ج" }), 201);
  assert.equal(must(await f.dm(3, "threads")).items[0].unread, 1);
});

test("DM: reply, edit window, read marks, pinning", async () => {
  const f = fixture();
  const a = must(await f.dm(2, "send", { peer: 3, body: "سؤال" }), 201).item;
  const b = must(await f.dm(3, "send", { peer: 2, body: "جواب", reply_to: a.id }), 201).item;
  assert.equal(split(b.body).re.t, "سؤال"); assert.equal(plain(b.body), "جواب");
  assert.equal((await f.dm(1, "send", { peer: 3, body: "x", reply_to: a.id })).code, 400, "quote from another conversation");
  must(await f.dm(3, "read", { peer: 2, upto: a.id }));
  assert.equal(must(await f.dm(2, "messages?peer=3")).items[0].seen, true);
  assert.equal((await f.dm(3, "edit", { message_id: a.id, body: "x" })).code, 403);
  must(await f.dm(2, "edit", { message_id: a.id, body: "سؤال معدّل" }));
  assert.ok(must(await f.dm(3, "messages?peer=2")).items[0].edited_at);
  f.q("UPDATE dm_messages SET created_at=1 WHERE id=?", a.id);
  assert.equal((await f.dm(2, "edit", { message_id: a.id, body: "متأخر" })).code, 403);
  assert.equal((await f.dm(1, "pinmsg", { message_id: a.id, on: true })).code, 404);
  must(await f.dm(3, "pinmsg", { message_id: a.id, on: true }));
  assert.equal(must(await f.dm(2, "messages?peer=3")).pin.id, a.id);
});

test("DM reports: general admin only, sees the reported message alone, can delete it", async () => {
  const f = fixture();
  must(await f.dm(2, "send", { peer: 3, body: "سر" }), 201);
  const bad = must(await f.dm(2, "send", { peer: 3, body: "شتيمة" }), 201).item;
  must(await f.dm(3, "report", { message_id: bad.id, reason: "إهانة" }));
  assert.equal((await f.msg(1, "msg/reports")).code, 403, "stage or department staff do not see private reports");
  const list = must(await f.msg(6, "msg/reports"));
  assert.deepEqual(list.items.map((x) => x.text), ["شتيمة"]); assert.ok(!JSON.stringify(list).includes("سر"));
  assert.equal((await f.msg(6, "msg/reports", { id: bad.id - 1, act: "delete" })).code, 404, "unreported messages untouchable");
  must(await f.msg(6, "msg/reports", { id: bad.id, act: "delete" }));
  assert.equal(must(await f.dm(3, "messages?peer=2")).items.length, 1);
  assert.equal(must(await f.msg(6, "msg/reports")).items.length, 0); assert.equal(must(await f.msg(6, "msg/reports?done=1")).items[0].done, "delete");
});

test("unread counters skip muted groups, quiet conversations and stages no longer mine", async () => {
  const f = fixture();
  must(await f.say(2, { body: "س" }), 201);
  must(await f.dm(2, "send", { peer: 3, body: "س" }), 201);
  assert.deepEqual([must(await f.msg(3, "msg/unread")).chat, must(await f.msg(3, "msg/unread")).dm], [1, 1]);
  must(await f.gc(3, "mute", { room_id: 1, muted: true })); must(await f.dm(3, "quiet", { peer: 2, on: true }));
  assert.deepEqual([must(await f.msg(3, "msg/unread")).chat, must(await f.msg(3, "msg/unread")).dm], [0, 0]);
  must(await f.gc(3, "mute", { room_id: 1, muted: false }));
  f.q("UPDATE user_profile SET stage_id=12 WHERE user_id=3");
  assert.equal(must(await f.msg(3, "msg/unread")).chat, 0);
});

test("notifications are throttled to one a minute per conversation", async () => {
  const f = fixture();
  const stamp = () => f.sql.prepare("SELECT at FROM msg_notified WHERE user_id=3 AND scope='dm:2-3'").get()?.at;
  must(await f.dm(2, "send", { peer: 3, body: "1" }), 201);
  const one = stamp(); assert.ok(one);
  must(await f.dm(2, "send", { peer: 3, body: "2" }), 201);
  assert.equal(stamp(), one, "second message within the minute sends nothing");
  must(await f.dm(3, "quiet", { peer: 2, on: true }));
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM msg_notified WHERE scope='room:1'").get().n, 0);
  must(await f.say(2, { body: "@سارة محمد", mentions: [3] }), 201);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM msg_notified WHERE scope='room:1' AND user_id=3").get().n, 1);
});
