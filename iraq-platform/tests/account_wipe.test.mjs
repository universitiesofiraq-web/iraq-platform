// حذف الحساب يجب أن يشمل كل جدول فيه بيانات شخصية: أي جدول جديد فيه عمود صاحب ولا يُمسح ولا يُذكر سببه يفشل هنا.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleAuth } from "../functions/_lib/auth.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const OWNER_COLUMNS = ["user_id", "owner_id", "sender_id", "reporter_id", "student_id", "blocker_id"];
// يبقى عمداً، والسبب بجانبه
const KEEP = {
  global_admins: "سجل صلاحية إدارية", global_admin_audit: "سجل تدقيق",
  chat_messages: "يُمسح النص وتبقى الخانة", dm_messages: "يُمسح النص وتبقى رسائل الطرف الآخر",
  league_members: "يُجهَّل بمُشغّل league_account_anonymized", league_submissions: "يُمسح الدليل بالمُشغّل نفسه", league_ledger: "نقاط بلا اسم",
  chat_message_archive: "نسخة إشراف", signup_events: "إحصاء دعوات بلا اسم"
};

test("every table that belongs to a user is wiped by account deletion or listed with a reason", () => {
  const { sql } = database();
  const code = ["auth.js", "mine.js"].map((f) => readFileSync(new URL("../functions/_lib/" + f, import.meta.url), "utf8")).join("\n");
  const missing = [];
  for (const { name } of sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    const cols = sql.prepare(`SELECT name FROM pragma_table_info('${name}')`).all().map((c) => c.name);
    if (!cols.some((c) => OWNER_COLUMNS.includes(c)) || KEEP[name]) continue;
    if (!new RegExp(`(DELETE FROM|UPDATE) ${name}\\b`).test(code) && !code.includes(`"${name}"`)) missing.push(name + "(" + cols.filter((c) => OWNER_COLUMNS.includes(c)) + ")");
  }
  assert.deepEqual(missing, []);
});

test("a global admin deletes an account for good; admins and self are protected", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  const del = (who, body) => handleAuth(signedRequest(sql, "/api/auth/user/delete", who, body), env).then((r) => r.status);
  sql.prepare("INSERT INTO user_data(user_id,k,v,t) VALUES(3,'ms.fav','[1]',1)").run();
  assert.equal(await del(2, { id: 3, confirm: "DELETE" }), 403, "ممثل الجامعة لا يحذف حساباً");
  assert.equal(await del(1, { id: 3 }), 400);
  assert.equal(await del(1, { id: 1, confirm: "DELETE" }), 409);
  assert.equal(await del(1, { id: 3, confirm: "DELETE" }), 200);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM user_data WHERE user_id=3").get().n, 0);
  assert.match(sql.prepare("SELECT email FROM users WHERE id=3").get().email, /deleted\.invalid$/);
  assert.equal(await del(1, { id: 3, confirm: "DELETE" }), 404);
  assert.equal(sql.prepare("SELECT action FROM scope_audit ORDER BY id DESC").get().action, "account_delete");
});
