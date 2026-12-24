/* js/tour.js — جولة في المنصة: عرض قصير يشرح ما في دفعتنا وكيف يُستخدم.
   تُفتح وحدها مرة واحدة لكل جهاز لمن سجّل الدخول عند دخول صفحة القسم (ms.tour)، ولأي أحد من رابط «جولة في المنصة» (platform.html#tour).
   كل خطوة مشهد مرسوم من شاشات المنصة نفسها يؤدي حركة واحدة، ثم جملة تقول ماذا تفعل، ثم مكان الميزة (الشريط السفلي على الهاتف، أو سطر على الشاشات الأوسع).
   المشاهد أمثلة ثابتة عامة تصلح لكل الكليات: لا تقرأ بيانات الطالب. خطوة مختبر التشريح ورابطه لطلاب الطب المؤكَّدين وحدهم (MS.med)،
   وغيرهم لا يُحمَّل لهم أي ملف طبي. النصوص بالعربية والإنجليزية في هذا الملف وحده (L). */
(function () {
  "use strict";
  if (!window.MS || !document.getElementById("home") || !window.HTMLDialogElement) return;
  var MS = window.MS, el = MS.el, root = document.documentElement, KEY = "ms.tour", VERSION = 1, CSS = "css/tour.css?v=1", AT = "ms.tour.at";
  var med = false, signed = false;
  function L(ar, en) { return MS.lang === "en" ? en : ar; }
  function still() { return (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || root.classList.contains("reduced-motion"); }

  /* ---------- أدوات رسم المشاهد ---------- */
  function box(cls) { var n = el("div", cls), i; for (i = 1; i < arguments.length; i++) if (arguments[i]) n.appendChild(typeof arguments[i] === "string" ? document.createTextNode(arguments[i]) : arguments[i]); return n; }
  function en(tag, cls, text) { var n = el(tag, cls, text); n.lang = "en"; n.dir = "ltr"; return n; }
  function svg(cls, view, body) { var s = el("span", cls); s.innerHTML = '<svg viewBox="' + view + '" aria-hidden="true">' + body + "</svg>"; return s; }   // نصوص ثابتة من هذا الملف فقط
  function tap(cls) { return el("i", "tr-tap " + cls); }
  function book(cls, hue, ar, enName, icon) { return box("tr-book hue" + hue + " " + cls, el("b", "", L(ar, enName)), MS.icon(icon, 56)); }
  function page(cls, name, icon) { return box("tr-file " + cls, box("tr-sheet", el("i"), el("i"), el("i"), MS.icon(icon, 24)), en("b", "", name)); }

  /* ---------- المشاهد: كل مشهد لوحة 340×340 تُكبَّر كما هي، وbeats أوقات ظهور كل حركة (ميلي ثانية) ---------- */
  var SUBJECT = ["مادتك الأولى", "Your first subject"];
  function sceneHello(s) {
    s.appendChild(book("b-mid", 1, SUBJECT[0], SUBJECT[1], "book"));
    [["quill", 3], ["sparkles", 0], ["calendar", 2], ["chat", 5], ["check", 4], ["cap", 1]].forEach(function (x, i) { s.appendChild(box("tr-chip hue" + x[1] + " c" + (i + 1), MS.icon(x[0], 30))); });
  }
  function sceneDafter(s) {
    s.appendChild(box("tr-shelf",
      book("is-pick", 1, SUBJECT[0], SUBJECT[1], "book"),
      book("", 3, "المادة الثانية", "Second subject", "file"),
      book("", 2, "المادة الثالثة", "Third subject", "list"),
      book("", 4, "المادة الرابعة", "Fourth subject", "grid")));
    s.appendChild(tap("t1"));
    s.appendChild(box("tr-lecs",
      el("h4", "", L(SUBJECT[0], SUBJECT[1])),
      box("tr-lec", box("tr-lec-top", el("span", "tr-no", "1"), el("b", "", L("مقدمة المادة", "Introduction")), box("tr-read", MS.icon("check", 18))),
        box("tr-files", page("is-wide f1", "Slides", "grid"), page("f2", "Notes", "file"), page("f3", "Summary", "book")))));
    s.appendChild(tap("t2"));
  }
  function sceneReader(s) {
    var line = en("p", "", "A "); line.appendChild(en("mark", "", "function")); line.appendChild(document.createTextNode(" maps every input to "));
    line.appendChild(en("span", "tr-sel", "exactly one output")); line.appendChild(document.createTextNode("."));
    s.appendChild(box("tr-paper", en("h4", "", "Functions"), line,
      svg("tr-fig", "0 0 260 110", '<path class="axis" d="M16 8v92h228"/><path class="tuft" d="M18 92c40-4 52-60 92-60s48 42 76 42 34-40 52-54"/>'),
      svg("tr-ink", "0 0 260 110", '<path class="ring" pathLength="1" d="M122 12c-28-4-48 8-46 24s24 28 46 24 30-18 26-32-20-20-38-16"/><path class="arrow" pathLength="1" d="M232 14c-24-10-56-6-80 14m2-16l-4 18 18 0"/>'),
      en("span", "tr-hand", "f(x)")));
    s.appendChild(box("tr-pop", box("tr-pop-row", el("b", "", L("ترجمة", "Translate")), el("b", "", L("اشرح", "Explain"))), box("tr-pop-out", "مخرج واحد فقط")));
    var bar = box("tr-bar",
      svg("t-pen", "0 0 24 24", '<path d="M4 20l1-4.5L16 4.5a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.500 19z"/><path d="M14 6.500l3.500 3.500"/>'),
      svg("t-hl", "0 0 24 24", '<path d="M9 14l-3 3 1.500 3H4M9 14l2.500 2.500 2.500.5 6-8-4-4-7.500 6z"/>'),
      svg("t-er", "0 0 24 24", '<path d="M8.500 19.500l-4-4a2 2 0 0 1 0-2.800l8-8a2 2 0 0 1 2.800 0l4 4a2 2 0 0 1 0 2.800l-8 8zM9 9l6.500 6.500M8 19.500h11"/>'),
      el("i", "tr-dot"));
    s.appendChild(bar);
  }
  function sceneAsk(s) {
    s.appendChild(box("tr-q", L("ما هي الدالة؟", "What is a function?")));
    s.appendChild(box("tr-a", el("p", "", L("علاقة تربط كل مدخل بمخرج واحد فقط. لذلك لا يكون للمدخل نفسه ناتجان.", "A rule that maps every input to exactly one output, so one input never has two results.")),
      box("tr-src", MS.icon("file", 18), el("span", "", L("المحاضرة 1، صفحة 5", "Lecture 1, page 5")))));
    s.appendChild(box("tr-more", MS.icon("check", 18), el("span", "", L("اختبرني عليها", "Quiz me on it"))));
    s.appendChild(tap("t3"));
    s.appendChild(box("tr-quiz", el("b", "", L("كم مخرجاً لكل مدخل؟", "How many outputs does one input have?")),
      box("tr-opt", L("مخرجان", "Two")), box("tr-opt is-right", el("span", "", L("مخرج واحد", "Exactly one")), MS.icon("check", 20))));
    s.appendChild(tap("t4"));
  }
  /* نماذج المختبر الحقيقية: إطارات assets/lab نفسها التي تدور في بطاقة المختبر (48 إطاراً، 8 في الصف، 184×144) */
  function sceneLab(s) {
    var cv = el("canvas", "tr-model"), cx = cv.getContext("2d"), NAMES = ["skull", "heart", "brain"], sheets = {}, name = en("span", "tr-typed", ""), i = 0, t0 = 0, raf = 0;
    cv.width = 368; cv.height = 288; s.appendChild(cv);
    s.appendChild(svg("tr-turn", "0 0 200 40", '<path d="M10 8c50 32 130 32 180 0M10 8l4 14M10 8l14 2M190 8l-4 14M190 8l-14 2"/>'));
    s.appendChild(box("tr-type", name, MS.icon("check", 22)));
    var typed = s.lastChild;
    function load(n) { if (!sheets[n]) { sheets[n] = new Image(); sheets[n].src = "assets/lab/" + n + ".webp?v=1"; } return sheets[n]; }
    function frame(now) {
      raf = 0; if (!s.isConnected) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000, im = load(NAMES[i]), word = NAMES[i].charAt(0).toUpperCase() + NAMES[i].slice(1), f = still() ? 4 : Math.floor(t / 5 * 48) % 48;
      if (t > 5 && !still()) { i = (i + 1) % 3; t0 = now; load(NAMES[(i + 1) % 3]); }
      if (im.complete && im.naturalWidth) { cx.clearRect(0, 0, 368, 288); cx.globalAlpha = still() ? 1 : Math.min(1, t / .3, (5.05 - t) / .3); cx.drawImage(im, f % 8 * 184, Math.floor(f / 8) * 144, 184, 144, 0, 0, 368, 288); cx.globalAlpha = 1; }
      else if (!im.complete) t0 = now;
      var n = still() ? word.length : Math.max(0, Math.min(word.length, Math.floor((t - 1.2) / .22)));
      if (name.textContent !== word.slice(0, n)) name.textContent = word.slice(0, n);
      typed.classList.toggle("is-done", n === word.length);
      if (!still() || !im.complete) raf = requestAnimationFrame(frame);
    }
    load("heart"); raf = requestAnimationFrame(frame);
    return function () { if (raf) cancelAnimationFrame(raf); };
  }
  function sceneTools(s) {
    var d = new Date(Date.now() + 5 * 864e5), wd = ""; try { wd = d.toLocaleDateString(L("ar-IQ-u-nu-latn", "en-GB"), { weekday: "long" }); } catch (e) { /* بلا اسم اليوم */ }
    var days = L(["س", "ح", "ن", "ث", "ر", "خ", "ج"], ["S", "S", "M", "T", "W", "T", "F"]), week = box("tr-week");
    days.forEach(function (x, i) { week.appendChild(el("i", i === 2 || i === 4 ? "on" : "", x)); });
    s.appendChild(box("tr-exam", box("tr-leaf", el("small", "", wd), el("b", "", String(d.getDate()))), el("strong", "", L(SUBJECT[0], SUBJECT[1])), el("span", "", L("الامتحان بعد 5 أيام", "Exam in 5 days"))));
    s.appendChild(box("tr-plan", week, el("strong", "", L("خطة أسبوعك", "Your week", "برنامهٔ هفته")), el("span", "", L("جلستا مراجعة", "2 review sessions", "۲ جلسهٔ مرور"))));
    [["list", L("بنك الأسئلة", "Question bank"), 2], ["cap", L("درجاتي", "My grades"), 3], ["grid", L("جدول المحاضرات", "Timetable"), 1], ["star", L("المفضلة", "Favorites"), 5]].forEach(function (x, i) {
      s.appendChild(box("tr-tool k" + (i + 1) + " hue" + x[2], MS.icon(x[0], 26), el("b", "", x[1])));
    });
  }
  function sceneChat(s) {
    s.appendChild(box("tr-room", box("tr-av", MS.icon("users", 24)), el("b", "", L("مجموعة مرحلتك", "Your stage group"))));
    s.appendChild(box("tr-msg m1", L("متى تنزل المحاضرة الجديدة؟", "When is the new lecture coming?")));
    s.appendChild(box("tr-msg is-me m2", el("span", "", L("نزلت الآن في دفتري", "It’s in My notebook now")), svg("tr-seen", "0 0 26 14", '<path d="M2 8l4 4L15 2M12 11l1 1 10-10"/>')));
    s.appendChild(box("tr-msg m3", L("شكراً، سأراجعها الليلة", "Thanks, I’ll review it tonight")));
    var im = el("img"); im.src = "assets/icon-192.png"; im.alt = "";
    s.appendChild(box("tr-note", im, box("", el("b", "", L("محاضرة جديدة", "New lecture")), el("span", "", L(SUBJECT[0], SUBJECT[1])))));
  }

  /* ---------- الخطوات ----------
     dock: ترتيب الزر في الشريط السفلي (0 الرئيسية، 1 دفتري، 2 ابحث واسأل، 3 الدردشة، 4 الأدوات). at: مكانها على الشاشات الأوسع. login: تحتاج حساباً */
  function steps() {
    var MENU = L("القائمة", "Menu"), HOME = L("الرئيسية", "Home"), DAF = L("دفتري", "My notebook");
    var list = [
      { hue: 0, scene: sceneHello, beats: [250, 450, 600, 750, 900, 1050], title: L("كل دراستك في مكان واحد", "All your studies in one place"), text: L("جولة قصيرة تعرف منها ماذا في المنصة وكيف تستخدمها.", "A short tour of what is here and how to use it."), next: L("ابدأ الجولة", "Start the tour") },
      { hue: 1, scene: sceneDafter, beats: [900, 1500, 2700, 3600], dock: 1, at: [MENU, DAF], title: L("محاضرات مرحلتك في دفتري", "Your lectures are in My notebook"), text: L("اضغط على المادة، فتجد ما رُفع لمرحلتك مرتباً حسب المحاضرة. ولك أن تضيف ملفاتك الخاصة.", "Tap a subject to find what was uploaded for your stage, sorted by lecture. You can add your own files too.") },
      { hue: 2, scene: sceneReader, beats: [800, 2000, 3600, 4500], dock: 1, at: [MENU, DAF, L("أي ملف", "any file")], title: L("اكتب على المحاضرة نفسها", "Write on the lecture itself"), text: L("افتح أي ملف، واستخدم القلم والتظليل. حدّد كلمة لتترجمها أو تطلب شرحها.", "Open any file and use the pen and highlighter. Select a word to translate it or have it explained."), login: L("الترجمة والشرح لمن سجّل الدخول.", "Translation and explanations need an account.") },
      { hue: 3, scene: sceneAsk, beats: [500, 1300, 2600, 3400, 4300, 4900], dock: 2, at: [HOME, L("المساعد الذكي", "AI assistant")], title: L("اسأل، واختبر نفسك", "Ask, and test yourself"), text: L("المساعد يشرح لك من محاضراتك ويصنع أسئلة تختبر بها نفسك. راجع جوابه مع المصدر.", "The assistant explains from your lectures and writes questions to test you. Check its answers against the source."), login: L("المساعد لمن سجّل الدخول.", "The assistant needs an account.") },
      med && { hue: "lab", scene: sceneLab, beats: [], dock: 0, at: [MENU, L("مختبر التشريح", "Anatomy lab")], title: L("شاهد التشريح بثلاثة أبعاد", "See anatomy in 3D"), text: L("افتح مختبر التشريح. أدِر النموذج بإصبعك، ثم اكتب اسم الجزء لتختبر نفسك.", "Open the anatomy lab. Turn the model with your finger, then type a part’s name to test yourself.") },
      { hue: 4, scene: sceneTools, beats: [300, 1300, 2300, 2500, 2700, 2900], dock: 4, at: [MENU, L("أدوات الدراسة", "Study tools")], title: L("اعرف ما عليك قبل موعده", "Know what’s coming"), text: L("امتحاناتك وخطة أسبوعك وبنك الأسئلة ودرجاتك، تجدها في أدوات الدراسة والقائمة.", "Your exams, weekly plan, question bank and grades are in Study tools and the menu."), login: L("الامتحانات والدرجات لمن سجّل الدخول.", "Exams and grades need an account.") },
      { hue: 5, scene: sceneChat, beats: [500, 1600, 2700, 3900], dock: 3, at: [MENU, L("دردشة مجموعتي", "My group chat")], title: L("ابقَ على تواصل مع دفعتك", "Stay in touch with your class"), text: L("مجموعة لمرحلتك ورسائل خاصة، وإشعارات إن فعّلتها على جهازك.", "A group for your stage, private messages, and notifications if you turn them on."), login: L("الدردشة لمن سجّل الدخول.", "Chat needs an account.") },
      { hue: "map", map: true, title: L("من أين تبدأ؟", "Where will you start?"), text: L("اضغط على ما تريد لتفتحه. وتعود إلى هذه الجولة متى شئت.", "Tap anything to open it. You can replay this tour at any time.") }
    ];
    return list.filter(Boolean);
  }
  function places() {
    return [
      ["quill", 1, L("دفتري", "My notebook"), "dafter.html"],
      ["sparkles", 3, L("المساعد الذكي", "AI assistant"), "assistant.html"],
      med ? ["heart", 5, L("مختبر التشريح", "Anatomy lab"), "anatomy/index.html"] : ["star", 5, L("دوري الجامعات", "University league"), "league.html"],
      ["calendar", 2, L("الامتحانات", "Exams"), "exams.html"],
      ["grid", 0, L("جدول المحاضرات", "Timetable"), "timetable.html"],
      ["check", 4, L("مخطط الدراسة", "Study planner"), "workspace.html?view=planner"],
      ["list", 1, L("بنك الأسئلة", "Question bank"), "qbank.html"],
      ["cap", 3, L("درجاتي", "My grades"), "grades.html"],
      ["star", 2, L("المفضلة", "Favorites"), "platform.html#favorites"],
      ["chat", 5, L("دردشة مجموعتي", "My group chat"), "group-chat.html"],
      ["mail", 0, L("الرسائل الخاصة", "Private messages"), "dm.html"],
      ["users", 4, L("الأساتذة", "Professors"), "platform.html#professors"]
    ];
  }

  /* ---------- النافذة ---------- */
  var dlg = null, S, at = 0, ui = {}, timers = [], undo = null, ro = null;
  function btn(cls, label, fn) { var b = el("button", cls, label); b.type = "button"; b.addEventListener("click", fn); return b; }
  function seen() { MS.save(KEY, VERSION); try { sessionStorage.removeItem(AT); } catch (e) { /* محجوب */ } }
  function build() {
    S = steps();
    dlg = el("dialog", "tour"); dlg.id = "tour"; dlg.setAttribute("aria-labelledby", "trTitle"); dlg.setAttribute("data-i18n-skip", "");
    ui.stage = box("tr-stage"); ui.stage.setAttribute("aria-hidden", "true");
    ui.bar = box("tr-steps"); ui.bar.setAttribute("aria-hidden", "true"); S.forEach(function () { ui.bar.appendChild(el("i")); });
    ui.skip = btn("tr-skip", "", function () { end(); });
    ui.count = el("span", "visually-hidden"); ui.title = el("h2", "tr-title"); ui.title.id = "trTitle"; ui.title.tabIndex = -1;
    ui.text = el("p", "tr-text"); ui.login = el("p", "tr-login"); ui.where = el("p", "tr-where"); ui.map = el("nav", "tr-map"); ui.map.setAttribute("aria-label", L("أقسام المنصة", "Everything on the site"));
    places().forEach(function (p) { var a = el("a", "hue" + p[1]); a.href = p[3]; a.appendChild(MS.icon(p[0], 26)); a.appendChild(el("span", "", p[2])); ui.map.appendChild(a); });
    ui.prev = btn("tr-prev", "", function () { go(at - 1); }); ui.prev.setAttribute("aria-label", L("السابق", "Back")); ui.prev.appendChild(MS.icon("arrow", 22));
    ui.next = btn("btn btn-primary tr-next", "", function () { if (at < S.length - 1) go(at + 1); else finish(); });
    ui.copy = box("tr-copy", ui.count, ui.title, ui.text, ui.map, ui.login, ui.where);
    dlg.appendChild(box("tr-top", ui.bar, ui.skip)); dlg.appendChild(ui.stage);
    dlg.appendChild(box("tr-panel", ui.copy, box("tr-nav", ui.prev, ui.next)));
    // الشريط السفلي نفسه في مكانه، والزر الذي تفتح منه الميزة مضاء فيه
    var dock = document.querySelector(".mv-nav");
    if (dock) {
      ui.dock = dock.cloneNode(true); ui.dock.classList.add("tr-dock"); ui.dock.setAttribute("aria-label", L("مكان الميزة في الشريط السفلي", "Where it is in the bottom bar"));
      [].forEach.call(ui.dock.querySelectorAll(".dock-mark, .nav-count"), function (n) { n.remove(); });
      ui.keys = [].slice.call(ui.dock.querySelectorAll("a")); ui.keys.forEach(function (a) { a.removeAttribute("aria-current"); a.removeAttribute("aria-haspopup"); });
      dlg.appendChild(ui.dock);
    }
    dlg.addEventListener("click", function (e) { var a = e.target.closest("a[href]"); if (!a) return; seen(); if (/^platform\.html#/.test(a.getAttribute("href"))) { e.preventDefault(); var h = a.getAttribute("href").slice(13); end(); location.hash = h; } });
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); end(); });
    dlg.addEventListener("keydown", function (e) { var f = MS.lang === "en" ? 1 : -1; if (e.key === "ArrowRight") go(at + f); else if (e.key === "ArrowLeft") go(at - f); });
    var x0 = null, y0 = 0;
    dlg.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    dlg.addEventListener("touchend", function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      go(at + ((dx > 0) === (MS.lang !== "en") ? 1 : -1)); // العربية والفارسية: التالي يأتي من اليسار
    }, { passive: true });
    document.body.appendChild(dlg);
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(ui.stage); } else window.addEventListener("resize", fit);
  }
  function fit() {
    var w = ui.stage.clientWidth, h = ui.stage.clientHeight - parseFloat(getComputedStyle(ui.stage).paddingTop); if (w && h > 0) ui.stage.style.setProperty("--k", Math.min(1.6, (w - 24) / 340, (h - 12) / 344).toFixed(3));
  }
  function stop() { timers.forEach(clearTimeout); timers = []; if (undo) { undo(); undo = null; } }
  /* يؤدي المشهد حركاته مرتين ثم يستقر على آخرها. مع تقليل الحركة يظهر آخر المشهد مباشرة */
  function act(sc, beats, round) {
    if (still()) { sc.classList.add("is-still"); beats.forEach(function (_, i) { sc.classList.add("b" + (i + 1)); }); return; }
    beats.forEach(function (ms, i) { timers.push(setTimeout(function () { sc.classList.add("b" + (i + 1)); }, ms)); });
    if (round || beats.length < 1 || S[at].scene === sceneHello) return;
    timers.push(setTimeout(function () {
      sc.classList.add("is-out");
      timers.push(setTimeout(function () { sc.classList.add("is-still"); beats.forEach(function (_, i) { sc.classList.remove("b" + (i + 1)); }); void sc.offsetWidth; sc.classList.remove("is-still", "is-out"); act(sc, beats, 1); }, 320));
    }, beats[beats.length - 1] + 3200));
  }
  function go(n, first) {
    if (n < 0 || n >= S.length || (n === at && !first)) return;
    var s = S[n], old = ui.stage.lastElementChild, sc = null, last = n === S.length - 1; stop();
    dlg.setAttribute("data-dir", n >= at ? "next" : "prev"); at = n;
    try { sessionStorage.setItem(AT, String(n)); } catch (e) { /* محجوب */ }
    dlg.setAttribute("data-hue", s.hue); dlg.classList.toggle("is-map", !!s.map);
    if (old) { old.className += " is-gone"; setTimeout(function () { old.remove(); }, still() ? 0 : 260); }
    if (s.scene) { sc = box("tr-scene"); undo = s.scene(sc) || null; ui.stage.appendChild(sc); fit(); act(sc, s.beats, 0); }
    [].forEach.call(ui.bar.children, function (i, k) { i.className = k < n ? "on" : k === n ? "on now" : ""; });
    ui.count.textContent = L("الخطوة " + (n + 1) + " من " + S.length, "Step " + (n + 1) + " of " + S.length);
    ui.title.textContent = s.title; ui.text.textContent = s.text;
    var guest = !signed; ui.login.hidden = !(s.login && guest);
    if (s.login && guest) ui.login.textContent = s.login;
    ui.where.hidden = !s.at; ui.where.textContent = "";
    if (s.at) s.at.forEach(function (x, i) { if (i) ui.where.appendChild(MS.icon("chevron", 16)); ui.where.appendChild(el(i === s.at.length - 1 ? "b" : "span", "", x)); });
    if (ui.keys) { ui.dock.classList.toggle("is-lit", s.dock !== undefined); ui.keys.forEach(function (a, i) { a.classList.toggle("is-here", i === s.dock); a.tabIndex = i === s.dock ? 0 : -1; }); }
    ui.map.hidden = !s.map; ui.prev.hidden = n === 0;
    ui.skip.textContent = last ? L("إغلاق", "Close") : L("تخطَّ", "Skip");
    ui.next.textContent = s.next || (last ? L("ابدأ من دفتري", "Go to My notebook") : L("التالي", "Next"));
    ui.copy.classList.remove("in"); void ui.copy.offsetWidth; ui.copy.classList.add("in"); ui.copy.scrollTop = 0;
    if (!first) ui.title.focus({ preventScroll: true });
  }
  function finish() { seen(); location.href = "dafter.html"; }
  function end() {
    if (!dlg) return; stop(); seen(); if (ro) ro.disconnect(); ro = null;
    dlg.close(); dlg.remove(); dlg = null; ui = {}; at = 0; root.classList.remove("tour-open");
    if (location.hash === "#tour") history.replaceState(null, "", location.pathname + location.search);
  }
  /* الأنماط تُحمَّل عند أول فتح فقط؛ إن تعذّر تحميلها لا تُعرض الجولة بلا شكل */
  function style(ok, bad) {
    if (document.querySelector('link[rel="stylesheet"][href="' + CSS + '"]')) return ok();
    var l = el("link"); l.rel = "stylesheet"; l.href = CSS; l.onload = ok; l.onerror = function () { l.remove(); bad(); }; document.head.appendChild(l);
  }
  /* قبل الرسم: هل سجّل الدخول، وهل هو طالب طب مؤكَّد (الخادم يجيب)؛ الفشل = زائر وغير طبي */
  var asking = null;
  function who() {
    if (!asking) asking = Promise.all([
      MS.me ? MS.me().then(function (m) { return !!(m && m.user); }, function () { return false; }) : false,
      MS.med ? MS.med() : false
    ]).then(function (a) { signed = a[0]; med = !!a[1]; });
    return asking;
  }
  function open(resume) {
    if (dlg) return;
    who().then(function () {
      style(function () {
        if (dlg || (resume && document.querySelector("dialog[open], body.mv-sheet-open"))) return; // نافذة أخرى سبقتها: لا نغطيها
        build(); root.classList.add("tour-open"); dlg.showModal();
        var from = 0; if (resume) try { from = Math.min(S.length - 1, Math.max(0, parseInt(sessionStorage.getItem(AT), 10) || 0)); } catch (e) { /* من البداية */ }
        go(from, true); ui.title.focus({ preventScroll: true });
      }, function () {});
    });
  }

  function seenIt() { return MS.load(KEY, 0) === VERSION; }
  function auto() {
    if (location.hash === "#tour") return open(false);
    if (location.hash && location.hash !== "#home") return;
    if (seenIt()) return;
    who().then(function () { if (signed && !seenIt()) setTimeout(function () { open(true); }, still() ? 0 : 350); });
  }
  MS.tour = { open: function () { open(false); } };
  if (document.readyState === "complete") auto(); else window.addEventListener("load", auto);
  window.addEventListener("hashchange", function () { if (location.hash === "#tour") open(false); });
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href$="#tour"]'); if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); open(false); } });
})();
