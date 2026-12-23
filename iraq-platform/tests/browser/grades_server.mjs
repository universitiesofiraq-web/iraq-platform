// خادم فحص الدرجات وتلغرام والمواد والرفع: الموقع الثابت + واجهة /api الحقيقية على قاعدة في الذاكرة. الاستعمال: node grades_server.mjs PORT
// 3 و9 طالبان مؤكدان في المرحلة 11 · 10 غير مؤكد · 5 القسم الثاني · 7 ممثل القسم · 6 ممثل المرحلة · 1 المشرف العام · 8 بلا مرحلة · 11 رافع المرحلة. البيانات وهمية.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { database, seedAcademic, signedRequest } from "../helpers/d1.mjs";
import { onRequest } from "../../functions/api/[[path]].js";
import { tinyPdf } from "../helpers/pdf.mjs";
import * as platform from "../../functions/api/platform.js";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), PORT = Number(process.argv[2] || 8870);
const { DB, sql } = database(); seedAcademic(sql);
sql.exec(`UPDATE users SET role='student'; UPDATE universities SET name_ar='جامعة البصرة' WHERE id=1; UPDATE colleges SET name_ar='كلية الهندسة' WHERE id=1; UPDATE departments SET name_ar='هندسة الحاسوب' WHERE id=1;
  INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','b@e.t','طالب ثان','student',1,0),(6,'6','r@e.t','ممثل المرحلة','student',1,0),(8,'8','n@e.t','بلا مرحلة','student',1,0);
  INSERT INTO user_profile (user_id,stage_id) VALUES (3,11),(5,21),(6,11);
  INSERT INTO scopes (user_id,type,node_id,level) VALUES (6,'stage',11,'rep');
  INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1),(2,'active',1,1,1,1);
  UPDATE subjects SET name_ar='الدوائر الكهربائية', name_en='Electric Circuits' WHERE id=11; INSERT INTO subjects (id,term_id,name_ar,name_en) VALUES (13,11,'البرمجة','Programming'),(14,11,'الرياضيات الهندسية','Engineering Mathematics');`);
sql.exec(`INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (7,'7','d@e.t','ممثل القسم','student',1,0),(9,'9','v@e.t','زينب كاظم','student',1,0),(10,'10','u@e.t','طالب غير مؤكد','student',1,0);
  INSERT INTO user_profile (user_id,stage_id) VALUES (9,11),(10,11);
  INSERT INTO scopes (user_id,type,node_id,level) VALUES (7,'department',1,'rep'); UPDATE users SET name='أحمد علي حسين' WHERE id=3;`);
sql.exec('INSERT INTO student_verification VALUES (3,11,6,1),(5,21,1,1),(9,11,6,1)');
sql.exec("INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (11,'11','l@e.t','رافع المرحلة','student',1,0); INSERT INTO scopes (user_id,type,node_id,level) VALUES (11,'stage',11,'uploader')");
for (const id of [1, 2, 3, 5, 6, 7, 8, 9, 10, 11]) signedRequest(sql, '/', id);
sql.exec("UPDATE sessions SET expires_at=" + (Date.now() + 864e5));
const M = new Map(); // تخزين KV في الذاكرة
const kv = { async get(k, t) { const v = M.has(k) ? M.get(k).v : null; return v !== null && t === "json" ? JSON.parse(v) : v; }, async getWithMetadata(k) { const e = M.get(k); return e ? { value: new Response(e.v).body, metadata: e.meta } : { value: null }; },
  async put(k, v, o = {}) { M.set(k, { v, meta: o.metadata }); }, async delete(k) { M.delete(k); } };
const TOKEN = "1:test-only-not-real"; // تلغرام وهمي: لا يخرج أي طلب إلى الشبكة
globalThis.fetch = async (url) => String(url).includes("/file/bot") ? new Response(tinyPdf()) : Response.json({ ok: true, result: { getMe: { username: "dafatna_test_bot", can_read_all_group_messages: false }, getFile: { file_path: "f.pdf" }, getWebhookInfo: { url: "" } }[String(url).split("/").pop()] || true });
const env = { DB, LECTURES: kv, ADMIN_EMAILS: "owner@example.test", ...(process.argv[3] === "off" ? {} : { GRADES_ENABLED: "1", GRADES_SECRET: "test-only-secret-".repeat(3), TELEGRAM_BOT_TOKEN: TOKEN }) };
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".mjs": "text/javascript" };
http.createServer(async (q, s) => {
  const url = new URL(q.url, "http://" + q.headers.host);
  if (url.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of q) chunks.push(c);
    const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === "string") h.set(k, v);
    try {
      const r = await (url.pathname === "/api/platform" ? platform.onRequestGet || platform.onRequest : onRequest)({ request: new Request(url, { method: q.method, headers: h, body: /GET|HEAD/.test(q.method) ? undefined : Buffer.concat(chunks) }), env, waitUntil: (p) => p });
      s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { console.error(url.pathname, e); s.writeHead(500); s.end("{}"); }
    return;
  }
  const f = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(s);
}).listen(PORT, "127.0.0.1", () => console.log("ready", PORT));
