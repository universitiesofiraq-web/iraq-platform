/* page-lite.js — بديل خفيف عن data/courses.js للصفحات التي لا تحتاج مواد القسم (الجدول والامتحانات).
   يعرّف المتغيرات التي يقرؤها app.js وnav.js فارغةً، فتفتح الصفحة من إشعار أو رابط حتى قبل اختيار القسم على هذا الجهاز. */
var SITE = { title: "دفعتنا", subtitle: "", filesBase: "files/", aiEndpoint: "", disclaimer: "", university: { name: "" } };
var SEMESTERS = [], CATEGORIES = [], COURSES = [], IQ_DEPT = null, IQ_STAGE = 0;
