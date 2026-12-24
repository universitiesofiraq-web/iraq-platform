/* js/upload.js — صفحة المشرفين: الدخول بالرمز، لوحة المادة، رفع عدة ملفات بأسماء مقترحة، الروابط والاختبارات،
   قائمة المرفوعات مع التعديل والحذف والتصفية حسب المساعد. الأسماء المقترحة في js/upload-names.js */
(function () {
  "use strict";
  var $ = MS.$, el = MS.el, N = UploadNames, C = MSConvert, L = C.L;
  var C_ready = "";   // معرّف Google إن كان تحويل Office مفعّلاً
  C.officeReady().then(function (id) { C_ready = id; });

  var KEY = "ms.uploadCode";
  var KEY_COURSE = "ms.uploadCourse";
  var CHUNK = 2 * 1024 * 1024;        // حجم القطعة المرسلة
  var MAX = 20 * 1024 * 1024;         // أكبر ملف
  var code = "";
  var busy = false;
  var items = [];                     // كل المرفوعات كما يعيدها الخادم (مع الرافع ووقت الرفع)
  var queue = [];                     // ملفات مختارة لم تُرفع بعد
  var rowSeq = 0;
  var wantedNumber = null;            // رقم ناقص ضغط عليه المشرف ليُستعمل للملف التالي

  var TYPE_NAME = { lecture: "محاضرة", quiz: "اختبار تفاعلي", exam: "أسئلة سنوات سابقة" };
  var LINK_LABEL = { quiz: "Interactive quiz", exam: "Past questions", lecture: "Online resource" };

  var ERR = {
    bad_code: "الرمز غير صحيح.",
    unauthorized: "سجّل الدخول بحساب مصرّح له بالرفع، أو اكتب رمز الرفع.",
    locked: "محاولات خاطئة كثيرة. انتظر ربع ساعة ثم حاول مرة أخرى.",
    not_configured: "لم تُضبط رموز الرفع بعد في إعدادات Cloudflare.",
    bad_request: "تأكد من تعبئة كل الحقول بشكل صحيح.",
    bad_url: "الرابط غير صالح. اكتب رابطاً كاملاً يبدأ بـ https://",
    not_pdf: "الملف ليس PDF صالحاً.",
    too_big: "الملف أكبر من 20 ميغا.",
    missing_chunk: "انقطع الرفع في المنتصف. حاول مرة أخرى.",
    busy: "الخادم مشغول. حاول بعد قليل.",
    not_found: "العنصر غير موجود.",
    forbidden: "لا تملك صلاحية على هذه المادة.",
    network: "لا يوجد اتصال بالإنترنت. حاول مرة أخرى.",
    server: "حدث خطأ غير متوقع. حاول مرة أخرى."
  };
  function errText(c) { return ERR[c] || ERR.server; }

  document.querySelectorAll("[data-site-title]").forEach(function (n) { n.textContent = SITE.title; });

  function showMsg(node, text, ok) {
    node.textContent = "";
    if (!text) { node.hidden = true; return; }
    node.className = "up-msg" + (ok ? " is-ok" : "");
    if (typeof text === "string") node.textContent = text;
    else node.appendChild(text);
    node.hidden = false;
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = {};
    if (code) headers["x-upload-code"] = code;
    var body = opts.body;
    if (body && !(body instanceof Blob)) { body = JSON.stringify(body); headers["content-type"] = "application/json"; }
    var res;
    try { res = await fetch("api/" + path, { method: opts.method || "POST", headers: headers, body: body }); }
    catch (e) { return { status: 0, data: { error: "network" } }; }
    var data = {};
    try { data = await res.json(); } catch (e) { /* ردّ بلا JSON */ }
    return { status: res.status, data: data };
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function mb(n) { return (n / 1048576).toFixed(1) + " ميغا"; }
  function store(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* التخزين ممنوع */ } }
  function stored(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }

  /* ---------- الدخول ---------- */
  async function login(candidate, silent) {
    code = candidate;
    var r = await api("check");
    if (r.status === 200 && r.data.ok) {
      store(KEY, candidate);
      $("who").textContent = "مرحباً " + r.data.name;
      $("loginCard").hidden = true;
      $("appArea").hidden = false;
      $("lead").textContent = IQ_DEPT ? IQ_DEPT.name : "";
      await Promise.all([refreshList(), loadScope()]);
      return true;
    }
    code = "";
    if (!silent || r.data.error === "locked") showMsg($("loginMsg"), errText(r.data.error));
    if (r.data.error === "bad_code") store(KEY, "");
    return false;
  }

  $("loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var v = $("code").value.trim();
    if (!v) return;
    $("loginBtn").disabled = true;
    showMsg($("loginMsg"), "");
    await login(v, false);
    $("loginBtn").disabled = false;
  });

  $("logout").addEventListener("click", function () {
    code = "";
    store(KEY, "");
    items = [];
    $("code").value = "";
    $("appArea").hidden = true;
    $("loginCard").hidden = false;
  });

  /* ---------- المادة المختارة ولوحتها ---------- */
  function fillCourses() {
    var sel = $("course");
    sel.appendChild(new Option("اختر المادة", ""));
    SEMESTERS.forEach(function (sem) {
      var group = document.createElement("optgroup");
      group.label = sem.name;
      COURSES.filter(function (c) { return c.semester === sem.id; }).forEach(function (c) {
        group.appendChild(new Option(c.nameAr + (c.hidden ? " (مخفية عن الطلاب)" : ""), c.id));
      });
      if (group.children.length) sel.appendChild(group);
    });
    var last = stored(KEY_COURSE);
    if (last && MS.course(last)) sel.value = last;
  }
  fillCourses();

  /* مواد القسم كما يراها فريقه: تضاف المخفية، وتُزال ما لا يرفع إليه هذا الحساب. رمز الرفع بلا حساب: القائمة العامة كما هي */
  var tools = null, original = COURSES.slice();
  async function loadScope() {
    if (!IQ_DEPT) return;
    var r = await api("upload-options?department_id=" + IQ_DEPT.id, { method: "GET" });
    if (r.status === 200 && r.data.ok) {
      var staged = original.length && !r.data.items.some(function (s) { return original.some(function (c) { return c.id === "s" + s.id; }); });
      if (!staged) { // أقسام الكليات المدمجة تجمع أكثر من قسم، فلا تُصفّى قائمتها
        var known = {}; original.forEach(function (c) { known[c.id] = c; });
        COURSES = r.data.items.filter(function (s) { return !IQ_STAGE || s.stage === IQ_STAGE; }).map(function (s) {
          var id = "s" + s.id, c = known[id] || { id: id, category: "general", icon: "book", code: "", professors: [], lectures: [] };
          c.semester = s.stage * 10 + s.term; c.nameAr = s.name_ar; c.name = s.name_en || s.name_ar; c.hidden = s.hidden; c.manage = s.can_publish; return c;
        });
        COURSES.forEach(function (c) {
          if (!SEMESTERS.some(function (x) { return x.id === c.semester; })) SEMESTERS.push({ id: c.semester, name: "المرحلة " + Math.floor(c.semester / 10) + " — الكورس " + (c.semester % 10) });
        });
        SEMESTERS.sort(function (a, b) { return a.id - b.id; });
      }
    }
    var keep = $("course").value; $("course").textContent = ""; fillCourses(); if (keep && MS.course(keep)) $("course").value = keep;
    paintLatest(); renderBoard(); renderList(); updateSendState();
    if (!tools) tools = SubjectTools.mount($("overview"), {
      departmentId: IQ_DEPT.id, stage: IQ_STAGE || 0, note: stateOf, onChange: function () { return Promise.all([loadScope(), refreshList()]); },
      onPick: function (id) { $("course").value = "s" + id; onCourseChange(); showTab("file", true); window.scrollTo({ top: 0 }); }
    });
    else tools.refresh();
  }

  /* التبويبات: الأسهم تتنقل بينها كما في نمط ARIA */
  var TABS = ["file", "link", "list", "subjects"];
  function showTab(name, focus) {
    TABS.forEach(function (t) {
      var on = t === name, b = $("tab-" + t);
      b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; $("pane-" + t).hidden = !on;
      if (on && focus) b.focus({ preventScroll: true });
    });
  }
  TABS.forEach(function (t, i) {
    $("tab-" + t).addEventListener("click", function () { showTab(t); });
    $("tab-" + t).addEventListener("keydown", function (e) {
      var step = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; // الصفحة من اليمين إلى اليسار
      if (step) { e.preventDefault(); showTab(TABS[(i + step + TABS.length) % TABS.length], true); }
    });
  });

  function semesterOf(c) {
    return SEMESTERS.filter(function (s) { return s.id === c.semester; })[0];
  }

  /* المحاضرات الموجودة فعلاً لمادة: ما في courses.js من ملفات ثابتة + كل ما رُفع من الموقع (من القائمة الحية) */
  function liveLectures(courseId) {
    var map = {};
    var extras = { quiz: 0, exam: 0 };
    var c = MS.course(courseId);
    if (c) c.lectures.forEach(function (l) {
      var staticFiles = l.files.filter(function (f) { return !f.uploaded || listError === "review"; }); // الرافع لا يرى قائمة المراجعة، فتُحسب من المنشور
      if (staticFiles.length) map[l.number] = { title: l.title, labels: staticFiles.map(function (f) { return f.label; }) };
    });
    items.forEach(function (it) {
      if (it.courseId !== courseId) return;
      if (!it.number) { extras[it.type] = (extras[it.type] || 0) + 1; return; }
      var e = map[it.number] || (map[it.number] = { title: it.title, labels: [] });
      e.labels.push(it.label);
    });
    return { map: map, extras: extras };
  }
  function numbersOf(map) {
    return Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
  }

  function extrasText(x) {
    var parts = [];
    if (x.quiz) parts.push("اختبارات تفاعلية: " + x.quiz);
    if (x.exam) parts.push("أسئلة سنوات سابقة: " + x.exam);
    return parts.join(" · ");
  }

  function renderBoard() {
    var box = $("board");
    box.textContent = "";
    var c = MS.course($("course").value);
    $("courseEn").textContent = c ? c.name : "";
    if (!c) return;

    var lv = liveLectures(c.id);
    var nums = numbersOf(lv.map);
    var gaps = N.gaps(nums);
    var max = nums.length ? nums[nums.length - 1] : 0;

    box.appendChild(el("h3", "up-board-title", "حالة المادة"));
    if (!nums.length) {
      box.appendChild(el("p", "up-hint", "لم تُرفع محاضرات لهذه المادة بعد."));
    } else {
      var chips = el("div", "up-chips");
      for (var n = 1; n <= max; n++) {
        if (lv.map[n]) {
          var have = el("span", "up-chip is-have", n + " · " + MS.filesLabel(lv.map[n].labels.length));
          have.title = lv.map[n].title;
          chips.appendChild(have);
        } else {
          chips.appendChild(gapChip(n, "ناقصة"));
        }
      }
      chips.appendChild(gapChip(max + 1, "التالية"));
      box.appendChild(chips);
      box.appendChild(el("p", "up-hint", gaps.length
        ? "المحاضرات المنقطة لم يُرفع لها شيء بين المحاضرات الموجودة. اضغط على رقم لتستعمله للملف التالي."
        : "لا توجد أرقام ناقصة بين المحاضرات الموجودة. اضغط على «التالية» لرفع المحاضرة الجديدة."));
    }
    var extra = extrasText(lv.extras);
    if (extra) box.appendChild(el("p", "up-hint", extra));
    if (wantedNumber) box.appendChild(el("p", "up-wanted", "الرقم المختار للملف التالي: " + wantedNumber));
  }

  function gapChip(n, word) {
    var b = el("button", "up-chip is-gap", n + " " + word);
    b.type = "button";
    b.addEventListener("click", function () { chooseNumber(n); });
    return b;
  }
  function chooseNumber(n) {
    var blank = queue.filter(function (r) { return r.type === "lecture" && !r.number && r.state !== "done"; })[0];
    if (blank) {
      blank.number = n;
      refreshRows(true);
      MS.toast("وُضع الرقم " + n + " في الملف الأول بلا رقم");
    } else {
      wantedNumber = n;
      MS.toast("سيُستعمل الرقم " + n + " للملف التالي");
    }
    renderBoard();
  }

  /* سطر حالة المادة في تبويب المواد */
  function stateOf(id) {
    var lv = liveLectures("s" + id), nums = numbersOf(lv.map), gaps = N.gaps(nums), ex = extrasText(lv.extras);
    return (nums.length ? MS.lecturesLabel(nums.length) : "بلا محاضرات") + (gaps.length ? " · ناقص: " + gaps.join("، ") : "") + (ex ? " · " + ex : "");
  }

  /* «أحدث المحاضرات»: الافتراضي مفعّل لمواد كورس الطالب الحالي فقط، ويستطيع المشرف تغييره لكل دفعة */
  function paintLatest() {
    var c = MS.course($("course").value);
    var on = !!c && c.semester === MS.currentSemester();
    $("latest").checked = on;
    $("linkLatest").checked = on;
    var hint = "";
    if (c) {
      var sem = semesterOf(c);
      hint = on
        ? "هذه مادة من كورس الطلاب الحالي، فالخيار مفعّل."
        : "هذه مادة من " + (sem ? sem.name : "كورس قديم") + "، فالخيار مطفأ حتى لا تظهر في أحدث المحاضرات.";
    }
    $("latestHint").textContent = hint;
  }

  function onCourseChange() {
    store(KEY_COURSE, $("course").value);
    wantedNumber = null;
    paintLatest();
    refreshRows(true);
    syncLinkLecture();
    renderBoard();
    renderList();
    updateSendState();
  }
  $("course").addEventListener("change", onCourseChange);

  /* ---------- رفع ملفات: قائمة الانتظار ---------- */
  function updateSendState() {
    var pending = queue.filter(function (r) { return r.ready && r.state !== "done"; }).length;   // ما لم يُفحص لا يُرفع ولا يمنع غيره
    $("send").disabled = busy || !pending || !$("course").value;
    $("clearQueue").hidden = !queue.length || busy;
    $("queueOptions").hidden = !queue.length;
  }

  function addFiles(fileList) {
    var msg = $("formMsg");
    showMsg(msg, "");
    if (!$("course").value) { showMsg(msg, "اختر المادة أولاً، ثم اختر الملفات."); return; }
    var skipped = [];
    var added = 0;
    var files = Array.prototype.slice.call(fileList);
    var images = files.filter(function (f) { return C.kind(f) === "image"; });
    var group = $("merge").checked && images.length > 1 ? images : null;
    if (group) files = files.filter(function (f) { return images.indexOf(f) < 0 || f === images[0]; });
    files.forEach(function (f) {
      if (C.kind(f) === "other") { skipped.push(f.name + L(": هذا النوع لا يمكن تحويله إلى PDF", ": this type cannot be converted to PDF")); return; }
      var s = N.suggest(f.name);
      var row = { id: ++rowSeq, file: f, source: f, images: group && f === group[0] ? group : null, ready: false, note: L("بانتظار الفحص", "Waiting to be checked"), type: s.type, number: s.number, title: s.title, label: s.label, titleAuto: true, labelAuto: true, state: "wait", error: "", hint: "", ui: null };
      if (!row.number && row.type === "lecture" && wantedNumber) { row.number = wantedNumber; wantedNumber = null; }
      queue.push(row);
      added++;
      prepareSoon(row);
    });
    if (skipped.length) showMsg(msg, "لم تُضف هذه الملفات: " + skipped.join("، "));
    if (added) { renderQueue(); renderBoard(); }
    updateSendState();
  }

  /* كل ملف يُجهَّز ويُفحص قبل الرفع، واحداً بعد الآخر حتى لا تمتلئ ذاكرة iPad */
  var chain = Promise.resolve();
  function prepareSoon(row) { chain = chain.then(function () { return prepareRow(row); }); }
  function note(row, text) { row.note = text; paintRowState(row); updateSendState(); }
  function step(row) { return function (i, n) { note(row, L("فحص الصفحة " + i + " من " + n, "Checking page " + i + " of " + n)); }; }
  function accept(row, r) {
    row.file = r.file; row.result = r; row.ready = !r.review;
    row.note = L("سليم: " + r.pages + " صفحة", "OK: " + r.pages + " pages") + (row.source !== r.file ? L(" · حُوّل إلى PDF", " · converted to PDF") : "") + (r.warnings.length ? " · " + r.warnings.join(" · ") : "") + (r.review ? L(" · راجع الصفحات قبل الرفع", " · review the pages before uploading") : "");
  }
  async function prepareRow(row) {
    if (queue.indexOf(row) < 0) return;
    row.error = ""; row.bad = false; note(row, L("جارٍ التجهيز والفحص...", "Preparing and checking..."));
    try {
      if (C.kind(row.source) === "office") {
        row.office = true;
        var ready = await C.officeReady();
        if (ready && C.hasToken()) return convertOffice(row);
        note(row, ready ? L("اضغط «حوّل إلى PDF» ووافق على Google (مرة واحدة). يُرفع الملف مؤقتاً إلى Google Drive الخاص بك ثم يُحذف.", "Press “Convert to PDF” and allow Google (once). The file goes to your own Google Drive for the conversion and is then deleted.") : C.officeHelp());
        return;
      }
      accept(row, row.images ? await C.fromImages(row.images, step(row)) : await C.prepare(row.source, step(row)));
    } catch (e) { row.bad = true; row.note = e.text || L("تعذّر تجهيز الملف.", "Could not prepare the file."); }
    paintRowState(row); updateSendState();
  }
  async function convertOffice(row) {
    if (row.busy || queue.indexOf(row) < 0) return;
    row.busy = true; row.error = ""; row.bad = false; note(row, L("جارٍ التحويل عبر Google...", "Converting through Google..."));
    try { accept(row, await C.viaDrive(row.source, step(row))); }
    catch (e) { row.bad = true; row.note = e.text || L("تعذّر التحويل.", "Conversion failed."); }
    row.busy = false;
    paintRowState(row); updateSendState();
    // الإذن صار موجوداً: باقي ملفات Office المنتظرة تتحول وحدها
    var next = queue.filter(function (r) { return r.office && !r.result && !r.bad && r !== row; })[0];
    if (next && C.hasToken()) await convertOffice(next);
  }
  async function reviewRow(row) {
    var ok = await C.preview(row.result, !row.ready);
    if (ok) { row.ready = true; row.note = L("روجعت: " + row.result.pages + " صفحة", "Reviewed: " + row.result.pages + " pages"); paintRowState(row); updateSendState(); }
  }

  /* يملأ الحقول المقترحة (لا يلمس ما كتبه المشرف بيده): عنوان المحاضرة الموجودة، واسم ظاهر غير مكرر */
  function autofillAll() {
    var lv = liveLectures($("course").value).map;
    queue.forEach(function (row, i) {
      if (row.state === "done") return;
      var earlier = queue.slice(0, i);
      if (row.number) {
        var existing = lv[row.number];
        var sibling = earlier.filter(function (r) { return r.number === row.number && r.title; })[0];
        if (existing) {
          if (row.titleAuto) row.title = existing.title;
          row.hint = "محاضرة موجودة، وسيُضاف الملف إليها.";
        } else {
          if (row.titleAuto && sibling) row.title = sibling.title;
          row.hint = "محاضرة جديدة: اكتب عنوانها كما هو في الملف.";
        }
        if (row.labelAuto) {
          var taken = (existing ? existing.labels : []).concat(earlier.filter(function (r) { return r.number === row.number; }).map(function (r) { return r.label; }));
          row.label = N.uniqueLabel(N.suggestLabel(row.file.name, row.type), taken);
        }
      } else {
        if (row.labelAuto) row.label = N.uniqueLabel(N.suggestLabel(row.file.name, row.type), earlier.filter(function (r) { return !r.number && r.type === row.type; }).map(function (r) { return r.label; }));
        row.hint = row.type === "lecture"
          ? "اكتب رقم المحاضرة."
          : "بلا رقم: يظهر في قسم الاختبارات وأسئلة السنوات للمادة كلها.";
      }
    });
  }

  /* يحدّث قيم الحقول في الصفحة من بيانات الصفوف (بلا إعادة بناء حتى لا يضيع المؤشر) */
  function refreshRows(force) {
    autofillAll();
    queue.forEach(function (row) {
      if (!row.ui) return;
      var u = row.ui;
      if (document.activeElement !== u.number || force) u.number.value = row.number || "";
      if (document.activeElement !== u.title || force) u.title.value = row.title || "";
      if (document.activeElement !== u.label || force) u.label.value = row.label || "";
      u.type.value = row.type;
      u.hint.textContent = row.hint;
      paintRowState(row);
    });
  }

  function paintRowState(row) {
    var u = row.ui;
    if (!u) return;
    u.root.classList.toggle("is-done", row.state === "done");
    u.root.classList.toggle("is-error", !!(row.error || row.bad));
    u.status.classList.toggle("is-ok", !row.error && !!row.ready);
    u.status.classList.toggle("is-wait", !row.error && !row.bad && !row.ready);
    var text = "";
    if (row.state === "done") text = "تم الرفع";
    else if (row.state === "up") text = "جارٍ الرفع...";
    else if (row.error) text = row.error;
    else text = row.note || "";
    if (u.convert) u.convert.hidden = !(row.office && !row.result && C_ready);
    if (u.view) { u.view.hidden = !row.result; u.view.textContent = row.ready ? L("معاينة الصفحات", "Preview pages") : L("راجع الصفحات", "Review pages"); }
    u.status.textContent = text;
    u.status.hidden = !text;
    var locked = row.state === "up" || row.state === "done" || busy;
    [u.type, u.number, u.title, u.label, u.remove].forEach(function (n) { n.disabled = locked; });
  }

  function field(labelText, node) {
    var wrap = el("div");
    wrap.appendChild(el("label", "up-label", labelText));
    wrap.appendChild(node);
    return wrap;
  }

  function renderQueue() {
    var box = $("queue");
    box.textContent = "";
    queue.forEach(function (row) {
      var root = el("div", "up-row");
      var head = el("div", "up-row-head");
      head.appendChild(el("span", "up-row-file up-ltr", (row.images ? row.images.length + L(" صور · ", " images · ") : "") + row.source.name + " (" + mb(row.source.size) + ")"));
      var remove = el("button", "btn btn-secondary btn-sm", "إزالة");
      remove.type = "button";
      remove.addEventListener("click", function () {
        queue = queue.filter(function (r) { return r !== row; });
        renderQueue();
        renderBoard();
        updateSendState();
      });
      head.appendChild(remove);
      root.appendChild(head);

      var grid = el("div", "up-grid up-grid-4");
      var type = el("select", "field");
      Object.keys(TYPE_NAME).forEach(function (k) { type.appendChild(new Option(TYPE_NAME[k], k)); });
      var number = el("input", "field up-ltr");
      number.type = "number"; number.inputMode = "numeric"; number.min = "1"; number.max = "999"; number.step = "1";
      var title = el("input", "field up-ltr");
      title.type = "text"; title.maxLength = 200;
      var label = el("input", "field up-ltr");
      label.type = "text"; label.maxLength = 120; label.setAttribute("list", "labelSuggest");
      grid.appendChild(field("النوع", type));
      grid.appendChild(field("رقم المحاضرة", number));
      grid.appendChild(field("عنوان المحاضرة (بالإنجليزية)", title));
      grid.appendChild(field("الاسم الذي يظهر للطلاب", label));
      root.appendChild(grid);

      var hint = el("p", "up-hint");
      var status = el("p", "up-row-status");
      status.hidden = true;
      root.appendChild(hint);
      root.appendChild(status);

      type.classList.add("r-type"); number.classList.add("r-number"); title.classList.add("r-title"); label.classList.add("r-label");
      var tools = el("div", "up-actions"), convert = el("button", "btn btn-primary btn-sm", L("حوّل إلى PDF", "Convert to PDF")), view = el("button", "btn btn-secondary btn-sm", "معاينة الصفحات");
      convert.type = view.type = "button";
      convert.addEventListener("click", function () { convertOffice(row); });
      view.addEventListener("click", function () { reviewRow(row); });
      tools.appendChild(convert); tools.appendChild(view); root.appendChild(tools);
      row.ui = { root: root, type: type, number: number, title: title, label: label, hint: hint, status: status, remove: remove, convert: convert, view: view };

      type.addEventListener("change", function () { row.type = type.value; row.error = ""; refreshRows(false); });
      number.addEventListener("input", function () {
        var n = parseInt(number.value, 10);
        row.number = n >= 1 ? n : null;
        row.error = "";
        refreshRows(false);
      });
      title.addEventListener("input", function () { row.title = title.value; row.titleAuto = false; row.error = ""; refreshRows(false); });
      label.addEventListener("input", function () { row.label = label.value; row.labelAuto = false; row.error = ""; refreshRows(false); });
      box.appendChild(root);
    });
    refreshRows(true);
    updateSendState();
  }

  $("file").addEventListener("change", function () {
    addFiles($("file").files);
    $("file").value = "";
  });
  var drop = $("drop");
  ["dragenter", "dragover"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("is-over"); });
  });
  drop.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });

  $("clearQueue").addEventListener("click", function () {
    queue = [];
    showMsg($("formMsg"), "");
    $("progress").hidden = true;
    renderQueue();
    renderBoard();
  });

  function progress(pct, text) {
    $("progress").hidden = false;
    $("progressFill").style.setProperty("--p", pct + "%");
    $("progressLabel").textContent = text || "";
  }

  function setBusy(on) {
    busy = on;
    $("send").textContent = on ? "جارٍ الرفع..." : "رفع الملفات";
    queue.forEach(paintRowState);
    updateSendState();
  }

  async function sendChunk(id, i, blob, courseId) {
    var last = "server";
    for (var t = 0; t < 3; t++) {
      var r = await api("chunk?id=" + id + "&index=" + i + "&courseId=" + encodeURIComponent(courseId), { body: blob });
      if (r.status === 200) return;
      last = r.data.error || "server";
      if (r.status !== 0 && r.status < 500) break; // الخطأ ليس مؤقتاً
      await new Promise(function (res) { setTimeout(res, 800 * (t + 1)); });
    }
    var err = new Error(last);
    err.code = last;
    throw err;
  }

  /* يرفع ملفاً واحداً على قطع ثم يسجّله. onBytes تُستدعى بعد كل قطعة بعدد البايتات المرسلة من هذا الملف */
  async function uploadOne(row, courseId, onBytes) {
    var id = uuid();
    var file = row.file;
    var total = Math.max(1, Math.ceil(file.size / CHUNK));
    try {
      for (var i = 0; i < total; i++) {
        await sendChunk(id, i, file.slice(i * CHUNK, (i + 1) * CHUNK), courseId);
        onBytes(Math.min(file.size, (i + 1) * CHUNK), courseId);
      }
      var lecture = !!row.number;
      var body = {
        id: id, chunks: total, courseId: courseId, number: row.number || 0, type: row.type,
        title: lecture ? row.title.trim() : "", label: row.label.trim(), filename: file.name
      };
      if (lecture) body.showInLatest = $("latest").checked;
      var fin = await api("finish", { body: body });
      if (fin.status !== 200) { var fe = new Error(fin.data.error); fe.code = fin.data.error || "server"; throw fe; }
      return fin.data.status;
    } catch (err) {
      await api("abort", { body: { id: id, courseId: courseId } });
      throw err;
    }
  }

  function validateRows() {
    var bad = false;
    queue.forEach(function (r) {
      if (r.state === "done" || !r.ready) return;
      r.error = "";
      if (r.type === "lecture" && !r.number) r.error = "اكتب رقم المحاضرة.";
      else if (r.number && !(r.number >= 1 && r.number <= 999)) r.error = "رقم المحاضرة بين 1 و999.";
      else if (r.number && !String(r.title || "").trim()) r.error = "اكتب عنوان المحاضرة.";
      else if (!String(r.label || "").trim()) r.error = "اكتب الاسم الذي يظهر للطلاب.";
      if (r.error) bad = true;
    });
    queue.forEach(paintRowState);
    return !bad;
  }

  $("send").addEventListener("click", async function () {
    if (busy) return;
    var msgBox = $("formMsg");
    showMsg(msgBox, "");
    var courseId = $("course").value;
    if (!courseId) { showMsg(msgBox, "اختر المادة أولاً."); return; }
    if (!validateRows()) { showMsg(msgBox, "أكمل الحقول الناقصة في الملفات المظللة ثم أعد المحاولة."); return; }

    var pending = queue.filter(function (r) { return r.ready && r.state !== "done"; });
    if (!pending.length) return;
    var totalBytes = pending.reduce(function (n, r) { return n + r.file.size; }, 0) || 1;
    var sentBefore = 0, ok = 0, failed = 0, stopped = false, waiting = 0;
    setBusy(true);
    progress(0, "بدأ الرفع");

    for (var k = 0; k < pending.length && !stopped; k++) {
      var row = pending[k];
      row.state = "up";
      paintRowState(row);
      try {
        var state = await uploadOne(row, courseId, function (sent) {
          progress(Math.round(((sentBefore + sent) / totalBytes) * 100), "الملف " + (k + 1) + " من " + pending.length + ": تم رفع " + mb(sent) + " من " + mb(row.file.size));
        });
        row.state = "done";
        ok++;
        if (state === "pending") waiting++;
      } catch (err) {
        row.state = "error";
        row.error = errText(err.code);
        failed++;
        if (err.code === "bad_code" || err.code === "locked") stopped = true;
      }
      sentBefore += row.file.size;
      paintRowState(row);
    }

    progress(100, failed ? "انتهى الرفع مع أخطاء" : "اكتمل الرفع");
    if (ok) {
      queue = queue.filter(function (r) { return r.state !== "done"; });
      renderQueue();
      MS.toast(ok === 1 ? "تم رفع الملف" : "تم رفع " + ok + " ملفات");
    }
    queue.forEach(function (r) { if (r.state === "error") r.state = "wait"; });
    setBusy(false);
    if (!failed) {
      var wrap = document.createElement("span");
      wrap.appendChild(document.createTextNode((ok === 1 ? "تم رفع الملف. " : "تم رفع " + ok + " ملفات. ")));
      var a = el("a", "", "افتح المادة");
      a.href = "course.html?id=" + encodeURIComponent(courseId);
      wrap.appendChild(a);
      wrap.appendChild(document.createTextNode(waiting ? " تظهر للطلاب بعد موافقة ممثل المادة." : " (قد يتأخر ظهورها للطلاب نصف دقيقة)."));
      showMsg(msgBox, wrap, true);
    } else {
      showMsg(msgBox, "رُفع " + ok + " من " + (ok + failed) + ". الملفات التي فشلت بقيت في القائمة مع سبب الخطأ، وتستطيع إعادة المحاولة.");
    }
    await refreshList();
  });

  /* ---------- إضافة رابط أو اختبار تفاعلي ---------- */
  var linkLabelAuto = true;

  function syncLinkLecture() {
    var type = $("linkType").value;
    var n = parseInt($("linkNumber").value, 10);
    var has = n >= 1;
    $("linkTitleBox").hidden = !has;
    $("linkLatestBox").hidden = !has;
    if (!has) {
      $("linkLecHint").textContent = "";
      return;
    }
    var existing = liveLectures($("course").value).map[n];
    if (existing) {
      $("linkTitle").value = existing.title;
      $("linkLecHint").textContent = "هذه المحاضرة موجودة، وسيُضاف الرابط إليها.";
    } else {
      $("linkLecHint").textContent = "محاضرة جديدة: اكتب عنوانها كما هو في الملف.";
    }
    void type;
  }
  function syncLinkLabel() {
    var type = $("linkType").value;
    $("linkLabelHint").textContent = type === "quiz"
      ? "مثال: Interactive quiz أو Quiz 1. هذا ما يراه الطالب على زر الاختبار."
      : type === "exam" ? "مثال: Past questions 2025." : "مثال: Video أو Online resource.";
    if (linkLabelAuto) $("linkLabel").value = LINK_LABEL[type];
  }
  $("linkType").addEventListener("change", function () {
    syncLinkLabel();
    if ($("linkType").value === "lecture" && !$("linkNumber").value) showMsg($("linkMsg"), "رابط المحاضرة يحتاج رقم المحاضرة.");
    else showMsg($("linkMsg"), "");
  });
  $("linkNumber").addEventListener("input", syncLinkLecture);
  $("linkLabel").addEventListener("input", function () { linkLabelAuto = false; });
  syncLinkLabel();

  function normalizeUrl(v) {
    v = String(v || "").trim();
    if (!v) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
    return v;
  }

  $("linkForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var box = $("linkMsg");
    showMsg(box, "");
    var courseId = $("course").value;
    var type = $("linkType").value;
    var n = parseInt($("linkNumber").value, 10);
    var number = n >= 1 ? n : 0;
    var url = normalizeUrl($("linkUrl").value);
    var label = $("linkLabel").value.trim();
    var title = $("linkTitle").value.trim();
    if (!courseId) { showMsg(box, "اختر المادة أولاً من أعلى الصفحة."); return; }
    if (!url) { showMsg(box, "اكتب الرابط."); return; }
    if (!label) { showMsg(box, "اكتب الاسم الذي يظهر للطلاب."); return; }
    if (type === "lecture" && !number) { showMsg(box, "رابط المحاضرة يحتاج رقم المحاضرة."); return; }
    if (number && !title) { showMsg(box, "اكتب عنوان المحاضرة."); return; }
    $("linkSend").disabled = true;
    var body = { courseId: courseId, type: type, number: number, title: number ? title : "", label: label, url: url };
    if (number) body.showInLatest = $("linkLatest").checked;
    var r = await api("link", { body: body });
    $("linkSend").disabled = false;
    if (r.status !== 200) { showMsg(box, errText(r.data.error)); return; }
    showMsg(box, r.data.status === "pending" ? "أُضيف الرابط، ويظهر للطلاب بعد موافقة ممثل المادة." : "تمت إضافة الرابط.", true);
    MS.toast("تمت إضافة الرابط");
    $("linkUrl").value = "";
    await refreshList();
  });

  /* ---------- قائمة المرفوعات: التصفية والتعديل والحذف ---------- */
  function whenText(it) {
    if (!it.at) return it.added || "";
    try {
      return new Date(it.at).toLocaleString("ar-u-nu-latn", { timeZone: "Asia/Baghdad", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
    } catch (e) { return it.added || ""; }
  }

  function latestText(it) {
    if (!it.number) return "";
    if (it.showInLatest === true) return "يظهر في أحدث المحاضرات";
    if (it.showInLatest === false) return "مخفي من أحدث المحاضرات";
    var c = MS.course(it.courseId);
    return c && c.semester === MS.currentSemester() ? "يظهر في أحدث المحاضرات (الافتراضي)" : "مخفي من أحدث المحاضرات (الافتراضي)";
  }

  function paintFilterBy() {
    var sel = $("filterBy");
    var keep = sel.value;
    sel.textContent = "";
    sel.appendChild(new Option("كل المساعدين", ""));
    var names = [];
    items.forEach(function (it) { if (it.by && names.indexOf(it.by) === -1) names.push(it.by); });
    names.forEach(function (n) { sel.appendChild(new Option(n, n)); });
    if (names.indexOf(keep) !== -1) sel.value = keep;
  }

  function visibleItems() {
    var by = $("filterBy").value, type = $("filterType").value, onlyCourse = $("filterCourse").checked ? $("course").value : "";
    return items.filter(function (it) {
      return (!by || it.by === by) && (!type || it.type === type) && (!onlyCourse || it.courseId === onlyCourse) && (!$("filterPending").checked || it.status === "pending");
    }).reverse();
  }
  ["filterBy", "filterType", "filterCourse", "filterPending"].forEach(function (id) { $(id).addEventListener("change", renderList); });

  async function refreshList() {
    var r = await api("admin");
    if (r.status === 200 && r.data.ok) items = r.data.items || [];
    listError = r.status === 200 ? "" : r.status === 403 ? "review" : (r.data.error || "server");
    paintFilterBy();
    renderList();
    renderBoard();
    var waiting = items.filter(function (it) { return it.status === "pending"; }).length;
    $("pendingCount").hidden = !waiting; $("pendingCount").textContent = waiting; $("pendingCount").title = "بانتظار المراجعة: " + waiting;
    if (tools) tools.refresh();
  }

  var listError = "";
  function renderList() {
    var box = $("list");
    box.textContent = "";
    if (listError) {
      var note = el("div", "empty");
      note.appendChild(el("strong", "", listError === "review" ? "المراجعة والتعديل لممثل المادة. ما ترفعه يظهر للطلاب بعد موافقته." : errText(listError)));
      if (listError !== "review") { var again = el("button", "btn btn-secondary btn-sm", "إعادة المحاولة"); again.type = "button"; again.addEventListener("click", refreshList); note.appendChild(again); }
      box.appendChild(note);
      return;
    }
    var list = visibleItems();
    if (!list.length) {
      var empty = el("div", "empty");
      empty.appendChild(el("strong", "", items.length ? "لا توجد نتائج بهذه التصفية" : "لم تُرفع ملفات من هنا بعد"));
      box.appendChild(empty);
      return;
    }
    list.forEach(function (it) { box.appendChild(itemRow(it)); });
  }

  async function review(it, action, done) {
    var r = await api("review", { body: { id: it.id, action: action } });
    MS.toast(r.status === 200 ? done : errText(r.data.error));
    refreshList();
  }

  function itemRow(it) {
    var c = MS.course(it.courseId);
    var row = el("div", "up-item");
    var main = el("div", "up-item-main");
    main.appendChild(el("div", "up-item-name", (c ? c.nameAr : it.courseId) + " — " + (it.number ? "محاضرة " + it.number : "للمادة كلها")));
    var sub = el("div", "up-item-sub");
    sub.appendChild(el("span", "up-type is-" + it.type, TYPE_NAME[it.type] || it.type));
    if (it.status === "pending") sub.appendChild(el("span", "up-type is-pending", "بانتظار المراجعة"));
    if (it.status === "rejected") sub.appendChild(el("span", "up-type is-rejected", "مرفوض"));
    sub.appendChild(el("span", "up-ltr", " " + (it.title ? it.title + " / " : "") + it.label));
    main.appendChild(sub);
    if (it.kind === "link") main.appendChild(el("div", "up-item-sub up-ltr up-url", it.url));
    main.appendChild(el("div", "up-item-sub", (it.kind === "link" ? "رابط" : mb(it.size)) + " · رفعه " + (it.by || "غير معروف") + " · " + whenText(it)));
    var lt = latestText(it);
    if (lt) main.appendChild(el("div", "up-item-sub", lt));
    row.appendChild(main);

    var actions = el("div", "up-item-actions");
    if (it.kind !== "link") {
      var open = el("a", "btn btn-secondary btn-sm", "فتح"); open.href = "/api/file/" + encodeURIComponent(it.id); open.target = "_blank"; open.rel = "noopener"; actions.appendChild(open);
    }
    if (it.status === "pending" || it.status === "rejected") {
      var pub = el("button", "btn btn-primary btn-sm up-approve", "نشر"); pub.type = "button";
      pub.addEventListener("click", function () { review(it, "approve", "نُشر الملف"); }); actions.appendChild(pub);
    }
    if (it.status === "pending") {
      var rej = el("button", "btn btn-secondary btn-sm", "رفض"); rej.type = "button";
      rej.addEventListener("click", function () { review(it, "reject", "رُفض الملف"); }); actions.appendChild(rej);
    }
    var editBtn = el("button", "btn btn-secondary btn-sm up-edit", "تعديل");
    editBtn.type = "button";
    editBtn.addEventListener("click", function () { row.replaceWith(editRow(it)); });
    actions.appendChild(editBtn);
    var del = el("button", "btn btn-secondary btn-sm up-del", "حذف");
    del.type = "button";
    del.addEventListener("click", async function () {
      if (!window.confirm(it.kind === "link" ? "حذف هذا الرابط نهائياً من الموقع؟" : "حذف هذا الملف نهائياً من الموقع؟")) return;
      del.disabled = true;
      var d = await api("delete", { body: { id: it.id } });
      if (d.status === 200) MS.toast("تم الحذف");
      else MS.toast(errText(d.data.error));
      refreshList();
    });
    actions.appendChild(del);
    row.appendChild(actions);
    return row;
  }

  /* نموذج تعديل داخل الصف نفسه. عنوان المحاضرة يُطبَّق على كل ملفات المحاضرة المرفوعة من الموقع */
  function editRow(it) {
    var row = el("form", "up-item up-edit-form");
    row.noValidate = true;
    var body = el("div", "up-edit-body");

    var grid = el("div", "up-grid up-grid-4");
    var type = el("select", "field e-type");
    Object.keys(TYPE_NAME).forEach(function (k) { type.appendChild(new Option(TYPE_NAME[k], k)); });
    type.value = it.type;
    var number = el("input", "field up-ltr e-number");
    number.type = "number"; number.inputMode = "numeric"; number.min = "1"; number.max = "999"; number.step = "1";
    number.value = it.number || "";
    var title = el("input", "field up-ltr e-title");
    title.type = "text"; title.maxLength = 200; title.value = it.title || "";
    var label = el("input", "field up-ltr e-label");
    label.type = "text"; label.maxLength = 120; label.value = it.label || ""; label.setAttribute("list", "labelSuggest");
    grid.appendChild(field("النوع", type));
    grid.appendChild(field("رقم المحاضرة (فارغ = للمادة كلها)", number));
    grid.appendChild(field("عنوان المحاضرة", title));
    grid.appendChild(field("الاسم الذي يظهر للطلاب", label));
    body.appendChild(grid);

    var url = null;
    if (it.kind === "link") {
      url = el("input", "field up-ltr e-url");
      url.type = "url"; url.inputMode = "url"; url.value = it.url || "";
      body.appendChild(field("الرابط", url));
    }

    var latest = el("select", "field e-latest");
    latest.appendChild(new Option("حسب الكورس (الافتراضي)", ""));
    latest.appendChild(new Option("اعرضها في أحدث المحاضرات", "1"));
    latest.appendChild(new Option("لا تعرضها في أحدث المحاضرات", "0"));
    latest.value = it.showInLatest === true ? "1" : it.showInLatest === false ? "0" : "";
    var latestWrap = field("أحدث المحاضرات", latest);
    body.appendChild(latestWrap);

    function paintLatestBox() { latestWrap.hidden = !(parseInt(number.value, 10) >= 1); }
    number.addEventListener("input", paintLatestBox);
    paintLatestBox();

    var msg = el("p", "up-msg");
    msg.hidden = true;
    body.appendChild(msg);
    var actions = el("div", "up-actions");
    var save = el("button", "btn btn-primary btn-sm", "حفظ");
    save.type = "submit";
    var cancel = el("button", "btn btn-secondary btn-sm", "إلغاء");
    cancel.type = "button";
    cancel.addEventListener("click", function () { row.replaceWith(itemRow(it)); });
    actions.appendChild(save);
    actions.appendChild(cancel);
    body.appendChild(actions);
    row.appendChild(body);

    row.addEventListener("submit", async function (e) {
      e.preventDefault();
      showMsg(msg, "");
      var n = parseInt(number.value, 10);
      var payload = { id: it.id, type: type.value, number: n >= 1 ? n : 0, label: label.value.trim(), title: title.value.trim() };
      if (url) payload.url = normalizeUrl(url.value);
      payload.showInLatest = payload.number ? (latest.value === "" ? null : latest.value === "1") : null;
      if (payload.type === "lecture" && !payload.number) { showMsg(msg, "المحاضرة تحتاج رقماً."); return; }
      if (payload.number && !payload.title) { showMsg(msg, "اكتب عنوان المحاضرة."); return; }
      if (!payload.label) { showMsg(msg, "اكتب الاسم الذي يظهر للطلاب."); return; }
      save.disabled = true;
      var r = await api("edit", { body: payload });
      save.disabled = false;
      if (r.status !== 200) { showMsg(msg, errText(r.data.error)); return; }
      MS.toast("تم حفظ التعديل");
      refreshList();
    });
    return row;
  }

  /* دخول تلقائي بالرمز المحفوظ على هذا الجهاز */
  paintLatest();
  renderBoard();
  var saved = stored(KEY);
  if (saved) login(saved, true);
  else login("", true); // حساب مسجَّل بدور رافع أو ممثل أو مشرف يدخل بلا رمز
})();
