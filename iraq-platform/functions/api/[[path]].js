// functions/api/[[path]].js — نقطة دخول Cloudflare Pages Functions لمسارات /api/*.
// يتطلب ربط KV باسم LECTURES وسرّ UPLOAD_CODES من لوحة Cloudflare. بدون الربط: القائمة فارغة وبقية المسارات 503.
import { handleLeague } from "../_lib/league.js";
import { handle } from "../../netlify/lib/core.mjs";
import { kvStore } from "../_lib/kvstore.js";
import { d1Manifest } from "../_lib/d1manifest.js";
import { handleAuth, uploadAccount, currentUser } from "../_lib/auth.js";
import { handlePdfNotes } from "../_lib/pdfnotes.js";
import { handleAi } from "../_lib/ai.js";
import { activeUploadCourses, handleOnboarding } from "../_lib/onboarding.js";
import { handleAdminWorkspace } from "../_lib/admin-workspace.js";
import { handleUploadOptions } from "../_lib/upload-options.js";
import { handleCatalog } from "../_lib/catalog.js";
import { handleInvites } from "../_lib/invites.js";
import { handleActivation } from "../_lib/activation.js";
import { handleGroupChat } from "../_lib/group_chat.js";
import { handleAvatar } from "../_lib/avatar.js";
import { handleDeptStats } from "../_lib/dept_stats.js";
import { handleExams } from "../_lib/exams.js";
import { handleCollegeLogo } from "../_lib/college_logo.js";
import { handleDm } from "../_lib/dm.js";
import { handleCall } from "../_lib/call.js";
import { handleQb } from "../_lib/qb.js";
import { handleAnatomy } from "../_lib/anatomy.js";
import { handlePush } from "../_lib/push.js";
import { withUploadNotice } from "../_lib/upload_notify.js";
import { handleTimetable } from "../_lib/timetable.js";
import { handleMine } from "../_lib/mine.js";
import { handleGrades } from "../_lib/grades.js";
import { handleTelegram } from "../_lib/telegram.js";
import { handleAdminCenter } from "../_lib/admin_center.js";
import { handleProblemReports } from "../_lib/problem_reports.js";
import { handleProfile } from "../_lib/profile.js";
import { handleMsg } from "../_lib/msg.js";
import { handleAssistant } from "../_lib/assistant.js";
import { handleConvertConfig } from "../_lib/convert_config.js";

export async function onRequest({ request, env, waitUntil = (p) => p }) {
  const convertRes = await handleConvertConfig(request, env); // تحويل Office: مطفأ حتى يُضبط DRIVE_CONVERT=1
  if (convertRes) return convertRes;
  const authRes = await handleAuth(request, env, { ip: request.headers.get("CF-Connecting-IP") || "", waitUntil });
  if (authRes) return authRes;
  const qbRes = await handleQb(request, env, { currentUser }); // بنك الأسئلة: خامل ما لم يكن QB_ENABLED=1
  if (qbRes) return qbRes;
  const anatRes = await handleAnatomy(request, env); // مختبر التشريح: كلية الطب فقط
  if (anatRes) return anatRes;
  const leagueRes = await handleLeague(request, env);
  if (leagueRes) return leagueRes;
  const onboardingRes = await handleOnboarding(request, env);
  if (onboardingRes) return onboardingRes;
  const workspaceRes = await handleAdminWorkspace(request, env, { waitUntil });
  if (workspaceRes) return workspaceRes;
  const activationRes = await handleActivation(request, env);
  if (activationRes) return activationRes;
  const inviteRes = await handleInvites(request, env);
  if (inviteRes) return inviteRes;
  const uploadOptions = await handleUploadOptions(request, env);
  if (uploadOptions) return uploadOptions;
  const catRes = await handleCatalog(request, env);
  if (catRes) return catRes;
  const statsRes = await handleDeptStats(request, env); // إحصاءات القسم للممثل
  if (statsRes) return statsRes;
  const examRes = await handleExams(request, env, { waitUntil }); // تقويم الامتحانات
  if (examRes) return examRes;
  const logoRes = await handleCollegeLogo(request, env, { currentUser }); // شعار الكلية
  if (logoRes) return logoRes;
  const avRes = await handleAvatar(request, env, { currentUser }); // صورة الطالب واسمه الظاهر (منقول من ميدكسا)
  if (avRes) return avRes;
  const dmRes = await handleDm(request, env, { currentUser, waitUntil }); // الرسائل الخاصة
  if (dmRes) return dmRes;
  const callRes = await handleCall(request, env, { currentUser, waitUntil }); // المكالمات: إشارة WebRTC فقط
  if (callRes) return callRes;
  const chatRes = await handleGroupChat(request, env, { currentUser, waitUntil });
  if (chatRes) return chatRes;
  const pnRes = await handlePdfNotes(request, env); // كتابة الطالب وتظليله على ملفات PDF: صفوفه هو فقط
  if (pnRes) return pnRes;
  const aiRes = await handleAi(request, env, { currentUser }); // ترجمة/شرح النص المحدد في قارئ PDF (يحتاج ربط Workers AI باسم AI)
  if (aiRes) return aiRes;
  // ميزات منقولة من ميدكسا (كل واحدة محصورة بقسم الطالب ومرحلته من student.js)
  const ctx = { currentUser, waitUntil, ip: request.headers.get("CF-Connecting-IP") || "" };
  for (const feature of [handlePush, handleTimetable, handleMine, handleGrades, handleTelegram, handleProblemReports, handleAdminCenter, handleProfile, handleMsg, handleAssistant]) {
    const res = await feature(request, env, ctx);
    if (res) return res;
  }
  if (!env.LECTURES) {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/api/uploads.js")) {
      return new Response("window.UPLOADS = [];", {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" }
      });
    }
    return new Response(JSON.stringify({ error: "not_configured" }), {
      status: 503,
      headers: { "content-type": "application/json; charset=utf-8" }
    });
  }
  return withUploadNotice(request, env, waitUntil, () => handle(request, {
    store: kvStore(env.LECTURES),
    manifest: env.DB ? d1Manifest(env.DB, env.LECTURES) : undefined, // القائمة في D1 (تُستورد من KV مرة واحدة)
    activeCourses: courseIds => activeUploadCourses(env.DB, courseIds),
    env: (k) => env[k],
    ip: request.headers.get("CF-Connecting-IP") || "",
    now: () => Date.now(),
    account: uploadAccount(env) // رفع بالحساب لدور رافع أو ممثل الدفعة أو مشرف
  }));
}
