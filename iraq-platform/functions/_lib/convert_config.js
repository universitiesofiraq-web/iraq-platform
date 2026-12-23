// functions/_lib/convert_config.js — GET /api/convert/config: هل فعّل صاحب المنصة تحويل ملفات Office عبر Google Drive؟
// مطفأ حتى يُضبط DRIVE_CONVERT=1 ومعه GOOGLE_CLIENT_ID (معرّف العميل ليس سراً). لا يمرّ أي ملف على خادمنا في التحويل.
export async function handleConvertConfig(request, env) {
  if (new URL(request.url).pathname !== "/api/convert/config") return null;
  if (request.method !== "GET") return new Response("", { status: 405 });
  const driveConvert = String(env.DRIVE_CONVERT || "") === "1" ? String(env.GOOGLE_CLIENT_ID || "") : "";
  return new Response(JSON.stringify({ ok: true, driveConvert }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
