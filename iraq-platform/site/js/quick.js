/* js/quick.js — زرا الشريط السفلي على الهاتف، وبطاقات أدوات الدراسة.
   IqQuick.ask(): «ابحث واسأل» — لوحة واحدة بحقل واحد؛ النتائج تظهر أثناء الكتابة، والسؤال نفسه يُرسل إلى المساعد الذكي (assistant.html).
   IqQuick.tools(): لوحة سفلية فيها أدوات الدراسة. toolGrid نفسها ترسم workspace.html?view=tools. الأنماط في css/quick.css. */
(function () {
  "use strict";
  if (!window.MS) return;
  var MS = window.MS, el = MS.el;
  // نصوص اللوحتين هنا لأن الملف يُحمَّل وحده من أي صفحة
  var W = {
    "اسأل المساعد الذكي": ["Ask the AI assistant", "از دستیار هوشمند بپرسید"],
    "ماذا أراجع اليوم؟": ["What should I review today?", "امروز چه چیزی را مرور کنم؟"],
    "متى امتحاني القادم؟": ["When is my next exam?", "امتحان بعدی من کی است؟"],
    "ابنِ لي خطة مذاكرة": ["Build me a study plan", "یک برنامه مطالعه برایم بساز"],
    "افتح المساعد الذكي": ["Open the AI assistant", "باز کردن دستیار هوشمند"],
    "محادثاتك وأدواته كلها": ["Your chats and all its tools", "گفتگوها و همه ابزارهایش"],
    "كل نتائج البحث": ["All search results", "همه نتایج جستجو"],
    "ابحث في موادك أو اسأل المساعد": ["Search your subjects or ask", "در درس‌ها بگردید یا از دستیار بپرسید"],
    "ابحث أو اسأل": ["Search or ask", "جستجو یا پرسش"],
    "لا مادة ولا محاضرة بهذا الاسم. اضغط على سؤالك ليجيبك المساعد.": ["No subject or lecture by that name. Tap your question and the assistant will answer.", "درس یا جلسه‌ای با این نام نیست. روی پرسش خود بزنید تا دستیار پاسخ دهد."],
    "ابحث في الجامعات والأقسام والمواد": ["Search universities, departments and subjects", "جستجو در دانشگاه‌ها، رشته‌ها و درس‌ها"],
    "أدوات الدراسة": ["Study tools", "ابزارهای مطالعه"],
    "التقويم والامتحانات": ["Calendar and exams", "تقویم و امتحانات"],
    "مخطط الدراسة": ["Study planner", "برنامه مطالعه"]
  };
  function t(s) { var w = W[s]; return w && MS.lang !== "ar" ? w[MS.lang === "en" ? 0 : 1] : window.I18N && I18N.t ? I18N.t(s) : s; }
  function name(c) { return MS.lang === "en" ? c.name : MS.lang === "fa" ? (c.nameFa || c.name) : c.nameAr; }

  /* ---------- أدوات الدراسة: كل بطاقة ترسم حالة الأداة نفسها من بيانات الطالب (لا أرقام مفترضة) ----------
     الكبيرتان للوقت: الامتحانات (ورقة تقويم بتاريخ أقرب امتحان) والمخطط (أيام الأسبوع). والأربع الصغيرة سطر واحد لكل منها. */
  function L(ar, en, fa) { return MS.lang === "en" ? en : MS.lang === "fa" ? fa : ar; }
  function count(n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : n + " " + (n % 100 >= 3 && n % 100 <= 10 ? few : many); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parse(x) { var p = String(x).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function list(k) { var v = MS.load(k, []); return Array.isArray(v) ? v : []; }
  function weekday(d, w) { try { return d.toLocaleDateString(L("ar-IQ-u-nu-latn", "en-GB", "fa-IR-u-nu-latn"), { weekday: w }); } catch (e) { return ""; } }
  function dayNo(d) { try { return d.toLocaleDateString(L("ar-IQ-u-nu-latn", "en-GB", "fa-IR-u-nu-latn"), { day: "numeric" }); } catch (e) { return String(d.getDate()); } }
  function svg(cls, body) { var i = el("span", "qt-art " + cls); i.setAttribute("aria-hidden", "true"); i.innerHTML = '<svg viewBox="0 0 36 36">' + body + "</svg>"; return i; }
  function tool(cls, art, title, sub, href) {
    var a = el("a", "qt " + cls), w = el("span", "qt-t"); a.href = href; a.appendChild(art);
    w.appendChild(el("strong", "", t(title))); sub = el("small", "", sub); w.appendChild(sub); a.appendChild(w); a.sub = sub; return a;
  }
  function note(a, text, user) { a.sub.textContent = ""; if (user) { var b = document.createElement("bdi"); b.setAttribute("data-i18n-skip", ""); b.textContent = user; a.sub.className = "qt-one"; a.sub.appendChild(b); if (text) a.sub.appendChild(document.createTextNode(" · " + text)); } else a.sub.textContent = text; }

  var who = null; // هل سجّل الدخول وله مرحلة؟ يُطلب مرة واحدة في الصفحة
  function access() {
    if (!who) who = fetch("api/timetable/access", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { who = null; return {}; });
    return who;
  }
  var exams = null; // أقرب امتحان: يُطلب مرة واحدة في الصفحة لمن سجّل الدخول، والخادم يقرر من يراه
  function loadExams() {
    if (!exams) exams = access().then(function (a) { return a.allowed ? fetch("api/exams", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }) : null; })
      .then(function (d) { return d && d.ok && Array.isArray(d.items) ? d.items : null; }).catch(function () { exams = null; return null; });
    return exams;
  }
  function examTool() {
    var art = el("span", "qt-art qt-leaf"), wd = el("span", "", weekday(new Date(), "long")), no = el("b", "", dayNo(new Date())), pill = el("span", "qt-pill");
    art.setAttribute("aria-hidden", "true"); art.appendChild(wd); art.appendChild(no); pill.hidden = true;
    var a = tool("qt-lead qt-exam", art, "التقويم والامتحانات", L("مواعيد امتحاناتك", "Your exam dates", "تاریخ امتحان‌های شما"), "exams.html"); a.insertBefore(pill, a.lastChild);
    loadExams().then(function (items) {
      if (!items) return;
      var now = parse(iso(new Date())), next = items.filter(function (x) { return parse(x.date) >= now; }).sort(function (x, y) { return x.date + x.start < y.date + y.start ? -1 : 1; })[0];
      if (!next) return note(a, L("لا امتحانات قادمة", "No upcoming exams", "امتحانی در پیش نیست"));
      var d = parse(next.date), n = Math.round((d - now) / 864e5);
      wd.textContent = weekday(d, "long"); no.textContent = dayNo(d); note(a, "", next.subject); pill.hidden = false;
      pill.textContent = n === 0 ? L("اليوم", "Today", "امروز") : n === 1 ? L("غداً", "Tomorrow", "فردا") : L("بعد " + count(n, "", "يومين", "أيام", "يوماً"), "In " + n + " days", n + " روز دیگر");
    });
    return a;
  }
  function planTool() {
    var S = list("ms.planner"), today = iso(new Date()), art = el("span", "qt-art qt-week"), d = new Date(), i; art.setAttribute("aria-hidden", "true");
    d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 1) % 7); // الأسبوع يبدأ السبت كما في المخطط
    for (i = 0; i < 7; i++) {
      var x = iso(d), c = el("i", (x === today ? "is-now" : "") + (S.some(function (s) { return s.date === x; }) ? " has" : ""));
      c.textContent = L("سحنثرخج"[i], "SSMTWTF"[i], "شیدسچپج"[i]); art.appendChild(c); d.setDate(d.getDate() + 1);
    }
    var a = tool("qt-lead", art, "مخطط الدراسة", L("نظّم أسبوعك", "Plan your week", "هفته‌ات را بچین"), "workspace.html?view=planner");
    var left = S.filter(function (s) { return s.date === today && !s.done; }).sort(function (x, y) { return String(x.time) < String(y.time) ? -1 : 1; }), open = list("ms.tasks").filter(function (k) { return !k.done; }).length;
    if (left.length) note(a, String(left[0].time || ""), left[0].title);
    else if (open) note(a, L(count(open, "مهمة واحدة باقية", "مهمتان باقيتان", "مهام باقية", "مهمة باقية"), open + (open === 1 ? " task left" : " tasks left"), open + " کار مانده"));
    return a;
  }
  var lab = null;
  function toolGrid() {
    var g = el("div", "qt-grid"), fav = MS.favs.all().length;
    g.appendChild(examTool()); g.appendChild(planTool());
    g.appendChild(tool("", svg("", '<rect class="tint" x="4.5" y="6.5" width="27" height="25" rx="5"/><path d="M4.5 13.5h27M12 3.5v6M24 3.5v6M13.5 13.5v18M22.5 13.5v18M4.5 22.5h27"/>'), L("الجدول الأسبوعي", "Weekly timetable", "برنامه هفتگی"), L("محاضرات مرحلتك", "Your lectures", "کلاس‌های مرحله‌ات"), "timetable.html"));
    g.appendChild(tool("", svg("", '<rect class="tint" x="4.5" y="4.5" width="27" height="27" rx="7"/><circle class="on" cx="12" cy="13" r="2.8"/><path class="bold" d="M18.5 13h7"/><circle cx="12" cy="23" r="2.8"/><path d="M18.5 23h7"/>'), L("بنك الأسئلة", "Question bank", "بانک سؤال"), L("أسئلة من محاضراتك", "From your lectures", "از درس‌های خودت"), "qbank.html"));
    g.appendChild(tool("", svg("", '<path class="tint" d="M11 5h14v8a7 7 0 0 1-14 0z"/><path d="M11 8H5.5v2.5a5 5 0 0 0 5.6 5M25 8h5.5v2.5a5 5 0 0 1-5.6 5M18 20v6M12 31h12M14.5 31c0-3 1.5-5 3.5-5s3.5 2 3.5 5"/>'), L("دوري الأسئلة", "Question league", "لیگ سؤال"), L("تنافس مع زملائك", "Compete with classmates", "رقابت با هم‌کلاسی‌ها"), "league.html"));
    g.appendChild(tool("", svg(fav ? "is-on" : "", '<path class="tint" d="M18 4.8l4 8.2 9 1.3-6.5 6.3 1.5 9L18 25.4l-8 4.2 1.5-9L5 14.3l9-1.3z"/>'), "المفضلة", fav ? L(count(fav, "مادة واحدة", "مادتان", "مواد", "مادة"), fav + (fav === 1 ? " subject" : " subjects"), fav + " درس") : L("لا مواد بعد", "Nothing saved yet", "هنوز چیزی نیست"), "workspace.html?view=favorites"));
    g.appendChild(tool("", svg("", '<path class="tint" d="M18 7.5L33 14.5 18 21.5 3 14.5z"/><path d="M9.5 18v7c2.2 2.2 5.2 3.3 8.5 3.3s6.3-1.1 8.5-3.3v-7M31.5 15.3V23"/>'), L("درجاتي الجامعية", "My grades", "نمرات دانشگاهی"), L("درجاتك ومعدلك", "Your average", "نمره‌ها و معدل"), "grades.html"));
    g.appendChild(tool("", svg("", '<rect class="tint" x="8" y="4.5" width="22" height="27" rx="4"/><path d="M8 10H5M8 18H5M8 26H5M14 12h10M14 18h10M14 24h6"/>'), L("دفتري", "My notebook", "دفتر من"), L("ملاحظاتك", "Your notes", "یادداشت‌هایت"), "dafter.html"));
    g.appendChild(tool("", svg("", '<path class="tint" d="M6 7h24a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H18l-7 6v-6H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><path d="M18 11.5l1.4 3.6 3.6 1.4-3.6 1.4L18 21.5l-1.4-3.6-3.6-1.4 3.6-1.4z"/>'), L("المساعد الذكي", "AI assistant", "دستیار هوشمند"), L("اسأل عن دروسك", "Ask about your subjects", "درباره درس‌ها بپرس"), "assistant.html"));
    // المختبر لطلاب كليات الطب فقط: الخادم يقرر، ولا يظهر شيء لغيرهم
    if (!lab) lab = fetch("/api/anatomy/access", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    lab.then(function (d) { if (d && d.ok) g.appendChild(tool("", svg("", '<path class="tint" d="M18 5c5 0 8 3.5 8 8 0 3-1.5 4.5-2.5 6v4h-11v-4C11.500 17.500 10 16 10 13c0-4.500 3-8 8-8z"/><path d="M14 27.500h8M15.500 31.500h5M15 14h.1M21 14h.1"/>'), L("مختبر التشريح", "Anatomy lab", "آزمایشگاه آناتومی"), L("نماذج ثلاثية الأبعاد", "3D models", "مدل‌های سه‌بعدی"), "anatomy/index.html")); });
    return g;
  }

  var OWN = { // أيقونات غير موجودة في MS.icon
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0"/>',
    spark: '<path d="M12 3l1.900 5.100L19 10l-5.100 1.900L12 17l-1.900-5.100L5 10l5.100-1.900zM18.500 15.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function icon(n, size) {
    if (!OWN[n]) return MS.icon(n, size);
    var s = el("span", "ico"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + OWN[n] + "</svg>"; return s;
  }

  /* نافذة <dialog>: تحبس التركيز وتُغلق بـEsc وبالضغط خارجها */
  function panel(cls, label) {
    var d = el("dialog", "q-panel " + cls), box = el("div", "q-box"), x = el("button", "q-x"); d.setAttribute("aria-label", t(label));
    x.type = "button"; x.setAttribute("aria-label", t("إغلاق")); x.appendChild(MS.icon("close", 20));
    x.addEventListener("click", function () { d.close(); });
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    d.addEventListener("close", function () { document.documentElement.classList.remove("q-open"); });
    d.appendChild(box); document.body.appendChild(d);
    return { d: d, box: box, x: x, show: function () { document.documentElement.classList.add("q-open"); if (!d.open) d.showModal(); } };
  }

  /* ---------- لوحة أدوات الدراسة: تُغلق بـ× أو بالضغط خارجها أو بسحبها إلى الأسفل ---------- */
  var tp = null, tools;
  function openTools() {
    if (!tp) {
      tp = panel("q-sheet", "أدوات الدراسة");
      var h = el("div", "q-head"), h2 = el("h2", "", t("أدوات الدراسة")); h2.tabIndex = -1; h2.autofocus = true; h2.setAttribute("autofocus", ""); // التركيز على العنوان لا على زر الإغلاق
      h.appendChild(h2); h.appendChild(tp.x); tp.box.appendChild(h); swipeDown(tp.d);
    }
    if (tools) tools.remove();
    tp.box.appendChild(tools = toolGrid()); // تُرسم عند كل فتح لأن الأرقام تتغير
    tp.d.style.transform = ""; tp.show();
  }
  function swipeDown(d) {
    var y0 = null, dy = 0, t0 = 0;
    d.addEventListener("touchstart", function (e) { y0 = e.touches.length === 1 && d.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; t0 = e.timeStamp; }, { passive: true });
    d.addEventListener("touchmove", function (e) {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0; if (dy <= 0) { d.style.transform = ""; return; }
      if (e.cancelable) e.preventDefault(); d.style.transition = "none"; d.style.transform = "translateY(" + dy + "px)";
    }, { passive: false });
    function end(e) {
      if (y0 === null) return; y0 = null; d.style.transition = "";
      if (e.type === "touchend" && (dy > 90 || (dy > 30 && dy / Math.max(1, e.timeStamp - t0) > .5))) { d.style.transform = "translateY(100%)"; setTimeout(function () { d.close(); d.style.transform = ""; }, 180); }
      else d.style.transform = "";
    }
    d.addEventListener("touchend", end); d.addEventListener("touchcancel", end);
  }

  /* ---------- ابحث واسأل ---------- */
  var ap = null, input, out, KEY_ASK = "ms.askNow";
  function ask(q) { // السؤال ينتقل مرة واحدة إلى صفحة المساعد (لا في الرابط حتى لا يُرسل سؤال من رابط خارجي)
    try { if (q) sessionStorage.setItem(KEY_ASK, q); } catch (e) { /* تُفتح الصفحة بلا السؤال */ }
    location.href = "assistant.html";
  }
  function isQuestion(q) { return /[؟?]/.test(q) || q.split(/\s+/).length > 3; }
  function find(q) {
    var n = MS.norm(q).replace(/^ال/, ""), r = { subjects: [], lectures: [] };
    if (n.length < 1 || q.length < 2 || typeof COURSES === "undefined") return r;
    COURSES.forEach(function (c) {
      if (MS.norm([c.name, c.nameAr, c.nameFa, c.code].concat((c.professors || []).map(function (p) { return p.name; })).join(" ")).indexOf(n) >= 0) r.subjects.push(c);
      c.lectures.forEach(function (l) { if (MS.norm([l.title, l.pron].join(" ")).indexOf(n) >= 0) r.lectures.push({ c: c, l: l }); });
    });
    return r;
  }
  function row(ico, title, sub, href) {
    var a = el(href ? "a" : "button", "q-row"), i = el("span", "q-ico"), w = el("span", "q-row-t"), s = el("strong", "", title);
    if (href) a.href = href; else a.type = "button";
    s.dir = "auto"; i.appendChild(icon(ico, 20)); w.appendChild(s); if (sub) w.appendChild(el("small", "", sub));
    a.appendChild(i); a.appendChild(w); return a;
  }
  function draw() {
    var q = input.value.trim(), r = find(q), a; out.textContent = "";
    if (!q) {
      [["calendar", "ماذا أراجع اليوم؟"], ["bell", "متى امتحاني القادم؟"], ["list", "ابنِ لي خطة مذاكرة"]].forEach(function (x) {
        a = row(x[0], t(x[1])); a.addEventListener("click", function () { ask(t(x[1])); }); out.appendChild(a);
      });
      a = row("spark", t("افتح المساعد الذكي"), t("محادثاتك وأدواته كلها"), "assistant.html"); out.appendChild(a);
      return;
    }
    a = row("spark", t("اسأل المساعد الذكي"), q); a.classList.add("q-ask"); a.addEventListener("click", function () { ask(q); }); out.appendChild(a);
    if (r.subjects.length) { out.appendChild(el("h3", "q-cap", t("المواد الدراسية"))); r.subjects.slice(0, 4).forEach(function (c) { out.appendChild(row("book", name(c), MS.lang === "en" ? "" : c.name, "course.html?id=" + encodeURIComponent(c.id))); }); }
    if (r.lectures.length) { out.appendChild(el("h3", "q-cap", t("المحاضرات"))); r.lectures.slice(0, 6).forEach(function (x) { out.appendChild(row("file", x.l.title, name(x.c), "course.html?id=" + encodeURIComponent(x.c.id) + "#lec-" + x.l.number)); }); }
    if (r.subjects.length > 4 || r.lectures.length > 6) out.appendChild(row("search", t("كل نتائج البحث"), "", "workspace.html?view=search&q=" + encodeURIComponent(q)));
    else if (typeof COURSES === "undefined" || !COURSES.length) out.appendChild(row("search", t("ابحث في الجامعات والأقسام والمواد"), "", "search.html?q=" + encodeURIComponent(q)));
    else if (!r.subjects.length && !r.lectures.length) out.appendChild(el("p", "q-none", t("لا مادة ولا محاضرة بهذا الاسم. اضغط على سؤالك ليجيبك المساعد.")));
  }
  function openAsk() {
    if (!ap) {
      ap = panel("q-ask-panel", "ابحث أو اسأل");
      var f = el("form", "q-form"), ic = el("span", "q-form-i"); ic.appendChild(MS.icon("search", 20));
      input = el("input", "q-in"); input.type = "search"; input.autocomplete = "off"; input.maxLength = 500; input.dir = "auto"; input.enterKeyHint = "go";
      input.placeholder = t("ابحث في موادك أو اسأل المساعد"); input.setAttribute("aria-label", input.placeholder);
      out = el("div", "q-out");
      f.appendChild(ic); f.appendChild(input); f.appendChild(ap.x); ap.box.appendChild(f); ap.box.appendChild(out);
      input.addEventListener("input", draw);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var q = input.value.trim(); if (!q) return;
        var r = find(q); if (!isQuestion(q) && (r.subjects.length || r.lectures.length)) input.blur(); else ask(q); // اسم مادة: النتائج ظاهرة. سؤال: إلى المساعد
      });
      // لوحة المفاتيح لا تغطي النتائج: الارتفاع = الجزء الظاهر من الشاشة
      var vv = window.visualViewport, fit = function () { if (ap.d.open && vv.scale < 1.02) { ap.d.style.setProperty("--q-h", Math.round(vv.height) + "px"); ap.d.style.setProperty("--q-top", Math.max(0, Math.round(vv.offsetTop)) + "px"); } };
      if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); ap.fit = fit; }
    }
    ap.show(); if (ap.fit) ap.fit(); draw(); input.focus({ preventScroll: true }); input.select();
  }

  window.IqQuick = MS.quick = { ask: openAsk, tools: openTools, panel: panel, swipeDown: swipeDown, exams: loadExams, access: access, icon: icon }; // الثلاث الأخيرة لمخطط الدراسة
  (window.IQ_VIEWS = window.IQ_VIEWS || {}).tools = function (ctx) { ctx.root.appendChild(toolGrid()); };
})();
