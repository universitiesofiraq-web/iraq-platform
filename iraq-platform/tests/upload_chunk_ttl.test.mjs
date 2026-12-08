/* قطع الرفع غير المكتملة تنتهي صلاحيتها في KV، والرفع المكتمل يبقى دائماً.
   KV هنا وهمي يحاكي expirationTtl بساعة قابلة للتقديم؛ بيانات وهمية. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handle } from "../netlify/lib/core.mjs";
import { kvStore } from "../functions/_lib/kvstore.js";

const PDF = readFileSync(new URL("./fixtures/reader-sample.pdf", import.meta.url));
const ID = "aaaaaaaa-aaaa-aaaa-aaaa-0000000000c1";
const CODE = "test-code-1234";

function fakeKv() {
  const rows = new Map(); // key -> { value, metadata, expiresAt|null }
  let clock = 0;
  const live = (k) => { const r = rows.get(k); if (!r) return null; if (r.expiresAt !== null && clock >= r.expiresAt) { rows.delete(k); return null; } return r; };
  const kv = {
    puts: [],
    advance(sec) { clock += sec; },
    ttlOf(k) { const r = live(k); return r ? r.expiresAt : undefined; },
    has: (k) => !!live(k),
    async get(k, type) { const r = live(k); if (!r) return null; return type === "json" ? JSON.parse(r.value) : r.value; },
    async getWithMetadata(k, type) {
      const r = live(k); if (!r) return { value: null, metadata: null };
      const value = type === "stream" ? { cancel: async () => {} } : type === "json" ? JSON.parse(r.value) : r.value;
      return { value, metadata: r.metadata };
    },
    async put(k, v, opts = {}) {
      kv.puts.push({ key: k, opts });
      if (opts.expirationTtl !== undefined) assert.ok(opts.expirationTtl >= 60, "KV rejects expirationTtl below 60");
      rows.set(k, { value: v, metadata: opts.metadata, expiresAt: opts.expirationTtl ? clock + opts.expirationTtl : null });
    },
    async delete(k) { rows.delete(k); }
  };
  return kv;
}

function deps(kv, extra = {}) {
  return { store: kvStore(kv), env: (k) => (k === "UPLOAD_CODES" ? "tester:" + CODE : ""), ip: "1.1.1.1", now: () => Date.UTC(2026, 11, 1), ...extra };
}
const post = (path, body, headers = {}) => new Request("https://t.test/api/" + path, {
  method: "POST", headers: { "x-upload-code": CODE, ...headers }, body: typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body)
});
const sendChunk = (d, id = ID, extra = "") => handle(post(`chunk?id=${id}&index=0${extra}`, PDF), d);
const finish = (d, id = ID) => handle(post("finish", { id, chunks: 1, courseId: "s11", type: "lecture", number: 1, title: "t", filename: "a.pdf" }), d);

test("kvStore: expirationTtl option is passed to KV, floored at 60s; no option means no expiry", async () => {
  const kv = fakeKv(), s = kvStore(kv);
  await s.set("chunks/x/000", "a", { expirationTtl: 5 });
  await s.set("manifest.json", "b");
  await s.set("attempts/zz", "c");
  const by = Object.fromEntries(kv.puts.map((p) => [p.key, p.opts.expirationTtl]));
  assert.equal(by["chunks/x/000"], 60);
  assert.equal(by["manifest.json"], undefined);
  assert.equal(by["attempts/zz"], 3600, "attempts/ keeps its existing TTL");
});

test("an abandoned chunk expires from KV", async () => {
  const kv = fakeKv(), d = deps(kv);
  assert.equal((await sendChunk(d)).status, 200);
  assert.equal(kv.has(`chunks/${ID}/000`), true);
  assert.ok(kv.ttlOf(`chunks/${ID}/000`) > 0, "incomplete chunk carries an expiry");
  kv.advance(7 * 24 * 3600);
  assert.equal(kv.has(`chunks/${ID}/000`), false, "gone after a week");
});

test("account chunks expire too", async () => {
  const kv = fakeKv(), d = deps(kv, { account: async () => ({ name: "acct", role: "uploader", userId: 7 }) });
  const res = await handle(new Request(`https://t.test/api/chunk?id=${ID}&index=0&courseId=s11`, { method: "POST", body: PDF }), d);
  assert.equal(res.status, 200);
  assert.ok(kv.ttlOf(`account-chunks/7/s11/${ID}/000`) > 0);
});

test("a slow upload still completes inside the window, and the finished file never expires", async () => {
  const kv = fakeKv(), d = deps(kv);
  assert.equal((await sendChunk(d)).status, 200);
  kv.advance(3600); // an hour between the chunk and finish
  const fin = await finish(d);
  assert.equal(fin.status, 200, await fin.clone().text());
  const key = `chunks/${ID}/000`;
  assert.equal(kv.ttlOf(key), null, "completed chunk has no expiry");
  kv.advance(400 * 24 * 3600);
  const admin = { ...d, account: async () => ({ name: "boss", role: "admin" }) }; // الرفع بالرمز يدخل قائمة المراجعة: يقرؤه المشرف
  const res = await handle(new Request(`https://t.test/api/file/${ID}`), admin);
  assert.equal(res.status, 200);
  assert.equal(new Uint8Array(await res.arrayBuffer()).length, PDF.length, "file intact after a year");
  assert.equal(kv.has("manifest.json"), true, "manifest never expires");
});

test("finish with a missing chunk is still rejected and creates no manifest entry", async () => {
  const kv = fakeKv(), d = deps(kv);
  assert.equal((await finish(d)).status, 400);
  assert.equal(kv.has("manifest.json"), false);
});

/* حد Cloudflare KV: كتابة واحدة في الثانية للمفتاح نفسه (وإلا 429). عند الإنهاء تُعاد كتابة القطعة
   الأخيرة فوراً بعد رفعها، فالتثبيت يعيد المحاولة بعد انتظار قصير بدل أن يُفشل الرفع. */
function rateLimitedKv(failures) {
  const kv = fakeKv(), put = kv.put, last = new Map();
  let now = 0, left = failures;
  kv.tick = (ms) => { now += ms; };
  kv.put = async (k, v, opts = {}) => {
    if (last.has(k) && now - last.get(k) < 1000 && left > 0) { left--; throw new Error("KV PUT failed: 429 Too Many Requests"); }
    last.set(k, now);
    return put(k, v, opts);
  };
  return kv;
}

test("finish right after the only chunk survives KV's one-write-per-second limit", async () => {
  const kv = rateLimitedKv(2), waits = [];
  const d = deps(kv, { sleep: async (ms) => { waits.push(ms); kv.tick(ms); } });
  assert.equal((await sendChunk(d)).status, 200);
  const fin = await finish(d); // no time passes between the chunk and finish
  assert.equal(fin.status, 200, await fin.clone().text());
  assert.equal(kv.ttlOf(`chunks/${ID}/000`), null, "chunk pinned without expiry");
  assert.ok(waits.length >= 1 && waits.every((ms) => ms >= 1000), "waited at least a second before retrying");
  assert.equal(kv.has("manifest.json"), true);
});

test("if pinning keeps failing, finish fails and records nothing", async () => {
  const kv = rateLimitedKv(Infinity);
  const d = deps(kv, { sleep: async () => {} }); // the clock never moves: every retry is refused
  assert.equal((await sendChunk(d)).status, 200);
  const fin = await finish(d);
  assert.equal(fin.status, 500);
  assert.equal(kv.has("manifest.json"), false, "no manifest entry for a file that may later expire");
});
