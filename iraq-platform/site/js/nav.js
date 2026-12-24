/* js/nav.js — القائمة الجانبية المشتركة (نفسها في كل الصفحات).
   كل صفحة فيها <aside class="sidebar" id="sidebar"></aside> فارغ؛ يرسمه هذا الملف من الإعداد NAV أدناه.
   لتفعيل عنصر مخفي لاحقاً: غيّر enabled إلى true وضع href صفحته الحقيقية. لا تضف رابطاً لصفحة غير موجودة. */
(function () {
  "use strict";
  if (!window.MS) return;
  var MS = window.MS;
  var T = function (s) { return window.I18N && I18N.t ? I18N.t(s) : s; };
  var KEY_NAV = "ms.nav";       // تفضيل طي القائمة على الكمبيوتر: "min" أو "full"
  var KEY_SEM = "ms.sem";       // كورس الطالب الحقيقي (رقم) إن حُفظ؛ لا واجهة تضبطه بعد فلا تظهر شارة «الحالي»
  var DESKTOP = "(min-width: 1081px)";

  /* ---------- الإعداد ----------
   مجموعات في بطاقات، ولكل وجهة مكان واحد. enabled: true = رابط فعلي.
   medOnly: يظهر بعد أن يؤكد الخادم أن الطالب من كلية الطب (/api/anatomy/access).
   staff: يظهر للممثلين والمشرفين فقط حسب صلاحياتهم الحقيقية من /api/auth/me (والخادم يتحقق مجدداً في كل صفحة).
   dock: موجود في الشريط السفلي، فيختفي من القائمة حيث يظهر الشريط. ---------- */
  var NAV = [
    { items: [
      { id: "home", label: "الرئيسية", icon: "home", href: "platform.html#home", enabled: true, dock: true },
      { id: "courses", label: "الكورسات والمواد", icon: "book", href: "platform.html#semesters", enabled: true, children: "semesters" },
      { id: "latest", label: "أحدث المحاضرات", icon: "play", href: "platform.html#latest", enabled: true },
      { id: "resume", label: "متابعة القراءة", icon: "file", enabled: true, dynamic: "resume" },
      { id: "dafter", label: "دفتري", icon: "quill", href: "dafter.html", enabled: true, dock: true },
      { id: "assistant", label: "المساعد الذكي", icon: "sparkles", href: "assistant.html", enabled: true }
    ] },
    { title: "تنظيم الدراسة", items: [
      { id: "tools", label: "أدوات الدراسة", icon: "tools", href: "workspace.html?view=tools", enabled: true, dock: true },
      { id: "timetable", label: "جدول المحاضرات", icon: "calendar", href: "timetable.html", enabled: true },
      { id: "exams", label: "التقويم والامتحانات", icon: "bell", href: "exams.html", enabled: true },
      { id: "plan", label: "مخطط الدراسة", icon: "list", href: "workspace.html?view=planner", enabled: true },
      { id: "favorites", label: "المفضلة", icon: "star", href: "platform.html#favorites", enabled: true },
      { id: "progress", label: "تقدّمي في القراءة", icon: "check", href: "platform.html#tools", enabled: true }
    ] },
    { title: "التدريب", items: [
      { id: "qbank", label: "بنك الأسئلة", icon: "help", href: "qbank.html", enabled: true },
      { id: "results", label: "نتائج التدريب", icon: "chart", href: "workspace.html?view=results", enabled: false },
      { id: "league", label: "دوري الجامعات", icon: "star", href: "league.html", enabled: true },
      { id: "anatomy", label: "مختبر التشريح", icon: "book", href: "anatomy/index.html", enabled: true, medOnly: true },
      { id: "grades", label: "درجاتي الجامعية", icon: "cap", href: "grades.html", enabled: true }
    ] },
    { title: "دفعتي", items: [
      { id: "chat", label: "دردشة مجموعتي", icon: "chat", href: "group-chat.html", enabled: true, dock: true },
      { id: "dm", label: "الرسائل الخاصة", icon: "mail", href: "dm.html", enabled: true },
      { id: "representatives", label: "التمثيل الطلابي", icon: "users", href: "representatives.html", enabled: true },
      { id: "professors", label: "الأساتذة", icon: "users", href: "platform.html#professors", enabled: true }
    ] },
    { title: "الإدارة", staff: true, items: [
      { id: "admin", label: "لوحة الإدارة", icon: "gear", href: "admin.html", enabled: true, staff: "rep" },
      { id: "upload", label: "رفع ملف", icon: "file", href: "contribute.html", enabled: true, staff: "upload" },
      { id: "upload-manage", label: "إدارة المحاضرات والمواد", icon: "file", href: "upload.html", enabled: true, staff: "upload" },
      { id: "grades-admin", label: "إدارة الدرجات", icon: "cap", href: "grades-admin.html", enabled: true, staff: "wide" },
      { id: "telegram", label: "بوت تلغرام", icon: "share", href: "telegram-admin.html", enabled: true, staff: "rep" },
      { id: "upload-center", label: "مركز الرفع", icon: "file", href: "upload-center.html", enabled: true, staff: "wide" },
      { id: "invites", label: "روابط الدعوة", icon: "share", href: "invites.html", enabled: true, staff: "rep" },
      { id: "activation", label: "طلبات التفعيل", icon: "check", href: "activation-requests.html", enabled: true, staff: "admin" }
    ] }
  ];
  var FOOT = [
    { id: "notifications", label: "الإشعارات", icon: "sparkles", href: "notifications.html", enabled: true },
    { id: "settings", label: "الإعدادات", icon: "gear", href: "workspace.html?view=settings", enabled: true },
    { id: "tour", label: "جولة في المنصة", icon: "play", href: "platform.html#tour", enabled: true },
    { id: "help", label: "المساعدة", icon: "help", href: "platform.html#help", enabled: true },
    { id: "report", label: "الإبلاغ عن مشكلة", icon: "flag", href: "#report", enabled: true },
    { id: "logout", label: "تسجيل الخروج", icon: "logout", href: "#logout", enabled: true, session: true }
  ];
  /* قسم الصفحة الرئيسية الظاهر ← عنصر القائمة */
  var SPY = { home: "home", semesters: "courses", subjects: "courses", latest: "latest", professors: "professors", tools: "progress", help: "help" };
  var HASH = { "": "home", "#home": "home", "#semesters": "courses", "#subjects": "courses", "#search": "courses", "#latest": "latest", "#favorites": "favorites", "#professors": "professors", "#tools": "progress", "#help": "help" };
  var PAGE = { "dafter.html": "dafter", "assistant.html": "assistant", "timetable.html": "timetable", "exams.html": "exams", "qbank.html": "qbank", "league.html": "league",
    "grades.html": "grades", "group-chat.html": "chat", "dm.html": "dm", "representatives.html": "representatives", "admin.html": "admin", "contribute.html": "upload",
    "upload-center.html": "upload-center", "invites.html": "invites", "activation-requests.html": "activation" };
  var VIEW = { planner: "plan", results: "results", settings: "settings", favorites: "favorites", help: "help", professors: "professors" };

  /* ---------- أدوات صغيرة ---------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function page() { var p = location.pathname.split("/").pop() || "platform"; return p.replace(/\.html$/, "") + ".html"; } // الاستضافة تختصر ‎.html من الرابط
  function semName(s) { return MS.lang === "en" && s.nameEn ? s.nameEn : s.name; }
  function mySem() { var v = MS.load ? MS.load(KEY_SEM, null) : null; return typeof v === "number" ? v : null; }
  function lastCourse() { try { return MS.getLast ? MS.course(MS.getLast()) : null; } catch (e) { return null; } }
  function pageSemester() {
    var p = page(), q = new URLSearchParams(location.search);
    if (p === "semester.html") return parseInt(q.get("id"), 10) || null;
    if (p === "course.html" || p === "study.html") {
      var c = MS.course ? MS.course(q.get("id")) : null;
      return c ? c.semester : null;
    }
    return null;
  }

  /* ---------- الرسم ---------- */
  var side, scroll, tip, links = {}, toggles = [], gated = [], staffSec = null, activeId = null, spyId = null;

  function linkNode(it, href) {
    var a = el("a", "nav-link");
    a.href = href;
    a.setAttribute("data-nav", it.id);
    a.appendChild(MS.icon(it.icon, 22));
    a.appendChild(el("span", "nav-label", it.label));
    links[it.id] = a;
    return a;
  }

  function itemNode(it) {
    var li = el("li", "nav-item");
    if (it.dock) li.classList.add("in-dock");
    if (it.dynamic === "resume") {
      var c = lastCourse();
      if (!c) return null;
      li.appendChild(linkNode(it, "course.html?id=" + encodeURIComponent(c.id)));
      return li;
    }
    if (it.staff || it.session) { li.hidden = true; gated.push({ li: li, it: it }); }   // حتى تُعرف الصلاحية
    if (it.medOnly) { li.hidden = true; MS.med().then(function (ok) { li.hidden = !ok; }); } // مخفي حتى يؤكد الخادم
    if (!it.children) { li.appendChild(linkNode(it, it.href)); return li; }

    // مجموعة قابلة للتوسيع: رابط مباشر إلى صفحة الكورسات + زر توسيع مستقل
    var sems = typeof SEMESTERS !== "undefined" ? SEMESTERS : [];
    li.classList.add("nav-group-item");
    var row = el("div", "nav-row");
    row.appendChild(linkNode(it, it.href));
    var subId = "navSub-" + it.id;
    var btn = el("button", "nav-toggle");
    btn.type = "button";
    btn.setAttribute("aria-controls", subId);
    btn.appendChild(MS.icon("chevron", 18));
    row.appendChild(btn);
    li.appendChild(row);
    var wrap = el("div", "nav-sub-wrap");
    var ul = el("ul", "nav-sub");
    ul.id = subId;
    var cur = mySem();
    sems.forEach(function (s) {
      var sli = el("li");
      var a = el("a", "nav-sublink");
      a.href = "semester.html?id=" + s.id;
      a.setAttribute("data-nav", "sem-" + s.id);
      a.appendChild(MS.icon("book", 18));
      a.appendChild(el("span", "nav-label", semName(s)));
      if (cur === s.id) a.appendChild(el("span", "badge nav-badge", "الحالي"));
      links["sem-" + s.id] = a;
      sli.appendChild(a);
      ul.appendChild(sli);
    });
    wrap.appendChild(ul);
    li.appendChild(wrap);
    toggles.push({ li: li, btn: btn, ul: ul, id: it.id });
    return li;
  }

  function listNode(items) {
    var ul = el("ul", "nav-list");
    items.forEach(function (it) {
      if (!it.enabled) return;
      var n = itemNode(it);
      if (n) ul.appendChild(n);
    });
    return ul.childNodes.length ? ul : null;
  }

  function build() {
    side = document.getElementById("sidebar");
    if (!side) return false;
    side.textContent = "";

    var top = el("div", "sb-top");
    var brand = el("a", "brand");
    brand.href = "platform.html";
    /* شعار دفعتنا واسمها كما في كل الصفحات (عنوان القسم يظهر في رأس الصفحة لا هنا) */
    var mk = document.createElement("img"); mk.className = "dfa-mark"; mk.src = "assets/brand.svg"; mk.width = 32; mk.height = 32; mk.alt = "";
    brand.appendChild(mk);
    var bt = el("span"); bt.textContent = "دفعتنا"; brand.appendChild(bt);
    top.appendChild(brand);
    var col = el("button", "sb-btn sb-collapse"); col.type = "button"; col.id = "sbCollapse";
    col.appendChild(MS.icon("chevrons", 20));
    top.appendChild(col);
    var cls = el("button", "sb-btn sb-close"); cls.type = "button"; cls.id = "sbClose";
    cls.setAttribute("aria-label", T("إغلاق القائمة"));
    cls.appendChild(MS.icon("close", 22));
    top.appendChild(cls);
    side.appendChild(top);

    // بطاقة الحساب: تبدأ «زائر»، ثم الاسم والصورة من الجلسة الحقيقية، وتفتح الملف الشخصي (أو الدخول للزائر)
    var user = el("a", "sb-user");
    user.href = "login.html?next=" + encodeURIComponent((location.pathname.split("/").pop() || "platform.html") + location.search);
    var av = el("span", "sb-avatar"); av.appendChild(MS.icon("user", 22));
    user.appendChild(av);
    var ut = el("span", "sb-user-text");
    ut.appendChild(el("strong", "", "زائر"));
    ut.appendChild(el("small", "", "سجّل الدخول لحفظ تقدّمك"));
    user.appendChild(ut);
    scroll = el("div", "sb-scroll");
    scroll.appendChild(user);
    hydrateUser(ut.firstChild, ut.lastChild, av, user);
    var nav = el("nav", "nav"); nav.id = "nav"; nav.setAttribute("aria-label", T("التنقل الرئيسي"));
    NAV.forEach(function (sec, i) {
      var ul = listNode(sec.items);
      if (!ul) return;                       // مجموعة بلا عناصر فعّالة لا تُعرض
      var s = el("div", "nav-sec");
      if (sec.staff) { s.hidden = true; staffSec = s; }
      if (sec.title) { var h = el("p", "nav-title", sec.title); h.setAttribute("aria-hidden", "true"); s.appendChild(h); ul.setAttribute("aria-label", T(sec.title)); }
      s.appendChild(ul);
      nav.appendChild(s);
    });
    scroll.appendChild(nav);
    side.appendChild(scroll);

    var fl = listNode(FOOT);
    if (fl) {
      var foot = el("div", "sb-foot");
      var fnav = el("nav", "nav"); fnav.setAttribute("aria-label", T("المساعدة"));
      fnav.appendChild(fl);
      foot.appendChild(fnav);
      scroll.appendChild(foot);   // مع القائمة في التمرير: لا يأخذ مساحة ثابتة من الشاشة القصيرة
    }
    return true;
  }

  /* اسم الحساب وصورته: من الجلسة الحقيقية. بلا جلسة يبقى «زائر». */
  function hydrateUser(nameEl, subEl, av, card) {
    var KEY = "iq.nav.user";
    function paint(u) {
      if (!u || !u.name) return;
      nameEl.textContent = u.name; nameEl.setAttribute("data-i18n-skip", "");
      card.href = "profile.html"; card.setAttribute("aria-label", T("الملف الشخصي") + ": " + u.name);
      var dep = ""; try { dep = String((JSON.parse(localStorage.getItem("iq.dept")) || {}).name || "").split(" — ")[0]; } catch (e) { /* لا شيء */ }
      subEl.textContent = dep || u.email || "";
      if (u.img) { av.textContent = ""; var im = document.createElement("img"); im.alt = ""; im.src = u.img; av.appendChild(im); }
    }
    try { paint(JSON.parse(sessionStorage.getItem(KEY))); } catch (e) { /* لا شيء */ }
    if (typeof fetch !== "function") return;
    MS.me().then(function (m) {
      var a = m && m.user;
      applyRole(a || null);
      if (!a) { try { sessionStorage.removeItem(KEY); } catch (e) { /* لا شيء */ } return; }
      var u = { name: a.name || a.email || "", email: a.email || "", img: "" };
      paint(u);
      return fetch("/api/profile/public", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (p) {
        if (p && p.ok) { if (p.display_name) u.name = p.display_name; if (p.has_avatar) u.img = "/api/avatar/" + a.id + "?v=" + (p.updated_at || 0); }
      }).catch(function () { /* الاسم من الجلسة يكفي */ }).then(function () {
        paint(u);
        try { sessionStorage.setItem(KEY, JSON.stringify(u)); } catch (e) { /* لا شيء */ }
      });
    }).catch(function () { /* بلا اتصال: نبقي ما رُسم */ });
  }

  /* عناصر الإدارة والخروج: من صلاحيات الجلسة. إظهار فقط؛ الخادم يحمي كل صفحة. */
  function applyRole(u) {
    var sc = (u && u.scopes) || [], rep = sc.filter(function (x) { return x.level === "rep"; });
    var can = { admin: !!(u && u.admin), rep: !!(u && (u.admin || rep.length)),
      upload: !!(u && (u.admin || sc.length || /^(admin|rep|uploader)$/.test(u.role || ""))),
      wide: !!(u && (u.admin || rep.some(function (x) { return x.type === "college" || x.type === "university"; }))) };
    gated.forEach(function (g) { g.li.hidden = g.it.session ? !u : !can[g.it.staff]; });
    if (staffSec) staffSec.hidden = !can.upload && !can.rep;
    signedIn = !!u;
    if (u) MS.unread(); else { un = { chat: 0, dm: 0, t: 0 }; keepUnread(); }
  }

  /* هل يفتح الخادم مختبر التشريح لهذا الطالب؟ سؤال واحد في الصفحة تشترك فيه القائمة والبانر والبطاقة. */
  var medAsk = null;
  MS.med = function () {
    if (!medAsk) medAsk = typeof fetch !== "function" ? Promise.resolve(false)
      : fetch("/api/anatomy/access", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) { return !!(m && m.ok); }).catch(function () { return false; });
    return medAsk;
  };

  /* ---------- عدّاد غير المقروء ---------- على «الدردشة» و«الرسائل الخاصة» وأيقونة الدردشة في الشريط السفلي.
     MS.unread() يجلب إن مضت 45 ثانية، MS.unread(true) فوراً، MS.unread({chat: 1, dm: 3}) يضبط رقماً معروفاً. الصفحات تسمع ms:unread */
  var KEY_UN = "ms.unread", un = { chat: 0, dm: 0, t: 0 }, unBusy = false, signedIn = false;
  function count(v) { v = Math.floor(Number(v)); return v > 0 ? Math.min(v, 100) : 0; }
  function putCount(a, n) {
    if (!a) return;
    var c = a.querySelector(".nav-count");
    if (!n) { if (c) c.remove(); return; }
    if (!c) { c = el("span", "nav-count"); c.setAttribute("data-i18n-skip", ""); a.appendChild(c); }
    c.textContent = n > 99 ? "99+" : String(n);
  }
  function paintUnread() {
    putCount(links.chat, un.chat); putCount(links.dm, un.dm);
    putCount(document.querySelector('.mv-nav [data-v="chat"]'), un.chat + un.dm);
    try { document.dispatchEvent(new CustomEvent("ms:unread", { detail: { chat: un.chat, dm: un.dm } })); } catch (e) { /* متصفح قديم */ }
  }
  function keepUnread() { try { sessionStorage.setItem(KEY_UN, JSON.stringify(un)); } catch (e) { /* محجوب */ } paintUnread(); }
  MS.unread = function (o) {
    if (o && typeof o === "object") { if ("chat" in o) un.chat = count(o.chat); if ("dm" in o) un.dm = count(o.dm); keepUnread(); return; }
    if (!signedIn || document.hidden || unBusy || (o !== true && Date.now() - un.t < 45000)) { paintUnread(); return; }
    unBusy = true;
    fetch("/api/msg/unread", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      unBusy = false; un.t = Date.now(); if (j) { un.chat = count(j.chat); un.dm = count(j.dm); } keepUnread();
    }).catch(function () { unBusy = false; });
  };
  try { un = JSON.parse(sessionStorage.getItem(KEY_UN)) || un; } catch (e) { /* محجوب */ }

  /* الإبلاغ عن مشكلة: النافذة (js/report-problem.js) تُحمَّل عند أول ضغط فقط */
  function openReport() {
    var api = function () { return window.IqReport || window.MedixaReport; };
    if (api()) { api().open(); return; }
    MS.lazy("js/report-problem.js?v=nf1", "css/report.css?v=1").then(function () { api().open(); }).catch(function () { MS.toast(T("تعذّر الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى.")); });
  }
  /* تحميل سكربت (وورقة أنماطه) عند الحاجة، مرة واحدة */
  var lazy = {};
  MS.lazy = function (js, css) {
    if (!lazy[js]) lazy[js] = new Promise(function (ok, bad) {
      if (css && !document.querySelector('link[href^="' + css.split("?")[0] + '"]')) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = css; document.head.appendChild(l); }
      var s = document.createElement("script"); s.src = js; s.onload = function () { ok(); };
      s.onerror = function () { s.remove(); delete lazy[js]; bad(new Error("load")); }; document.head.appendChild(s);
    });
    return lazy[js];
  };
  function logout() {
    var a = links.logout; if (!a || !window.MSAuth || a.getAttribute("aria-busy")) return;
    a.setAttribute("aria-busy", "true");
    MSAuth.logout().then(function () { try { sessionStorage.removeItem("iq.nav.user"); sessionStorage.removeItem(KEY_UN); localStorage.removeItem("iq.lab.ok"); if (window.caches) caches.delete("ms-anatomy-1"); } catch (e) { /* محجوب */ } location.reload(); },
      function () { a.removeAttribute("aria-busy"); MS.toast(T("تعذّر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.")); });
  }

  /* ---------- الحالة النشطة ---------- */
  function resolveActive() {
    var p = page();
    if (p === "platform.html") {
      if (location.hash === "#favorites") return "favorites";
      if (spyId && (location.hash === "" || location.hash === "#home" || SPY[location.hash.slice(1)])) return spyId;
      return HASH[location.hash] || "home";
    }
    if (p === "workspace.html") return VIEW[new URLSearchParams(location.search).get("view")] || "tools";
    if (PAGE[p]) return PAGE[p];
    var s = pageSemester();
    return s ? "sem-" + s : null;
  }
  function paint() {
    var id = resolveActive();
    Object.keys(links).forEach(function (k) {
      var a = links[k];
      if (k === id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    activeId = id;
    var sem = pageSemester();
    toggles.forEach(function (t) {
      var inside = !!sem || id === t.id;
      t.li.classList.toggle("is-parent", inside && id !== t.id);   // المجموعة الأم: درجة أخف من الصفحة النشطة
      if (inside && !t.userSet) setOpen(t, true);
    });
  }

  function setOpen(t, open) {
    t.li.classList.toggle("is-open", open);
    t.btn.setAttribute("aria-expanded", String(open));
    t.btn.setAttribute("aria-label", T(open ? "طي الكورسات" : "توسيع الكورسات"));
  }

  /* ---------- الطي على الكمبيوتر ---------- */
  var root = document.documentElement;
  function isDesktop() { return window.matchMedia(DESKTOP).matches; }
  function paintCollapse() {
    var min = root.classList.contains("nav-min");
    var b = document.getElementById("sbCollapse");
    if (!b) return;
    b.setAttribute("aria-expanded", String(!min));
    b.setAttribute("aria-label", T(min ? "توسيع القائمة" : "طي القائمة"));
  }
  function setMin(min, persist) {
    root.classList.toggle("nav-min", min);
    if (persist) MS.save(KEY_NAV, min ? "min" : "full");
    paintCollapse();
    hideTip();
  }

  /* تلميح الاسم عند الطي: عنصر واحد ثابت الموضع لأن منطقة التمرير تقصّ ما يخرج منها */
  function showTip(a) {
    if (!isDesktop() || !root.classList.contains("nav-min")) return;
    var lab = a.querySelector(".nav-label");
    if (!lab) return;
    tip.textContent = lab.textContent;
    tip.hidden = false;
    var r = a.getBoundingClientRect();
    var rtl = getComputedStyle(root).direction === "rtl";
    tip.style.top = Math.round(r.top + r.height / 2 - tip.offsetHeight / 2) + "px";
    if (rtl) { tip.style.right = Math.round(window.innerWidth - r.left + 8) + "px"; tip.style.left = "auto"; }
    else { tip.style.left = Math.round(r.right + 8) + "px"; tip.style.right = "auto"; }
  }
  function hideTip() { if (tip) tip.hidden = true; }

  /* ---------- درج الهاتف ---------- */
  var menuBtn, lastFocus = null, isOpen = false;
  function focusables() {
    return [].slice.call(side.querySelectorAll("a[href], button")).filter(function (n) { return n.offsetParent !== null; });
  }
  function setDrawer(open) {
    if (open === isOpen) return;
    isOpen = open;
    side.classList.toggle("open", open);
    root.classList.toggle("nav-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
    syncInert();
    if (open) {
      lastFocus = document.activeElement;
      side.setAttribute("role", "dialog");
      side.setAttribute("aria-modal", "true");
      side.setAttribute("aria-label", T("القائمة"));
      var c = document.getElementById("sbClose");
      if (c) c.focus();
    } else {
      side.removeAttribute("role"); side.removeAttribute("aria-modal"); side.removeAttribute("aria-label");
      var back = menuBtn || lastFocus;
      if (back && back.focus) back.focus();
    }
  }
  function syncInert() {
    var hidden = !isDesktop() && !isOpen;       // الدرج المغلق لا يُصل إليه بلوحة المفاتيح
    if ("inert" in side) side.inert = hidden;
    if (hidden) side.setAttribute("aria-hidden", "true"); else side.removeAttribute("aria-hidden");
  }

  /* ---------- تمييز القسم الظاهر في الرئيسية ---------- */
  function startSpy() {
    if (page() !== "platform.html") return;
    var secs = Object.keys(SPY).map(function (k) { return document.getElementById(k); }).filter(Boolean);
    secs.sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
    var ticking = false;
    function measure() {
      ticking = false;
      var line = window.innerHeight * 0.35, id = null;
      secs.forEach(function (s) { if (s.getBoundingClientRect().top <= line) id = SPY[s.id]; });
      if (id && id !== spyId) { spyId = id; if (location.hash !== "#favorites") paint(); }
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(measure); } }, { passive: true });
    measure();
  }

  /* ---------- التهيئة ---------- */
  MS.nav = {
    init: function (menuButton) {
      if (!side) return;
      menuBtn = menuButton;
      tip = el("div", "nav-tip"); tip.hidden = true; tip.setAttribute("aria-hidden", "true");
      document.body.appendChild(tip);

      var pref = MS.load ? MS.load(KEY_NAV, null) : null;
      root.classList.toggle("nav-min", pref === "min");
      paintCollapse();
      document.getElementById("sbCollapse").addEventListener("click", function () { setMin(!root.classList.contains("nav-min"), true); });
      document.getElementById("sbClose").addEventListener("click", function () { setDrawer(false); });

      toggles.forEach(function (t) {
        setOpen(t, t.li.classList.contains("is-open"));
        t.btn.addEventListener("click", function () { t.userSet = true; setOpen(t, !t.li.classList.contains("is-open")); });
      });

      if (menuBtn) {
        menuBtn.setAttribute("aria-controls", "sidebar");
        menuBtn.addEventListener("click", function () { setDrawer(!isOpen); });
      }
      var scrim = document.getElementById("scrim");
      if (scrim) scrim.addEventListener("click", function () { setDrawer(false); });

      side.addEventListener("click", function (e) {
        var a = e.target.closest("a"); if (!a) return;
        var id = a.getAttribute("data-nav");
        if (id === "report" || id === "logout") e.preventDefault();
        setDrawer(false);
        if (id === "report") openReport(); else if (id === "logout") logout();
      });
      document.addEventListener("keydown", function (e) {
        if (!isOpen) return;
        if (e.key === "Escape") { e.preventDefault(); setDrawer(false); return; }
        if (e.key !== "Tab") return;
        var f = focusables();
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || !side.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });

      var mq = window.matchMedia(DESKTOP);
      var onMq = function () { if (mq.matches && isOpen) { isOpen = true; setDrawer(false); } syncInert(); hideTip(); };
      if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);
      syncInert();

      scroll.addEventListener("scroll", hideTip, { passive: true });
      side.addEventListener("mouseover", function (e) { var a = e.target.closest(".nav-link, .nav-sublink"); if (a) showTip(a); });
      side.addEventListener("mouseout", function (e) { if (e.target.closest(".nav-link, .nav-sublink")) hideTip(); });
      side.addEventListener("focusin", function (e) { var a = e.target.closest(".nav-link, .nav-sublink"); if (a) showTip(a); });
      side.addEventListener("focusout", hideTip);

      window.addEventListener("hashchange", paint);
      paint();
      startSpy();
      setTimeout(paintUnread, 0);                 // بعد أن يُرسم الشريط السفلي (mobile-v1.js)
      document.addEventListener("iq:ready", paintUnread);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) MS.unread(); });
      setInterval(function () { MS.unread(); }, 120000);
    }
  };

  build();

  /* ---------- نسخة جديدة من الموقع ----------
     sw.js يعرض الصفحة المحفوظة فوراً، فكانت الصفحة المفتوحة تبقى قديمة حتى تُفتح مرة ثانية.
     حين يتسلّم العامل الجديد الصفحة نعيد تحميلها مرة واحدة، فقط إن كان الطالب لم يلمس شيئاً بعد فتحها.
     وإن كان قد بدأ: صفحات القراءة تتجدد حين يعود إليها بعد دقيقة فأكثر خارجها. لا إعادة تحميل فوق كتابة أو نافذة مفتوحة أو تسجيل. */
  (function () {
    var sw = navigator.serviceWorker, KEY = "ms.swReload";
    if (!sw || !sw.controller) return;
    var touched = false, ready = false, left = 0, checked = Date.now();
    var READ = /^\/(platform|semester|exams|timetable|grades|league)(\.html)?$/.test(location.pathname);
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (n) { window.addEventListener(n, function () { touched = true; }, { passive: true, capture: true }); });
    function busy() {
      if (document.querySelector("dialog[open], .mv-sheet-open, .sidebar.open, .mx-rec")) return true;
      var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
      return Array.prototype.some.call(document.querySelectorAll("textarea, input[type=text], input[type=password], input[type=search], input:not([type])"), function (x) { return x.value !== x.defaultValue; });
    }
    function reload() {
      if (navigator.onLine === false || busy()) return;
      try { if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return; sessionStorage.setItem(KEY, String(Date.now())); } catch (e) { return; } // بلا تخزين لا نضمن مرة واحدة
      ready = false; location.reload();
    }
    sw.addEventListener("controllerchange", function () { ready = true; if (!touched) reload(); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { left = Date.now(); return; }
      if (ready && READ && left && Date.now() - left > 60000) { reload(); return; }
      // تطبيق الشاشة الرئيسية قد يبقى مفتوحاً أياماً: نسأل عن نسخة جديدة عند العودة إليه
      if (Date.now() - checked > 1800000) { checked = Date.now(); sw.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {}); }
    });
  })();
})();
