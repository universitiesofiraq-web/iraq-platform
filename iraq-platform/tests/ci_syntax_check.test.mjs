// فحص خطوة «صياغة ملفات JavaScript» في CI: يجب أن تفشل إن لم يطابق نمطٌ أيَّ ملف
// (مجلد أُعيدت تسميته مثلاً)، لا أن تنجح خضراء دون أن تفحص شيئاً.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../scripts/ci-syntax-check.sh", import.meta.url));

function tree() {
  const root = mkdtempSync(join(tmpdir(), "ci-syntax-"));
  const put = (p, s = "export const x = 1;\n") => {
    mkdirSync(join(root, p, ".."), { recursive: true });
    writeFileSync(join(root, p), s);
  };
  put("site/js/app.js");
  put("site/sw.js");
  put("functions/_lib/auth.js");
  put("netlify/lib/core.mjs");
  put("functions/api/[[path]].js");
  return root;
}

const run = (root) => spawnSync("bash", [SCRIPT], { cwd: root, encoding: "utf8" });

test("ci syntax check passes on a complete, valid tree and reports the file count", () => {
  const root = tree();
  try {
    const r = run(root);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /5/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

for (const [what, from] of [
  ["functions/_lib renamed", "functions/_lib"],
  ["netlify/lib renamed", "netlify/lib"],
  ["site/js renamed", "site/js"],
  ["functions/api renamed", "functions/api"],
]) {
  test(`ci syntax check fails when a listed pattern matches nothing (${what})`, () => {
    const root = tree();
    try {
      renameSync(join(root, from), join(root, from + "_renamed"));
      const r = run(root);
      assert.notEqual(r.status, 0, "must not pass green without checking files");
      assert.match(r.stdout + r.stderr, /::error/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}

test("ci syntax check fails when site/sw.js is missing", () => {
  const root = tree();
  try {
    rmSync(join(root, "site/sw.js"));
    assert.notEqual(run(root).status, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("ci syntax check still fails on a real syntax error", () => {
  const root = tree();
  try {
    writeFileSync(join(root, "functions/_lib/auth.js"), "export const = ;\n");
    const r = run(root);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /::error file=iraq-platform\/functions\/_lib\/auth\.js/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
