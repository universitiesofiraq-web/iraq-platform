/* js/profile.js — الملف الشخصي: بطاقة تعريفية بمكان الطالب الحقيقي في المنصة، وتحتها أقسام كل منها يفتح تفاصيله
   (#info، #username، #activity، #work، #settings، #security) فيعمل زر الرجوع. الهاتف: شاشة واحدة في كل مرة. من 760px: القائمة بجانب التفاصيل.
   المصادر: auth/me، profile/public، profile/overview، profile/username. ما لا يصل من الخادم لا يُعرض.
   القسم والمرحلة لا يتغيران من هنا بل من join.html بمدة الانتظار نفسها. النصوص بثلاث لغات عبر L(عربي، إنجليزي، فارسي). */
(function () {
  "use strict";
  if (!window.MS || !window.MSAuth) return;
  var LANG = MS.lang || "ar", el = MS.el, $ = MS.$;
  function L(ar, en, fa) { return LANG === "en" ? en : LANG === "fa" ? fa : ar; }
  MS.initShared(); MS.initHeader(); if (window.I18N) I18N.apply();
  [["timetable.html", L("الجدول الأسبوعي", "Timetable", "برنامه هفتگی")], ["exams.html", L("الامتحانات", "Exams", "امتحان‌ها")]].forEach(function (x) { var a = document.querySelector('.footer a[href="' + x[0] + '"]'); if (a) a.textContent = x[1]; });
  document.title = L("الملف الشخصي | دفعتنا", "Profile | Dufatna", "نمایه | دفعتنا");

  /* ---------- أدوات ---------- */
  function call(method, path, body) { return MSAuth.api(method, path, body).then(function (r) { var d = r.data && typeof r.data === "object" ? r.data : {}; d.__status = r.status; return d; }, function () { return { __status: 0, error: "network" }; }); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function bdi(text, cls, ltr) { var b = el("bdi", cls || "", text); if (ltr) b.dir = "ltr"; return b; }
  function btn(label, cls, fn) { var b = el("button", cls || "btn btn-secondary", label); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function link(label, href, cls) { var a = el("a", cls || "pf-link", label); a.href = href; return a; }
  function count(n, ar, en, fa) {
    if (LANG === "en") return n + " " + (n === 1 ? en[0] : en[1]);
    if (LANG === "fa") return n + " " + fa;
    if (n === 1) return ar[0]; if (n === 2) return ar[1];
    var r = n % 100; return n + " " + (r >= 3 && r <= 10 ? ar[2] : ar[3]);
  }
  var DAYS = [["يوم واحد", "يومان", "أيام", "يوماً"], ["day", "days"], "روز"];
  function days(n) { return n ? count(n, DAYS[0], DAYS[1], DAYS[2]) : "0"; }
  function span(sec) {
    if (sec < 3600) { var m = Math.round(sec / 60); return m ? count(m, ["دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة"], ["min", "min"], "دقیقه") : L("أقل من دقيقة", "under a minute", "کمتر از یک دقیقه"); }
    var h = Math.round(sec / 360) / 10;
    return h % 1 ? h + " " + L("ساعة", "h", "ساعت") : count(h, ["ساعة واحدة", "ساعتان", "ساعات", "ساعة"], ["hour", "hours"], "ساعت");
  }
  function date(ms, opts) {
    var loc = LANG === "en" ? "en-GB" : LANG === "fa" ? "fa-IR-u-ca-gregory-nu-latn" : "ar-u-nu-latn";
    try { return new Date(ms).toLocaleDateString(loc, opts || { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; }
  }

  /* ---------- الحالة ---------- */
  var root = $("pfRoot"), status = $("pfStatus"), toast = $("pfToast"), toastT = 0;
  var user = null, pub = {}, ov = null, uname = null;
  var SLOW = L("تمهّل قليلاً ثم حاول مرة أخرى.", "Please wait a moment and try again.", "کمی صبر کنید و دوباره امتحان کنید.");
  var FAILED = L("حدث خطأ. حاول مرة أخرى.", "Something went wrong. Try again.", "خطایی رخ داد. دوباره امتحان کنید.");
  var OFFLINE = L("لا اتصال بالإنترنت.", "No internet connection.", "اتصال اینترنت نیست.");
  function why(d) { return d.__status === 0 ? OFFLINE : d.__status === 429 ? SLOW : FAILED; }
  function say(text, bad) { clearTimeout(toastT); toast.textContent = text; toast.classList.toggle("is-bad", !!bad); toast.classList.add("show"); toastT = setTimeout(function () { toast.classList.remove("show"); }, bad ? 5000 : 2600); }
  function gate(title, msg, login) {
    status.textContent = "";
    var g = el("section", "pf-gate");
    add(g, el("h2", "", title), el("p", "", msg), login ? link(L("تسجيل الدخول", "Sign in", "ورود"), "login.html?next=profile.html", "btn btn-primary") : btn(L("إعادة المحاولة", "Try again", "تلاش دوباره"), "btn btn-primary", load));
    root.dataset.v = ""; root.replaceChildren(g); root.hidden = false;
  }
  function shownName() { return pub.display_name || user.name || ""; }
  function study() { return (ov && ov.study && ov.study.stage) ? ov.study : null; }
  function stageText(n) {
    var ar = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة"][n - 1];
    return L("المرحلة " + (ar || n), "Stage " + n, "مرحله " + n);
  }
  function roleText() {
    if (user.admin) return L("مشرف المنصة", "Platform admin", "مدیر سایت");
    var s = (user.scopes || []).filter(function (x) { return x.level === "rep"; })[0];
    if (!s) return "";
    return s.type === "stage" ? L("ممثل المرحلة", "Stage representative", "نماینده مرحله") : L("ممثل", "Representative", "نماینده");
  }
  function week(k) { return ov && ov.activity ? ov.activity.recent.slice(-7).reduce(function (s, r) { return s + r[k]; }, 0) : 0; }

  /* ---------- الصورة ---------- */
  /* تُصغّر إلى 256×256 (قص من الوسط) JPEG، وتُخفض الجودة حتى يصغر حجمها */
  function shrink(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var S = 256, c = document.createElement("canvas"); c.width = c.height = S;
        var side = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
        var x = c.getContext("2d"); x.fillStyle = "white"; x.fillRect(0, 0, S, S); x.drawImage(img, sx, sy, side, side, 0, 0, S, S);
        URL.revokeObjectURL(url);
        var q = 0.86, out = c.toDataURL("image/jpeg", q);
        while (out.length > 80000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
        if (out.length > 80000) rej(new Error("big")); else res(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("bad")); };
      img.src = url;
    });
  }
  function pickPhoto() {
    var f = el("input"); f.type = "file"; f.accept = "image/*"; f.hidden = true; document.body.appendChild(f);
    f.addEventListener("cancel", function () { f.remove(); });
    f.addEventListener("change", function () {
      var file = f.files && f.files[0]; f.remove(); if (!file) return;
      say(L("جارٍ رفع الصورة…", "Uploading photo…", "در حال بارگذاری عکس…"));
      shrink(file).then(function (data) { return call("POST", "profile/public", { image: data }); }).then(function (d) {
        if (d.__status !== 200) return say(d.__status === 200 ? "" : d.__status === 429 || !d.__status ? why(d) : L("تعذّر حفظ الصورة. جرّب صورة أخرى.", "Could not save the photo. Try another one.", "عکس ذخیره نشد. عکس دیگری امتحان کنید."), true);
        pub.has_avatar = true; pub.updated_at = d.updated_at || Date.now(); draw(); say(L("حُفظت الصورة.", "Photo saved.", "عکس ذخیره شد."));
      }, function () { say(L("تعذّر قراءة الصورة. جرّب صورة أخرى.", "Could not read the photo. Try another one.", "عکس خوانده نشد. عکس دیگری امتحان کنید."), true); });
    });
    f.click();
  }
  function removePhoto() {
    call("POST", "profile/public", { remove: true }).then(function (d) {
      if (d.__status !== 200) return say(why(d), true);
      pub.has_avatar = false; draw(); say(L("حُذفت الصورة.", "Photo removed.", "عکس حذف شد."));
    });
  }
  function letter() { return shownName().trim().charAt(0).toUpperCase() || "؟"; }
  function face() {
    var f = el("span", "pf-face");
    if (pub.has_avatar) { var im = el("img"); im.alt = ""; im.src = "/api/avatar/" + user.id + "?v=" + pub.updated_at; im.onerror = function () { im.remove(); f.textContent = letter(); }; f.appendChild(im); }
    else f.textContent = letter();
    return f;
  }

  /* ---------- البطاقة التعريفية ---------- */
  var DRAWN = {
    camera: '<path d="M4 8.5h3.2L8.7 6h6.6l1.5 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.3" r="3.3"/>',
    pencil: '<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.8 6.7l3.5 3.5"/>',
    person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.6-3.7 3.4-5.6 7-5.6s6.4 1.9 7 5.6"/>',
    uni: '<path d="M3.5 9.5L12 4.5l8.5 5z"/><path d="M6 9.8V17M10 9.8V17M14 9.8V17M18 9.8V17M4.5 17h15M3.5 20h17"/>',
    college: '<path d="M5 20V6.5L12 4l7 2.5V20M3.5 20h17M9 9.5h1.5M13.5 9.5H15M9 13h1.5M13.5 13H15M10.5 20v-3.5h3V20"/>',
    dept: '<path d="M4 6.5h6l2 2h8V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
    stage: '<path d="M3 9.5L12 5l9 4.5-9 4.5z"/><path d="M7 12v4c2.8 2.2 7.2 2.2 10 0v-4M21 9.5V15"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.7-5"/>'
  };
  function icon(name, size) {
    var s = el("span", "ico");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + DRAWN[name] + "</svg>";
    return s;
  }
  function idCard() {
    var c = el("section", "pf-id"), cover = el("div", "pf-cover"), who = el("div", "pf-id-who"), st = study();
    c.setAttribute("aria-label", L("بطاقتك التعريفية", "Your profile card", "کارت شناسایی شما"));
    var ph = btn("", "pf-id-photo", pickPhoto); ph.setAttribute("aria-label", pub.has_avatar ? L("تغيير الصورة", "Change photo", "تغییر عکس") : L("إضافة صورة", "Add photo", "افزودن عکس"));
    add(ph, face(), add(el("span", "pf-id-cam"), icon("camera", 18)));
    who.appendChild(add(el("p", "pf-id-name"), bdi(shownName() || "—")));
    if (uname) who.appendChild(add(el("p", "pf-id-user"), uname.username ? bdi("@" + uname.username, "", true) : link(L("اختر اسم المستخدم", "Choose a username", "نام کاربری را انتخاب کنید"), "#username", "pf-id-pick")));
    who.appendChild(add(el("p", "pf-id-role"), icon("stage", 18), el("span", "", roleText() || L("طالب", "Student", "دانشجو"))));
    add(c, add(cover, ph, who));
    var info = el("div", "pf-about"), dl = el("dl", "pf-fields");
    function field(ic, k, v) { if (v) dl.appendChild(add(el("div"), add(el("span", "pf-ic"), icon(ic, 22)), el("dt", "pf-k", k), add(el("dd", "pf-v"), v.nodeType ? v : bdi(v)))); }
    field("person", L("الاسم", "Name", "نام"), user.name);
    if (st) {
      field("uni", L("الجامعة", "University", "دانشگاه"), st.university);
      field("college", L("الكلية", "College", "دانشکده"), st.college);
      field("dept", L("القسم", "Department", "گروه"), st.department);
      field("stage", L("المرحلة", "Stage", "مرحله"), stageText(st.stage));
      field("check", L("حالة العضوية", "Membership", "وضعیت عضویت"), el("span", st.verified ? "pf-ok" : "pf-no", st.verified ? L("أكّدها ممثل المرحلة", "Confirmed by the representative", "نماینده مرحله تأیید کرده") : L("بانتظار تأكيد الممثل", "Waiting for confirmation", "در انتظار تأیید نماینده")));
    }
    var edit = st ? link("", "#info", "pf-edit") : link("", "join.html", "pf-edit");
    add(edit, icon(st ? "pencil" : "stage", 20), el("span", "", st ? L("تعديل المعلومات", "Edit information", "ویرایش اطلاعات") : L("سجّل قسمك ومرحلتك", "Choose your department and stage", "گروه و مرحله خود را ثبت کنید")));
    add(info, add(el("h2", "pf-about-t"), icon("person", 24), el("span", "", L("المعلومات الشخصية", "Personal information", "اطلاعات شخصی"))), dl, edit);
    c.appendChild(info);
    return c;
  }

  /* ---------- القائمة ---------- */
  var CHEV = '<svg class="pf-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  function row(label, value, href, o) {
    o = o || {};
    var a = el("a", "pf-row"), tx = el("span", "pf-row-t"); a.href = href;
    add(tx, el("span", "", label), o.sub ? bdi(o.sub, "pf-row-s") : null);
    add(a, tx, value == null || value === "" ? null : el("span", "pf-row-v" + (o.tone ? " is-" + o.tone : ""), String(value)));
    a.insertAdjacentHTML("beforeend", CHEV);
    if (href.charAt(0) === "#") a.dataset.v = href.slice(1);
    return a;
  }
  function list(open) {
    var m = ov && ov.mine, a = ov && ov.activity, ul = el("ul", "pf-list");
    [
      open && row(L("المعلومات الشخصية", "Personal information", "اطلاعات شخصی"), "", "#info"),
      a && row(L("نشاطي", "My activity", "فعالیت من"), a.streak > 1 ? days(a.streak) + L(" متتالية", " in a row", " پیاپی") : "", "#activity"),
      row(L("ملفاتي ومفضلتي", "Files and favorites", "فایل‌ها و علاقه‌مندی‌ها"), m && m.files + m.notebooks ? String(m.files + m.notebooks) : "", "#work"),
      row(L("الإعدادات", "Settings", "تنظیمات"), "", "#settings"),
      row(L("الدخول والأمان", "Sign-in and security", "ورود و امنیت"), user.must_change ? L("غيّر كلمتك", "Change password", "گذرواژه را عوض کنید") : "", "#security", { tone: user.must_change ? "warn" : "" })
    ].filter(Boolean).forEach(function (r) { ul.appendChild(add(el("li"), r)); });
    ul.dataset.n = ul.children.length; return ul;
  }

  /* ---------- صفحات التفاصيل ---------- */
  function facts(items) {
    var dl = el("dl", "pf-facts");
    items.filter(Boolean).forEach(function (x) { var dd = el("dd"); add(dd, bdi(x[1], "", x[3]), x[2]); dl.appendChild(add(el("div"), el("dt", "", x[0]), dd)); });
    return dl;
  }
  function plain(rows) { var ul = el("ul", "pf-plain"); rows.filter(Boolean).forEach(function (r) { ul.appendChild(add(el("li"), row(r[0], r[1], r[3], { sub: r[2] }))); }); return ul; }
  function drawActivity(b) {
    var a = ov && ov.activity; if (!a) return b.appendChild(el("p", "pf-note", FAILED));
    var head = el("div", "pf-lead");
    add(head, el("p", "pf-lead-t", span(a.study) + L(" في الدراسة", " of study", " مطالعه")), el("p", "pf-lead-s", L("من أصل ", "Out of ", "از ") + span(a.site) + L(" على المنصة خلال آخر سنة", " on the platform in the last year", " در سایت طی یک سال اخیر")));
    if (a.site) b.appendChild(head);
    var max = Math.max.apply(null, a.recent.map(function (r) { return r.site; }));
    if (max) {
      var read = el("p", "pf-read"), base = L("آخر 14 يوماً", "Last 14 days", "۱۴ روز اخیر"), plot = el("div", "pf-bars"), key = el("p", "pf-key");
      read.setAttribute("aria-live", "polite"); read.textContent = base;
      a.recent.forEach(function (r) {
        var text = date(r.day + "T12:00:00Z", { weekday: "long", day: "numeric", month: "long" }) + ": " + (r.site ? L("دراسة ", "study ", "مطالعه ") + (r.study ? span(r.study) : L("لا شيء", "none", "هیچ")) + L("، على المنصة ", ", on the platform ", "، در سایت ") + span(r.site) : L("لا نشاط", "no activity", "بدون فعالیت"));
        var x = btn("", "pf-bar"), tr = el("span", "pf-bar-t"), s = el("i", "is-site"), d = el("i", "is-study");
        x.setAttribute("aria-label", text);
        s.style.setProperty("--h", r.site / max * 100 + "%"); d.style.setProperty("--h", Math.min(r.study, r.site) / max * 100 + "%");
        add(x, add(tr, s, d), el("small", "", String(Number(r.day.slice(8)))));
        function show() { read.textContent = text; [].forEach.call(plot.children, function (y) { y.classList.toggle("is-on", y === x); }); }
        ["click", "mouseenter", "focus"].forEach(function (e) { x.addEventListener(e, show); });
        plot.appendChild(x);
      });
      plot.addEventListener("mouseleave", function () { read.textContent = base; [].forEach.call(plot.children, function (y) { y.classList.remove("is-on"); }); });
      add(key, el("span", "is-study", L("دراسة", "Study", "مطالعه")), el("span", "is-site", L("بقية الوقت على المنصة", "Other time on the platform", "بقیه زمان در سایت")));
      add(b, read, plot, key);
    } else b.appendChild(el("p", "pf-note", L("يبدأ العدّ من الآن: وقت القراءة في الملفات ووضع الدراسة وبنك الأسئلة.", "Counting starts now: reading files, study mode and the question bank.", "شمارش از اکنون آغاز می‌شود: خواندن فایل‌ها، حالت مطالعه و بانک سؤال.")));
    b.appendChild(facts([
      week("study") && [L("الدراسة هذا الأسبوع", "Study this week", "مطالعه این هفته"), span(week("study"))],
      [L("أيام النشاط", "Active days", "روزهای فعال"), days(a.days)],
      [L("أيام متتالية الآن", "Days in a row now", "روزهای پیاپی"), days(a.streak)],
      ov.bank && ov.bank.answered && [L("أسئلة أجبت عنها", "Questions answered", "سؤال‌های پاسخ‌داده"), ov.bank.answered + L("، منها صحيحة ", ", correct ", "، درست ") + ov.bank.correct, link(L("بنك الأسئلة", "Question bank", "بانک سؤال"), "qbank.html")],
      ov.league && [L("نقاطي في ", "My points in ", "امتیاز من در ") + (ov.league.title || L("الدوري", "the league", "لیگ")), String(ov.league.points), link(L("الدوري", "League", "لیگ"), "league.html")],
      ov.assistant && [L("أسئلتي للمساعد", "Questions to the assistant", "سؤال‌هایم از دستیار"), String(ov.assistant)]
    ]));
  }
  function drawWork(b) {
    var m = ov && ov.mine, rv = MS.review.all(), n = Object.keys(rv).reduce(function (s, k) { return s + (Array.isArray(rv[k]) ? rv[k].length : 0); }, 0), MB = 1048576;
    b.appendChild(plain([
      m && [L("ملفاتي الخاصة", "My private files", "فایل‌های خصوصی من"), m.files, m.files ? L("استعملت ", "Used ", "استفاده: ") + (m.bytes / MB).toFixed(1) + L(" من ", " of ", " از ") + Math.round(m.limit / MB) + L(" ميغابايت", " MB", " مگابایت") : "", "dafter.html"],
      m && [L("دفاتري", "My notebooks", "دفترهای من"), m.notebooks, "", "dafter.html"],
      ov && ov.pdf != null && [L("ملفات كتبت عليها", "Files you wrote on", "فایل‌هایی که رویشان نوشته‌اید"), ov.pdf, "", "dafter.html"],
      [L("مواد مفضّلة", "Favorite subjects", "درس‌های مورد علاقه"), MS.favs.all().length, "", "workspace.html?view=favorites"],
      [L("محاضرات للمراجعة", "Lectures to review", "جلسه‌های مرور"), n, "", "workspace.html?view=favorites"]
    ]));
  }
  function drawSettings(b) {
    var box = el("div", "pf-set"), lang = el("div"), lb = el("label", "", L("اللغة", "Language", "زبان")), sel = el("select", "field"), th = el("div"), seg = el("div", "pf-seg");
    sel.id = lb.htmlFor = "pfLang";
    [["ar", "عربي"], ["fa", "فارسی"], ["en", "English"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; op.lang = o[0]; sel.appendChild(op); });
    sel.value = LANG; sel.addEventListener("change", function () { I18N.set(sel.value); });
    seg.setAttribute("role", "group"); seg.setAttribute("aria-label", L("المظهر", "Appearance", "ظاهر"));
    [["light", L("نهاري", "Light", "روشن")], ["dark", L("ليلي", "Dark", "تیره")]].forEach(function (o) {
      var x = btn(o[1], "", function () { DSTheme.set(o[0]); paint(); }); x.dataset.t = o[0]; seg.appendChild(x);
    });
    function paint() { [].forEach.call(seg.children, function (x) { x.setAttribute("aria-pressed", String(x.dataset.t === DSTheme.get())); }); }
    paint();
    add(box, add(lang, lb, sel), add(th, el("span", "pf-set-t", L("المظهر", "Appearance", "ظاهر")), seg)); b.appendChild(box);
    if (window.IqPush && IqPush.mount) { // الإشعارات: يرسمها js/push.js إن وُجد
      var n = el("section", "pf-sec"), slot = el("div"); add(n, el("h3", "", L("الإشعارات", "Notifications", "اعلان‌ها")), slot); b.appendChild(n); IqPush.mount(slot);
    }
  }
  function input(id, label, o) { // {w, i}
    var w = el("div", "pf-field"), l = el("label", "", label), i = el("input", "field"); o = o || {};
    l.htmlFor = i.id = id; i.type = o.type || "text"; if (o.max) i.maxLength = o.max; if (o.auto) i.autocomplete = o.auto; if (o.ltr) i.dir = "ltr"; i.value = o.value || "";
    add(w, l, i); if (o.note) { var s = el("small", "", o.note); s.id = id + "N"; i.setAttribute("aria-describedby", s.id); w.appendChild(s); }
    return { w: w, i: i };
  }
  function drawInfo(b) {
    var ph = el("div", "pf-photo"), acts = el("div", "pf-photo-a"), st = study();
    add(acts, btn(pub.has_avatar ? L("تغيير الصورة", "Change photo", "تغییر عکس") : L("إضافة صورة", "Add photo", "افزودن عکس"), "btn btn-secondary", pickPhoto), pub.has_avatar ? btn(L("إزالة", "Remove", "حذف"), "pf-link", removePhoto) : null);
    b.appendChild(add(ph, face(), acts));
    var f = el("form", "pf-form"), n = input("pfName", L("الاسم الظاهر", "Display name", "نام نمایشی"), { max: 30, value: pub.display_name || "", note: L("يراه زملاؤك في الدردشة. اتركه فارغاً ليظهر اسم حسابك.", "Classmates see it in chat. Leave it empty to show your account name.", "هم‌کلاسی‌ها در گفتگو می‌بینند. خالی بگذارید تا نام حساب نمایش داده شود.") });
    var err = el("p", "pf-err"), save = btn(L("حفظ", "Save", "ذخیره"), "btn btn-primary"); err.setAttribute("role", "alert"); save.type = "submit"; f.noValidate = true;
    n.i.placeholder = user.name || ""; add(f, n.w, err, save); b.appendChild(f);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); err.textContent = ""; var v = n.i.value.trim();
      if (v === (pub.display_name || "")) return say(L("لا تغيير.", "Nothing changed.", "تغییری نیست."));
      if (v.length === 1) { err.textContent = L("حرفان على الأقل.", "At least 2 characters.", "حداقل ۲ نویسه."); return n.i.focus(); }
      save.disabled = true;
      call("POST", "profile/public", { name: v }).then(function (d) {
        save.disabled = false;
        if (d.__status !== 200) { err.textContent = why(d); return; }
        pub.display_name = d.display_name || ""; draw(); say(L("حُفظ الاسم.", "Name saved.", "نام ذخیره شد."));
      });
    });
    var wait = ov && ov.change_at > Date.now() ? L("يمكنك تغييرها بعد ", "You can change it after ", "پس از این تاریخ قابل تغییر است: ") + date(ov.change_at) : "";
    var mail = user.email || (user.method === "password" ? user.login : "");
    b.appendChild(facts([
      uname && [L("اسم المستخدم", "Username", "نام کاربری"), uname.username ? "@" + uname.username : L("لم تختره بعد", "Not chosen yet", "هنوز انتخاب نشده"), link(uname.username ? L("تغيير", "Change", "تغییر") : L("اختيار", "Choose", "انتخاب"), "#username"), !!uname.username],
      mail && [user.email ? L("البريد الإلكتروني", "Email", "ایمیل") : L("اسم الدخول", "Sign-in name", "نام ورود"), mail, null, true],
      [L("القسم والمرحلة", "Department and stage", "گروه و مرحله"), st ? st.department + "، " + stageText(st.stage) : L("لم تسجّلهما بعد", "Not chosen yet", "هنوز ثبت نشده"), wait ? null : link(st ? L("تغيير", "Change", "تغییر") : L("تسجيل", "Choose", "ثبت"), "join.html")]
    ]));
    if (wait) b.appendChild(el("p", "pf-note", wait));
  }

  /* ---------- اسم المستخدم: يُفحص أثناء الكتابة ---------- */
  function unameError(d) {
    switch (d.error) {
      case "short": return L("ثلاثة أحرف على الأقل.", "At least 3 characters.", "حداقل ۳ نویسه.");
      case "long": return L("عشرون حرفاً على الأكثر.", "At most 20 characters.", "حداکثر ۲۰ نویسه.");
      case "chars": return L("أحرف إنجليزية وأرقام ونقطة وشرطة سفلية فقط.", "Only English letters, digits, dot and underscore.", "فقط حروف انگلیسی، عدد، نقطه و زیرخط.");
      case "start": return L("يبدأ بحرف إنجليزي.", "It must start with a letter.", "باید با حرف شروع شود.");
      case "dots": return L("لا تكرر النقطة أو الشرطة، ولا تنهِ بهما الاسم.", "No repeated or final dot or underscore.", "نقطه یا زیرخط را تکرار نکنید و در پایان نگذارید.");
      case "reserved": return L("هذا الاسم محجوز للمنصة.", "This name is reserved for the platform.", "این نام برای سایت رزرو شده است.");
      case "taken": return L("مأخوذ. جرّب اسماً آخر.", "Taken. Try another one.", "گرفته شده. نام دیگری امتحان کنید.");
      case "wait": return L("يمكنك تغييره في ", "You can change it on ", "می‌توانید آن را تغییر دهید در ") + date(d.change_at);
      default: return why(d);
    }
  }
  function drawUsername(b) {
    var has = uname.username, locked = uname.change_at > Date.now(), f = el("form", "pf-form"), w = el("div", "pf-field"), l = el("label", "", has ? L("اسمك الحالي", "Your current username", "نام فعلی شما") : L("اختر اسماً لك وحدك", "Choose a name that is only yours", "نامی فقط برای خودتان انتخاب کنید"));
    var box = el("div", "pf-at"), i = el("input", "field"), st = el("p", "pf-check"), seq = 0, tm = 0; f.noValidate = true;
    l.htmlFor = i.id = "pfUser"; i.type = "text"; i.dir = "ltr"; i.maxLength = 21; i.value = has; i.autocomplete = "off"; i.spellcheck = false; i.setAttribute("autocapitalize", "none"); i.setAttribute("autocorrect", "off"); i.disabled = locked;
    st.id = "pfUserState"; st.setAttribute("role", "status"); i.setAttribute("aria-describedby", st.id);
    var save = btn(L("حفظ", "Save", "ذخیره"), "btn btn-primary"); save.type = "submit"; save.disabled = true;
    function state(text, tone) { st.textContent = text; st.className = "pf-check" + (tone ? " is-" + tone : ""); i.setAttribute("aria-invalid", String(tone === "bad")); }
    function check() {
      var v = i.value.trim().replace(/^@+/, "").toLowerCase(), my = ++seq; clearTimeout(tm); save.disabled = true;
      if (!v || v === has) return state("");
      state(L("جارٍ الفحص…", "Checking…", "در حال بررسی…"));
      tm = setTimeout(function () {
        call("GET", "profile/username?check=" + encodeURIComponent(v)).then(function (d) {
          if (my !== seq) return;
          if (d.__status !== 200) return state(unameError(d), "bad");
          if (d.free) { save.disabled = false; state(L("متاح", "Available", "آزاد است"), "ok"); } else state(unameError({ error: d.error || "taken" }), "bad");
        });
      }, 350);
    }
    i.addEventListener("input", check);
    add(w, l, add(box, el("span", "", "@"), i), st);
    if (!has && uname.suggestions && uname.suggestions.length) {
      var sg = el("div", "pf-ideas"); sg.appendChild(el("span", "", L("متاح الآن:", "Free now:", "اکنون آزاد:")));
      uname.suggestions.forEach(function (s) { var x = btn(s, "pf-idea", function () { i.value = s; check(); i.focus(); }); x.dir = "ltr"; sg.appendChild(x); }); w.appendChild(sg);
    }
    if (locked) state(unameError({ error: "wait", change_at: uname.change_at }));
    add(f, w, locked ? null : save); b.appendChild(f);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (save.disabled) return; save.disabled = true;
      call("POST", "profile/username", { name: i.value }).then(function (d) {
        if (d.__status !== 200) { if (d.error === "wait") uname.change_at = d.change_at; return state(unameError(d), "bad"); }
        uname = { username: d.username, change_at: d.change_at, suggestions: [] }; draw(); say(L("صار اسمك @", "Your username is now @", "نام شما شد @") + d.username);
      });
    });
    var ul = el("ul", "pf-rules");
    [L("يجدك به زملاؤك، ولا يراه إلا من سجّل الدخول.", "Classmates can find you by it. Only signed-in people see it.", "هم‌کلاسی‌ها با آن شما را پیدا می‌کنند و فقط کاربران واردشده آن را می‌بینند."),
      L("يمكن تغييره مرة كل 7 أيام، ويبقى الاسم القديم محجوزاً لك 30 يوماً.", "You can change it once every 7 days. The old one stays yours for 30 days.", "هر ۷ روز یک بار قابل تغییر است و نام قبلی ۳۰ روز برای شما می‌ماند."),
      user.method === "password" ? L("اسم الدخول وكلمة المرور لا يتغيران.", "Your sign-in name and password do not change.", "نام ورود و گذرواژه تغییر نمی‌کند.") : ""
    ].filter(Boolean).forEach(function (x) { ul.appendChild(el("li", "", x)); });
    b.appendChild(ul);
  }

  /* ---------- الدخول والأمان ---------- */
  function passError(code, d) {
    return { bad_credentials: L("كلمة المرور الحالية غير صحيحة.", "The current password is wrong.", "گذرواژه فعلی نادرست است."),
      weak_password: L("8 أحرف على الأقل.", "At least 8 characters.", "حداقل ۸ نویسه."),
      common_password: L("كلمة سهلة التخمين. اختر غيرها.", "Easy to guess. Choose another.", "حدس آن آسان است. گذرواژه دیگری انتخاب کنید."),
      same_password: L("اختر كلمة مختلفة عن الحالية.", "Choose one that differs from the current one.", "گذرواژه‌ای متفاوت از فعلی انتخاب کنید."),
      too_many: L("محاولات كثيرة. حاول بعد ربع ساعة.", "Too many attempts. Try again in 15 minutes.", "تلاش‌های زیاد. ۱۵ دقیقه دیگر دوباره تلاش کنید.") }[code] || why(d);
  }
  function drawPassword(b) {
    var s = el("section", "pf-sec"), f = el("form", "pf-form"), a = input("pfCur", user.must_change ? L("الكلمة المؤقتة", "Temporary password", "گذرواژه موقت") : L("كلمة المرور الحالية", "Current password", "گذرواژه فعلی"), { type: "password", auto: "current-password", ltr: true, max: 128 });
    var n = input("pfNew", L("كلمة المرور الجديدة", "New password", "گذرواژه جدید"), { type: "password", auto: "new-password", ltr: true, max: 128, note: L("8 أحرف على الأقل. تُغلق كل الأجهزة الأخرى بعد التغيير.", "At least 8 characters. All other devices are signed out.", "حداقل ۸ نویسه. دستگاه‌های دیگر خارج می‌شوند.") });
    var sh = el("label", "pf-show"), cb = el("input"), err = el("p", "pf-err"), save = btn(L("تغيير كلمة المرور", "Change password", "تغییر گذرواژه"), "btn btn-primary"); save.type = "submit"; cb.type = "checkbox"; err.setAttribute("role", "alert"); f.noValidate = true;
    cb.addEventListener("change", function () { a.i.type = n.i.type = cb.checked ? "text" : "password"; });
    add(sh, cb, el("span", "", L("إظهار الكلمتين", "Show passwords", "نمایش گذرواژه‌ها")));
    add(s, el("h3", "", L("كلمة المرور", "Password", "گذرواژه")), user.must_change ? el("p", "pf-alert", L("دخلت بكلمة مؤقتة. اختر كلمة مرور خاصة بك الآن.", "You signed in with a temporary password. Choose your own now.", "با گذرواژه موقت وارد شده‌اید. اکنون گذرواژه خود را انتخاب کنید.")) : null, add(f, a.w, n.w, sh, err, save)); b.appendChild(s);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); err.textContent = "";
      if (!a.i.value) { err.textContent = L("اكتب كلمة المرور الحالية.", "Enter the current password.", "گذرواژه فعلی را بنویسید."); return a.i.focus(); }
      if (n.i.value.length < 8) { err.textContent = passError("weak_password"); return n.i.focus(); }
      save.disabled = true;
      call("POST", "auth/password", { current: a.i.value, next: n.i.value }).then(function (d) {
        save.disabled = false;
        if (d.__status !== 200) { err.textContent = passError(d.error, d); return (d.error === "bad_credentials" ? a : n).i.focus(); }
        user.must_change = false; if (ov) ov.sessions = 1; draw(); say(L("تغيّرت كلمة المرور.", "Password changed.", "گذرواژه تغییر کرد."));
      });
    });
  }
  function drawSecurity(b) {
    var pw = user.method === "password", others = ov && ov.sessions > 1;
    if (pw && user.must_change) drawPassword(b);
    b.appendChild(facts([
      [L("طريقة الدخول", "Sign-in method", "روش ورود"), pw ? L("اسم مستخدم وكلمة مرور", "Username and password", "نام کاربری و گذرواژه") : L("حساب Google", "Google account", "حساب Google")],
      ov && ov.account && ov.account.created && [L("أُنشئ الحساب", "Account created", "ساخت حساب"), date(ov.account.created)],
      ov && ov.sessions != null && [L("جلسات الدخول المفتوحة", "Open sign-ins", "ورودهای باز"), String(ov.sessions), others ? btn(L("إغلاق الأخرى", "Sign out others", "خروج از بقیه"), "pf-link", function () {
        var x = this; x.disabled = true;
        call("POST", "auth/sessions/revoke", {}).then(function (d) { x.disabled = false; if (d.__status !== 200) return say(why(d), true); ov.sessions = 1; draw(); say(L("بقي هذا الجهاز وحده.", "Only this device is signed in now.", "فقط همین دستگاه وارد مانده است.")); });
      }) : null]
    ]));
    if (pw && !user.must_change) drawPassword(b);
    b.appendChild(btn(L("تسجيل الخروج", "Sign out", "خروج"), "btn btn-secondary", function () {
      var x = this; x.disabled = true;
      MSAuth.logout().then(function () { location.href = "login.html"; }, function () { x.disabled = false; say(L("تعذّر تسجيل الخروج. حاول مرة أخرى.", "Could not sign out. Try again.", "خروج انجام نشد. دوباره تلاش کنید."), true); });
    }));
    drawDelete(b);
  }
  function drawDelete(b) {
    var s = el("section", "pf-sec"); s.id = "pfDelete";
    add(s, el("h3", "", L("حذف الحساب", "Delete account", "حذف حساب")), el("p", "", L("يُحذف حسابك وبياناتك نهائياً: المفضلة والتقدم وكتابتك على الملفات وملفاتك الخاصة ومحادثات المساعد. لا يمكن التراجع.", "Your account and data are deleted for good: favorites, progress, notes on files, private files and assistant chats. This cannot be undone.", "حساب و داده‌هایتان برای همیشه حذف می‌شود: علاقه‌مندی‌ها، پیشرفت، یادداشت‌ها، فایل‌های خصوصی و گفتگوهای دستیار. برگشت‌پذیر نیست.")));
    b.appendChild(s);
    if (user.admin) return s.appendChild(el("p", "", L("حساب المشرف لا يُحذف من هنا.", "An admin account cannot be deleted here.", "حساب مدیر از اینجا حذف نمی‌شود.")));
    var go = btn(L("حذف حسابي", "Delete my account", "حذف حساب من"), "btn pf-del", function () {
      go.remove();
      var f = el("form", "pf-form"), p = user.method === "password" ? input("pfDelPass", L("كلمة المرور للتأكيد", "Password to confirm", "گذرواژه برای تأیید"), { type: "password", auto: "current-password", ltr: true, max: 128 }) : null, err = el("p", "pf-err"), ok = btn(L("تأكيد الحذف النهائي", "Delete permanently", "تأیید حذف همیشگی"), "btn pf-del is-final"), no = btn(L("إلغاء", "Cancel", "انصراف"), "btn btn-secondary", function () { f.remove(); s.appendChild(go); go.focus(); });
      ok.type = "submit"; err.setAttribute("role", "alert"); f.noValidate = true;
      add(f, p && p.w, err, add(el("div", "pf-photo-a"), ok, no)); s.appendChild(f); (p ? p.i : no).focus();
      f.addEventListener("submit", function (e) {
        e.preventDefault(); err.textContent = ""; if (p && !p.i.value) { err.textContent = L("اكتب كلمة المرور.", "Enter your password.", "گذرواژه را بنویسید."); return p.i.focus(); }
        ok.disabled = true;
        MSAuth.deleteAccount(p ? p.i.value : undefined).then(function () { location.replace("login.html"); }, function (x) {
          ok.disabled = false; var c = x && x.message;
          err.textContent = c === "bad_credentials" ? L("كلمة المرور غير صحيحة.", "Wrong password.", "گذرواژه نادرست است.") : c === "too_many" ? passError("too_many") : L("تعذّر حذف الحساب. حاول مرة أخرى.", "Could not delete the account. Try again.", "حساب حذف نشد. دوباره تلاش کنید.");
        });
      });
    });
    s.appendChild(go);
  }

  var VIEWS = {
    info: { title: L("المعلومات الشخصية", "Personal information", "اطلاعات شخصی"), draw: drawInfo },
    username: { title: L("اسم المستخدم", "Username", "نام کاربری"), draw: drawUsername },
    activity: { title: L("نشاطي", "My activity", "فعالیت من"), draw: drawActivity },
    work: { title: L("ملفاتي ومفضلتي", "Files and favorites", "فایل‌ها و علاقه‌مندی‌ها"), draw: drawWork },
    settings: { title: L("الإعدادات", "Settings", "تنظیمات"), draw: drawSettings },
    security: { title: L("الدخول والأمان", "Sign-in and security", "ورود و امنیت"), draw: drawSecurity }
  };

  /* ---------- الرسم والتنقل ---------- */
  var wide = window.matchMedia("(min-width: 760px)"), PARENT = { username: "info" }, fromList = false, listY = 0;
  function hash() { var v = location.hash.slice(1); return v === "delete" ? "security" : v; }
  function view() { var v = hash(); return !VIEWS[v] || (v === "username" && !uname) ? "" : v; }
  function draw() {
    var v = view(), side = el("div", "pf-side"), pane = el("section", "pf-pane"), nav = el("nav", "pf-nav");
    status.textContent = ""; root.dataset.v = v;
    nav.setAttribute("aria-label", L("أقسام الملف الشخصي", "Profile sections", "بخش‌های نمایه")); nav.appendChild(list(v));
    add(side, v ? null : idCard(), nav);
    if (v) {
      var cur = side.querySelector('[data-v="' + (PARENT[v] || v) + '"]'); if (cur) cur.setAttribute("aria-current", "page");
      var hd = el("header", "pf-pane-h"), h = el("h2", "", VIEWS[v].title), back = btn("", "pf-back", function () { if (fromList && !wide.matches) history.back(); else location.hash = PARENT[v] || ""; });
      h.id = "pfPaneT"; h.tabIndex = -1; pane.setAttribute("aria-labelledby", h.id); back.innerHTML = CHEV; back.setAttribute("aria-label", L("رجوع", "Back", "بازگشت"));
      var body = el("div", "pf-pane-b"); add(pane, add(hd, back, h), body); VIEWS[v].draw(body);
    }
    root.replaceChildren(side, pane); root.hidden = false;
  }
  function go() {
    if (!user || (location.hash.length > 1 && !VIEWS[hash()])) return; // رابط «تخطَّ إلى المحتوى» وما شابهه
    var v = view(), phone = !wide.matches, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function step() { var was = root.dataset.v; draw(); if (phone || !v || !was) window.scrollTo(0, v ? 0 : listY); }
    function focus() { var h = v && $("pfPaneT"); if (h) h.focus({ preventScroll: true }); }
    if (!phone || calm || !document.startViewTransition) { step(); return focus(); }
    document.documentElement.dataset.pfGo = v ? "in" : "out";
    var done = function () { delete document.documentElement.dataset.pfGo; focus(); };
    var vt = document.startViewTransition(step); vt.ready.catch(function () { /* أُلغي الانتقال */ }); vt.finished.then(done, done);
  }
  root.addEventListener("click", function (e) { var a = e.target.closest('.pf-side a[href^="#"]'); if (a) { fromList = true; if (!root.dataset.v) listY = window.scrollY; } });
  window.addEventListener("hashchange", go);
  wide.addEventListener("change", function () { if (user) draw(); });

  function load() {
    root.hidden = true; status.textContent = L("جارٍ التحميل…", "Loading…", "در حال بارگذاری…");
    Promise.all([call("GET", "auth/me"), call("GET", "profile/public"), call("GET", "profile/overview"), call("GET", "profile/username")]).then(function (r) {
      var me = r[0];
      if (me.__status === 401) return gate(L("سجّل الدخول لملفك الشخصي", "Sign in to see your profile", "برای دیدن نمایه وارد شوید"), L("فيه بياناتك ونشاطك وإعدادات حسابك.", "It holds your details, activity and account settings.", "اطلاعات، فعالیت و تنظیمات حساب شما در آن است."), true);
      if (me.__status !== 200 || !me.user) return gate(L("تعذّر التحميل", "Could not load", "بارگذاری نشد"), why(me), false);
      user = me.user; pub = r[1].__status === 200 ? r[1] : {}; ov = r[2].__status === 200 ? r[2] : null; uname = r[3].__status === 200 ? r[3] : null;
      if (user.must_change && !location.hash) history.replaceState(null, "", "#security");
      draw();
      if (location.hash === "#delete") $("pfDelete").scrollIntoView();
      if (!ov) say(L("تعذّر تحميل بعض المعلومات. حدّث الصفحة لتظهر.", "Some information could not be loaded. Refresh the page.", "بخشی از اطلاعات بارگذاری نشد. صفحه را تازه کنید."), true);
    });
  }
  load();
})();
