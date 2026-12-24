/* واجهة الطالب: عامل الخدمة، حصر الهوية الطبية، والقائمة الجانبية (node --test tests/interface.test.mjs) */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const site = name => new URL("../site/" + name, import.meta.url);
const read = name => readFileSync(site(name), "utf8");
const ORIGIN = "https://example.test";

function worker({ importScripts } = {}) {
  const handlers = {}, stores = new Map();
  const open = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name), url = r => (typeof r === "string" ? r : r.url);
    return {
      async match(r, o) {
        if (m.has(url(r))) return m.get(url(r)).clone();
        if (o && o.ignoreSearch) for (const [k, v] of m) if (k.split("?")[0] === url(r).split("?")[0]) return v.clone();
      },
      async put(r, res) { m.set(url(r), res); }, async delete(r) { return m.delete(url(r)); },
      async keys() { return [...m.keys()].map(u => ({ url: u })); }
    };
  };
  const ctx = {
    URL, Response, Request, Headers, setTimeout, clearTimeout, location: { origin: ORIGIN }, importScripts,
    net: async () => new Response("ok"), self: { addEventListener: (n, h) => { handlers[n] = h; }, clients: { claim() {} } },
    caches: { open: async n => open(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n) }
  };
  ctx.fetch = (...a) => ctx.net(...a);
  vm.runInNewContext(read("sw.js"), ctx);
  const get = (path, mode) => {
    let r; const req = new Request(ORIGIN + path);
    if (mode) Object.defineProperty(req, "mode", { value: mode });
    handlers.fetch({ request: req, respondWith: v => { r = v; }, waitUntil() {} });
    return r;
  };
  const saved = () => [...stores].flatMap(([n, m]) => [...m.keys()].map(k => n + " " + k.replace(ORIGIN, "")));
  return { get, saved, ctx };
}
const settle = () => new Promise(r => setTimeout(r, 20));

test("a missing or broken push script never stops the worker", async () => {
  const w = worker({ importScripts() { throw new Error("NetworkError"); } });
  assert.equal(await (await w.get("/platform.html")).text(), "ok");
});

test("reader, notebook and every private API stay untouched by the worker", () => {
  const w = worker();
  for (const p of ["/dafter.html", "/dafter", "/pdf-notes.html?file=x", "/api/auth/me", "/api/msg/unread", "/api/anatomy/access", "/api/grades"]) assert.equal(w.get(p), undefined, p);
});

test("HTML sent in place of a missing script or image is not stored", async () => {
  const w = worker();
  w.ctx.net = async () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } });
  await w.get("/js/quick.js?v=1"); await w.get("/assets/none.webp"); await settle();
  assert.deepEqual(w.saved(), []);
});

test("a new asset version replaces the old one; offline falls back to any saved version", async () => {
  const w = worker();
  await w.get("/js/app.js?v=1"); await settle(); await w.get("/js/app.js?v=2"); await settle();
  assert.deepEqual(w.saved(), ["ms-static-1 /js/app.js?v=2"]);
  w.ctx.net = async () => { throw new TypeError("offline"); };
  assert.equal(await (await w.get("/js/app.js?v=3")).text(), "ok");
});

test("pages: fresh from the network, saved copy offline, explanation page otherwise", async () => {
  const w = worker();
  await w.get("/course.html?id=a", "navigate"); await w.get("/offline.html"); await settle();
  w.ctx.net = async () => { throw new TypeError("offline"); };
  assert.equal(await (await w.get("/course.html?id=b", "navigate")).text(), "ok");
  assert.equal((await w.get("/league.html", "navigate")).status, 200);
  assert.equal((await w.get("/api-docs.json")).type, "error");
});

test("medical files are requested only by the script that waits for the server's approval", () => {
  for (const page of ["platform.html", "course.html", "semester.html", "study.html", "subject.html", "index.html"]) {
    assert.doesNotMatch(read(page), /medical-banner|lab-card|brain-pearl|assets\/lab\//, page);
  }
  const js = read("js/medical-home.js");
  assert.ok(js.indexOf("MS.med().then") < js.indexOf('css("css/medical-banner.css'));
  assert.match(js, /if \(!ok \|\| !hero\) return;/);
  assert.doesNotMatch(read("sw.js"), /medical-banner|brain-pearl|assets\/lab/);
  const lab = read("anatomy/index.html");
  assert.deepEqual([...lab.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), [], "the lab page loads no script before approval");
  assert.ok(lab.indexOf("allowed().then") > 0 && lab.indexOf("allowed().then") < lab.indexOf('fetch("game/manifest.json"'));
});

test("offline list of the lab points at files that exist", () => {
  const list = JSON.parse(read("anatomy/offline-files.json"));
  assert.ok(list.length > 100);
  for (const f of list) assert.ok(existsSync(site("anatomy/game/" + f.split("?")[0])), f);
});

test("ported shell carries no Medixa branding", () => {
  for (const f of ["js/medical-home.js", "css/medical-banner.css", "js/motion.js", "css/motion.css", "js/offline-auto.js", "js/lab-card.js", "js/medical-banner.js", "anatomy/index.html", "anatomy/home.js", "anatomy/assist.js", "anatomy/ar.js", "platform.html", "course.html"]) {
    assert.doesNotMatch(read(f).replace(/window\.Medixa\w+|Medixa(?:Viewer|StudySummary|Report)\b/g, ""), /medixa|ميدكسا/i, f);
  }
});

test("side menu: one place per destination", () => {
  const nav = read("js/nav.js"), body = nav.slice(nav.indexOf("var NAV"), nav.indexOf("var FOOT"));
  const hrefs = [...body.matchAll(/href: "([^"]+)"/g)].map(m => m[1]);
  assert.ok(hrefs.length > 15);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.doesNotMatch(body, /soon: true/);
});

test("install asks the server for every shell file instead of trusting the HTTP cache", async () => {
  const asked = [], handlers = {};
  vm.runInNewContext(read("sw.js"), {
    URL, Response, Headers, location: { origin: "https://example.test" }, importScripts() {},
    Request: class { constructor(url, init = {}) { this.url = url; this.cache = init.cache; } },
    self: { addEventListener: (n, h) => { handlers[n] = h; }, skipWaiting: async () => {}, clients: { claim() {} } },
    caches: { open: async () => ({ add: async r => { asked.push(r); if (r.url === "offline.html") throw new Error("404"); } }), keys: async () => [], delete: async () => {} }
  });
  let done; handlers.install({ waitUntil: p => { done = p; } }); await done;
  assert.ok(asked.length > 10);
  assert.ok(asked.every(r => r.cache === "no-cache"));
});
