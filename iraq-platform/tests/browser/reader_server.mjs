// خادم محلي لفحوص القارئ ودفتري: ملفات site/ + دوال mine.js وpdfnotes.js الحقيقية على D1 في الذاكرة وKV وهمي.
// الدخول وهمي: كوكي t_user = رقم الحساب (فارغ = زائر). node --no-warnings tests/browser/reader_server.mjs <منفذ>
import http from "node:http";
import { readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { database, seedAcademic, signedRequest } from "../helpers/d1.mjs";
import { currentUser } from "../../functions/_lib/auth.js";
import { handleMine } from "../../functions/_lib/mine.js";
import { handlePdfNotes } from "../../functions/_lib/pdfnotes.js";

const root = fileURLToPath(new URL("../../site/", import.meta.url)), port = Number(process.argv[2]) || 8813;
const { DB, sql } = database(); seedAcademic(sql);
const kv = new Map(), LECTURES = { async get(k) { const v = kv.get(k); return v ? v.slice(0) : null; }, async put(k, v) { kv.set(k, v.slice(0)); }, async delete(k) { kv.delete(k); } };
const env = { DB, LECTURES };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/json" };
const file = (id, number, title, label, course = "s5") => ({ id: "0000000" + id + "-0000-4000-8000-000000000000", courseId: course, type: "lecture", number, title, label, kind: "file", size: 900, added: "2026-11-0" + id });
const UPLOADS = [file(1, 1, "Introduction to structural analysis", "Slides"), file(2, 1, "Introduction to structural analysis", "Notes"), file(3, 2, "الأحمال وأنواعها", "ملزمة"), file(4, 1, "Contracts", "Slides", "s7")];
const PLAT = { ok: true, dept: { id: 41, name: "هندسة مدنية" }, site: { department: "هندسة مدنية", university: "جامعة الدليل", college: "كلية الهندسة" }, semesters: [{ id: 11, name: "الكورس الأول", nameEn: "1st semester" }, { id: 12, name: "الكورس الثاني", nameEn: "2nd semester" }],
  courses: [["s5", 11, "تحليل المنشآت", "Structural Analysis"], ["s6", 11, "الرياضيات", "Mathematics"], ["s7", 12, "إدارة المشاريع الهندسية", "Engineering Project Management"]].map(([id, semester, name, nameEn]) => ({ id, semester, name, nameAr: name, nameEn, category: "general", professors: [], lectures: [] })) };

http.createServer(async (q, s) => {
  const url = new URL(q.url, "http://127.0.0.1:" + port), p = url.pathname, uid = Number((/t_user=(\d+)/.exec(q.headers.cookie || "") || [])[1]) || 0;
  const send = (status, type, body, h = {}) => { s.writeHead(status, { "content-type": type, "cache-control": "no-store", ...h }); s.end(body); };
  const data = (o, st = 200) => send(st, "application/json", JSON.stringify(o));
  if (p.startsWith("/api/mine") || p.startsWith("/api/pdfnotes")) {
    const parts = []; for await (const c of q) parts.push(c);
    const headers = new Headers(); for (const k of ["origin", "x-reader-owner", "content-type", "content-length"]) if (q.headers[k]) headers.set(k, q.headers[k]);
    if (uid) headers.set("cookie", signedRequest(sql, p, uid).headers.get("cookie"));
    const req = new Request(url, { method: q.method, headers, body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(parts) });
    const r = (await handleMine(req, env, { currentUser })) || (await handlePdfNotes(req, env));
    return send(r.status, r.headers.get("content-type"), Buffer.from(await r.arrayBuffer()));
  }
  if (p === "/api/auth/me") return uid ? data({ ok: true, user: { id: uid, name: "حساب " + uid, email: uid + "@x.test", role: "student" } }) : data({ ok: false, error: "unauthorized" }, 401);
  if (p === "/api/platform") return data(PLAT);
  if (p === "/api/uploads.js") return send(200, TYPES[".js"], "window.UPLOADS=" + JSON.stringify(UPLOADS) + ";if(window.MS&&MS.applyUploads)MS.applyUploads(window.UPLOADS);");
  if (p === "/api/sync") return data({ ok: true, data: {} });
  if (p.startsWith("/api/")) return data({ ok: true, items: [] });
  try {
    const rel = normalize(p === "/" ? "/index.html" : p).replace(/^[/\\]+/, ""); let body = readFileSync(join(root, rel));
    if (rel === "pdf-notes.html" || rel === "dafter.html") body = String(body).replace("<html ", '<html data-reader-owner="' + (uid || "guest") + '" ');   // كما في functions/_middleware.js
    send(200, TYPES[extname(rel)] || "application/octet-stream", body);
  } catch { send(404, "text/plain", "not found"); }
}).listen(port, "127.0.0.1", () => console.log("ready"));
