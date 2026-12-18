// بيانات القسم تُحفظ في المتصفح دقيقة؛ هذا الفحص يتأكد أن أي تعديل ناجح في الدليل أو الإدارة
// يغيّر «iq.platv» (theme.js) وأن data/courses.js يضيفه إلى الطلب فلا تظهر نسخة قديمة بعد إضافة مادة.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../site/" + p, import.meta.url), "utf8");

function themeWindow(status) {
  const store = new Map();
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  const root = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, hasAttribute(k) { return k in this.attrs; } };
  const document = { documentElement: root, readyState: "complete", activeElement: null, querySelector: () => null, addEventListener() {}, dispatchEvent() {} };
  const window = { matchMedia: () => ({ matches: false }), addEventListener() {}, fetch: async () => ({ ok: status < 400, status }) };
  vm.runInNewContext(read("js/theme.js"), { window, document, localStorage, location: { pathname: "/platform.html" }, CustomEvent: class {} });
  return { fetch: window.fetch, store };
}

test("a successful catalog/admin change bumps iq.platv; reads and failures do not", async () => {
  const ok = themeWindow(200);
  await ok.fetch("/api/catalog/add", { method: "GET" });
  await ok.fetch("/api/auth/me", { method: "POST" });
  assert.equal(ok.store.get("iq.platv"), undefined);
  await ok.fetch("/api/catalog/add", { method: "POST", body: "{}" });
  assert.match(ok.store.get("iq.platv"), /^\d+$/);
  const admin = themeWindow(200);
  await admin.fetch("/api/admin/universities", { method: "POST" });
  assert.match(admin.store.get("iq.platv"), /^\d+$/);
  const bad = themeWindow(403);
  await bad.fetch("/api/catalog/add", { method: "POST" });
  assert.equal(bad.store.get("iq.platv"), undefined);
});

test("data/courses.js adds iq.platv to the department request", async () => {
  let url = "";
  const fetch = async (u) => { url = u; return { status: 200, text: async () => JSON.stringify({ ok: true, dept: { id: 7, name: "د" }, site: { department: "د", university: "ج", college: "ك" }, semesters: [{ id: 11, name: "س" }], courses: [] }) }; };
  const store = new Map([["iq.platv", "1700000000000"]]);
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const ctx = { fetch, localStorage, URLSearchParams, JSON, Promise, setTimeout, clearTimeout, location: { search: "?dept=7", replace() {} } };
  vm.runInNewContext(read("data/courses.js"), ctx);
  await ctx.IQ_READY;
  assert.equal(url, "/api/platform?dept=7&v=1700000000000");
});
