/*
  data/courses.js — يبني بيانات منصة القسم المختار (SITE, SEMESTERS, CATEGORIES, COURSES)
  من /api/platform?dept=ID بنفس الشكل الذي تقرؤه واجهة المنصة (app.js وبقية الصفحات).
  القسم يأتي من ?dept= ثم من المحفوظ في المتصفح (iq.dept)، وإلا نعود لصفحة الجامعات.
*/
var SITE = {
  title: "دفعتنا", subtitle: "ملفات المواد الدراسية لقسمك في مكان واحد.",
  filesBase: "files/", aiEndpoint: "", disclaimer: "",
  university: { name: "", nameEn: "", nameFa: "", image: "", imageWidth: 0, imageHeight: 0, imageAlt: "" }
};
var SEMESTERS = [{ id: 11, name: "الكورس الأول", nameEn: "1st semester", current: true }];
var CATEGORIES = [{ id: "general", name: "المواد", nameEn: "Subjects", layout: "list" }];
var COURSES = [];
var IQ_DEPT = null;
var IQ_STAGE = 0;
var IQ_LOAD_ERROR = null;
/* يُحمَّل القسم بطلب غير متزامن: IQ_READY وعد يتحقق بعد تعبئة المتغيرات أعلاه (ولا يُرفض أبداً: الفشل يضع IQ_LOAD_ERROR).
   js/boot.js يؤجّل بقية سكربتات الصفحة حتى يتحقق، فتبقى الصفحة تستجيب أثناء الانتظار.
   عند التحويل إلى صفحة أخرى (لا قسم محفوظ، أو لا مرحلة مختارة) لا يتحقق الوعد أبداً لأن الصفحة تُغادَر. */
var IQ_READY = (function () {
  var NEVER = new Promise(function () {});
  var id = Number(new URLSearchParams(location.search).get("dept")) || 0;
  try { if (!id) id = Number((JSON.parse(localStorage.getItem("iq.dept")) || {}).id) || 0; } catch (e) {}
  if (!id) { location.replace("catalog.html"); return NEVER; }
  // «iq.platv» يتغيّر بعد أي تعديل في الدليل (theme.js)، فلا تُعرض نسخة محفوظة قديمة بعد إضافة مادة
  var ver = "";
  try { ver = localStorage.getItem("iq.platv") || ""; } catch (e) { /* لا شيء */ }
  var url = "/api/platform?dept=" + id + (ver ? "&v=" + encodeURIComponent(ver) : "");
  var abort = typeof AbortController === "function" ? new AbortController() : null;
  var timer = abort ? setTimeout(function () { abort.abort(); }, 20000) : 0;

  /* دليل القسم (عام، نفسه للزائر): آخر نسخة ناجحة تُفتح بلا إنترنت. رفض الخادم لا يُستبدل بها أبداً. */
  var SAVED = "iq.offline.dept";
  function savedCopy(error) {
    if (!error || !(error.name === "AbortError" || error instanceof TypeError)) return null;
    try {
      var s = JSON.parse(localStorage.getItem(SAVED) || "null");
      return s && s.id === id ? s.text : null;
    } catch (e) { return null; }
  }

  function apply(res, text) {
    var d;
    try { d = JSON.parse(text); } catch (error) { throw new Error("server"); }
    if (res.status < 200 || res.status >= 300 || !d.ok) {
      throw new Error(typeof d.error === "string" ? d.error : "server");
    }
    try { localStorage.setItem(SAVED, JSON.stringify({ id: id, text: text })); } catch (e) { /* مساحة ممتلئة أو محجوبة */ }
    IQ_DEPT = d.dept;
    SEMESTERS = d.semesters; COURSES = d.courses;

    // المرحلة المختارة: من الرابط، ثم المحفوظة لهذا القسم. بلا اختيار ومع أكثر من مرحلة نسأل أولاً.
    var stage = Number(new URLSearchParams(location.search).get("stage")) || 0;
    if (!stage) {
      try {
        var sv = JSON.parse(localStorage.getItem("iq.stage") || "null");
        if (sv && Number(sv.dept) === id) stage = Number(sv.stage) || 0;
      } catch (e) { /* لا شيء */ }
    }
    var all = {};
    SEMESTERS.forEach(function (s) { all[Math.floor(s.id / 10)] = 1; });
    var count = Object.keys(all).length;
    /* مرحلة بلا مواد في هذا القسم تُعامل كأنها غير مختارة، فلا تُعرض مواد كل المراحل مختلطة */
    if ((!stage || !all[stage]) && count > 1) { location.replace("stage.html?dept=" + id); return false; }
    if (stage && all[stage]) {
      try { localStorage.setItem("iq.stage", JSON.stringify({ dept: id, stage: stage })); } catch (e) { /* لا شيء */ }
      SEMESTERS = SEMESTERS.filter(function (s) { return Math.floor(s.id / 10) === stage; });
      var keep = {};
      SEMESTERS.forEach(function (s) { keep[s.id] = 1; });
      COURSES = COURSES.filter(function (c) { return keep[c.semester]; });
      SEMESTERS.forEach(function (s, i) { s.current = i === 0; });
      IQ_STAGE = stage;
    }
    SITE.university = { name: d.site.department, nameEn: "", nameFa: "", image: "", imageWidth: 0, imageHeight: 0, imageAlt: "" };
    SITE.title = d.site.department + " — " + d.site.university;
    SITE.subtitle = d.site.university + " · " + d.site.college;
    SITE.college = d.site.college;
    try { localStorage.setItem("iq.dept", JSON.stringify({ id: id, name: d.dept.name })); } catch (e) {}
    return true;
  }

  return Promise.resolve().then(function () {
    return fetch(url, abort ? { signal: abort.signal } : undefined).catch(function (error) {
      var text = savedCopy(error);
      if (!text) throw error;
      window.IQ_OFFLINE = true;
      return { status: 200, text: function () { return Promise.resolve(text); } };
    });
  }).then(function (res) {
    return res.text().then(function (text) { return apply(res, text); });
  }).then(function (ok) {
    clearTimeout(timer);
    return ok === false ? NEVER : undefined;
  }, function (e) {
    clearTimeout(timer);
    IQ_LOAD_ERROR = e && e.name === "AbortError" ? new Error("timeout") : e; SEMESTERS = [];
  });
})();
