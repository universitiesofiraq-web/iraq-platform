// ملفات الطالب الخاصة ودفاتره (functions/_lib/mine.js): لصاحبها فقط. D1 حقيقي في الذاكرة وKV وهمي.
import test from "node:test";
import assert from "node:assert/strict";
import { handleAuth, currentUser } from "../functions/_lib/auth.js";
import { handleMine, LIMITS } from "../functions/_lib/mine.js";
import { handle } from "../netlify/lib/core.mjs";
import { kvStore } from "../functions/_lib/kvstore.js";
import { database, seedAcademic, signedRequest } from "./helpers/d1.mjs";

function kvOver() {
  const data = new Map();
  return {
    _data: data,
    async get(k) { const v = data.get(k); return v ? v.slice(0) : null; },
    async getWithMetadata(k) { return { value: await this.get(k), metadata: null }; },
    async put(k, v) { data.set(k, v instanceof ArrayBuffer ? v.slice(0) : new Uint8Array(Buffer.from(v)).buffer); },
    async delete(k) { data.delete(k); }
  };
}

test("ملفاتي الخاصة: العزل والحدود والدفاتر والحذف", async () => {
const ok = (c, m) => assert.ok(c, m);
const { DB, sql } = database(); seedAcademic(sql);
const env = { DB, LECTURES: kvOver(), ADMIN_EMAILS: "owner@example.test" };
const ids = { a: 2, b: 3, boss: 1 };
let clock = Date.now();
const req = (m, p, b, who, h = {}) => { const s = signedRequest(sql, p, ids[who] || 0); const cookie = s.headers.get("cookie"); return new Request(s.url, { method: m, headers: { ...(cookie ? { cookie, "x-reader-owner": String(ids[who]) } : {}), ...h }, body: b === undefined ? undefined : b instanceof Uint8Array ? b : JSON.stringify(b) }); };
const call = (m, p, b, c, h) => handleMine(req(m, p, b, c, h), env, { currentUser, now: () => clock });
const j = async (...a) => { const r = await call(...a); return { s: r.status, b: await r.json() }; };
const pdf = (size) => { const u = new Uint8Array(size).fill(65); u.set(new TextEncoder().encode("%PDF-1.4")); return u; };
async function up(c, data, name = "ملخصي.pdf") {
  const s = await j("POST", "/api/mine/start", { name, size: data.length }, c); if (s.s !== 200) return s;
  for (let i = 0; i < s.b.chunks; i++) { const r = await j("PUT", `/api/mine/chunk?id=${s.b.id}&i=${i}`, data.slice(i * s.b.chunk, (i + 1) * s.b.chunk), c); if (r.s !== 200) return r; }
  return j("POST", "/api/mine/finish", { id: s.b.id }, c);
}
const a = "a", b = "b", boss = "boss";
ok((await call("GET", "/api/other")) === null, "other paths pass through");
for (const [m, p] of [["GET", "/api/mine"], ["POST", "/api/mine/start"], ["GET", "/api/mine/file/" + "0".repeat(32)], ["POST", "/api/mine/notebooks"]]) ok((await j(m, p, m === "GET" ? undefined : {})).s === 401, "guest refused " + p);
ok((await j("POST", "/api/mine/start", { name: "x", size: 10 }, a, { "x-reader-owner": "1" })).b.error === "reader_session_changed", "a page opened by another account cannot write");
ok((await j("POST", "/api/mine/notebooks", { items: [] }, a, { "x-reader-owner": "" })).s === 403, "writes must name their owner");
ok((await j("POST", "/api/mine/start", { name: "x", size: 10 }, a, { origin: "https://evil.test" })).s === 403, "cross-origin refused");

const data = pdf(5 * 1024 * 1024 + 7), f = await up(a, data);
ok(f.s === 200 && f.b.file.name === "ملخصي" && f.b.file.size === data.length, "upload in chunks");
const id = f.b.file.id;
const got = await call("GET", "/api/mine/file/" + id, undefined, a);
ok(got.status === 200 && /no-store/.test(got.headers.get("cache-control")) && Buffer.compare(Buffer.from(await got.arrayBuffer()), Buffer.from(data)) === 0, "owner reads the same bytes, never cached");
for (const [who, c] of [["student", b], ["admin", boss]]) {
  ok((await j("GET", "/api/mine/file/" + id, undefined, c)).s === 404, who + " cannot read it");
  ok((await j("GET", "/api/mine", undefined, c)).b.files.length === 0, who + " does not see it listed");
  ok((await j("POST", "/api/mine/delete", { id }, c)).s === 404 && (await j("POST", "/api/mine/rename", { id, name: "x" }, c)).s === 404 && (await j("POST", "/api/mine/finish", { id }, c)).s === 404, who + " cannot change it");
}
// لا يظهر في محاضرات الجامعة
const deps = { store: kvStore(env.LECTURES), env: () => undefined, ip: "1", now: () => clock };
ok(!/ملخصي/.test(await (await handle(req("GET", "/api/uploads.js"), deps)).text()), "not in the public lecture list");
ok((await handle(req("GET", "/api/file/" + id), deps)).status === 404, "not served by the public file route");

ok((await j("POST", "/api/mine/start", { name: "x", size: LIMITS.file + 1 }, a)).b.error === "too_big", "size limit");
const s = await j("POST", "/api/mine/start", { name: "x", size: 100 }, a);
ok((await j("PUT", `/api/mine/chunk?id=${s.b.id}&i=0`, pdf(100), b)).s === 404, "cannot write into someone else's upload");
ok((await j("PUT", `/api/mine/chunk?id=${s.b.id}&i=0`, pdf(99), a)).s === 400, "size must match");
ok((await j("POST", "/api/mine/finish", { id: s.b.id }, a)).b.error === "missing_chunk", "incomplete upload is not published");
ok((await call("GET", "/api/mine/file/" + s.b.id, undefined, a)).status === 404 && (await j("GET", "/api/mine", undefined, a)).b.files.length === 1, "incomplete upload is hidden");
ok((await j("PUT", `/api/mine/chunk?id=${s.b.id}&i=0`, new Uint8Array(100), a)).b.error === "not_pdf", "PDF only");
ok((await j("PUT", `/api/mine/chunk?id=${id}&i=0`, pdf(LIMITS.chunk), a)).s === 404, "finished file cannot be overwritten");
sql.prepare("UPDATE my_files SET size = ? WHERE id = ?").run(LIMITS.user - 50, id);
ok((await j("POST", "/api/mine/start", { name: "x", size: 100 }, a)).b.error === "quota" && (await j("POST", "/api/mine/start", { name: "x", size: 100 }, b)).s === 200, "quota is per student");
sql.prepare("UPDATE my_files SET size = ? WHERE id = ?").run(data.length, id);
sql.prepare("UPDATE my_files SET created = created - ? WHERE ready = 0").run(25 * 3600e3); await j("POST", "/api/mine/start", { name: "x", size: 100 }, b);
ok(sql.prepare("SELECT COUNT(*) n FROM my_files WHERE ready = 0").get().n === 1, "abandoned uploads are cleaned");
sql.prepare("INSERT INTO my_file_writes VALUES (4, ?, ?)").run(new Date(clock).toISOString().slice(0, 10), LIMITS.dayAll);
ok((await up(b, pdf(50))).b.error === "daily", "daily write cap protects lecture uploads");
sql.exec("DELETE FROM my_file_writes");

ok((await j("POST", "/api/mine/rename", { id, name: " اسم\njadid " }, a)).b.file.name === "اسم jadid", "rename");
await j("POST", "/api/mine/notebooks", { items: [{ id: "nabc123", title: "تشريح", created: 5 }, { id: "../x", title: "bad" }] }, a);
await j("POST", "/api/mine/notebooks", { items: [{ id: "nabc123", title: "غيره", created: 9 }] }, a);
const la = (await j("GET", "/api/mine", undefined, a)).b;
ok(la.notebooks.length === 1 && la.notebooks[0].title === "تشريح", "notebooks saved once"); ok((await j("GET", "/api/mine", undefined, b)).b.notebooks.length === 0, "notebooks are private");

// داخل مادة، ثم التعديل والحذف
const upc = await j("POST", "/api/mine/start", { name: "c", size: 60, course: "s1" }, a); await j("PUT", `/api/mine/chunk?id=${upc.b.id}&i=0`, pdf(60), a);
ok((await j("POST", "/api/mine/finish", { id: upc.b.id }, a)).b.file.course === "s1", "file added inside a subject");
ok((await j("POST", "/api/mine/rename", { id: upc.b.id, course: "" }, a)).b.file.course === "" && (await j("POST", "/api/mine/rename", { id: upc.b.id, course: "../x" }, a)).b.file.name === "c", "file moved out, name kept");
await j("POST", "/api/mine/delete", { id: upc.b.id }, a);
ok((await j("POST", "/api/mine/notebook", { id: "nabc123", course: "s1" }, b)).s === 404 && (await j("POST", "/api/mine/notebook-delete", { id: "nabc123" }, boss)).s === 404, "others cannot change a notebook");
const mv = (await j("POST", "/api/mine/notebook", { id: "nabc123", course: "s1" }, a)).b.notebook;
ok(mv.title === "تشريح" && mv.course === "s1" && (await j("POST", "/api/mine/notebook", { id: "nabc123", title: "جديد" }, a)).b.notebook.course === "s1", "notebook moved and renamed");
ok((await j("POST", "/api/mine/notebook", { id: "nabc123", title: " " }, a)).s === 400, "empty notebook name refused");
const nd = "aaaaaaaaaaaaaaaaaaaaaaaa", insn = sql.prepare("INSERT INTO pdf_notes (user_id, doc, k, d, t) VALUES (?, ?, 'ink:1', '[]', 1)"), who = (x) => ids[x[0]];
insn.run(who("a@x.com"), nd); insn.run(who("b@x.com"), nd);
ok((await j("POST", "/api/mine/notebook-delete", { id: "nabc123", doc: nd }, a)).s === 200 && sql.prepare("SELECT COUNT(*) n FROM pdf_notes WHERE doc = ?").get(nd).n === 1, "deleting a notebook deletes only its owner's writing");
sql.prepare("DELETE FROM pdf_notes WHERE doc = ?").run(nd);
await j("POST", "/api/mine/notebooks", { items: [{ id: "nabc123", title: "عاد", created: 5 }] }, a);
const lg = (await j("GET", "/api/mine", undefined, a)).b;
ok(lg.notebooks.length === 0 && lg.gone.join() === "nabc123", "another device cannot bring it back");

const doc = "0123456789abcdef01234567", ins = sql.prepare("INSERT INTO pdf_notes (user_id, doc, k, d, t) VALUES (?, ?, 'ink:1', '[]', 1)"), uid = (x) => ids[x[0]];
ins.run(uid("a@x.com"), doc); ins.run(uid("b@x.com"), doc);
ok((await j("POST", "/api/mine/delete", { id, doc }, a)).s === 200 && (await call("GET", "/api/mine/file/" + id, undefined, a)).status === 404, "delete");
ok(sql.prepare("SELECT COUNT(*) n FROM pdf_notes").get().n === 1 && ![...env.LECTURES._data.keys()].some((k) => k.includes(id)), "delete removes the bytes and only my notes");

await up(a, pdf(60)); await up(b, pdf(60));
const del = await handleAuth(signedRequest(sql, "/api/auth/delete", ids.a, { confirm: "DELETE" }), env);
ok(del.status === 200 && ![...env.LECTURES._data.keys()].some((k) => k.startsWith("mine/" + uid("b@x.com") + "/") === false && k.startsWith("mine/")), "deleting the account deletes its files only");
ok((await j("GET", "/api/mine", undefined, b)).b.files.length === 1, "other student's file stays");
let q = 0; const DB2 = { ...DB, prepare: (s) => { q++; return DB.prepare(s); } };
const many = Array.from({ length: 200 }, (_, i) => ({ id: "nb" + String(i).padStart(4, "0"), title: "د" + i, created: 1 }));
const big = await handleMine(req("POST", "/api/mine/notebooks", { items: many }, b), { ...env, DB: DB2 }, { currentUser, now: () => clock });
ok(big.status === 200 && q < 10 && (await j("GET", "/api/mine", undefined, b)).b.notebooks.length === 200, "200 notebooks in a few queries: " + q);
await j("POST", "/api/mine/notebooks", { items: [{ id: "nbover", title: "x", created: 1 }] }, b);
ok((await j("GET", "/api/mine", undefined, b)).b.notebooks.length === 200, "notebook limit");
});
