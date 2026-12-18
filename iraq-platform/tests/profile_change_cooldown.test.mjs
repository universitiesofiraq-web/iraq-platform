// الكلية والمرحلة يختارهما الطالب بنفسه: التسجيل الأول حر، وتغييرهما بعد ذلك مقيَّد بأسبوع، والمشرف العام مستثنى.
import test from "node:test";
import assert from "node:assert/strict";
import { handleCatalog } from "../functions/_lib/catalog.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const DAY = 86400000;

function fixture() {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec(`
    INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES
      (9,'9','s@example.test','طالب','student',1,0),
      (10,'10','owner@example.test','المشرف','student',1,0);
    INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1);
  `);
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  const join = (who, body) => handleCatalog(signedRequest(sql, "/api/catalog/join", who, body), env);
  const stageOf = who => sql.prepare("SELECT st.number AS n FROM user_profile p JOIN stages st ON st.id=p.stage_id WHERE p.user_id=?").get(who)?.n;
  return { sql, join, stageOf };
}

test("first registration is free; moving to another stage is allowed once, then locked for a week", async () => {
  const { sql, join, stageOf } = fixture();
  assert.equal((await join(9, { department_id: 1, stage: 2 })).status, 200);
  assert.equal(stageOf(9), 2);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM profile_changes").get().n, 0, "تسجيل أول مرة لا يُحتسب تغييراً");
  assert.equal((await join(9, { department_id: 1, stage: 2 })).status, 200, "إعادة تسجيل المرحلة نفسها لا تُحتسب");
  assert.equal((await join(9, { department_id: 1, stage: 3 })).status, 200, "أول تغيير حر");
  assert.equal(stageOf(9), 3);
  const locked = await join(9, { department_id: 1, stage: 1 });
  assert.equal(locked.status, 429);
  const body = await locked.json();
  assert.equal(body.error, "change_too_soon");
  assert.ok(body.retry_after_days >= 1 && body.retry_after_days <= 7);
  assert.equal(stageOf(9), 3, "الرفض لا يغيّر المرحلة");
  sql.exec(`UPDATE profile_changes SET changed_at=${Date.now() - 8 * DAY} WHERE user_id=9`);
  assert.equal((await join(9, { department_id: 1, stage: 1 })).status, 200, "بعد أسبوع يُسمح");
  assert.equal(stageOf(9), 1);
});

test("global admin is exempt from the change cooldown", async () => {
  const { join, stageOf } = fixture();
  assert.equal((await join(10, { department_id: 1, stage: 1 })).status, 200);
  assert.equal((await join(10, { department_id: 1, stage: 2 })).status, 200);
  assert.equal((await join(10, { department_id: 1, stage: 3 })).status, 200);
  assert.equal(stageOf(10), 3);
});
