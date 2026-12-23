/* js/msgbase.js — أساس صفحات المراسلة (group-chat.html و dm.html ومشاركة المحاضرة): اللغة والترجمة وأدوات صغيرة.
   هذه الصفحات لا تحمّل i18n.js ولا app.js، فالترجمة هنا: العربية هي المفتاح، وكل نص في js/msgx.js و group-chat.js و dm.js له سطر في T (يفحصه tests/messenger_ui.test.mjs).
   MX.el يترجم نصوص الواجهة، وMX.raw لنصوص المستخدمين (لا تُترجم أبداً). */
(function () {
  "use strict";
  var T = {
/*T*/
  };
  function saved(k) { var v = ""; try { v = localStorage.getItem(k) || ""; } catch (e) { return ""; } try { return JSON.parse(v); } catch (e) { return v; } }
  var lang = (window.I18N && window.I18N.lang) || saved("ms.lang"); if (lang !== "en" && lang !== "fa") lang = "ar";
  function t(s) { var r = lang === "ar" ? null : T[s]; return r ? r[lang === "en" ? 0 : 1] : s; }
  function raw(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function el(tag, cls, text) { return raw(tag, cls, text == null ? text : t(String(text))); }
  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[يىی]/g, "ي").replace(/[كک]/g, "ك").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/(^|\s)(?:لل|ال)(?=\S{2,})/g, "$1").replace(/\s+/g, " ").trim();
  }
  var NS = "http://www.w3.org/2000/svg";
  var ICO = {
    book: ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z", "M5 17a3 3 0 0 1 3-3h11"], bell: ["M6 10a6 6 0 0 1 12 0v4l2 3H4l2-3z", "M10 20h4"],
    photo: ["M4 5h16v14H4z", "M4 16l5-4 3 2.500 4-4.500 4 4", "M8.500 9.500h.01"], chart: ["M5 20V11M12 20V4M19 20v-6"],
    megaphone: ["M4 10v4h3l8 4V6L7 10z", "M18 9.500a4 4 0 0 1 0 5"], bellOff: ["M4 4l16 16", "M9.500 5.300A6 6 0 0 1 18 11v3l1.500 3", "M6.400 8.600A6 6 0 0 0 6 11v3l-2 3.500h13.500", "M10 20.500h4"],
    settings: ["M4 7h10M18 7h2M4 17h2M10 17h10", "M16 5v4M8 15v4"], mail: ["M4 6h16v12H4z", "M4 7l8 6 8-6"], group: ["M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z", "M3 20c0-3.600 2.700-6 6-6s6 2.400 6 6", "M16 5a3.200 3.200 0 0 1 0 6M18 14.500c2 .8 3 2.700 3 5"]
  };
  function icon(name, size) {
    var w = raw("span", "mx-ico"), s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 22); s.setAttribute("height", size || 22); s.setAttribute("aria-hidden", "true");
    (ICO[name] || ICO.book).forEach(function (d) { var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); });
    w.appendChild(s); return w;
  }
  var toastT = null;
  function toast(s) {
    var b = document.getElementById("mxToast");
    if (!b) { b = raw("div", "mx-toast"); b.id = "mxToast"; b.setAttribute("role", "status"); b.setAttribute("aria-live", "polite"); document.body.appendChild(b); }
    b.textContent = ""; b.appendChild(el("span", "", s)); clearTimeout(toastT); toastT = setTimeout(function () { b.textContent = ""; }, 3000);
  }
  /* عدد غير المقروء {chat, dm}: مرة كل 20 ثانية على الأكثر، ويُعلن بالحدث mx:unread */
  var unreadAt = 0;
  function unread(known) {
    function tell(d) { document.dispatchEvent(new CustomEvent("mx:unread", { detail: d })); }
    if (known) { tell(known); return; }
    if (document.hidden || Date.now() - unreadAt < 20000) return;
    unreadAt = Date.now();
    fetch("/api/msg/unread", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && typeof j.dm === "number") tell(j); }).catch(function () { /* بلا عدّاد */ });
  }
  /* نصوص الصفحة المكتوبة في HTML */
  function apply(root) {
    if (lang === "ar") return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var k = n.nodeValue.trim(); if (k && T[k] && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) n.nodeValue = n.nodeValue.replace(k, t(k)); }
    Array.prototype.forEach.call(root.querySelectorAll("[aria-label], [placeholder], [title]"), function (e) { ["aria-label", "placeholder", "title"].forEach(function (a) { var v = e.getAttribute(a); if (v && T[v]) e.setAttribute(a, t(v)); }); });
  }
  if (document.currentScript && document.currentScript.hasAttribute("data-page")) { // صفحات المراسلة فقط
    document.documentElement.lang = lang; document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.addEventListener("DOMContentLoaded", function () { var i = document.title.indexOf(" | "); if (i > 0) document.title = t(document.title.slice(0, i)) + " | " + t(document.title.slice(i + 3)); apply(document.body); });
  }
  window.MX = { T: T, t: t, lang: lang, el: el, raw: raw, norm: norm, icon: icon, toast: toast, unread: unread };
})();
