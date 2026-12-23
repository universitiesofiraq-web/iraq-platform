/* grades-common.js — أدوات صفحتي الدرجات: النص بثلاث لغات (العربية أصل؛ الفارسية تحتاج مراجعة متحدث أصلي)، والطلبات، وبناء العناصر. */
(function () {
  "use strict";
  var lang = (window.I18N && I18N.lang) || "ar";
  function L(ar, en, fa) { return lang === "en" ? en : lang === "fa" ? fa : ar; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function api(path, body) {
    var o = { credentials: "same-origin", cache: "no-store" };
    if (body) { o.method = "POST"; o.headers = { "content-type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch("/api/grades/" + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; });
    }, function () { return { status: 0, error: "network" }; });
  }
  var stageName = function (n) {
    return L("المرحلة " + (["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"][n] || n), "Stage " + n, "مرحله " + n);
  };
  var termName = function (n) { return L("الكورس " + (["", "الأول", "الثاني", "الصيفي"][n] || n), n === 3 ? "Summer semester" : "Semester " + n, n === 3 ? "ترم تابستان" : "ترم " + n); };
  function date(ms) {
    try { return new Date(ms).toLocaleDateString({ ar: "ar-IQ-u-nu-latn", fa: "fa-IR-u-nu-latn", en: "en-GB" }[lang], { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }
  if (lang !== "ar") {
    [].forEach.call(document.querySelectorAll("#main [data-en]"), function (n) { n.textContent = n.getAttribute("data-" + lang) || n.textContent; });
    [].forEach.call(document.querySelectorAll("#main [data-en-label]"), function (n) { n.setAttribute("aria-label", n.getAttribute("data-" + lang + "-label")); });
    var h1 = document.querySelector("#main h1"); if (h1) document.title = h1.textContent + " | " + L("دفعتنا", "Dafatna", "دفعتنا");
  }
  if (window.MS && MS.initShared) { MS.initShared(); MS.initHeader(); }
  window.Gr = { L: L, el: el, api: api, stageName: stageName, termName: termName, date: date };
})();
