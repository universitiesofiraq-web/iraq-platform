import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { serviceErrorResponse } from "../functions/_lib/service-errors.js";
import { onRequest } from "../functions/_middleware.js";
import { handleCatalog } from "../functions/_lib/catalog.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

const script = name => readFileSync(new URL("../site/" + name, import.meta.url), "utf8");
const CURRENT = /var V = "([^"]+)"/.exec(script("sw.js"))[1];
const quotaError = () => new Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit. private diagnostic");

test("offline caching excludes private APIs and keeps only explicitly public uploaded files", async () => {
  const origin = "https://example.test";
  const handlers = {}, stored = new Map(), removed = [];
  const cache = {
    async match(req) { return stored.get(req.url); },
    async put(req, response) { stored.set(req.url, response); },
    async delete(req) { stored.delete(req.url); }
  };
  let network = async () => new Response("public", { headers: { "cache-control": "public, max-age=60" } });
  vm.runInNewContext(script("sw.js"), {
    URL, Response, location: { origin },
    fetch: (...args) => network(...args),
    self: { addEventListener: (name, handler) => { handlers[name] = handler; }, clients: { claim() {} } },
    caches: {
      open: async () => cache,
      keys: async () => ["ms-v1", "ms-v2", CURRENT, "ms-files", "ms-files-public", "another-app"],
      delete: async key => removed.push(key)
    }
  });
  let activation;
  handlers.activate({ waitUntil: task => { activation = task; } });
  await activation;
  assert.deepEqual(removed, ["ms-v1", "ms-v2", "ms-files"]);

  const fetchThroughWorker = path => {
    let response;
    handlers.fetch({ request: new Request(origin + path), respondWith: value => { response = value; } });
    return response;
  };
  assert.equal(fetchThroughWorker("/api/avatar/1"), undefined);
  assert.equal(fetchThroughWorker("/api/pdfnotes/asset/doc"), undefined);
  assert.equal(fetchThroughWorker("/api/new-account-feature"), undefined);
  const file = "/api/file/lecture";
  assert.equal((await fetchThroughWorker(file)).status, 200);
  assert.ok(stored.has(origin + file));
  network = async () => { throw new TypeError("offline"); };
  assert.equal((await fetchThroughWorker(file)).status, 200);
  assert.equal((await fetchThroughWorker(file + "?download=1")).type, "error");
  network = async () => new Response("private", { headers: { "cache-control": "private, max-age=60" } });
  assert.equal((await fetchThroughWorker(file)).status, 200);
  assert.equal(stored.has(origin + file), false);
  network = async () => new Response(null, { status: 403 });
  stored.set(origin + file, new Response("old public response"));
  assert.equal((await fetchThroughWorker(file)).status, 403);
  assert.equal(stored.has(origin + file), false);
});

async function loginScreen({ next = "", user = null, saved, profile = null, status = 200 } = {}) {
  class Element {
    constructor() { this.children = []; this.events = {}; }
    appendChild(child) { this.children.push(child); }
    addEventListener(name, fn) { this.events[name] = fn; }
  }
  const actions = new Element(), guest = new Element(), calls = [];
  actions.querySelector = () => guest;
  const elements = { actions, notice: new Element(), googleBtn: new Element() };
  const search = next ? "?next=" + encodeURIComponent(next) : "";
  const location = { search, href: "https://example.test/login" + search };
  vm.runInNewContext(script("js/login.js"), {
    URL, URLSearchParams, location, window: {},
    localStorage: { getItem: () => saved && JSON.stringify({ id: saved }) },
    document: {
      getElementById: id => elements[id] || null,
      createElement: () => new Element(),
      createTextNode: text => text
    },
    MSAuth: {
      me: async () => user,
      api: async (_, path) => {
        calls.push(path);
        return path === "catalog/me" ? { status, data: { profile } } : { status: 200, data: { ready: false } };
      }
    }
  });
  await Promise.resolve();
  return { location, calls, guest, actions };
}

test("guest continuation avoids the sign-in loop and keeps valid public destinations", async () => {
  for (const [next, saved, expected] of [
    ["", null, "index.html"],
    ["join.html?change=1", 4, "platform.html?dept=4"],
    ["login", null, "index.html"],
    ["https://foreign.test", null, "index.html"],
    ["catalog.html", null, "catalog.html"]
  ]) {
    const { location, calls, guest } = await loginScreen({ next, saved });
    guest.events.click();
    assert.equal(location.href, expected);
    assert.ok(!calls.includes("catalog/me"));
  }
});

test("signed-in continuation prefers the current account's active department", async () => {
  const user = { name: "طالب", role: "student" };
  for (const [profile, status, expected] of [
    [{ department_id: 7, university_state: "active" }, 200, "platform.html?dept=7"],
    [{ department_id: 7, university_state: "suspended" }, 200, "join.html"],
    [null, 200, "join.html"],
    [null, 401, "index.html"]
  ]) {
    const { location, calls, actions } = await loginScreen({ user, saved: 3, profile, status });
    actions.children[1].events.click();
    await Promise.resolve();
    assert.equal(location.href, expected);
    assert.deepEqual(calls, ["catalog/me"]);
  }
});

test("logout preserves local state on a failed request and clears account data on success", async () => {
  const saved = new Map([
    ["ms.fav", "[]"], ["ms.sync.t", "{}"], ["iq.dept", "{}"], ["iq.stage", "{}"], ["theme", "dark"]
  ]);
  const context = {
    window: {}, location: { pathname: "/login.html" }, clearTimeout,
    localStorage: {
      getItem: key => saved.get(key) ?? null,
      removeItem: key => saved.delete(key)
    },
    fetch: async () => { throw new TypeError("offline"); }
  };
  vm.runInNewContext(script("js/auth.js"), context);
  const auth = context.window.MSAuth;
  const user = { id: 1 };
  auth.afterLogin(user);
  await assert.rejects(auth.logout(), /logout_failed/);
  assert.equal(auth.user(), user);
  assert.equal(saved.size, 5);
  context.fetch = async () => Response.json({ ok: true });
  await auth.logout();
  assert.equal(auth.user(), null);
  assert.deepEqual([...saved], [["theme", "dark"]]);
});

test("database failures return a retryable response without exposing diagnostics", async () => {
  for (const structured of [false, true]) {
    const response = serviceErrorResponse(quotaError(), structured);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "60");
    const data = await response.json();
    assert.equal(structured ? data.error.code : data.error, "database_quota_exceeded");
    assert.doesNotMatch(JSON.stringify(data), /D1_ERROR|private diagnostic/);
  }
  const response = await onRequest({
    request: new Request("https://example.test/api/auth/me"), env: {},
    next: async () => { throw quotaError(); }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "database_quota_exceeded");
});

test("failed catalog requests do not become successful empty catalogs", async () => {
  let reads = 0;
  const DB = { prepare() { reads++; throw quotaError(); } };
  const response = await handleCatalog(new Request("https://example.test/api/catalog/index"), { DB });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "database_quota_exceeded");
  assert.equal(reads, 1, "quota errors must not trigger the legacy kind-column retry");
});

test("public search reuses metadata but immediately respects suspension and activation", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec("INSERT INTO university_onboarding VALUES (1,'active',2,1,1,1)");
  const calls = [];
  const counted = { prepare(query) { calls.push(query); return DB.prepare(query); } };
  const request = () => handleCatalog(new Request("https://example.test/api/catalog/index"), { DB: counted });
  const first = await (await request()).json();
  assert.deepEqual(first.u.map(row => row[0]), [1]);
  assert.deepEqual(first.c.map(row => row[0]), [1]);
  assert.deepEqual(first.d.map(row => row[0]), [1]);
  calls.length = 0;
  assert.deepEqual(await (await request()).json(), first);
  assert.equal(calls.filter(query => /^SELECT [cd]\.id/.test(query)).length, 0);
  sql.exec("UPDATE university_onboarding SET state='suspended' WHERE university_id=1");
  assert.deepEqual(await (await request()).json(), { ok: true, u: [], c: [], d: [] });
  sql.exec("INSERT INTO university_onboarding VALUES (2,'active',2,1,1,1)");
  const second = await (await request()).json();
  assert.deepEqual(second.u.map(row => row[0]), [2]);
  assert.deepEqual(second.c.map(row => row[0]), [2]);
  assert.deepEqual(second.d.map(row => row[0]), [2]);
  assert.equal((await handleCatalog(new Request("https://example.test/api/catalog/index?view=directory"), { DB })).status, 403);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM universities").get().n, 2);
});

test("API client distinguishes quota, sign-in and invalid responses and deduplicates concurrent reads", async () => {
  let calls = 0;
  let response = new Response(JSON.stringify({ ok: false, error: "database_quota_exceeded" }), { status: 503 });
  const context = { window: {}, Map, Error, fetch: async () => { calls++; return response.clone(); } };
  vm.runInNewContext(script("js/api-client.js"), context);
  const api = context.window.IQApi;
  const results = await Promise.allSettled([api.request("/api/catalog/index"), api.request("/api/catalog/index")]);
  assert.equal(calls, 1);
  assert.ok(results.every(result => result.status === "rejected" && result.reason.code === "database_quota_exceeded"));
  response = new Response("<html>server unavailable</html>", { status: 503 });
  await assert.rejects(api.request("/api/catalog/index"), error => error.code === "service_unavailable");
  response = new Response(JSON.stringify({ ok: false, error: "unauthorized" }), { status: 401 });
  await assert.rejects(api.request("/api/auth/me"), error => error.code === "unauthorized" && error.status === 401);
  response = new Response(JSON.stringify({ ok: true, items: [] }));
  assert.equal((await api.request("/api/catalog/index")).ok, true);
});

const platformContext = (response, saved = new Map(), search = "") => {
  const redirects = [], requests = [];
  const context = {
    URLSearchParams, Promise, setTimeout, clearTimeout, location: { search, replace: url => redirects.push(url) },
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) },
    fetch: async (url) => { requests.push(url); return { status: response.status, text: async () => JSON.stringify(response.body) }; }
  };
  vm.runInNewContext(script("data/courses.js"), context);
  return { context, saved, redirects, requests };
};
const settles = (promise) => Promise.race([promise.then(() => "ready"), new Promise(resolve => setImmediate(() => resolve("pending")))]);

test("a failed platform load preserves the saved department and stage and reports an error", async () => {
  const saved = new Map([
    ["iq.dept", JSON.stringify({ id: 1, name: "القسم" })],
    ["iq.stage", JSON.stringify({ dept: 1, stage: 2 })]
  ]);
  const before = [...saved];
  const { context, redirects } = platformContext({ status: 503, body: { ok: false, error: "database_quota_exceeded" } }, saved);
  assert.equal(await settles(context.IQ_READY), "ready", "الوعد لا يُرفض: الفشل يظهر في IQ_LOAD_ERROR");
  assert.deepEqual([...saved], before);
  assert.deepEqual(redirects, []);
  assert.equal(context.IQ_LOAD_ERROR.message, "database_quota_exceeded");
  assert.equal(context.SEMESTERS.length, 0);
});

test("the platform loads asynchronously: globals fill after IQ_READY and the stage filter applies", async () => {
  const body = { ok: true, dept: { id: 4, name: "قسم" }, site: { department: "قسم", university: "جامعة", college: "كلية" },
    semesters: [{ id: 11, name: "أ" }, { id: 21, name: "ب" }], courses: [{ id: "s1", semester: 11 }, { id: "s2", semester: 21 }] };
  const { context, saved, requests } = platformContext({ status: 200, body }, new Map(), "?dept=4&stage=2");
  assert.equal(context.COURSES.length, 0, "قبل الوعد لا بيانات");
  await context.IQ_READY;
  assert.deepEqual([...context.COURSES.map(c => c.id)], ["s2"]);
  assert.equal(context.IQ_STAGE, 2);
  assert.equal(context.IQ_DEPT.id, 4);
  assert.equal(context.IQ_LOAD_ERROR, null);
  assert.equal(context.SITE.title, "قسم — جامعة");
  assert.equal(requests[0], "/api/platform?dept=4");
  assert.equal(JSON.parse(saved.get("iq.stage")).stage, 2);
});

test("platform load redirects without a saved department or a chosen stage, and never resolves", async () => {
  const none = platformContext({ status: 200, body: {} });
  assert.deepEqual(none.redirects, ["catalog.html"]);
  assert.equal(await settles(none.context.IQ_READY), "pending");
  const body = { ok: true, dept: { id: 4, name: "ق" }, site: { department: "ق", university: "ج", college: "ك" },
    semesters: [{ id: 11, name: "أ" }, { id: 21, name: "ب" }], courses: [] };
  const multi = platformContext({ status: 200, body }, new Map(), "?dept=4");
  assert.equal(await settles(multi.context.IQ_READY), "pending");
  assert.deepEqual(multi.redirects, ["stage.html?dept=4"]);
  /* مرحلة بلا مواد في قسم متعدد المراحل: صفحة المراحل بدل خلط مواد كل المراحل */
  const missing = platformContext({ status: 200, body }, new Map(), "?dept=4&stage=3");
  assert.equal(await settles(missing.context.IQ_READY), "pending");
  assert.deepEqual(missing.redirects, ["stage.html?dept=4"]);
});

test("after registering or signing in, the student's stage is passed so the stage page is not asked again", () => {
  const join = script("join.html"), login = script("js/login.js");
  assert.match(join, /"platform\.html\?dept=" \+ dep\.id \+ "&stage=" \+ stage/);
  assert.match(login, /"&stage=" \+ stage/);
});

function uploadScreen(options, subjects, search = "") {
  class Element {
    constructor() { this.events = {}; this.children = []; this.style = {}; this.value = ""; }
    addEventListener(type, callback) { this.events[type] = callback; }
    replaceChildren(...children) { this.children = []; this.value = ""; children.forEach(child => this.appendChild(child)); }
    appendChild(child) { this.children.push(child); if (this.children.length === 1) this.value = child.value; return child; }
  }
  const source = script("contribute.html");
  const elements = new Map([...source.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, new Element()]));
  const requests = [];
  const context = {
    document: { getElementById: id => elements.get(id) }, URLSearchParams,
    location: { search },
    Option: class { constructor(text, value) { this.textContent = text; this.value = String(value); } },
    IQApi: {
      request(url) {
        requests.push(url);
        return url === "/api/upload-options" ? Promise.resolve(options) : subjects(url);
      },
      showError(target, error) { target.error = error.code; }
    }
  };
  vm.runInNewContext([...source.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1], context);
  return { elements, requests };
}
const uploadTick = () => new Promise(resolve => setImmediate(resolve));
const uploadOptions = {
  admin: true,
  universities: [{ id: 1, name_ar: "الأولى" }, { id: 2, name_ar: "الثانية" }],
  colleges: [{ id: 11, university_id: 1, name_ar: "كلية أولى" }, { id: 22, university_id: 2, name_ar: "كلية ثانية" }],
  departments: [{ id: 1, college_id: 11, name_ar: "قسم أول" }, { id: 2, college_id: 22, name_ar: "قسم ثان" }]
};

test("upload selectors discard stale material responses and reset dependent selections", async () => {
  let finishFirst;
  const { elements } = uploadScreen(uploadOptions, url => {
    if (url.includes("department_id=1&")) return new Promise(resolve => { finishFirst = resolve; });
    if (url.includes("department_id=2&")) return Promise.resolve({ items: [{ id: 22, name_ar: "مادة ثانية", stage: 1, term: 1, can_publish: true }] });
    throw new Error("Unexpected request " + url);
  });
  await uploadTick();
  const u = elements.get("u"), c = elements.get("c"), d = elements.get("d"), material = elements.get("s");
  u.value = "1"; u.events.change();
  c.value = "11"; c.events.change();
  d.value = "1"; d.events.change();
  material.value = "old-subject";
  u.value = "2"; u.events.change();
  assert.equal(d.value, "");
  assert.equal(material.value, "");
  assert.equal(elements.get("go").disabled, true);
  c.value = "22"; c.events.change();
  d.value = "2"; d.events.change();
  await uploadTick();
  assert.equal(material.children[1].value, "22");
  finishFirst({ items: [{ id: 11, name_ar: "استجابة قديمة", stage: 1, term: 1, can_publish: true }] });
  await uploadTick();
  assert.equal(material.children[1].value, "22");
});

test("a representative's single academic path is selected and locked without public catalog requests", async () => {
  const options = { admin: false,
    universities: uploadOptions.universities.slice(0,1), colleges: uploadOptions.colleges.slice(0,1),
    departments: uploadOptions.departments.slice(0,1) };
  const { elements, requests } = uploadScreen(options, () => Promise.resolve({ items: [
    { id: 12, name_ar: "مادة المرحلة الثانية", stage: 2, term: 1, can_publish: false }
  ] }));
  await uploadTick();
  for (const [id, value] of [["u","1"],["c","11"],["d","1"],["s","12"]]) {
    assert.equal(elements.get(id).value, value);
    assert.equal(elements.get(id).disabled, true);
  }
  assert.equal(elements.get("go").disabled, false);
  assert.match(elements.get("note").textContent, /بعد موافقة/);
  assert.ok(requests.every(url => url.startsWith("/api/upload-options")));
});

test("a forged material preselection fails closed instead of showing another university", async () => {
  const denied = new Error("forbidden"); denied.code = "forbidden";
  const { elements, requests } = uploadScreen(uploadOptions, () => Promise.reject(denied), "?subject=999");
  await uploadTick();
  assert.equal(elements.get("form").hidden, true);
  assert.equal(elements.get("gate").error, "forbidden");
  assert.ok(requests.includes("/api/upload-options?subject_id=999"));
});

test("university tree queries stay in the selected university and keep directory permissions", async () => {
  const { DB, sql } = database();
  seedAcademic(sql);
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  for (const id of [1, 2]) {
    const response = await handleCatalog(signedRequest(sql, "/api/catalog/index?view=directory&university_id=" + id, 1), env);
    const data = await response.json();
    assert.deepEqual(data.u.map(row => row[0]), [id]);
    assert.deepEqual(data.c.map(row => row[0]), [id]);
    assert.deepEqual(data.d.map(row => row[0]), [id]);
  }
  assert.equal((await handleCatalog(signedRequest(sql, "/api/catalog/index?view=directory&university_id=1", 3), env)).status, 403);
  const pending = await (await handleCatalog(new Request("https://example.test/api/catalog/index?university_id=1"), env)).json();
  assert.deepEqual(pending.u, []);
  assert.equal((await handleCatalog(new Request("https://example.test/api/catalog/index?university_id=bad"), env)).status, 400);
  const plan = sql.prepare(`EXPLAIN QUERY PLAN SELECT d.id, d.name_ar, d.name_en FROM departments d
    JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id
    WHERE d.college_id=? AND 1=1 ORDER BY CASE WHEN d.name_ar LIKE 'المرحلة %' THEN d.id ELSE 0 END, d.name_ar`).all(1);
  assert.ok(plan.some(row => row.detail.includes("SEARCH d USING INDEX idx_departments_college")));
  assert.ok(!plan.some(row => row.detail === "SCAN d"));
});

test("shared catalog cache rechecks active universities and never caches account permissions", async t => {
  const previous = globalThis.caches;
  const stored = new Map();
  globalThis.caches = { default: {
    async match(key) { return stored.get(key.url)?.clone(); },
    async put(key, response) { stored.set(key.url, response.clone()); }
  } };
  t.after(() => { globalThis.caches = previous; });
  const { DB, sql } = database();
  seedAcademic(sql);
  sql.exec("INSERT INTO university_onboarding VALUES (1,'active',2,1,1,1)");
  const env = { DB, ADMIN_EMAILS: "owner@example.test" };
  const read = path => handleCatalog(new Request("https://example.test/api/catalog/" + path), env);
  const first = await read("universities");
  assert.equal(first.headers.get("cache-control"), "no-store");
  assert.equal((await first.json()).items.length, 1);
  const count = stored.size;
  const subject = "/api/catalog/subject?id=11";
  const owner = await (await handleCatalog(signedRequest(sql, subject, 1), env)).json();
  const student = await (await handleCatalog(signedRequest(sql, subject, 3), env)).json();
  assert.equal(owner.can, true);
  assert.equal(student.can, false);
  assert.equal(stored.size, count);
  sql.exec("UPDATE university_onboarding SET state='suspended' WHERE university_id=1");
  assert.deepEqual((await (await read("universities")).json()).items, []);
  assert.equal((await read("subject?id=11")).status, 404);
});

test("a warm shared cache cannot bypass a failed visibility check", async t => {
  const previous = globalThis.caches;
  let cacheRead = false;
  globalThis.caches = { default: { async match() { cacheRead = true; return new Response('{"ok":true,"items":[]}'); } } };
  t.after(() => { globalThis.caches = previous; });
  const DB = { prepare() { throw quotaError(); } };
  const response = await handleCatalog(new Request("https://example.test/api/catalog/universities"), { DB });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "database_quota_exceeded");
  assert.equal(cacheRead, false);
});
