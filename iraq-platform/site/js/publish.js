/* js/publish.js — «نشر محاضرة للطلاب» من داخل دفتري لمن له صلاحية الرفع على مواد قسمه (ممثل أو رافع أو مشرف).
   غير «ملفاتي الخاصة»: هذا يظهر لكل طلاب المادة. التجهيز والفحص في js/convert.js، والخادم هو من يتحقق من الصلاحية والمراجعة:
   الرافع بلا صلاحية نشر تبقى محاضرته «بانتظار موافقة الممثل». */
(function () {
  "use strict";
  var C = window.MSConvert, N = window.UploadNames, el = MS.el, L = C.L, CHUNK = 2 * 1024 * 1024;
  var scope = null;   // null = لا صلاحية، وإلا { "s<رقم المادة>": هل يُنشر مباشرة }

  /* نسأل مرة عند فتح الصفحة، ولمن له نطاق رفع فقط (لا طلب لبقية الطلاب) */
  async function refresh() {
    scope = null;
    var dept = typeof IQ_DEPT !== "undefined" && IQ_DEPT;
    if (!dept || (window.ReaderStorage && ReaderStorage.owner === "guest")) return;
    try {
      var me = await (await fetch("api/auth/me", { credentials: "same-origin", cache: "no-store" })).json(), u = me && me.user;
      if (!u || !(u.admin || (u.scopes || []).some(function (x) { return x.level === "rep" || x.level === "uploader"; }))) return;
      var res = await fetch("api/upload-options?department_id=" + encodeURIComponent(dept.id || dept), { credentials: "same-origin", cache: "no-store" }), d = await res.json();
      if (!res.ok || !d.ok) return;
      var found = {};
      d.items.forEach(function (i) { if (!i.hidden) found["s" + i.id] = !!i.can_publish; });
      scope = found;
    } catch (e) { /* بلا اتصال: لا يظهر الخيار */ }
  }
  refresh();

  function courses() { return COURSES.filter(function (c) { return !c.hidden && scope && Object.prototype.hasOwnProperty.call(scope, c.id); }); }
  function can(courseId) { var list = courses(); return list.length > 0 && (!courseId || list.some(function (c) { return c.id === courseId; })); }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  async function post(path, body) {
    var raw = body instanceof Blob;
    try {
      var r = await fetch("api/" + path, { method: "POST", headers: raw ? {} : { "content-type": "application/json" }, body: raw ? body : JSON.stringify(body) });
      return { status: r.status, data: await r.json().catch(function () { return {}; }) };
    } catch (e) { return { status: 0, data: { error: "network" } }; }
  }
  var ERR = {
    forbidden: L("لا تملك صلاحية الرفع لهذه المادة.", "You may not upload to this subject."),
    unauthorized: L("انتهى دخولك. سجّل الدخول مرة أخرى.", "Your session ended. Sign in again."),
    network: L("لا يوجد اتصال. أعد المحاولة.", "No connection. Try again."),
    too_big: L("الملف أكبر من 20 ميغا.", "The file is over 20 MB."),
    not_pdf: L("الملف ليس PDF صالحاً.", "The file is not a valid PDF."),
    invalid_pdf: L("رفض الخادم الملف لأنه ليس PDF سليماً. احفظه من جديد بصيغة PDF.", "The server rejected the file as an invalid PDF. Save it as PDF again."),
    slow_down: L("محاولات كثيرة. انتظر قليلاً.", "Too many attempts. Wait a moment.")
  };
  async function send(file, fields, onPart) {
    var id = uuid(), total = Math.max(1, Math.ceil(file.size / CHUNK));
    for (var i = 0; i < total; i++) {
      var part = file.slice(i * CHUNK, (i + 1) * CHUNK), r;
      for (var t = 0; t < 3; t++) { r = await post("chunk?id=" + id + "&index=" + i + "&courseId=" + encodeURIComponent(fields.courseId), part); if (r.status === 200 || (r.status && r.status < 500)) break; await new Promise(function (ok) { setTimeout(ok, 800 * (t + 1)); }); }
      if (r.status !== 200) { post("abort", { id: id, courseId: fields.courseId }); throw r.data.error || "server"; }
      onPart(Math.round(((i + 1) / total) * 100));
    }
    var fin = await post("finish", Object.assign({ id: id, chunks: total, filename: file.name }, fields));
    if (fin.status !== 200) { post("abort", { id: id, courseId: fields.courseId }); throw fin.data.error || "server"; }
    return fin.data.status;
  }

  function open(courseId) {
    if (!can()) return;
    var d = document.createElement("dialog"), form = document.createElement("form"), ready = null, source = [], busy = false, done = false, run = 0;
    d.className = "cv-pub"; d.setAttribute("data-i18n-skip", ""); form.className = "cv-form";
    form.addEventListener("submit", function (e) { e.preventDefault(); publish(); });
    function row(label, node) { var w = el("label", "cv-field"); w.appendChild(el("span", "", label)); w.appendChild(node); form.appendChild(w); return w; }
    function input(type, cls) { var i = el(type === "select" ? "select" : "input", "field " + (cls || "")); if (type !== "select") i.type = type; return i; }
    function button(text, cls) { var b = el("button", "btn " + cls, text); b.type = "button"; return b; }

    form.appendChild(el("h2", "", L("نشر محاضرة للطلاب", "Publish a lecture to students")));
    form.appendChild(el("p", "cv-note", L("يراها كل طلاب المادة. ملفاتك الخاصة تُرفع من «رفع PDF لي».", "Every student of the subject will see it. Private files use “Upload my PDF”.")));
    var subject = input("select"); courses().forEach(function (c) { subject.appendChild(new Option(c.nameAr || c.name, c.id)); });
    if (courseId) subject.value = courseId;
    row(L("المادة", "Subject"), subject);
    var file = input("file"); file.accept = C.ACCEPT; file.multiple = true; file.id = "pubFile";
    row(L("الملف (PDF أو صور أو PowerPoint أو Word)", "File (PDF, images, PowerPoint, Word)"), file);
    var status = el("p", "cv-status"); status.setAttribute("role", "status"); form.appendChild(status);
    var tools = el("div", "cv-tools"), convert = button(L("حوّل إلى PDF", "Convert to PDF"), "btn-primary btn-sm"), view = button(L("معاينة الصفحات", "Preview pages"), "btn-secondary btn-sm");
    convert.hidden = view.hidden = true; tools.appendChild(convert); tools.appendChild(view); form.appendChild(tools);
    var type = input("select");
    [["lecture", L("محاضرة", "Lecture")], ["quiz", L("اختبار", "Quiz")], ["exam", L("أسئلة سنوات سابقة", "Past questions")]].forEach(function (x) { type.appendChild(new Option(x[1], x[0])); });
    row(L("النوع", "Type"), type);
    var number = input("number"); number.min = 1; number.max = 999; number.inputMode = "numeric";
    var numberRow = row(L("رقم المحاضرة", "Lecture number"), number);
    var title = input("text"); title.maxLength = 200; title.dir = "auto"; var titleRow = row(L("عنوان المحاضرة", "Lecture title"), title);
    var label = input("text"); label.maxLength = 120; label.dir = "auto"; row(L("اسم الملف الظاهر للطلاب", "Name students see"), label);
    var latest = el("input"); latest.type = "checkbox"; var latestRow = el("label", "cv-check"); latestRow.appendChild(latest); latestRow.appendChild(el("span", "", L("أظهرها في «أحدث المحاضرات» وأرسل إشعاراً", "Show in latest lectures and notify"))); form.appendChild(latestRow);
    var msg = el("p", "cv-warn"); msg.setAttribute("role", "alert"); form.appendChild(msg);
    var acts = el("div", "cv-acts"), cancel = button(L("إلغاء", "Cancel"), "btn-secondary"), ok = el("button", "btn btn-primary", L("نشر", "Publish"));
    ok.type = "submit"; ok.disabled = true; acts.appendChild(cancel); acts.appendChild(ok); form.appendChild(acts);
    d.appendChild(form); document.body.appendChild(d);

    var touched = {};
    [number, title, label, type, latest].forEach(function (n, i) { n.addEventListener("input", function () { touched[i] = true; }); });
    function course() { return MS.course(subject.value); }
    function lecture(n) { var c = course(); return c && c.lectures.filter(function (l) { return l.number === n; })[0]; }
    /* يقترح الرقم والعنوان والاسم من اسم الملف ومن محاضرات المادة، ولا يغيّر ما كتبه الناشر بيده */
    function fill() {
      var c = course(), s = source[0] ? N.suggest(source[0].name) : null;
      if (!touched[3] && s) type.value = s.type;
      var lec = type.value === "lecture";
      if (!touched[0]) number.value = lec ? (s && s.number) || c.lectures.reduce(function (m, l) { return Math.max(m, l.number); }, 0) + 1 : (s && s.number) || "";
      var n = parseInt(number.value, 10), have = lecture(n);
      pending();
      if (!touched[1]) title.value = have ? have.title : (s && s.title) || "";
      if (!touched[2] && source[0]) label.value = N.uniqueLabel(N.suggestLabel(source[0].name, type.value), have ? (have.files || []).map(function (f) { return f.label; }) : []);
      if (!touched[4]) latest.checked = c.semester === MS.currentSemester();
      titleRow.hidden = !(n >= 1); latestRow.hidden = !(n >= 1);
      numberRow.firstChild.textContent = lec ? L("رقم المحاضرة", "Lecture number") : L("رقم المحاضرة (فارغ = للمادة كلها)", "Lecture number (empty = whole subject)");
    }
    /* رافع بلا صلاحية نشر: يُقال له قبل الإرسال أن محاضرته تنتظر الموافقة */
    var review = el("p", "cv-note", L("ستظهر للطلاب بعد موافقة ممثل المادة.", "Students will see it after the subject representative approves it."));
    form.insertBefore(review, acts);
    function pending() { review.hidden = !!scope[subject.value]; ok.textContent = done ? L("تم", "Done") : scope[subject.value] ? L("نشر", "Publish") : L("إرسال للمراجعة", "Send for review"); }
    function lock() {
      [subject, file, type, number, title, label, latest, convert, view].forEach(function (n) { n.disabled = busy || done; });
      ok.disabled = busy || (!done && !(ready && ready.ok));
    }
    function say(text) { status.textContent = text; }
    function accept(r) {
      ready = { r: r, ok: !r.review };
      say(L("سليم: " + r.pages + " صفحة", "OK: " + r.pages + " pages") + (r.warnings.length ? " · " + r.warnings.join(" · ") : "") + (r.review ? " · " + L("راجع الصفحات قبل النشر", "Review the pages before publishing") : ""));
      view.hidden = false; view.textContent = r.review ? L("راجع الصفحات", "Review pages") : L("معاينة الصفحات", "Preview pages");
    }
    async function work(job) {
      var mine = ++run; busy = true; ready = null; msg.textContent = ""; view.hidden = true; lock();
      try { var r = await job(function (i, n) { if (mine === run) say(L("فحص الصفحة " + i + " من " + n, "Checking page " + i + " of " + n)); }); if (mine === run) accept(r); }
      catch (e) { if (mine === run) { say(""); msg.textContent = e.text || L("تعذّر تجهيز الملف.", "Could not prepare the file."); } }
      if (mine === run) { busy = false; lock(); }
    }
    file.addEventListener("change", async function () {
      source = Array.prototype.slice.call(file.files); ready = null; convert.hidden = view.hidden = true; msg.textContent = ""; say(""); lock(); fill();
      if (!source.length) return;
      var images = source.every(function (f) { return C.kind(f) === "image"; });
      if (source.length > 1 && !images) { msg.textContent = L("ملف واحد كل مرة (أو عدة صور). للكثير استعمل صفحة الرفع.", "One file at a time (or several images). Use the upload page for many."); return; }
      if (C.kind(source[0]) === "office") {
        if (await C.officeReady()) {
          convert.hidden = false;
          if (C.hasToken()) toPdf();
          else say(L("اضغط «حوّل إلى PDF» ووافق على Google (مرة واحدة). يُرفع مؤقتاً إلى Drive الخاص بك ثم يُحذف.", "Press Convert and allow Google once. The file goes to your own Drive temporarily."));
        }
        else msg.textContent = C.officeHelp();
        return;
      }
      work(function (step) { return images ? C.fromImages(source, step) : C.prepare(source[0], step); });
    });
    function toPdf() { say(L("جارٍ التحويل...", "Converting...")); work(function (step) { return C.viaDrive(source[0], step); }); }
    convert.addEventListener("click", toPdf);
    view.addEventListener("click", async function () { if (await C.preview(ready.r, !ready.ok)) { ready.ok = true; say(L("روجعت: " + ready.r.pages + " صفحة", "Reviewed: " + ready.r.pages + " pages")); lock(); } });
    [subject, type, number].forEach(function (n) { n.addEventListener("input", fill); n.addEventListener("change", fill); });
    cancel.addEventListener("click", function () { if (!busy) d.close(); });
    d.addEventListener("cancel", function (e) { if (busy) e.preventDefault(); });
    d.addEventListener("close", function () { run++; d.remove(); if (done) location.reload(); });

    async function publish() {
      if (done) return d.close();
      if (!ready || !ready.ok || busy) return;
      var n = parseInt(number.value, 10) || 0;
      msg.textContent = "";
      if (type.value === "lecture" && !n) msg.textContent = L("اكتب رقم المحاضرة.", "Enter the lecture number.");
      else if (n && !title.value.trim()) msg.textContent = L("اكتب عنوان المحاضرة.", "Enter the lecture title.");
      else if (!label.value.trim()) msg.textContent = L("اكتب الاسم الظاهر للطلاب.", "Enter the name students see.");
      if (msg.textContent) return;
      var fields = { courseId: subject.value, number: n, type: type.value, title: n ? title.value.trim() : "", label: label.value.trim() };
      if (n) fields.showInLatest = latest.checked;
      busy = true; lock(); cancel.disabled = true;
      try {
        var state = await send(ready.r.file, fields, function (p) { say(L("جارٍ النشر " + p + "%", "Publishing " + p + "%")); });
        done = true;
        say(state === "pending" ? L("تم الرفع. تظهر للطلاب بعد موافقة ممثل المادة.", "Uploaded. Students see it after the subject representative approves it.") : L("نُشرت للطلاب. قد تتأخر في الظهور نصف دقيقة.", "Published. It may take half a minute to appear."));
        pending(); review.hidden = true; cancel.hidden = true;
      } catch (code) { say(""); msg.textContent = ERR[code] || L("لم تُنشر. أعد المحاولة.", "Not published. Try again."); cancel.disabled = false; }
      busy = false; lock();
    }
    fill(); d.showModal();
  }

  window.MSPublish = { can: can, open: open, refresh: refresh };
})();
