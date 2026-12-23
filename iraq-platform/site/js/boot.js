/* boot.js — يؤجّل سكربتات الصفحة التي تحتاج بيانات القسم حتى يصل /api/platform (IQ_READY من data/courses.js).
   كان data/courses.js يطلبها بطلب متزامن يجمّد الصفحة؛ الآن الطلب غير متزامن والصفحة تستجيب أثناء الانتظار.
   الاستعمال في الصفحة: بعد <script src="data/courses.js"> يأتي هذا الملف، ثم كل سكربت يحتاج البيانات بنوع text/iq-defer
   (خارجي أو داخلي). تُنفَّذ بترتيبها الأصلي بعد وصول البيانات واكتمال بناء الصفحة، ثم يُطلق الحدث iq:ready على document.
   الصفحة مخفية أثناء الانتظار (html.iq-booting) حتى لا تُرى بلا ترجمة ولا بيانات، وتُكشف بعد 8 ثوانٍ مهما حدث. */
(function () {
  var TYPE = "text/iq-defer";
  var doc = document, html = doc.documentElement;
  html.classList.add("iq-booting");
  try {
    var hide = doc.createElement("style");
    hide.textContent = "html.iq-booting body{visibility:hidden}";
    (doc.head || html).appendChild(hide);
  } catch (e) { /* لا شيء */ }
  function reveal() { html.classList.remove("iq-booting"); }
  var safety = setTimeout(reveal, 8000);

  /* تحميل السكربتات الخارجية المؤجَّلة مبكراً بالتوازي (كان الماسح المسبق يفعل ذلك لها) */
  try {
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        [].forEach.call(m.addedNodes, function (n) {
          if (n.nodeType === 1 && n.tagName === "SCRIPT" && n.type === TYPE && n.getAttribute("src")) {
            var l = doc.createElement("link"); l.rel = "preload"; l.as = "script"; l.href = n.getAttribute("src");
            (doc.head || html).appendChild(l);
          }
        });
      });
    }).observe(doc, { childList: true, subtree: true });
  } catch (e) { /* بدونه تُحمَّل بالتتابع فقط */ }

  function parsed() {
    return new Promise(function (resolve) {
      if (doc.readyState !== "loading") resolve(); else doc.addEventListener("DOMContentLoaded", function () { resolve(); });
    });
  }

  function runOne(old) {
    return new Promise(function (resolve) {
      var s = doc.createElement("script");
      [].forEach.call(old.attributes, function (a) { if (a.name !== "type") s.setAttribute(a.name, a.value); });
      // نادراً يُنزع الوسم من الصفحة قبل دوره (سكربت سابق أعاد رسم حاويته): يُضاف في آخرها بدل أن ينقطع تحميل ما بعده
      function put() { if (old.parentNode) old.parentNode.replaceChild(s, old); else (doc.body || html).appendChild(s); }
      if (old.getAttribute("src")) {
        s.onload = s.onerror = function () { resolve(); };
        put();
      } else {
        s.textContent = old.textContent;
        put(); // السكربت الداخلي يُنفَّذ عند إدراجه
        resolve();
      }
    });
  }

  function runAll() {
    var nodes = [].slice.call(doc.querySelectorAll('script[type="' + TYPE + '"]'));
    return nodes.reduce(function (p, n) { return p.then(function () { return runOne(n); }); }, Promise.resolve());
  }

  Promise.all([window.IQ_READY, parsed()]).then(runAll, runAll).then(function () {
    clearTimeout(safety); reveal();
    try { doc.dispatchEvent(new CustomEvent("iq:ready")); } catch (e) { /* لا شيء */ }
  });
})();
