// المساعد الموحّد لفحص «نفس الأصل» (functions/_lib/origin.js) وحارس يمنع عودة النسخ المكرّرة.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { sameOriginOrAbsent, sameOriginStrict, sameOriginOrFetchSite } from "../functions/_lib/origin.js";

const BASE = "https://example.test";
const req = (headers = {}, path = "/api/x") => new Request(BASE + path, { method: "POST", headers });

const CASES = [
  // [وصف، ترويسات، متساهل، صارم، Sec-Fetch-Site]
  ["same Origin", { origin: BASE }, true, true, true],
  ["absent Origin", {}, true, false, false],
  ["empty Origin", { origin: "" }, true, false, false],
  ["foreign Origin", { origin: "https://evil.example" }, false, false, false],
  ['"null" Origin', { origin: "null" }, false, false, false],
  ["other port", { origin: BASE + ":8443" }, false, false, false],
  ["other scheme", { origin: "http://example.test" }, false, false, false],
  ["trailing slash", { origin: BASE + "/" }, false, false, false],
  ["Sec-Fetch-Site same-origin, no Origin", { "sec-fetch-site": "same-origin" }, true, false, true],
  ["Sec-Fetch-Site none, no Origin", { "sec-fetch-site": "none" }, true, false, true],
  ["Sec-Fetch-Site same-site, no Origin", { "sec-fetch-site": "same-site" }, true, false, false],
  ["Sec-Fetch-Site cross-site, no Origin", { "sec-fetch-site": "cross-site" }, true, false, false],
  ["same Origin + cross-site", { origin: BASE, "sec-fetch-site": "cross-site" }, true, true, false],
  ["foreign Origin + same-origin", { origin: "https://evil.example", "sec-fetch-site": "same-origin" }, false, false, false]
];

for (const [name, headers, lenient, strict, fetchSite] of CASES) {
  test(`origin helpers: ${name}`, () => {
    assert.equal(sameOriginOrAbsent(req(headers)), lenient, "sameOriginOrAbsent");
    assert.equal(sameOriginStrict(req(headers)), strict, "sameOriginStrict");
    assert.equal(sameOriginOrFetchSite(req(headers)), fetchSite, "sameOriginOrFetchSite");
  });
}

test("origin helpers compare against the request URL's own origin", () => {
  const r = new Request("https://preview.example.test:444/api/x?y=1", { method: "POST", headers: { origin: "https://preview.example.test:444" } });
  assert.equal(sameOriginOrAbsent(r), true);
  assert.equal(sameOriginStrict(r), true);
  assert.equal(sameOriginOrFetchSite(r), true);
});

// كل مستدعٍ يستعمل النمط نفسه الذي كان يستعمله قبل التوحيد (لا تخفيف للأمان).
const EXPECTED = {
  "activation.js": ["sameOriginStrict"],
  "admin-workspace.js": ["sameOriginStrict"],
  "ai.js": ["sameOriginOrAbsent"],
  "anatomy.js": ["sameOriginStrict"],
  "auth.js": ["sameOriginOrAbsent", "sameOriginOrFetchSite"],
  "avatar.js": ["sameOriginOrAbsent"],
  "catalog.js": ["sameOriginOrAbsent"],
  "college_logo.js": ["sameOriginOrAbsent"],
  "dm.js": ["sameOriginOrAbsent"],
  "exams.js": ["sameOriginOrAbsent"],
  "global-admin.js": ["sameOriginStrict"],
  "group_chat.js": ["sameOriginOrFetchSite"],
  "invites.js": ["sameOriginStrict"],
  "league.js": ["sameOriginStrict"],
  "onboarding.js": ["sameOriginStrict"],
  "pdfnotes.js": ["sameOriginOrAbsent"],
  "qb_util.js": ["sameOriginOrAbsent"],
  "study_assistant.js": ["sameOriginOrAbsent"]
};
const HELPERS = ["sameOriginOrAbsent", "sameOriginStrict", "sameOriginOrFetchSite"];
const libDir = new URL("../functions/_lib/", import.meta.url);

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(new URL(e.name + "/", dir)) : /\.(m?js)$/.test(e.name) ? [new URL(e.name, dir)] : []);
}

test("no copy of the Origin / Sec-Fetch-Site check outside functions/_lib/origin.js", () => {
  const offenders = sourceFiles(new URL("../functions/", import.meta.url))
    .concat(sourceFiles(new URL("../netlify/", import.meta.url)))
    .filter((f) => !f.pathname.endsWith("/functions/_lib/origin.js"))
    .filter((f) => /headers\.get\(\s*["'](origin|sec-fetch-site)["']\s*\)/i.test(readFileSync(f, "utf8")))
    .map((f) => f.pathname.split("/iraq-platform/").pop());
  assert.deepEqual(offenders, []);
});

test("each caller imports exactly the helper matching its previous semantics", () => {
  for (const [file, want] of Object.entries(EXPECTED)) {
    const src = readFileSync(new URL(file, libDir), "utf8");
    const m = /import\s*\{([^}]*)\}\s*from\s*["']\.\/origin\.js["']/.exec(src);
    assert.ok(m, `${file} must import from ./origin.js`);
    const got = m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter((s) => HELPERS.includes(s)).sort();
    assert.deepEqual(got, want, file);
  }
});
