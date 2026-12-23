// خادم فحص الإشعارات والبلاغات والإدارة: الموقع الثابت + واجهة /api الحقيقية على قاعدة في الذاكرة. الاستعمال: node notify_server.mjs PORT
// الجلسات: كوكي ms_session = رقم المستخدم بالست عشري (64 خانة). 3 طالب المرحلة 11 · 5 طالب القسم الثاني · 6 ممثل المرحلة 11 · 1 المشرف العام · 8 بلا مرحلة
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { database, seedAcademic, signedRequest } from "../helpers/d1.mjs";
import { onRequest } from "../../functions/api/[[path]].js";
import * as platform from "../../functions/api/platform.js";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../site"), PORT = Number(process.argv[2] || 8820);
const { DB, sql } = database(); seedAcademic(sql);
sql.exec(`UPDATE users SET role='student'; UPDATE universities SET name_ar='جامعة البصرة' WHERE id=1; UPDATE colleges SET name_ar='كلية الهندسة' WHERE id=1; UPDATE departments SET name_ar='هندسة الحاسوب' WHERE id=1;
  INSERT INTO users (id,google_sub,email,name,role,active,created_at) VALUES (5,'5','b@e.t','طالب ثان','student',1,0),(6,'6','r@e.t','ممثل المرحلة','student',1,0),(8,'8','n@e.t','بلا مرحلة','student',1,0);
  INSERT INTO user_profile (user_id,stage_id) VALUES (3,11),(5,21),(6,11);
  INSERT INTO scopes (user_id,type,node_id,level) VALUES (6,'stage',11,'rep');
  INSERT INTO university_onboarding (university_id,state,manager_id,verified_at,updated_at,updated_by) VALUES (1,'active',1,1,1,1),(2,'active',1,1,1,1);
  UPDATE subjects SET name_ar='الدوائر الكهربائية', name_en='Electric Circuits' WHERE id=11; INSERT INTO subjects (id,term_id,name_ar,name_en) VALUES (13,11,'البرمجة','Programming'),(14,11,'الرياضيات الهندسية','Engineering Mathematics');`);
for (const id of [1, 2, 3, 5, 6, 8]) signedRequest(sql, "/", id);
// نشاط وبلاغات لصفحات الإدارة
const today = (i) => new Date(Date.now() + 108e5 - i * 864e5).toISOString().slice(0, 10);
for (const [i, a, b] of [[0, 1500, 600], [1, 4200, 1800], [3, 900, 0], [6, 5400, 3000], [12, 2400, 1200]]) sql.prepare("INSERT INTO user_activity VALUES (3,?,?,?,?)").run(today(i), a, b, Date.now() - i * 864e5);
sql.exec(`INSERT INTO problem_reports (user_id,name,category,body,page,university_id,college_id,department_id,stage_id,created_at) VALUES (3,'طالب أول','content','ملف المحاضرة الثالثة لا يفتح','/course.html?id=s11',1,1,1,11,${Date.now() - 36e5}),(5,'طالب ثان','staff','شكوى سرية','/chat.html',2,2,2,21,${Date.now() - 72e5});`);
sql.prepare("INSERT INTO ai_limit_requests(user_id,day_key,note,status,created_at) VALUES(3,'2026-01-01','عندي امتحان غداً','open',?)").run(Date.now());
sql.exec("UPDATE sessions SET expires_at=" + (Date.now() + 864e5));
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), b64 = (b) => Buffer.from(b).toString("base64url");
const env = { DB, ADMIN_EMAILS: "owner@example.test", VAPID_PUBLIC_KEY: b64(await crypto.subtle.exportKey("raw", kp.publicKey)), VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey("jwk", kp.privateKey)).d };
const NOKEYS = { DB, ADMIN_EMAILS: env.ADMIN_EMAILS };
// خدمة الإشعارات وهمية: لا طلب يخرج من الجهاز
let delivered = 0; globalThis.fetch = async (u) => { delivered++; return new Response(null, { status: 201 }); };
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".mjs": "text/javascript" };
http.createServer(async (q, s) => {
  const url = new URL(q.url, "http://" + q.headers.host);
  if (url.pathname === "/__delivered") return s.end(String(delivered));
  if (url.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of q) chunks.push(c);
    const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (typeof v === "string") h.set(k, v);
    try {
      const r = await (url.pathname === "/api/platform" ? platform.onRequestGet || platform.onRequest : onRequest)({ request: new Request(url, { method: q.method, headers: h, body: /GET|HEAD/.test(q.method) ? undefined : Buffer.concat(chunks) }), env: h.get("x-no-keys") ? NOKEYS : env, waitUntil: (p) => p });
      s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { console.error(url.pathname, e); s.writeHead(500); s.end("{}"); }
    return;
  }
  const f = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(s);
}).listen(PORT, "127.0.0.1", () => console.log("ready", PORT));
