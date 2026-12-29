// خادم فحص المراسلة: الموقع الثابت + واجهة /api الحقيقية على قاعدة في الذاكرة. الاستعمال: node messenger_server.mjs PORT
// الجلسات: كوكي ms_session = رقم المستخدم بالست عشري (64 خانة). 3 علي و9 سارة (المرحلة 11) · 6 ممثل المرحلة · 5 قسم آخر · 1 المشرف العام · 8 بلا مرحلة
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { database, seedAcademic, signedRequest } from "../helpers/d1.mjs";
import { onRequest } from "../../functions/api/[[path]].js";
import * as platform from "../../functions/api/platform.js";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), PORT = Number(process.argv[2] || 8840);
const { DB, sql } = database(); seedAcademic(sql);
sql.exec(`UPDATE users SET role='student'; UPDATE universities SET name_ar='جامعة البصرة' WHERE id=1; UPDATE colleges SET name_ar='كلية الهندسة' WHERE id=1; UPDATE departments SET name_ar='هندسة الحاسوب' WHERE id=1;
  UPDATE users SET name='علي حسن' WHERE id=3;
  INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','b@e.t','طالب ثان','student',1,0),(6,'6','r@e.t','زينب كريم','student',1,0),(8,'8','n@e.t','بلا مرحلة','student',1,0),(9,'9','s@e.t','سارة أحمد','student',1,0);
  INSERT INTO user_profile (user_id,college_id,stage_id) VALUES (3,1,11),(5,1,21),(6,1,11),(9,1,11);
  INSERT INTO scopes (user_id,type,node_id,level) VALUES (6,'stage',11,'rep');
  INSERT INTO chat_groups (id,stage_id,name,invite_hash,created_by,created_at) VALUES (1,11,'هندسة الحاسوب — المرحلة 1','h1',1,1);
  INSERT INTO chat_members (group_id,user_id,joined_at) VALUES (1,3,1),(1,6,1),(1,9,1);`);
// سجل طويل من الأمس لفحص التحميل الأقدم
for (let i = 1; i <= 70; i++) sql.prepare("INSERT INTO chat_messages (group_id,sender_id,client_id,body,created_at) VALUES (1,?,?,?,?)").run(i % 3 ? 6 : 9, "seed-client-id-" + i, i === 5 ? "موعد المختبر القديم" : "رسالة سابقة رقم " + i, Date.now() - 864e5 - (71 - i) * 200000);
sql.exec("UPDATE chat_members SET last_read_id=66 WHERE user_id=3; UPDATE chat_members SET last_read_id=70 WHERE user_id<>3");
for (const id of [1, 3, 5, 6, 8, 9]) signedRequest(sql, "/", id);
sql.exec("UPDATE sessions SET expires_at=" + (Date.now() + 864e5));
const kv = new Map();
const LECTURES = { put: async (k, v) => { kv.set(k, v); }, get: async (k) => kv.get(k) || null, delete: async (k) => { kv.delete(k); } };
const env = { DB, LECTURES, ADMIN_EMAILS: "owner@example.test", GROUP_CHAT_ENABLED: "1" };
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
