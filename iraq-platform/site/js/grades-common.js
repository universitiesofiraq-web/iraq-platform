/* grades-common.js — أدوات صفحات الدرجات وتلغرام: النص بثلاث لغات (العربية أصل؛ الفارسية تحتاج مراجعة متحدث أصلي)، والطلبات، وبناء العناصر. */
(function () {
  "use strict";
  var lang = (window.I18N && I18N.lang) || "ar";
  function L(ar, en, fa) { return lang === "en" ? en : lang === "fa" ? fa : ar; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function api(path, body) {
    var o = { credentials: "same-origin", cache: "no-store" };
    if (body) { o.method = "POST"; o.headers = { "content-type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch(path[0] === "/" ? path : "/api/grades/" + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; });
    }, function () { return { status: 0, error: "network" }; });
  }
  var stageName = function (n) {
    return L("المرحلة " + (["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"][n] || n), "Stage " + n, "مرحله " + n);
  };
  var termName = function (n) { return L("الكورس " + (["", "الأول", "الثاني", "الصيفي"][n] || n), n === 3 ? "Summer semester" : "Semester " + n, n === 3 ? "ترم تابستان" : "ترم " + n); };
  function iso(t) { return "\u2068" + t + "\u2069"; } // عزل اتجاه الاسم داخل الجملة
  function date(ms) {
    try { return new Date(ms).toLocaleDateString({ ar: "ar-IQ-u-nu-latn", fa: "fa-IR-u-nu-latn", en: "en-GB" }[lang], { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }
  /* عناصر صفحات الإدارة: التنبيه gaToast، ونافذة التأكيد gaDlg، والصف */
  var $ = function (id) { return document.getElementById(id); };
  var tt;
  function toast(m) { var x = $("gaToast"); x.textContent = m; x.classList.add("is-on"); clearTimeout(tt); tt = setTimeout(function () { x.classList.remove("is-on"); }, 3000); }
  function ask(title, text, yes, danger) {
    return new Promise(function (done) {
      var d = $("gaDlg"), y = $("gaDlgYes"), ok = false;
      $("gaDlgT").textContent = title; $("gaDlgP").textContent = text; y.textContent = yes; y.className = "tt-btn " + (danger ? "is-danger" : "is-primary");
      y.onclick = function () { ok = true; d.close(); }; $("gaDlgNo").onclick = function () { d.close(); }; d.onclose = function () { done(ok); };
      d.showModal();
    });
  }
  function btn(label, run, cls) { var b = el("button", "tt-btn" + (cls ? " " + cls : ""), label); b.type = "button"; b.addEventListener("click", run); return b; }
  function item(title, sub, badge, on, acts) {
    var r = el("div", "gr-item"), m = el("div"), h = el("strong"); h.appendChild(el("bdi", "", title || L("بلا اسم", "No name", "بدون نام"))); m.appendChild(h);
    if (badge) m.appendChild(el("span", "gr-badge" + (on ? " " + on : ""), badge));
    if (sub) m.appendChild(el("small", "", sub));
    r.appendChild(m); var a = el("div", "tt-row-acts"); acts.forEach(function (x) { a.appendChild(x); }); if (acts.length) r.appendChild(a); return r;
  }
  if (lang !== "ar") {
    [].forEach.call(document.querySelectorAll("#main [data-en]"), function (n) { n.textContent = n.getAttribute("data-" + lang) || n.textContent; });
    [].forEach.call(document.querySelectorAll("#main [data-en-label]"), function (n) { n.setAttribute("aria-label", n.getAttribute("data-" + lang + "-label")); });
    var h1 = document.querySelector("#main h1"); if (h1) document.title = h1.textContent + " | " + L("دفعتنا", "Dafatna", "دفعتنا");
  }
  if (window.MS && MS.initShared) { MS.initShared(); MS.initHeader(); }
  window.Gr = { L: L, el: el, api: api, stageName: stageName, termName: termName, date: date, iso: iso, toast: toast, ask: ask, btn: btn, item: item };
})();
