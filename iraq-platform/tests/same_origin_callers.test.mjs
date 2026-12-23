// يثبّت سلوك فحص «نفس الأصل» (CSRF) لكل مسار يستعمله، كما هو اليوم على main.
// ثلاثة أنماط: متساهل (غياب Origin مقبول)، صارم (Origin مطلوب)، وSec-Fetch-Site (الدردشة الجماعية).
// كل حالة تُشغَّل على قاعدة جديدة، فلا يؤثر طلب في آخر. بيانات وهمية فقط.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { database, seedAcademic } from "./helpers/d1.mjs";
import { makeEnv as makeQbEnv } from "./helpers/qb_env.mjs";
import { handleAuth, uploadAccount, currentUser } from "../functions/_lib/auth.js";
import { handleAi } from "../functions/_lib/ai.js";
import { handleAvatar } from "../functions/_lib/avatar.js";
import { handleCatalog } from "../functions/_lib/catalog.js";
import { handleCollegeLogo } from "../functions/_lib/college_logo.js";
import { handleDm } from "../functions/_lib/dm.js";
import { handleExams } from "../functions/_lib/exams.js";
import { handlePdfNotes } from "../functions/_lib/pdfnotes.js";
import { handleQb } from "../functions/_lib/qb.js";
import { handleAssistant } from "../functions/_lib/assistant.js";
import { handleStudyAssistant } from "../functions/_lib/study_assistant.js";
import { handleGroupChat } from "../functions/_lib/group_chat.js";
import { handleActivation } from "../functions/_lib/activation.js";
import { handleAdminWorkspace } from "../functions/_lib/admin-workspace.js";
import { handleAnatomy } from "../functions/_lib/anatomy.js";
import { handleInvites } from "../functions/_lib/invites.js";
import { handleLeague } from "../functions/_lib/league.js";
import { handleOnboarding } from "../functions/_lib/onboarding.js";

const BASE = "https://example.test";
const FOREIGN = "https://evil.example";
const OWNER = 1; // owner@example.test في ADMIN_EMAILS
const ROLE_ADMIN = 3; // role=admin، يمرّ بشرط كلية الطب في anatomy

function session(sql, userId) {
  const cookie = userId.toString(16).padStart(64, "0");
  sql.prepare("INSERT OR REPLACE INTO sessions VALUES (?, ?, ?)").run(createHash("sha256").update(cookie).digest("hex"), userId, Date.now() + 60_000);
  return "ms_session=" + cookie;
}

function request(sql, { path, method = "POST", user = OWNER }, headers) {
  const h = { "content-type": "application/json", cookie: session(sql, user), ...headers };
  return new Request(BASE + path, { method, headers: h, body: "{}" });
}

async function snapshot(res) {
  if (res === null) return "null";
  if (!(res instanceof Response)) return "account";
  const text = await res.text();
  let error = "";
  try { error = JSON.parse(text).error ?? ""; } catch {}
  return res.status + " " + error;
}

async function plainRun(c, headers) {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB, ADMIN_EMAILS: "owner@example.test", ...(c.env || {}) };
  return snapshot(await c.call(request(sql, c, headers), env));
}

async function qbRun(c, headers) {
  const { env, sql, ids } = await makeQbEnv();
  return snapshot(await handleQb(request(sql, { ...c, user: ids.root }, headers), env, { currentUser }));
}

const withUser = (fn) => (req, env) => fn(req, env, { currentUser });

const LENIENT = [
  { name: "auth.js handleAuth (logout)", path: "/api/auth/logout", call: handleAuth },
  { name: "auth.js uploadAccount", path: "/api/upload", call: (req, env) => uploadAccount(env)(req) },
  { name: "ai.js", path: "/api/ai/translate", call: withUser(handleAi) },
  { name: "avatar.js", path: "/api/profile/public", call: withUser(handleAvatar) },
  { name: "catalog.js add", path: "/api/catalog/add", call: handleCatalog },
  { name: "catalog.js join", path: "/api/catalog/join", call: handleCatalog },
  { name: "catalog.js fixdepts", path: "/api/catalog/fixdepts", call: handleCatalog },
  { name: "college_logo.js", path: "/api/college-logo/1", call: withUser(handleCollegeLogo) },
  { name: "dm.js", path: "/api/dm/send", call: withUser(handleDm) },
  { name: "exams.js", path: "/api/exams", call: handleExams },
  { name: "pdfnotes.js", path: "/api/pdfnotes", call: handlePdfNotes },
  { name: "assistant.js", path: "/api/assistant/ask", call: withUser(handleAssistant) },
  { name: "study_assistant.js", path: "/api/study-assistant/ask", call: handleStudyAssistant },
  { name: "qb.js (qb_util.sameOrigin)", path: "/api/qb/attempts", run: qbRun }
];

const STRICT = [
  { name: "activation.js", path: "/api/activation-request", call: handleActivation },
  { name: "admin-workspace.js", path: "/api/admin/stage-representative", call: handleAdminWorkspace },
  { name: "anatomy.js", path: "/api/anatomy/progress", method: "PUT", user: ROLE_ADMIN, call: handleAnatomy },
  { name: "global-admin.js (via handleAuth)", path: "/api/auth/global-admins", call: handleAuth },
  { name: "invites.js", path: "/api/admin/invites", call: handleInvites },
  { name: "league.js", path: "/api/league/submit", call: handleLeague },
  { name: "onboarding.js", path: "/api/admin/universities", call: handleOnboarding }
];

const runOf = (c) => (headers) => (c.run || plainRun)(c, headers);
const isDenied = (snap) => snap === "null" || snap.startsWith("403 ");

for (const c of LENIENT) {
  test(`same-origin (lenient) ${c.name}: foreign/"null" denied, absent or empty Origin treated as same`, async () => {
    const run = runOf(c);
    const same = await run({ origin: BASE });
    const foreign = await run({ origin: FOREIGN });
    assert.ok(isDenied(foreign), `foreign Origin must be denied, got ${foreign}`);
    assert.notEqual(same, foreign, "the origin gate must be reached (same-origin differs from foreign)");
    assert.equal(await run({ origin: "null" }), foreign);
    assert.equal(await run({}), same, "absent Origin behaves like same-origin");
    assert.equal(await run({ origin: "" }), same, "empty Origin behaves like same-origin");
    assert.equal(await run({ origin: BASE + ":8443" }), foreign, "different port is a different origin");
    assert.equal(await run({ origin: "http://example.test" }), foreign, "different scheme is a different origin");
  });
}

for (const c of STRICT) {
  test(`same-origin (strict) ${c.name}: Origin required and must match`, async () => {
    const run = runOf(c);
    const same = await run({ origin: BASE });
    const foreign = await run({ origin: FOREIGN });
    assert.ok(isDenied(foreign), `foreign Origin must be denied, got ${foreign}`);
    assert.notEqual(same, foreign, "the origin gate must be reached (same-origin differs from foreign)");
    assert.equal(await run({ origin: "null" }), foreign);
    assert.equal(await run({}), foreign, "absent Origin is rejected");
    assert.equal(await run({ origin: "" }), foreign, "empty Origin is rejected");
    assert.equal(await run({ "sec-fetch-site": "same-origin" }), foreign, "Sec-Fetch-Site alone is not enough");
  });
}

test("same-origin (Sec-Fetch-Site) group_chat.js: Origin or Sec-Fetch-Site same-origin/none", async () => {
  const run = runOf({ path: "/api/group-chat/send", env: { GROUP_CHAT_ENABLED: "1" }, call: withUser(handleGroupChat) });
  const same = await run({ origin: BASE });
  const foreign = await run({ origin: FOREIGN });
  assert.ok(isDenied(foreign), `foreign Origin must be denied, got ${foreign}`);
  assert.notEqual(same, foreign);
  assert.equal(await run({ origin: "null" }), foreign);
  assert.equal(await run({}), foreign, "no Origin and no Sec-Fetch-Site is rejected");
  assert.equal(await run({ origin: "" }), foreign, "empty Origin without Sec-Fetch-Site is rejected");
  assert.equal(await run({ "sec-fetch-site": "same-origin" }), same);
  assert.equal(await run({ "sec-fetch-site": "none" }), same);
  assert.equal(await run({ "sec-fetch-site": "same-site" }), foreign);
  assert.equal(await run({ "sec-fetch-site": "cross-site" }), foreign);
  assert.equal(await run({ origin: BASE, "sec-fetch-site": "cross-site" }), foreign, "cross-site wins over a matching Origin");
  assert.equal(await run({ origin: BASE, "sec-fetch-site": "same-site" }), same, "matching Origin suffices unless cross-site");
  assert.equal(await run({ origin: FOREIGN, "sec-fetch-site": "same-origin" }), foreign, "foreign Origin wins over Sec-Fetch-Site");
});

test("same-origin (Sec-Fetch-Site) auth.js google login: no Origin needs Sec-Fetch-Site same-origin/none", async () => {
  const run = runOf({ path: "/api/auth/google", call: handleAuth });
  const same = await run({ origin: BASE });
  const foreign = await run({ origin: FOREIGN });
  assert.ok(isDenied(foreign), `foreign Origin must be denied, got ${foreign}`);
  assert.notEqual(same, foreign, "the origin gate must be reached");
  assert.equal(await run({}), foreign, "no Origin and no Sec-Fetch-Site is rejected");
  assert.equal(await run({ "sec-fetch-site": "same-origin" }), same);
  assert.equal(await run({ "sec-fetch-site": "cross-site" }), foreign);
  assert.equal(await run({ origin: BASE, "sec-fetch-site": "cross-site" }), foreign);
});
