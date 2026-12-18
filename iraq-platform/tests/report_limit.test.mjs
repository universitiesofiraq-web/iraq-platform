// Run from iraq-platform/: node --test tests/report_limit.test.mjs
// تدقيق الإطلاق: بلاغ الملف العام (POST /api/report) محدود لكل جهاز، وعن ملف موجود فقط، ولا يتوقف نهائياً بعد 500 بلاغ.
import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../netlify/lib/core.mjs";

const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-00000000000a";
function memStore(seed = {}) {
  const m = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    m,
    async get(k, o = {}) { const v = m.get(k); return v === undefined ? null : o.type === "json" ? JSON.parse(v) : v; },
    async set(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async getMetadata() { return null; }
  };
}
function deps(store, ip = "1.1.1.1", t = 1e12) {
  return { store, env: () => "", ip, now: () => t };
}
const report = (d, id = FILE) => handle(new Request("https://p.test/api/report", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, reason: "ملف خاطئ" })
}), d);
const manifest = [{ id: FILE, kind: "file", courseId: "s1", status: "approved" }];

test("report: only for an existing file", async () => {
  const store = memStore({ "manifest.json": manifest });
  assert.equal((await report(deps(store), "bbbbbbbb-bbbb-4bbb-8bbb-00000000000b")).status, 404);
  assert.equal((await report(deps(store))).status, 200);
});

test("report: one device is limited per hour, another device is not", async () => {
  const store = memStore({ "manifest.json": manifest });
  for (let i = 0; i < 10; i++) assert.equal((await report(deps(store))).status, 200);
  assert.equal((await report(deps(store))).status, 429);
  assert.equal((await report(deps(store, "2.2.2.2"))).status, 200);
  assert.equal((await report(deps(store, "1.1.1.1", 1e12 + 3601 * 1000))).status, 200, "window resets after an hour");
});

test("report: closed reports are pruned so reporting never stops for good", async () => {
  const old = Array.from({ length: 500 }, (_, i) => ({ rid: "r" + i, id: FILE, reason: "x", at: "2026-01-01", open: false }));
  const store = memStore({ "manifest.json": manifest, "reports.json": old });
  assert.equal((await report(deps(store))).status, 200);
  const list = JSON.parse(store.m.get("reports.json"));
  assert.equal(list.length, 500);
  assert.equal(list.filter((r) => r.open).length, 1);
});
