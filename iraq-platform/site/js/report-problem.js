/* js/report-problem.js — نافذة «الإبلاغ عن مشكلة»: IqReport.open(). يحمّلها nav.js عند أول ضغط.
   الخادم: functions/_lib/problem_reports.js. صاحب الحساب يرى بلاغاته وحالتها والرد. كل نص يُكتب بـ textContent فقط. */
(function () {
  "use strict";
  if (window.IqReport) return;
  var lang = (window.I18N && I18N.lang) || "ar";
  function L(ar, en, fa) { return lang === "en" ? en : lang === "fa" ? fa : ar; }
  var CATS = [
    ["bug", L("خلل تقني في الموقع", "Something in the site is broken", "خرابی فنی در سایت"), L("خلل تقني", "Technical problem", "مشکل فنی")],
    ["content", L("ملف أو محاضرة (ناقصة أو خاطئة)", "A file or lecture (missing or wrong)", "فایل یا درس (ناقص یا نادرست)"), L("ملف أو محاضرة", "File or lecture", "فایل یا درس")],
    ["account", L("مشكلة في الحساب أو الدخول", "My account or signing in", "مشکل حساب یا ورود"), L("الحساب", "Account", "حساب")],
    ["staff", L("شكوى تخص ممثلاً أو مشرفاً", "A complaint about a representative or moderator", "شکایت از نماینده یا مدیر"), L("شكوى", "Complaint", "شکایت")],
    ["suggestion", L("اقتراح لتحسين المنصة", "A suggestion", "پیشنهاد برای بهبود"), L("اقتراح", "Suggestion", "پیشنهاد")],
    ["other", L("شيء آخر", "Something else", "چیز دیگر"), L("أخرى", "Other", "دیگر")]
  ];
  var ERR = {
    too_short: L("اكتب وصفاً أوضح للمشكلة (5 أحرف على الأقل).", "Describe the problem a little more (at least 5 characters).", "مشکل را واضح‌تر بنویسید (دست‌کم ۵ نویسه)."),
    too_long: L("النص طويل جداً (الحد 2000 حرف).", "That's too long (2000 characters at most).", "متن بیش از حد طولانی است (حداکثر ۲۰۰۰ نویسه)."),
    rate_limited: L("أرسلت بلاغات كثيرة. حاول بعد دقائق.", "Too many reports. Try again in a few minutes.", "گزارش‌های زیادی فرستاده‌اید. چند دقیقه دیگر تلاش کنید."),
    not_configured: L("الخدمة غير جاهزة بعد. حاول لاحقاً.", "This isn't ready yet. Try again later.", "این بخش هنوز آماده نیست. بعداً تلاش کنید."),
    network: L("تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.", "Not sent. Check your connection and try again.", "ارسال نشد. اتصال را بررسی و دوباره تلاش کنید.")
  };
  /* الطالب يعرف من سيقرأ بلاغه قبل أن يرسله (يطابق الخادم) */
  function readers(c) {
    return c === "content"
      ? L("يقرؤه مشرفو المنصة، وممثلو نطاقك بلا اسمك ولا وسيلة التواصل.", "Read by the platform's administrators, and by your representatives without your name or contact.", "مدیران سامانه می‌خوانند، و نمایندگان شما بدون نام و راه تماس.")
      : L("يقرؤه مشرفو المنصة وحدهم، ولا يراه ممثل مرحلتك.", "Read only by the platform's administrators, not by your representative.", "فقط مدیران سامانه می‌خوانند، نه نمایندهٔ مرحلهٔ شما.");
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el("button", "rp-btn " + cls, text); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function api(method, path, body) {
    var o = { method: method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (body) { o.headers["content-type"] = "application/json"; o.body = JSON.stringify(body); }
    return fetch("/api/problem-reports" + path, o).then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: "network" }; });
  }
  function when(t) { try { return new Date(t).toLocaleDateString(lang === "en" ? "en-GB" : lang === "fa" ? "fa-IR" : "ar-IQ", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return ""; } }

  var dlg, form, cat, body, contact, count, send, msg, mine, mineList, done;
  function labelled(id, text, node) { var l = el("label", "rp-label", text); l.htmlFor = id; node.id = id; node.className = "rp-field"; form.append(l, node); return node; }
  function build() {
    dlg = el("dialog", "rp-dialog"); dlg.id = "reportDialog"; dlg.setAttribute("aria-labelledby", "rpTitle"); dlg.setAttribute("data-i18n-skip", "");
    var head = el("div", "rp-head"), h = el("h2", "rp-title", L("الإبلاغ عن مشكلة", "Report a problem", "گزارش مشکل")), x = el("button", "rp-close", "×");
    h.id = "rpTitle"; x.type = "button"; x.setAttribute("aria-label", L("إغلاق", "Close", "بستن")); x.addEventListener("click", close); head.append(h, x);
    form = el("form", "rp-form"); form.noValidate = true;
    cat = labelled("rpCat", L("نوع المشكلة", "What is it about?", "دربارهٔ چیست؟"), el("select"));
    CATS.forEach(function (c) { var o = el("option", null, c[1]); o.value = c[0]; cat.appendChild(o); });
    var who = el("p", "rp-who", readers("bug")); who.id = "rpWho"; cat.setAttribute("aria-describedby", "rpWho"); form.appendChild(who);
    cat.addEventListener("change", function () { who.textContent = readers(cat.value); });
    body = labelled("rpBody", L("اشرح المشكلة", "Describe the problem", "مشکل را شرح دهید"), el("textarea")); body.classList.add("rp-text"); body.maxLength = 2000; body.rows = 5; body.dir = "auto";
    body.placeholder = L("مثال: ملف المحاضرة 3 لا يفتح على الآيباد", "Example: the file for lecture 3 won't open on my iPad", "مثال: فایل درس ۳ در آیپد باز نمی‌شود");
    count = el("div", "rp-count", "0 / 2000"); form.appendChild(count);
    body.addEventListener("input", function () { count.textContent = body.value.length + " / 2000"; });
    contact = labelled("rpContact", L("وسيلة تواصل (اختيارية)", "How to reach you (optional)", "راه تماس (اختیاری)"), el("input")); contact.maxLength = 120; contact.autocomplete = "off"; contact.dir = "auto";
    contact.placeholder = L("رقم أو معرّف أو بريد", "Number, username or email", "شماره، شناسه یا ایمیل");
    msg = el("p", "rp-msg"); msg.setAttribute("role", "status"); form.appendChild(msg);
    var row = el("div", "rp-actions"); send = btn("is-main rp-send", L("إرسال البلاغ", "Send report", "ارسال گزارش")); send.type = "submit";
    row.append(send, btn("", L("إلغاء", "Cancel", "لغو"), close)); form.appendChild(row); form.addEventListener("submit", submit);
    done = el("div", "rp-done"); done.hidden = true;
    var title = el("p", "rp-done-title", L("وصل بلاغك، شكراً لك", "We got it. Thank you", "گزارش شما رسید. سپاس")); title.tabIndex = -1;
    done.append(el("div", "rp-done-mark", "✓"), title, el("p", "rp-sub", L("بعد مراجعته يظهر الرد في هذه النافذة لمن سجّل الدخول.", "Once it is reviewed, the reply shows in this window if you're signed in.", "پس از بررسی، پاسخ برای کاربران واردشده در همین پنجره دیده می‌شود.")),
      btn("", L("إرسال بلاغ آخر", "Send another", "ارسال گزارش دیگر"), function () { done.hidden = true; form.hidden = false; body.focus(); }));
    mine = el("section", "rp-mine"); mine.hidden = true; mineList = el("ul", "rp-list"); mine.append(el("h3", "rp-mine-title", L("بلاغاتي السابقة", "My reports", "گزارش‌های من")), mineList);
    dlg.append(head, form, done, mine);
    dlg.addEventListener("click", function (e) { if (e.target === dlg && !body.value.trim()) close(); }); // لا نضيّع نصاً مكتوباً بلمسة خارج النافذة
    dlg.addEventListener("close", function () { if (location.hash === "#report") history.replaceState(null, "", location.pathname + location.search); });
    document.body.appendChild(dlg);
  }
  function say(text, kind) { msg.textContent = text || ""; msg.className = "rp-msg" + (kind ? " is-" + kind : ""); }
  function submit(e) {
    e.preventDefault();
    var text = body.value.trim();
    if (text.length < 5) { say(ERR.too_short, "error"); body.focus(); return; }
    send.disabled = true; say(L("جارٍ الإرسال…", "Sending…", "در حال ارسال…"));
    api("POST", "", { category: cat.value, body: text, contact: contact.value.trim(), page: location.pathname + location.search }).then(function (r) {
      send.disabled = false;
      if (!r.ok) return say(ERR[r.error] || ERR.network, "error");
      say(""); body.value = contact.value = ""; count.textContent = "0 / 2000"; form.hidden = true; done.hidden = false; done.querySelector(".rp-done-title").focus(); loadMine();
    });
  }
  function loadMine() {
    api("GET", "/mine").then(function (r) {
      mineList.replaceChildren(); mine.hidden = !(r.ok && r.items && r.items.length); // الزائر: بلا قائمة
      if (mine.hidden) return;
      r.items.forEach(function (it) {
        var li = el("li", "rp-item"), top = el("div", "rp-item-top"), ok = it.status === "done", c = CATS.filter(function (x) { return x[0] === it.category; })[0] || CATS[5];
        top.append(el("span", "rp-badge rp-" + (ok ? "done" : "open"), ok ? L("تمت المعالجة", "Done", "بررسی شد") : L("قيد المراجعة", "Open", "در حال بررسی")), el("span", "rp-meta", c[2] + " · " + when(it.created_at)));
        var p = el("p", "rp-item-body", it.body); p.dir = "auto"; li.append(top, p);
        if (it.note) { var rep = el("div", "rp-reply"), t = el("p", "rp-reply-text", it.note); t.dir = "auto"; rep.append(el("span", "rp-reply-label", L("رد الإدارة", "Reply", "پاسخ مدیریت")), t); li.appendChild(rep); }
        mineList.appendChild(li);
      });
    });
  }
  function open() {
    if (!dlg) build();
    form.hidden = false; done.hidden = true; say("");
    if (!dlg.open) dlg.showModal();
    loadMine();
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  window.IqReport = { open: open, close: close };
})();
