/* دفتري: مواد مرحلة الطالب كتباً على رف، ومحاضرات كل مادة بملفاتها، وملفاته الخاصة ودفاتره أغلفة. الروابط: #s=<معرّف المادة>.
   صفحة المادة: الملفات أولاً. كل محاضرة بطاقة فيها عنوانها كاملاً وملفاتها أزراراً ظاهرة، ودائرة «مقروءة».
   الإضافة في زر واحد، والبحث والتصفية والترتيب في قائمة ⋯، والأقسام تظهر فقط إن كان فيها شيء.
   كل ما يخص الطالب (الدفاتر والملفات والمسودات والمعاينات) محفوظ باسم صاحب الصفحة عبر ReaderStorage، فلا يراه حساب آخر على الجهاز نفسه. */
(function () {
  "use strict";
  if (!window.MS || !ReaderStorage.verified || MS.dataError()) return;
  MS.initShared(); MS.initHeader();
  var $ = MS.$, LANG = MS.lang || "ar", NBKEY = "medixa.notebooks.v1";   // نفس مخزن دفاتر قارئ PDF
  var own = ReaderStorage.scoped(window.localStorage), ownTab = ReaderStorage.scoped(window.sessionStorage);
  /* نصوص هذه الصفحة وحدها: العربي هو المفتاح، ثم الإنجليزي. ما ليس هنا يترجمه js/i18n.js */
  var WORDS = {
    "الملف أكبر من 20 ميغابايت.": ["The file is larger than 20 MB."],
    "امتلأت مساحتك الخاصة (60 ميغابايت أو 40 ملفاً). احذف ملفاً لا تحتاجه.": ["Your private space is full (60 MB or 40 files). Delete a file you don't need."],
    "هذا الملف ليس PDF.": ["This file is not a PDF."],
    "المساحة المخصصة للملفات الخاصة ممتلئة الآن.": ["The space for private files is full right now."],
    "وصلت إلى حد الرفع اليومي. حاول غداً.": ["You reached today's upload limit. Try tomorrow."],
    "انتهى دخولك. سجّل الدخول مرة أخرى.": ["Your session ended. Sign in again."],
    "تعذّر رفع الملف. تحقق من الاتصال وحاول مرة أخرى.": ["Upload failed. Check your connection and try again."],
    "جارٍ الرفع…": ["Uploading…"],
    "تعذّر الحفظ. حاول مرة أخرى.": ["Could not save. Try again."],
    "تعذّر الحذف. حاول مرة أخرى.": ["Could not delete. Try again."],
    "حذف هذا الملف وما كتبته عليه نهائياً؟": ["Permanently delete this file and what you wrote on it?"],
    "حذف هذا الدفتر وكل ما كتبته فيه نهائياً؟": ["Permanently delete this notebook and everything you wrote in it?"],
    "إخراجه من المادة": ["Remove from the subject"],
    "نقل إلى مادة": ["Move to a subject"],
    "ملف خاص بك": ["Your private file"],
    "اكتب وظلّل": ["Write and highlight"],
    "إعادة التسمية": ["Rename"],
    "اسم الملف": ["File name"],
    "حفظ": ["Save"],
    "حذف الملف": ["Delete file"],
    "ملف أسئلة واحد": ["1 question file"],
    "ملفا أسئلة": ["2 question files"],
    "خيارات": ["Options"],
    "بلا ملف بعد": ["No file yet"],
    "دفتر خاص بك": ["Your notebook"],
    "فتح الدفتر": ["Open notebook"],
    "اسم الدفتر": ["Notebook name"],
    "حذف الدفتر": ["Delete notebook"],
    "قرأتها كلها": ["All read"],
    "تعليمها غير مقروءة": ["Mark as unread"],
    "تعليمها مقروءة": ["Mark as read"],
    "أسئلة السنوات السابقة": ["Past exam questions"],
    "ملف للمادة": ["Subject file"],
    "ارفع ملفاتك لتكون لك وحدك.": ["Upload your own files, visible only to you."],
    "لك وحدك، ولا تظهر لأي طالب آخر.": ["Only for you. No other student can see them."],
    "سجّل الدخول لرفع ملفاتك": ["Sign in to upload your files"],
    "تصفية": ["Filter"],
    "الأسئلة": ["Questions"],
    "ملفاتي": ["My files"],
    "ملفاتي ودفاتري": ["My files and notebooks"],
    "لا نتائج لهذا البحث.": ["No results for this search."],
    "لا توجد محاضرات بعد.": ["No lectures yet."],
    "المقروءة": ["Read"],
    "غير المقروءة": ["Unread"],
    "لم تعلّم أي محاضرة مقروءة بعد.": ["You have not marked any lecture as read yet."],
    "قرأت كل محاضرات هذه المادة.": ["You have read every lecture in this subject."],
    "ابحث في دفتري": ["Search my notebook"],
    "الأحدث أولاً": ["Newest first"],
    "حسب الاسم": ["By name"],
    "حسب الرقم": ["By number"],
    "دفتر جديد": ["New notebook"],
    "رفع PDF": ["Upload PDF"],
    "دفاتري": ["My notebooks"],
    "لا توجد مواد بعد.": ["No subjects yet."],
    "دفتري": ["My notebook"],
    "ابحث في محاضرات المادة": ["Search this subject's lectures"],
    "إنشاء": ["Create"],
    "تعذّر الحفظ على هذا الجهاز": ["Could not save on this device"],
    "صفحة المادة": ["Subject page"],
    "مثلاً: ملخص المحاضرة الأولى": ["For example: Lecture 1 summary"],
    "إلغاء": ["Cancel"],
    "إغلاق": ["Close"],
    "تعذّر تحميل ملفاتك من حسابك.": ["Could not load your files from your account."],
    "إعادة المحاولة": ["Try again"],
    "المرشد الذكي": ["Smart guide"],
    "تغيّر الحساب في هذا المتصفح. أعد فتح الصفحة.": ["The account changed in this browser. Reopen the page."]
  };
  function T(s) { var w = LANG !== "ar" && Object.prototype.hasOwnProperty.call(WORDS, s) && WORDS[s]; return w ? w[LANG === "en" ? 0 : 1] : window.I18N ? I18N.t(s) : s; }
  function el(tag, cls, text) { return MS.el(tag, cls, typeof text === "string" && Object.prototype.hasOwnProperty.call(WORDS, text) ? T(text) : text); }
  var MORE = {
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></g>'
  };
  function icon(name, size) { var i = MS.icon(name, size); if (MORE[name]) i.querySelector("svg").innerHTML = MORE[name]; return i; }
  var LIST = (window.COURSES || []).map(function (c) { return Object.assign({}, c, { lectures: (c.lectures || []).filter(function (l) { return !l.draft; }) }); });
  function lastAdded(l) { return (l.files || []).reduce(function (m, f) { return (f.added || "") > m ? f.added : m; }, ""); }
  function urlOf(f) { return f.url || (f.path ? ((typeof SITE !== "undefined" && SITE.filesBase) || "files/") + String(f.path).split("/").map(encodeURIComponent).join("/") : ""); }
  function isPdf(f) { var u = urlOf(f); return !f.external && !!u && (/(^|\/)api\/file\//.test(u) || /\.pdf($|\?)/i.test(u)); }
  /* العنوان والحجم اللذان كتبهما الرافع لكل ملف: applyUploads يُبقي عنوان المحاضرة وحده، وهما ما يميّز «Slides» عن «Slides 3» */
  var UP = {}; (window.UPLOADS || []).forEach(function (u) { if (u && u.id) UP["api/file/" + u.id] = u; });
  function filesOf(l) {
    var seen = {}, out = (l.files || []).filter(function (f) { return !f.draft && urlOf(f); }).map(function (f) {
      var u = UP[f.url] || {}, t = String(f.title || u.title || "").trim();
      return Object.assign({}, f, { size: f.size || u.size, sub: t && t !== l.title && t !== f.label ? t : "" });
    });
    out.forEach(function (f, i) { var k = f.name = f.label || "PDF " + (i + 1); seen[k] = (seen[k] || 0) + 1; f.dup = out.some(function (x) { return x !== f && (x.label || "") === (f.label || ""); }); if (seen[k] > 1 && !f.sub) f.name = k + " (" + seen[k] + ")"; });   // اسمان متطابقان بلا عنوان يميّزهما: رقم
    return out;
  }
  function openHref(f) { return isPdf(f) ? readerHref(urlOf(f)) : urlOf(f); }


  function L(ar, en) { return LANG === "en" ? en : ar; }   // نصوص هذه الصفحة وحدها
  function readerHref(u) { return "pdf-notes.html?file=" + encodeURIComponent(u); }
  function lectureHref(c, l) { return "course.html?id=" + encodeURIComponent(c.id) + "#lec-" + l.number; }
  function day(v) {
    var d = v ? new Date(v) : null; if (!d || isNaN(d)) return "";
    var o = { day: "numeric", month: "long" }; if (d.getFullYear() !== new Date().getFullYear()) o.year = "numeric";
    return d.toLocaleDateString(LANG === "en" ? "en-GB" : "ar-u-nu-latn", o);
  }
  function notebooks() {
    try { var v = JSON.parse(own.getItem(NBKEY) || "[]"); return Array.isArray(v) ? v.filter(function (n) { return n && typeof n.id === "string" && /^[a-z0-9]{3,20}$/.test(n.id); }) : []; }
    catch (e) { return []; }
  }
  function saveNbs(list) { try { own.setItem(NBKEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
  /* ---------- ملفاتي الخاصة ودفاتري في الحساب (api/mine): لصاحبها فقط، ولا علاقة لها بمحاضرات القسم ---------- */
  var MYKEY = "medixa.mine.v1", MB = 1048576, me = ReaderStorage.owner === "guest" ? null : { id: ReaderStorage.owner }, up = null, loadErr = false;   // me: null زائر / صاحب الصفحة كما ختمها الخادم
  var mine = (function () { try { var v = JSON.parse(own.getItem(MYKEY)); if (v && Array.isArray(v.files)) return v; } catch (e) { /* جديد */ } return { files: [] }; })();
  function saveMine() { try { own.setItem(MYKEY, JSON.stringify(mine)); } catch (e) { /* القائمة تأتي من الحساب */ } }
  function mineUrl(id) { return "api/mine/file/" + id; }
  function mb(n) { return "\u200e" + (n < MB / 10 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / MB).toFixed(1) + " MB"); }
  /* كل طلب يحمل صاحب الصفحة: إن دخل حساب آخر من تبويب ثانٍ يرفضه الخادم بدل أن يكتب في حسابه */
  function api(method, path, body) {
    var stop = typeof AbortController === "function" ? new AbortController() : null, timer = stop && setTimeout(function () { stop.abort(); }, 30000);
    return fetch("api/" + path, { method: method, credentials: "same-origin", cache: "no-store", signal: stop ? stop.signal : undefined, headers: Object.assign({ "X-Reader-Owner": ReaderStorage.owner }, body ? { "content-type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { clearTimeout(timer); return { status: r.status, data: d || {} }; }); }, function () { clearTimeout(timer); return { status: 0, data: {} }; });
  }
  function loadMine() {
    return api("GET", "mine").then(function (r) {
      loadErr = r.status !== 200; if (loadErr) return paint();
      mine = { files: r.data.files, usage: r.data.usage }; saveMine();
      // الحساب هو المرجع: ما حُذف أو نُقل على جهاز آخر يتبعه هذا الجهاز، وما أُنشئ هنا يُضاف إليه
      var loc = notebooks(), srv = {}, gone = {};
      r.data.notebooks.forEach(function (n) { srv[n.id] = n; }); (r.data.gone || []).forEach(function (id) { gone[id] = 1; });
      var missing = loc.filter(function (n) { return !srv[n.id] && !gone[n.id]; });
      loc.forEach(function (n) { if (gone[n.id]) wipe("notebook:" + n.id); });
      saveNbs(r.data.notebooks.concat(missing));
      if (missing.length) api("POST", "mine/notebooks", { items: missing.slice(0, 200) });
      paint();
    });
  }
  var UPERR = { too_big: "الملف أكبر من 20 ميغابايت.", quota: "امتلأت مساحتك الخاصة (60 ميغابايت أو 40 ملفاً). احذف ملفاً لا تحتاجه.", not_pdf: "هذا الملف ليس PDF.", full: "المساحة المخصصة للملفات الخاصة ممتلئة الآن.", daily: "وصلت إلى حد الرفع اليومي. حاول غداً.", unauthorized: "انتهى دخولك. سجّل الدخول مرة أخرى.", reader_session_changed: "تغيّر الحساب في هذا المتصفح. أعد فتح الصفحة." };
  function putChunk(id, i, blob, onp) {
    return new Promise(function (res) {
      var x = new XMLHttpRequest(); x.open("PUT", "api/mine/chunk?id=" + id + "&i=" + i); x.timeout = 180000; x.setRequestHeader("X-Reader-Owner", ReaderStorage.owner);
      x.upload.onprogress = function (e) { onp(e.loaded); };
      x.onload = function () { var d = {}; try { d = JSON.parse(x.responseText); } catch (e) { /* رد غير متوقع */ } res({ status: x.status, data: d }); };
      x.onerror = x.ontimeout = function () { res({ status: 0, data: {} }); };
      x.send(blob);
    });
  }
  function stepUp(p) { if (!up) return; up.p = p; var b = document.getElementById("dfUpBar"), t = document.getElementById("dfUpPc"); if (b) b.style.setProperty("--p", p + "%"); if (t) t.textContent = p + "%"; }
  function sendFile(f, course) {   // قطع 2 ميغا، وكل قطعة تُعاد ثلاث مرات قبل الاستسلام (إنترنت ضعيف)
    up = { name: f.name.replace(/\.pdf$/i, ""), p: 0, course: course }; paint();
    var bad = function (r) { throw (r.data && r.data.error) || "network"; };
    if (f.size > 20 * MB) return Promise.reject("too_big");
    return api("POST", "mine/start", { name: f.name, size: f.size, course: course }).then(function (r) {
      if (r.status !== 200) return bad(r);
      var s = r.data, i = 0;
      function next(tries) {
        if (i >= s.chunks) return api("POST", "mine/finish", { id: s.id }).then(function (q) { return q.status === 200 ? q.data.file : bad(q); });
        return putChunk(s.id, i, f.slice(i * s.chunk, (i + 1) * s.chunk), function (n) { stepUp(Math.min(99, Math.round((i * s.chunk + n) / f.size * 100))); }).then(function (q) {
          if (q.status === 200) { i++; return next(0); }
          if ((q.status === 0 || q.status >= 500) && tries < 3) return new Promise(function (ok) { setTimeout(ok, 1500 * (tries + 1)); }).then(function () { return next(tries + 1); });
          return bad(q);
        });
      }
      return next(0);
    });
  }
  function sendAll(files) {
    var a = [].slice.call(files), k = 0, course = pickFor;
    if (!a.length || (up && !up.err)) return;
    (function one() {
      if (k >= a.length) { up = null; paint(); return; }
      sendFile(a[k++], course).then(function (file) { mine.files.unshift(file); saveMine(); if (!course && !st.c) setTab("file"); else if (course && st.c && st.c.id === course) setTab("own"); one(); }, function (e) { up = { name: up.name, course: course, err: UPERR[e] || "تعذّر رفع الملف. تحقق من الاتصال وحاول مرة أخرى." }; paint(); });
    })();
  }
  addEventListener("beforeunload", function (e) { if (up && !up.err) e.preventDefault(); });
  var pickFor = ""; function pickPdf() { pickFor = st.c ? st.c.id : ""; pick.click(); }
  var pick = el("input"); pick.type = "file"; pick.accept = "application/pdf,.pdf"; pick.multiple = true; pick.hidden = true; pick.id = "dfPick"; pick.tabIndex = -1; document.body.appendChild(pick);
  pick.addEventListener("change", function () { sendAll(pick.files); pick.value = ""; });
  function upRow() {
    var r = el("div", "daf-up card" + (up.err ? " is-err" : "")), m = el("div", "daf-nb-main"); r.setAttribute("role", "status");
    m.appendChild(title(up.name, true)); m.appendChild(el("span", "daf-date", up.err || "جارٍ الرفع…")); r.appendChild(m);
    if (up.err) { var x = el("button", "btn btn-secondary btn-sm", "إغلاق"); x.type = "button"; x.addEventListener("click", function () { up = null; paint(); }); r.appendChild(x); }
    else { var pc = el("span", "daf-date", up.p + "%"); pc.id = "dfUpPc"; r.appendChild(pc); var bar = el("div", "bar daf-bar"), i = el("i"); i.id = "dfUpBar"; i.style.setProperty("--p", up.p + "%"); bar.appendChild(i); r.appendChild(bar); }
    return r;
  }
  /* مسح ما كُتب على ملف أو دفتر محذوف من هذا الجهاز: الكتابة والتبويب المفتوح والمسودة. يعيد معرّفه في الحساب */
  function wipe(src) {
    var u = new URL(src, location.href), tail = ":" + u.href, doc = window.MedixaPdfSyncCore ? MedixaPdfSyncCore.docId(u.pathname) : "";
    try {
      var mark = ReaderStorage.name("medixa.");   // مفاتيح صاحب الصفحة فقط
      Object.keys(window.localStorage).forEach(function (k) { if (k.indexOf(mark) === 0 && (k.slice(-tail.length) === tail || (doc && k === ReaderStorage.name("medixa.sync.pdf.v1:" + doc)))) window.localStorage.removeItem(k); });
      var T = JSON.parse(own.getItem("medixa.studio.tabs.v1") || "null"), keep = function (x) { return !x || x.src !== src; };
      if (T) { T.open = (T.open || []).filter(keep); T.closed = (T.closed || []).filter(keep); if (T.pos) delete T.pos[src]; own.setItem("medixa.studio.tabs.v1", JSON.stringify(T)); }
    } catch (e) { /* لا شيء محفوظ */ }
    try {
      var rq = indexedDB.open(ReaderStorage.name("medixa-studio"), 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore("drafts"); };
      rq.onsuccess = function () { var db = rq.result; try { var tx = db.transaction("drafts", "readwrite"); tx.objectStore("drafts").delete("medixa.pdf.annotations.v1" + tail); tx.oncomplete = tx.onerror = function () { db.close(); }; } catch (e) { db.close(); } };
    } catch (e) { /* لا مسودات */ }
    return doc || undefined;
  }
  function docOf(src) { return window.MedixaPdfSyncCore ? MedixaPdfSyncCore.docId(new URL(src, location.href).pathname) : undefined; }
  function failed(m) { alert(T(m)); }
  var NOSAVE = "تعذّر الحفظ. حاول مرة أخرى.", NODEL = "تعذّر الحذف. حاول مرة أخرى.";
  function delFile(f) {
    if (!confirm(T("حذف هذا الملف وما كتبته عليه نهائياً؟") + "\n" + f.name)) return;
    api("POST", "mine/delete", { id: f.id, doc: docOf(mineUrl(f.id)) }).then(function (r) {
      if (r.status !== 200 && r.status !== 404) return failed(NODEL);
      wipe(mineUrl(f.id)); mine.files = mine.files.filter(function (x) { return x.id !== f.id; }); saveMine(); paint();
    });
  }
  function delNb(n) {
    if (!confirm(T("حذف هذا الدفتر وكل ما كتبته فيه نهائياً؟") + "\n" + n.title)) return;
    var src = "notebook:" + n.id;
    (me ? api("POST", "mine/notebook-delete", { id: n.id, doc: docOf(src) }) : Promise.resolve({ status: 200 })).then(function (r) {
      if (r.status !== 200 && r.status !== 404) return failed(NODEL);
      wipe(src); saveNbs(notebooks().filter(function (x) { return x.id !== n.id; })); paint();
    });
  }
  /* تغيير الاسم أو المادة: ch = {title|name, course} */
  function editNb(n, ch) {
    (me ? api("POST", "mine/notebook", Object.assign({ id: n.id }, ch)) : Promise.resolve({ status: 200 })).then(function (r) {
      if (r.status !== 200 || !saveNbs(notebooks().map(function (x) { return x.id === n.id ? Object.assign(x, ch) : x; }))) return failed(NOSAVE);
      paint();
    });
  }
  function editFile(f, ch) {
    api("POST", "mine/rename", Object.assign({ id: f.id }, ch)).then(function (r) {
      if (r.status !== 200) return failed(NOSAVE);
      Object.assign(f, r.data.file); saveMine(); paint();
    });
  }
  function moveTo(b, cur, fn) {   // قائمة المواد: إلى أيها ينتقل؟
    var m = LIST.filter(function (c) { return c.id !== cur; }).map(function (c) { return { label: nameOf(c), raw: true, run: function () { fn(c.id); } }; });
    if (cur) m.unshift({ label: "إخراجه من المادة", run: function () { fn(""); } }, "-");
    setTimeout(function () { openMenu(b, m, T("نقل إلى مادة")); }, 0);   // بعد أن تُغلق القائمة الأولى
  }
  /* غلاف: ما يضيفه الطالب (دفتر أو PDF) بشكل كتاب قائم، فيتميز عن بطاقات محاضرات الجامعة */
  function cover(o) {
    var a = el("article", "daf-nb" + (o.cls || "")), md = el("div", "daf-cv"), ft = el("div", "daf-foot"), info = el("div", "daf-info"), c = !st.c && o.course ? byId(o.course) : null;
    a.appendChild(hit(o)); o.fill(md); a.appendChild(md); if (o.below) a.appendChild(o.below);
    if (c) { var k = el("strong", "", nameOf(c)); k.setAttribute("data-i18n-skip", ""); info.appendChild(k); }
    o.info.forEach(function (t) { if (t) info.appendChild(el("span", "", t)); });
    ft.appendChild(info); ft.appendChild(dots(o)); a.appendChild(ft); return a;
  }
  function inHere(x) { return !st.c || x.course === st.c.id; }
  function fileItems() {
    return me === null ? [] : mine.files.filter(inHere).map(function (f) {
      var href = readerHref(mineUrl(f.id));
      return { group: "file", tags: ["file", "own"], t: Number(f.created) || 0, name: f.name, build: function () {
        return cover({ cls: " is-file", href: href, name: f.name, label: T("ملف خاص بك") + ": " + f.name, course: f.course, below: title(f.name, true), info: [mb(f.size)],
          fill: function (md) { md.appendChild(paper(f.name)); Thumbs.watch(md, { url: mineUrl(f.id), size: f.size }); },
          menu: function (b) { return [{ label: "اكتب وظلّل", href: href }, { label: "إعادة التسمية", run: function () { ask("إعادة التسمية", "اسم الملف", f.name, 120, "حفظ", function (v) { editFile(f, { name: v }); }); } }, { label: "نقل إلى مادة", run: function () { moveTo(b, f.course, function (id) { editFile(f, { course: id }); }); } }, "-", { label: "حذف الملف", danger: true, run: function () { delFile(f); } }]; } });
      } };
    });
  }
  function byId(id) { return LIST.filter(function (c) { return c.id === id; })[0] || null; }
  function nameOf(c) { return LANG === "en" ? (c.nameEn || c.name) : c.nameAr || c.name; }
  function pref(k, d) { try { return localStorage.getItem("dafter." + k) || d; } catch (e) { return d; } }
  function setPref(k, v) { try { localStorage.setItem("dafter." + k, v); } catch (e) { /* تفضيل جهاز فقط */ } }

  function qLabel(n) { return n === 1 ? "ملف أسئلة واحد" : n === 2 ? "ملفا أسئلة" : L(n + (n <= 10 ? " ملفات أسئلة" : " ملف أسئلة"), n + " question files"); }

  /* ---------- معاينة الصفحة الأولى: تُرسم مرة واحدة على الجهاز وتُحفظ (IndexedDB) ---------- */
  var Thumbs = (function () {
    var dbp = null, queue = [], busy = false, lib = null, io = null, memo = {};
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res) {
        try {
          var r = indexedDB.open(ReaderStorage.name("dafter-thumbs"), 1);
          r.onupgradeneeded = function () { r.result.createObjectStore("img"); };
          r.onsuccess = function () { res(r.result); };
          r.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
      return dbp;
    }
    function get(key) {
      return db().then(function (d) {
        if (!d) return null;
        return new Promise(function (res) { try { var q = d.transaction("img").objectStore("img").get(key); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } });
      });
    }
    function put(key, blob) {
      return db().then(function (d) { if (!d) return; try { d.transaction("img", "readwrite").objectStore("img").put(blob, key); } catch (e) { /* مساحة الجهاز ممتلئة: لا بأس */ } });
    }
    function loadLib() {
      if (lib) return lib;
      lib = new Promise(function (res, rej) {
        if (window.pdfjsLib) return res(window.pdfjsLib);
        var s = document.createElement("script"); s.src = "vendor/pdfjs/pdf.min.js";
        s.onload = function () { if (!window.pdfjsLib) return rej(Error("pdfjs")); pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("vendor/pdfjs/pdf.worker.min.js", location.href).href; res(pdfjsLib); };
        s.onerror = function () { lib = null; rej(Error("pdfjs")); };
        document.head.appendChild(s);
      });
      return lib;
    }
    /* تنزيل الملف كاملاً ثقيل على بيانات الهاتف: نرسم فوراً ما هو محفوظ على الجهاز، وغيره حتى 15 ميغا ما لم يُفعَّل توفير البيانات */
    function allowed(f) {
      var abs = new URL(f.url, location.href).href;
      var cached = window.caches ? caches.match(abs).then(function (r) { return !!r; }).catch(function () { return false; }) : Promise.resolve(false);
      return cached.then(function (hit) {
        if (hit) return true;
        var c = navigator.connection; if (c && (c.saveData || (/2g|3g/.test(c.effectiveType || "") && !(Number(f.size) < 1048576)))) return false;
        return !(Number(f.size) > 15 * 1048576);
      });
    }
    function render(f) {
      return loadLib().then(function (L) {
        return fetch(f.url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw Error("HTTP " + r.status); return r.arrayBuffer(); }).then(function (buf) {
          return L.getDocument({ data: buf, disableFontFace: true, isEvalSupported: false, standardFontDataUrl: new URL("vendor/pdfjs/standard_fonts/", location.href).href }).promise;
        }).then(function (doc) {
          return doc.getPage(1).then(function (page) {
            var v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 360 / v1.width });
            var cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
            cv.style.direction = "ltr";
            var ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
            return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
              return new Promise(function (res) { cv.toBlob(function (b) { cv.width = cv.height = 0; res(b); }, "image/jpeg", 0.8); });
            });
          }).then(function (b) { var n = doc.numPages; doc.destroy(); return { b: b, pages: n }; }, function (e) { doc.destroy(); throw e; });
        });
      });
    }
    /* عدد صفحات الملف يُعرض تحت اسمه، ويُحفظ مع المعاينة فلا يُحسب مرة أخرى */
    function setPages(box, n) {
      var host = box.closest(".daf-doc, .daf-row, .daf-nb"); if (!host || !n) return;
      var t = pagesLabel(n), s = host.querySelector(".daf-pgs");
      if (s) return void (s.textContent = t);
      var info = host.querySelector(".daf-info"), meta = host.querySelector("small");
      if (info) info.appendChild(el("span", "daf-pgs", t));   // بطاقة الملف الخاص: سطر تحت حجمه
      else if (meta) { meta.appendChild(el("span", "", " · ")); meta.appendChild(el("bdi", "daf-pgs", t)); }
    }
    function show(box, blob) {
      if (!blob || !box.isConnected || box.querySelector(":scope > img")) return;
      var img = new Image(); img.alt = ""; img.decoding = "async";
      img.onload = function () { var ph = box.querySelector(".daf-ph"); if (ph) ph.remove(); if (box.classList.contains("daf-page")) box.classList.toggle("is-wide", img.naturalWidth > img.naturalHeight); };
      img.src = URL.createObjectURL(blob);
      box.insertBefore(img, box.firstChild);
    }
    function pump() {
      if (busy) return;
      var job = queue.shift(); if (!job) return;
      busy = true;
      var done = function () { busy = false; setTimeout(pump, 30); };
      allowed(job.f).then(function (ok) {
        if (!ok) return null;
        return render(job.f).then(function (r) {
          if (r.b) { put(job.key, r.b); memo[job.key] = r.b; }
          if (r.pages) { put(job.key + "#p", r.pages); memo[job.key + "#p"] = r.pages; }
          return r;
        });
      }).then(function (r) { if (r && r.b) job.boxes.forEach(function (x) { show(x, r.b); if (r.pages) setPages(x, r.pages); }); }).catch(function () { /* ملف تالف أو بلا اتصال: تبقى المعاينة البديلة */ }).then(done);
    }
    function enqueue(box, key, f) {
      var j = queue.filter(function (q) { return q.key === key; })[0];
      if (j) j.boxes.push(box); else queue.push({ key: key, f: f, boxes: [box] });
      pump();
    }
    function want(box) {
      var key = box.dataset.key, f = box._file; if (!key || !f) return;
      if (memo[key]) { show(box, memo[key]); if (memo[key + "#p"]) return setPages(box, memo[key + "#p"]); return enqueue(box, key, f); }
      get(key).then(function (b) {
        if (!b) return enqueue(box, key, f);
        memo[key] = b; show(box, b);
        return get(key + "#p").then(function (n) {
          if (n) { memo[key + "#p"] = n; return setPages(box, n); }
          enqueue(box, key, f); // معاينة قديمة محفوظة بلا عدد صفحات: نعيد قراءة الملف مرة واحدة لعدّها
        });
      });
    }
    function watch(box, f) {
      box._file = f; box.dataset.key = f.url + "|" + (f.size || "");
      if (!("IntersectionObserver" in window)) return want(box);
      io = io || new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); want(e.target); } }); }, { rootMargin: "300px 0px" });
      io.observe(box);
    }
    function reset() { queue.length = 0; if (io) io.disconnect(); }
    return { watch: watch, reset: reset };
  })();

  /* ---------- أجزاء البطاقة ---------- */
  function title(text, skip) {
    var h = el("h3", "daf-name", text.replace(/([a-z]{3})([A-Z][a-z]{2})/g, "$1\u200b$2"));   // FemaleReproductive ينكسر بين الكلمتين
    if (!/[\u0600-\u06FF]/.test(text)) h.lang = "en";
    if (skip) h.setAttribute("data-i18n-skip", "");   // نص كتبه الطالب أو عنوان ملف: لا يُترجم
    return h;
  }
  function dots(o) {
    var b = el("button", "daf-dots"); b.type = "button"; b.setAttribute("aria-label", "خيارات"); b.setAttribute("aria-haspopup", "menu"); b.appendChild(icon("more", 20));
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); openMenu(b, o.menu(b), o.name); });
    return b;
  }
  function hit(o) {
    var a = el("a", "daf-hit"); a.href = o.href; a.setAttribute("aria-label", o.label);
    if (o.external) { a.target = "_blank"; a.rel = "noopener"; }
    return a;
  }
  /* المادة كتاب مستقل: اسمها وعدد محاضراتها وصورتها كلها داخل غلافها، فلا تختلط بجارتها. المفضلة شريط قماشي في أعلى الغلاف.
     لونها ثابت، ويتغير فقط إن جاورت كتاباً باللون نفسه (hues = ألوان الكتب الثلاثة السابقة) */
  var hues = [];
  function courseBook(o) {
    var hue = o.hue; while (hues.indexOf(hue) >= 0) hue = (hue + 1) % 6; hues = [hue].concat(hues).slice(0, 3);
    var a = el("article", "daf-nb is-course hue-" + hue + (o.empty ? " is-empty" : "") + (o.fav ? " is-fav" : "")), md = el("div", "daf-cv");
    a.appendChild(hit(o)); md.appendChild(title(o.title, true)); md.appendChild(el("p", "daf-label", o.info));
    if (o.image) { var im = new Image(); im.alt = ""; im.loading = "lazy"; im.decoding = "async"; im.onerror = function () { im.remove(); }; im.src = o.image; md.appendChild(im); } else md.appendChild(icon(o.icon || "book", 44));
    if (o.fav) md.appendChild(el("i", "daf-ribbon"));
    a.appendChild(md); return a;
  }
  /* نوع الملف من اسمه الذي كتبه الرافع: زينة تساعد العين فقط، والاسم مكتوب دائماً */
  var GLYPH = { slides: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M12 16v4M8.5 20h7"/>', text: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 12.5h6M10 16h6"/>' };
  function isSlides(f) { return /slide|power ?point|ppt|سلايد|شرائح|اسلاید/i.test(String(f.label || f.title || "")); }
  function glyph(f) {
    var n = String(f.label || f.title || ""), k = !isPdf(f) ? "external" : isSlides(f) ? "slides" : /book|chapter|atlas|كتاب|کتاب|فصل/i.test(n) ? "book" : /script|note|summary|transcript|ملخص|ملاحظات|جزوه/i.test(n) ? "text" : "file";
    var i = icon(k, 22); if (GLYPH[k]) i.firstChild.innerHTML = GLYPH[k]; return i;
  }
  function pagesLabel(n) {
    return n === 1 ? L("صفحة واحدة", "1 page") : n === 2 ? L("صفحتان", "2 pages") : n <= 10 ? n + " " + L("صفحات", "pages") : n + " " + L("صفحة", "pages");
  }
  function sizeOf(f) { return !isPdf(f) ? "رابط" : Number(f.size) > 0 ? mb(Number(f.size)) : "PDF"; }
  /* الملف كما يبدو: صفحته الأولى، ثم اسمه، ثم حجمه. الاسم والنوع يظهران فوراً، والصفحة ورقة بيضاء بمقاسها حتى تُرسم.
     العنوان الذي كتبه الرافع يظهر حين يتطابق اسما ملفين فقط، وإلا ففي التسمية المقروءة آلياً */
  function pageTile(f, of, note) {
    var a = el("a", "daf-doc"), md = el("span", "daf-page" + (isSlides(f) ? " is-wide" : "")), b = el("b", "", f.name), m = el("small"), pdf = isPdf(f); a.href = openHref(f);
    if (!pdf) { a.target = "_blank"; a.rel = "noopener"; }
    b.setAttribute("data-i18n-skip", ""); b.dir = "auto"; a.setAttribute("aria-label", (of ? of + "، " : "") + f.name + (f.sub ? "، " + f.sub : ""));
    md.setAttribute("aria-hidden", "true"); var ph = paper(""); ph.appendChild(glyph(f)); md.appendChild(ph); if (pdf) Thumbs.watch(md, { url: urlOf(f), size: f.size });
    if (f.sub && f.dup) { var x = el("bdi", "", f.sub); x.setAttribute("data-i18n-skip", ""); m.appendChild(x); }
    if (note) m.appendChild(el("span", "", note));
    m.appendChild(el("bdi", "", sizeOf(f)));
    a.appendChild(md); a.appendChild(b); a.appendChild(m); return a;
  }
  /* المحاضرة: رقمها وعنوانها كاملاً ودائرة «مقروءة»، ثم صفحات ملفاتها جنباً إلى جنب. العنوان يفتح الملف الوحيد، أو صفحة المحاضرة إن كثرت الملفات */
  function lecCard(o) {
    var a = el("article", "daf-lec" + (o.read ? " is-read" : "")), top = el("div", "daf-lec-top"), bd = el("div", "daf-lec-main"), n = o.files.length, one = n === 1 ? o.files[0] : null, no = el("span", "daf-no", String(o.n));
    if (one) return lecRow(o, one, a);
    top.appendChild(hit({ href: one ? openHref(one) : o.page, label: o.label, external: one && !isPdf(one) })); no.setAttribute("aria-hidden", "true"); top.appendChild(no);
    bd.appendChild(title(o.title, true)); if (o.date) bd.appendChild(el("span", "daf-date", o.date)); if (!n) bd.appendChild(el("span", "daf-date", "بلا ملف بعد")); top.appendChild(bd);
    top.appendChild(checkBtn(o)); a.appendChild(top);
    if (n) { var g = el("div", "daf-pages" + (n === 4 && o.files.every(function (f) { return f.name.length < 15 && !(f.dup && f.sub); }) ? " is-four" : "")); o.files.forEach(function (f) { g.appendChild(pageTile(f, o.kicker || o.title)); }); a.appendChild(g); }
    return a;
  }
  function checkBtn(o) {
    var c = el("button", "daf-check"); c.type = "button"; c.setAttribute("aria-pressed", String(!!o.read)); c.setAttribute("aria-label", o.check); c.appendChild(icon("check", 18)); c.dataset.n = o.n;
    c.addEventListener("click", function () { o.toggle(); paint(); var again = document.querySelector('.daf-check[data-n="' + o.n + '"]'); if (again) again.focus({ preventScroll: true }); });
    return c;
  }
  /* ملف واحد: سطر واحد (صفحته وعليها الرقم، ثم الاسم، ثم «قرأتها»). العنوان المكرر بين المحاضرات أو الفارغ لا يعرّف بها، فيظهر اسم الملف مكانه */
  function lecRow(o, f, a) {
    var tile = pageTile(f, o.kicker || o.title), md = tile.querySelector(".daf-page"), meta = tile.querySelector("small"), bd = el("span", "daf-row-main"), name = o.generic ? f.name : o.title, no = el("span", "daf-no", String(o.n)), c = checkBtn(o);
    a.classList.add("is-row"); tile.className = "daf-row"; tile.textContent = ""; tile.setAttribute("aria-label", o.label + (name === o.title ? "" : "، " + name));
    if (!o.generic && f.name !== o.title) { var fn = el("bdi", "", f.name); fn.setAttribute("data-i18n-skip", ""); meta.insertBefore(fn, meta.firstChild); }
    if (o.date) meta.appendChild(el("span", "", o.date));
    var th = el("span", "daf-thumb"); no.setAttribute("aria-hidden", "true"); th.appendChild(md); th.appendChild(no);
    bd.appendChild(title(name, true)); bd.appendChild(meta); tile.appendChild(th); tile.appendChild(bd);
    c.appendChild(el("small", "", o.read ? L("مقروءة", "Read") : L("قرأتها", "Mark read")));
    a.appendChild(tile); a.appendChild(c); return a;
  }
  function paper(text) {
    var p = el("div", "daf-ph"); p.setAttribute("aria-hidden", "true"); var b = el("b", "", text); b.dir = "auto"; b.setAttribute("data-i18n-skip", ""); p.appendChild(b);
    for (var i = 0; i < 4; i++) p.appendChild(el("i")); return p;
  }

  /* ---------- القائمة: ورقة من أسفل الشاشة على الهاتف، وبجانب زرها على الشاشات الأوسع ---------- */
  var menu = $("dfMenu"), veil = $("dfVeil"), from = null, openedAt = 0, sheet = false, small = window.matchMedia("(max-width: 719px)");
  function closeMenu(refocus) { if (menu.hidden) return; menu.hidden = veil.hidden = true; document.documentElement.classList.remove("daf-lock"); if (from) { from.setAttribute("aria-expanded", "false"); if (refocus) from.focus(); } from = null; }
  function openMenu(btn, items, name) {
    menu.textContent = ""; sheet = small.matches; menu.classList.toggle("is-sheet", sheet);
    if (name) { var h = el("p", "daf-menu-name", name); h.setAttribute("data-i18n-skip", ""); h.dir = "auto"; menu.appendChild(h); }
    items.forEach(function (it) {
      if (it === "-") return menu.appendChild(el("hr"));
      if (it.note) return menu.appendChild(el("p", "daf-menu-note", it.note));
      if (it.head) return menu.appendChild(el("p", "daf-menu-head", it.head));
      var n = el(it.href ? "a" : "button", it.danger ? "is-danger" : ""); n.setAttribute("role", "menuitem"); if (it.icon) n.appendChild(icon(it.icon, 22)); n.appendChild(el("span", "", it.label));
      if ("on" in it) { n.setAttribute("role", "menuitemradio"); n.setAttribute("aria-checked", String(it.on)); if (it.count != null) n.appendChild(el("small", "", String(it.count))); if (it.on) n.appendChild(icon("check", 18)); }
      if (it.raw) { n.setAttribute("data-i18n-skip", ""); n.dir = "auto"; }
      if (it.href) { n.href = it.href; if (it.external) { n.target = "_blank"; n.rel = "noopener"; } n.addEventListener("click", function () { closeMenu(); }); }
      else { n.type = "button"; n.addEventListener("click", function () { closeMenu(); it.run(); }); }
      menu.appendChild(n);
    });
    menu.hidden = false; menu.scrollTop = 0; veil.hidden = !sheet; from = btn; openedAt = scrollY; btn.setAttribute("aria-expanded", "true"); menu.style.left = menu.style.top = "";
    if (sheet) document.documentElement.classList.add("daf-lock");
    else {
      var r = btn.getBoundingClientRect(), w = menu.offsetWidth, h2 = menu.offsetHeight, top = r.bottom + 4;
      if (top + h2 > innerHeight - 16) top = r.top - h2 - 4;
      menu.style.left = Math.min(Math.max(8, r.left + r.width / 2 < innerWidth / 2 ? r.left : r.right - w), innerWidth - w - 8) + "px"; menu.style.top = Math.max(8, top) + "px";
    }
    menu.querySelector("a,button").focus({ preventScroll: true });
  }
  document.addEventListener("click", function (e) { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", function (e) {
    if (menu.hidden) return;
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); return closeMenu(true); }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    var all = [].slice.call(menu.querySelectorAll("a,button")), i = all.indexOf(document.activeElement); e.preventDefault();
    all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length].focus();
  });
  addEventListener("scroll", function () { if (!sheet && Math.abs(scrollY - openedAt) > 24) closeMenu(); }, { passive: true });

  /* ---------- العناصر ---------- */
  var st = { c: null, filter: "all", q: "", tab: "", find: false }, MANY = 12;   // فوق هذا العدد يظهر البحث وحده، ودونه في القائمة
  function setTab(t) { st.tab = t; try { ownTab.setItem("dafter.tab", (st.c ? st.c.id : "") + ":" + t); } catch (e) { /* للعودة من القارئ إلى القسم نفسه */ } }
  function nbItems() {
    return notebooks().filter(inHere).map(function (n) {
      var t = n.title = String(n.title || T("دفتر")), href = readerHref("notebook:" + n.id), hue = 0;
      for (var i = 0; i < n.id.length; i++) hue = (hue * 31 + n.id.charCodeAt(i)) % 6;   // لون ثابت لكل دفتر
      return { group: "nb", tags: ["nb", "own"], t: Number(n.created) || 0, name: t, build: function () {
        return cover({ cls: " is-book hue-" + hue, href: href, name: t, label: T("دفتر خاص بك") + ": " + t, course: n.course, info: [day(Number(n.created))],
          fill: function (md) { var p = el("div", "daf-plate"); p.appendChild(title(t, true)); md.appendChild(p); },
          menu: function (b) { return [{ label: "فتح الدفتر", href: href }, { label: "إعادة التسمية", run: function () { ask("إعادة التسمية", "اسم الدفتر", t, 60, "حفظ", function (v) { editNb(n, { title: v }); }); } }, { label: "نقل إلى مادة", run: function () { moveTo(b, n.course, function (id) { editNb(n, { course: id }); }); } }, "-", { label: "حذف الدفتر", danger: true, run: function () { delNb(n); } }]; } });
      } };
    });
  }
  function subjectItems() {
    var own = {}; notebooks().concat(me === null ? [] : mine.files).forEach(function (x) { if (x.course) own[x.course] = (own[x.course] || 0) + 1; });
    return LIST.map(function (c, i) {
      var n = c.lectures.length, x = (c.extras || []).length, done = MS.progress.done(c), nm = nameOf(c), fav = MS.favs.has(c.id), empty = !(n || x || own[c.id]);
      var t = c.lectures.reduce(function (m, l) { var a = lastAdded(l); return a > m ? a : m; }, ""), info = !n ? (x ? qLabel(x) : L("بلا محاضرات بعد", "No lectures yet")) : !done ? MS.lecturesLabel(n) : done === n ? "قرأتها كلها" : L("قرأت " + done + " من " + n, done + " of " + n + " read");
      return { group: "subj", term: c.semester, tags: fav ? ["fav"] : [], empty: empty, t: t ? new Date(t).getTime() || 0 : 0, name: nm + " " + (c.nameAr || "") + " " + c.name, sort: nm, build: function () {
        return courseBook({ icon: c.icon, image: c.image, hue: i % 6, fav: fav, empty: empty, title: nm, href: "#s=" + encodeURIComponent(c.id), label: nm + "، " + T(info) + (fav ? "، " + T("المفضلة") : ""), info: info });
      } };
    });
  }
  function byDate() { return pref("sortSubj", "number") === "recent"; }   // التاريخ يظهر حين يكون الترتيب به
  function lectureItems(c) {
    var items = c.lectures.map(function (l) {
      var t = String(lastAdded(l)).slice(0, 10), read = MS.progress.isRead(c.id, l.number), num = "المحاضرة " + l.number, nm = l.title || num;
      return { group: "lec", tags: [read ? "read" : "unread"], n: l.number, t: t ? new Date(t).getTime() || 0 : 0, name: nm + " " + num + " " + filesOf(l).map(function (f) { return f.name + " " + f.sub; }).join(" "), build: function () {
        return lecCard({ generic: !l.title || c.lectures.filter(function (x) { return x.title === l.title; }).length > 1, files: filesOf(l), page: lectureHref(c, l), kicker: l.title ? num : "", title: nm, label: num + (l.title ? ": " + nm : "") + (read ? "، " + T("مقروءة") : ""), date: byDate() ? day(t) : "",
          n: l.number, read: read, check: num + "، " + T(read ? "تعليمها غير مقروءة" : "تعليمها مقروءة"), toggle: function () { MS.progress.toggle(c.id, l.number); } });
      } };
    });
    (c.extras || []).forEach(function (x, i) {
      if (x.draft || !urlOf(x)) return;
      var kind = x.type === "exam" ? "أسئلة السنوات السابقة" : x.type === "quiz" ? "اختبار" : "ملف للمادة", nm = x.label || x.title || kind, t = String(x.added || "").slice(0, 10);
      items.push({ group: "extra", tags: ["extra"], n: i, t: t ? new Date(t).getTime() || 0 : 0, name: nm, build: function () {
        return pageTile(Object.assign({}, x, { label: nm, name: nm, sub: "" }), "", [kind === nm ? "" : T(kind), byDate() ? day(t) : ""].filter(Boolean).join("، "));
      } });
    });
    return items;
  }

  /* ---------- الرسم ---------- */
  function sortItems(items, sort) {
    return items.sort(sort === "name" ? function (a, b) { return String(a.sort || a.name).localeCompare(String(b.sort || b.name), LANG); } : sort === "number" ? function (a, b) { return (a.n || 0) - (b.n || 0) || b.t - a.t; } : function (a, b) { return b.t - a.t || (a.n || 0) - (b.n || 0); });
  }
  function matching(items) { var q = MS.norm(st.q.trim()); return q ? items.filter(function (i) { return MS.norm(i.name).indexOf(q) !== -1; }) : items; }
  function grid(cls, items) { var g = el("div", cls); items.forEach(function (i) { g.appendChild(i.build()); }); return g; }
  function loadError() {   // القائمة المعروضة من آخر فتح: نقولها صراحة ونعطي زراً
    var note = el("p", "daf-hint daf-private daf-fail"), b = el("button", "btn btn-secondary btn-sm", "إعادة المحاولة"); note.setAttribute("role", "alert"); b.type = "button";
    note.appendChild(el("span", "", "تعذّر تحميل ملفاتك من حسابك.")); b.addEventListener("click", function () { b.disabled = true; loadMine(); }); note.appendChild(b); return note;
  }
  function privateNote() {
    var note = el("p", "daf-hint daf-private"); note.appendChild(icon("lock", 16));
    note.appendChild(el("span", "", me === null ? "ارفع ملفاتك لتكون لك وحدك." : "لك وحدك، ولا تظهر لأي طالب آخر."));
    if (me === null) { var lg = el("a", "", "سجّل الدخول لرفع ملفاتك"); lg.href = loginHref(); note.appendChild(lg); }
    return note;
  }
  function loginHref() { return "login.html?next=" + encodeURIComponent("dafter.html" + (st.c ? "#s=" + st.c.id : "")); }
  function showEmpty(text, more) { var em = $("dfEmpty"); em.hidden = !!$("dfList").querySelector(".daf-part,.daf-up"); em.textContent = ""; if (em.hidden) return; em.appendChild(el("strong", "", text)); if (more) em.appendChild(el("p", "", more)); }
  function paint() {
    closeMenu(); Thumbs.reset(); $("dfList").textContent = "";
    var c = st.c; $("dfActs").hidden = false; subLine(c);
    if (loadErr) $("dfList").appendChild(loadError());
    if (c) paintSubject(c); else paintHome();
  }

  /* تحت اسم المادة: كم محاضرة وكم قُرئ. يتغيّر مع كل ضغطة على دائرة «مقروءة» */
  function subLine(c) {
    var sub = $("dfSub"), n = c ? c.lectures.length : 0, done = n ? MS.progress.done(c) : 0; sub.textContent = ""; sub.hidden = !n; if (!n) return;
    sub.appendChild(el("span", "", MS.lecturesLabel(n))); if (done) sub.appendChild(el("span", "", done === n ? "قرأتها كلها" : L("قرأت " + done + " من " + n, done + " of " + n + " read")));
  }
  /* البحث يظهر وحده حين تطول القائمة، ودون ذلك من ⋯ */
  function tools(total) { st.total = total; $("dfTools").hidden = !(total > (st.c ? MANY : 20) || st.find || st.q.trim()); $("dfMore").hidden = !total && !st.c; }
  function tabs(groups, cur) {
    var b = el("div", "daf-tabs"); b.setAttribute("role", "group"); b.setAttribute("aria-label", T("تصفية"));
    groups.forEach(function (g) {
      var t = el("button", ""); t.type = "button"; t.setAttribute("aria-pressed", String(g === cur)); t.appendChild(el("span", "", g.tab)); t.appendChild(el("small", "", String(g.items.length)));
      t.addEventListener("click", function () { setTab(g.id); paint(); var on = document.querySelector('.daf-tabs [aria-pressed="true"]'); if (on) on.focus({ preventScroll: true }); }); b.appendChild(t);
    });
    return b;
  }
  function offButton(text) {   // تصفية مفعّلة: تظهر ويمكن إلغاؤها بضغطة
    var x = el("button", "daf-off"); x.type = "button"; x.appendChild(el("span", "", text)); x.appendChild(icon("close", 16)); x.setAttribute("aria-label", L("إلغاء التصفية", "Clear filter"));
    x.addEventListener("click", function () { st.filter = "all"; paint(); }); return x;
  }
  function searchItem(label) { return { icon: "search", label: label, run: function () { st.find = true; $("dfTools").hidden = false; $("dfQ").focus(); } }; }

  /* صفحة المادة: قسم واحد في كل مرة، وأزرار الأقسام لا تظهر إلا إن كان في المادة أكثر من نوع */
  function paintSubject(c) {
    var list = $("dfList"), all = lectureItems(c), sort = pref("sortSubj", "number"), searching = !!st.q.trim();
    var groups = [["lec", "المحاضرات", "المحاضرات"], ["extra", "الأسئلة", "الاختبارات وأسئلة السنوات السابقة"], ["own", "ملفاتي", "ملفاتي ودفاتري"]].map(function (g) {
      return { id: g[0], tab: g[1], head: g[2], items: g[0] === "own" ? nbItems().concat(fileItems()) : all.filter(function (i) { return i.group === g[0]; }) };
    }).filter(function (g) { return g.items.length; });
    var total = groups.reduce(function (n, g) { return n + g.items.length; }, 0), cur = groups.filter(function (g) { return g.id === st.tab; })[0] || groups[0];
    st.cur = cur ? cur.id : ""; if (st.cur !== "lec") st.filter = "all";
    tools(total);
    if (up && up.course === c.id) { var u = upRow(); u.classList.add("daf-list-up"); list.appendChild(u); }
    if (searching) groups.forEach(function (g) { var part = matching(g.items); if (part.length) section(g, part, el("h2", "", g.head)); });
    else if (cur) section(cur, cur.items, groups.length > 1 ? tabs(groups, cur) : cur.id === "lec" ? null : el("h2", "", cur.head));
    showEmpty(searching ? "لا نتائج لهذا البحث." : "لا توجد محاضرات بعد.", searching ? "" : L("يمكنك إضافة دفتر أو ملف PDF خاص بك من زر «إضافة».", "You can add your own notebook or PDF from the Add button."));

    function section(g, part, head) {
      var sec = el("section", "daf-part"), hd = el("div", "daf-lead"); if (head) hd.appendChild(head);
      if (g.id === "lec" && !searching && st.filter !== "all") {
        part = part.filter(function (i) { return i.tags.indexOf(st.filter) !== -1; });
        hd.appendChild(offButton(st.filter === "read" ? "المقروءة" : "غير المقروءة"));
      }
      if (hd.firstChild) sec.appendChild(hd);
      if (g.id === "own" && !searching) sec.appendChild(privateNote());
      if (part.length) sec.appendChild(grid(g.id === "own" ? "daf-shelf" : g.id === "extra" ? "daf-pages is-loose" : "daf-lecs", sortItems(part, sort)));
      else sec.appendChild(el("p", "daf-hint", st.filter === "read" ? "لم تعلّم أي محاضرة مقروءة بعد." : "قرأت كل محاضرات هذه المادة."));
      list.appendChild(sec);
    }
  }
  function homeMenu() {   // ⋯ في رئيسية دفتري: بحث، ثم كل المواد أو المفضلة، ثم الترتيب
    var sort = pref("sortHome", "recent"), m = [], favs = LIST.filter(function (c) { return MS.favs.has(c.id); }).length;
    if ($("dfTools").hidden) m.push(searchItem("ابحث في دفتري"), "-");
    if (st.cur === "subj") { m.push({ head: L("المعروض", "Show") }); [["all", "الكل", LIST.length], ["fav", "المفضلة", favs]].forEach(function (f) { m.push({ label: f[1], count: f[2], on: st.filter === f[0], run: function () { st.filter = f[0]; paint(); } }); }); m.push("-"); }
    m.push({ head: "الترتيب" });
    [["recent", "الأحدث أولاً"], ["name", "حسب الاسم"]].forEach(function (x) { m.push({ label: x[1], on: sort === x[0], run: function () { setPref("sortHome", x[0]); paint(); } }); });
    return m;
  }
  function viewMenu() {   // ⋯ في رأس المادة: بحث، ثم المقروء وغير المقروء، ثم الترتيب
    if (!st.c) return homeMenu();
    var c = st.c, n = c.lectures.length, done = MS.progress.done(c), sort = pref("sortSubj", "number"), m = [], onLec = st.cur === "lec";
    if ($("dfTools").hidden) m.push(searchItem(L("بحث في المادة", "Search this subject")), "-");
    if (onLec) m.push({ head: L("المعروض", "Show") });
    if (onLec) [["all", "الكل", n], ["unread", "غير المقروءة", n - done], ["read", "المقروءة", done]].forEach(function (f) { m.push({ label: f[1], count: f[2], on: st.filter === f[0], run: function () { st.filter = f[0]; paint(); } }); });
    if (onLec) m.push("-");
    if (st.cur) m.push({ head: "الترتيب" });
    if (st.cur) [["number", "حسب الرقم"], ["recent", "الأحدث أولاً"]].forEach(function (s) { m.push({ label: s[1], on: sort === s[0], run: function () { setPref("sortSubj", s[0]); paint(); } }); });
    var fav = MS.favs.has(c.id); m.push("-", { icon: "star", label: fav ? L("إزالة من المفضلة", "Remove from favorites") : L("إضافة إلى المفضلة", "Add to favorites"), run: function () { MS.favs.toggle(c.id); } });
    m.push({ icon: "book", label: "صفحة المادة", href: "course.html?id=" + encodeURIComponent(c.id) });
    return m;
  }
  function addMenu() {
    var m = [{ icon: "quill", label: "دفتر جديد", run: newNb }], cid = st.c ? st.c.id : "", pub = window.MSPublish && MSPublish.can(cid);
    if (me) m.push({ icon: "file", label: pub ? L("رفع PDF لي", "Upload my PDF") : "رفع PDF", run: pickPdf }); else if (me === null) m.push({ icon: "user", label: "سجّل الدخول لرفع ملفاتك", href: loginHref() });
    m = m.concat("-", { note: "لك وحدك، ولا تظهر لأي طالب آخر." });
    // لمن له صلاحية الرفع: محاضرة يراها طلاب المادة (js/publish.js)، منفصلة عن ملفاته الخاصة
    if (pub) m.push("-", { head: L("للطلاب", "For students") }, { icon: "book", label: L("نشر محاضرة للطلاب", "Publish a lecture to students"), run: function () { MSPublish.open(cid); } });
    return m;
  }
  [["dfMore", viewMenu], ["dfAdd", addMenu]].forEach(function (b) { $(b[0]).addEventListener("click", function (e) { e.stopPropagation(); if (from === this) return closeMenu(true); openMenu(this, b[1]()); }); });
  $("dfMore").appendChild(icon("more", 22)); $("dfMore").setAttribute("aria-label", L("بحث وتصفية وترتيب", "Search, filter and sort"));
  $("dfGuide").appendChild(icon("sparkles", 20)); $("dfGuide").setAttribute("aria-label", T("المرشد الذكي")); $("dfGuide").title = T("المرشد الذكي");
  $("dfNo").textContent = T("إلغاء"); $("dfName").placeholder = T("مثلاً: ملخص المحاضرة الأولى");
  $("dfAdd").appendChild(icon("plus", 18)); $("dfAdd").appendChild(el("span", "", L("إضافة", "Add")));
  $("dfQ").addEventListener("blur", function () { if (st.find && !this.value) { st.find = false; setTimeout(function () { tools(st.total); }, 200); } });

  /* الرئيسية: المواد أولاً ووحدها ما دام الطالب لم يضف شيئاً. ملفاته ودفاتره تبويبان يظهران حين يكون فيهما شيء، والإضافة من زر الرأس */
  function paintHome() {
    var list = $("dfList"), sort = pref("sortHome", "recent"), searching = !!st.q.trim();
    var groups = [["subj", "المواد", subjectItems()], ["file", "ملفاتي", fileItems()], ["nb", "دفاتري", nbItems()]].map(function (g) { return { id: g[0], tab: g[1], items: g[2] }; }).filter(function (g) { return g.items.length; });
    var cur = groups.filter(function (g) { return g.id === st.tab; })[0] || groups[0]; st.cur = cur ? cur.id : ""; if (st.cur !== "subj") st.filter = "all";
    tools(groups.reduce(function (n, g) { return n + g.items.length; }, 0));
    if (up && !up.course) { var u = upRow(); u.classList.add("daf-list-up"); list.appendChild(u); }
    if (searching) groups.forEach(function (g) { var part = matching(g.items); if (part.length) section(g, part, el("h2", "", g.tab)); });
    else if (cur) section(cur, cur.items, groups.length > 1 ? tabs(groups, cur) : null);
    showEmpty(searching ? "لا نتائج لهذا البحث." : "لا توجد مواد بعد.");

    function section(g, part, head) {
      var sec = el("section", "daf-part"), hd = el("div", "daf-lead"), subj = g.id === "subj"; if (head) hd.appendChild(head); if (subj && st.filter === "fav" && !searching) hd.appendChild(offButton("المفضلة")); if (hd.firstChild) sec.appendChild(hd); list.appendChild(sec);
      if (!subj) { if (!searching) sec.appendChild(privateNote()); sec.appendChild(grid("daf-shelf", sortItems(part, sort))); return; }
      if (st.filter === "fav" && !searching) { part = part.filter(function (i) { return i.tags.indexOf("fav") !== -1; }); }
      if (!part.length) { sec.appendChild(el("p", "daf-hint", L("لا مواد في المفضلة بعد. افتح مادة وأضفها من زر ⋯.", "No favorites yet. Open a subject and add it from the ⋯ menu."))); return; }
      // ما فيه محاضرات أولاً، وما لم يُرفع له شيء بعده باهتاً على الرف نفسه
      var shelf = function (items) { hues = []; return grid("daf-shelf is-books", sortItems(items.filter(function (i) { return !i.empty; }), sort).concat(sortItems(items.filter(function (i) { return i.empty; }), "name"))); };
      var terms = (window.SEMESTERS || []).map(function (s) { return { s: s, items: part.filter(function (i) { return i.term === s.id; }) }; }).filter(function (t) { return t.items.length; });
      if (searching || terms.length < 2) return void sec.appendChild(shelf(part));
      terms.forEach(function (t) { sec.appendChild(el("h2", "daf-term", t.s.name)); sec.appendChild(shelf(t.items)); });   // كل كورس رف
    }
  }

  function route(e) {
    var m = /^#s=(.+)$/.exec(location.hash || ""), c = null; try { c = m ? byId(decodeURIComponent(m[1])) : null; } catch (er) { /* رابط تالف: الرئيسية */ }
    if (c !== st.c) { st.filter = "all"; st.q = st.tab = ""; st.find = false; $("dfQ").value = ""; }
    st.c = c;
    if (!st.tab) try { var tb = (ownTab.getItem("dafter.tab") || "").split(":"); if (tb[0] === (c ? c.id : "")) st.tab = tb[1] || ""; } catch (er) { /* القسم الأول */ }
    var cr = $("dfCrumb"); cr.textContent = "";
    // في المادة رابط رجوع واحد: اسمها مكتوب تحته عنواناً فلا يُكرَّر في المسار
    if (c) { var li = el("li"), bk = el("a", "daf-back"); bk.href = "dafter.html#"; bk.appendChild(icon("chevron", 20)); bk.appendChild(el("span", "", "دفتري")); li.appendChild(bk); cr.appendChild(li); }
    cr.parentNode.hidden = !c; document.querySelector(".daf-head").classList.toggle("is-home", !c);
    var t = $("dfTitle"); t.textContent = ""; var tt = el("span", "", c ? nameOf(c) : "دفتري"); if (c) tt.setAttribute("data-i18n-skip", ""); t.appendChild(tt);
    $("dfQ").placeholder = T(c ? "ابحث في محاضرات المادة" : "ابحث في دفتري"); $("dfQ").setAttribute("aria-label", $("dfQ").placeholder);
    $("dfQ")["i18nplaceholder"] = $("dfQ")["i18naria-label"] = $("dfQ").placeholder;   // مُترجم هنا، فلا يترجمه i18n مرة ثانية
    document.title = (c ? nameOf(c) + " | " : "") + T("دفتري") + " | دفعتنا";
    paint(); if (e) scrollTo(0, 0);
  }
  $("dfQ").addEventListener("input", function () { st.q = this.value; paint(); });
  // زر الرجوع في القارئ يعود إلى هذه المادة: عنوان الصفحة السابقة يصل بلا #s
  function rememberBack() { try { ownTab.setItem("medixa.studio.back", location.pathname + location.search + location.hash); } catch (er) { /* يعود إلى دفتري */ } }
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('a[href^="pdf-notes.html"]')) rememberBack(); }, true);

  /* ---------- دفتر جديد (نفس مخزن دفاتر «اكتب وظلّل») ---------- */
  var dlg = $("dfDlg");
  var onName = null;
  function ask(head, label, value, max, ok, fn) { $("dfDlgT").textContent = head; $("dfForm").querySelector("label").textContent = label; $("dfForm").querySelector(".btn-primary").textContent = ok; $("dfName").maxLength = max; $("dfName").value = value; onName = fn; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); $("dfName").focus(); }
  function newNb() { ask("دفتر جديد", "اسم الدفتر", "", 60, "إنشاء", createNb); }
  $("dfNo").addEventListener("click", function () { dlg.close(); });
  $("dfForm").addEventListener("submit", function (e) {
    e.preventDefault(); var v = $("dfName").value.trim(); dlg.close(); if (onName && (v || onName === createNb)) onName(v);
  });
  function createNb(name) {
    var id = "n" + Math.random().toString(36).slice(2, 9), list = notebooks();
    list.push({ id: id, title: name.slice(0, 60) || T("دفتر"), created: Date.now(), course: st.c ? st.c.id : "" });
    if (!saveNbs(list)) return failed("تعذّر الحفظ على هذا الجهاز");
    var go = function () { rememberBack(); location.href = readerHref("notebook:" + id); };
    if (!me) return go();
    api("POST", "mine/notebooks", { items: list.slice(-1) }).then(go);   // يظهر على أجهزتك الأخرى
  }

  addEventListener("hashchange", route);
  addEventListener("pageshow", function (e) { if (e.persisted) paint(); });
  route();
  if (me) loadMine();
})();
