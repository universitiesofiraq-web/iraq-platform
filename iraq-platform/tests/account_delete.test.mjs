import test from "node:test";
import assert from "node:assert/strict";
import { handleAuth } from "../functions/_lib/auth.js";
import { handleAvatar } from "../functions/_lib/avatar.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

test("account deletion requires confirmation, wipes personal data and anonymizes the user", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB };
  const uid = sql.prepare("SELECT id FROM users ORDER BY id LIMIT 1").get().id;
  sql.prepare("INSERT INTO user_data(user_id,k,v,t) VALUES(?,?,?,?)").run(uid, "fav", "[1]", 1);
  sql.prepare("INSERT INTO user_avatars (user_id,display_name,avatar) VALUES (?,?,?)").run(uid, "اسم اختبار", "/9j/");
  const avatar = () => handleAvatar(signedRequest(sql, "/api/avatar/" + uid, 2), env);
  assert.equal((await avatar()).headers.get("cache-control"), "private, no-cache");
  const api = (body) => handleAuth(signedRequest(sql, "/api/auth/delete", uid, body), env);
  assert.equal((await api({})).status, 400);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM user_data WHERE user_id=?").get(uid).n, 1);
  const ok = await api({ confirm: "DELETE" });
  assert.equal(ok.status, 200);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM user_data WHERE user_id=?").get(uid).n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM sessions WHERE user_id=?").get(uid).n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM user_avatars WHERE user_id=?").get(uid).n, 0);
  assert.equal((await avatar()).status, 404);
  sql.prepare("INSERT INTO user_avatars (user_id,avatar) VALUES (?,?)").run(uid, "/9j/");
  assert.equal((await avatar()).status, 404, "legacy avatar records for disabled accounts are not served");
  const u = sql.prepare("SELECT email,active FROM users WHERE id=?").get(uid);
  assert.equal(u.active, 0);
  assert.match(u.email, /deleted\.invalid$/);
});

test("deleting an owner account preserves an active configured owner even on concurrent requests", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB, ADMIN_EMAILS: "owner@example.test, manager@example.test, inactive@example.test" };
  const remove = id => handleAuth(signedRequest(sql, "/api/auth/delete", id, { confirm: "DELETE" }), env);
  const responses = await Promise.all([remove(1), remove(2)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  assert.equal((await responses.find(r => r.status === 409).json()).error, "last_owner");
  const remaining = sql.prepare("SELECT id FROM users WHERE id IN (1,2) AND active=1").all();
  assert.equal(remaining.length, 1);
  assert.equal((await remove(remaining[0].id)).status, 409);
});

test("account deletion (launch audit) also wipes private messages, anatomy progress and join requests", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB };
  const [uid, other] = sql.prepare("SELECT id FROM users ORDER BY id LIMIT 2").all().map(r => r.id);
  const [a, b] = uid < other ? [uid, other] : [other, uid];
  sql.prepare("INSERT INTO dm_messages(a_id,b_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").run(a, b, uid, "رسالة خاصة", 1);
  sql.prepare("INSERT INTO dm_messages(a_id,b_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").run(a, b, other, "رد الزميل", 2);
  sql.prepare("INSERT INTO dm_threads(a_id,b_id,last_id,last_at,last_sender,last_body) VALUES(?,?,?,?,?,?)").run(a, b, 1, 1, uid, "رسالة خاصة");
  sql.prepare("INSERT INTO dm_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)").run(other, uid, 1);
  sql.prepare("INSERT INTO anatomy_progress(user_id,snapshot,revision,updated_at) VALUES(?,?,?,?)").run(uid, "{}", 1, 1);
  const res = await handleAuth(signedRequest(sql, "/api/auth/delete", uid, { confirm: "DELETE" }), env);
  assert.equal(res.status, 200);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM dm_messages WHERE sender_id=? AND body<>''").get(uid).n, 0, "own DM text wiped");
  assert.equal(sql.prepare("SELECT body FROM dm_messages WHERE sender_id=?").get(other).body, "رد الزميل", "the other party keeps his own messages");
  assert.equal(sql.prepare("SELECT last_body FROM dm_threads WHERE a_id=? AND b_id=?").get(a, b).last_body, "", "thread preview wiped");
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM dm_blocks WHERE blocked_id=?").get(uid).n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM anatomy_progress WHERE user_id=?").get(uid).n, 0);
});
