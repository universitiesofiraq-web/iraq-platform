/* js/assistant-page.js — صفحة المساعد الذكي الكاملة (assistant.html): ارتفاع يتبع لوحة المفاتيح على الهاتف، و?c=<id> يفتح محادثة محفوظة. */
(function () {
  "use strict";
  var root = document.getElementById("aiRoot");
  if (!root || !window.AIChat) return;
  // iOS: لوحة المفاتيح تغطي الصفحة ولا تغيّر 100dvh؛ نأخذ الارتفاع الظاهر فعلاً
  function fit() {
    var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty("--app-h", Math.round(h) + "px");
    if (window.visualViewport && window.visualViewport.offsetTop) window.scrollTo(0, 0);
  }
  fit();
  (window.visualViewport || window).addEventListener("resize", fit);
  if (window.visualViewport) window.visualViewport.addEventListener("scroll", fit);
  var id = null;
  try { id = new URL(location.href).searchParams.get("c"); } catch (e) {}
  if (reader()) return;
  // وقت الاستعمال لصاحب الحساب (داخل القارئ تعدّه صفحة القارئ نفسها)
  AIChat.me().then(function (m) { if (!m.ok || window.IqActivity) return; var a = document.createElement("script"); a.src = "js/activity.js?v=1"; document.head.appendChild(a); });
  var chat = AIChat.mount(root, {
    full: true, picker: true, home: "platform.html#home",
    conversation: id && /^[A-Za-z0-9-]{8,40}$/.test(id) ? id : null,
    note: "يعرف موادك ويذكر المحاضرة والصفحة. قد يخطئ، فراجع الملف."
  });
  // سؤال كتبه الطالب في لوحة «ابحث واسأل» (js/quick.js): يُرسل مرة واحدة
  try { var now = sessionStorage.getItem("ms.askNow"); sessionStorage.removeItem("ms.askNow"); if (now && chat && !id) chat.ask(now.slice(0, 500), "ask"); } catch (e) { /* محجوب */ }

  /* داخل قارئ PDF (?in=reader، يفتحه js/studio-assistant.js في إطار): المحاضرة هي الملف المفتوح، والقارئ يعطينا
     المستند المفتوح نفسه (بلا تنزيل ثانٍ)، ورقم الصفحة الظاهرة، وحفظ الأسئلة والبطاقات في أدوات الدراسة. */
  function reader() {
    var host = null;
    try { if (window.parent !== window && new URL(location.href).searchParams.get("in") === "reader") host = window.parent.IqReaderAssistant; } catch (e) {}
    if (!host) return false;
    var base = document.createElement("base"); base.target = "_top"; document.head.appendChild(base); // الروابط تفتح في الصفحة كلها لا داخل الإطار
    var url = host.file, doc = host.doc(), done = false;
    if (doc) window.pdfjsLib = { getDocument: function () { return { promise: Promise.resolve(doc) }; } };
    // اسم المادة ورقمها من قائمة الخادم إن كان الملف من محاضرات مرحلة الطالب؛ الملف الخاص يبقى باسمه فقط
    function start(m) {
      if (done) return; done = true;
      var id = (/(?:^|\/)api\/file\/([^/?#]+)/.exec(url || "") || [])[1], f = id && m && (m.files || []).filter(function (x) { return x.id === decodeURIComponent(id); })[0];
      var c = f && (m.subjects || []).filter(function (x) { return x.id === f.course; })[0];
      AIChat.mount(root, {
        full: true, file: url || null, courseName: c ? c.name : "", course: c ? c.id : null, lectureTitle: url ? (f && f.title) || host.title : "",
        placeholder: url ? "اسأل عن هذا الملف…" : null,
        note: url ? "يقرأ الملف ويجيب مع رقم الصفحة. قد يخطئ، فراجع الملف." : null,
        page: url ? host.page : null, save: url ? host.save : null, back: host.back
      });
    }
    AIChat.me().then(start); setTimeout(start, 2500);
    return true;
  }
})();
