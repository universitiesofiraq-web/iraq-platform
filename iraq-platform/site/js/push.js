/* js/push.js — إشعارات الهاتف: التفعيل بضغطة من الطالب، والتفضيلات، وتجديد الاشتراك بصمت.
   IqPush.mount(el) يرسم لوحة التفضيلات. الاشتراك مربوط بالحساب وبجلسته في الخادم: الخروج يوقف الإرسال.
   localStorage: iq.push.uid صاحب الاشتراك على هذا الجهاز، وiq.push.t آخر تجديد (يمسحه auth.js عند الدخول والخروج). */
(function () {
  "use strict";
  if (window.IqPush) return;
  var lang = (window.I18N && window.I18N.lang) || "ar";
  try { if (!window.I18N) lang = JSON.parse(localStorage.getItem("ms.lang")) || "ar"; } catch (e) { /* العربية */ }
  function L(ar, en, fa) { return lang === "en" ? en : lang === "fa" ? fa : ar; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* لا شيء */ } return null; }
  function api(method, path, body) {
    var o = { method: method, credentials: "same-origin", cache: "no-store", headers: {} };
    if (body !== undefined) { o.body = JSON.stringify(body); o.headers["content-type"] = "application/json"; }
    return fetch("/api/" + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, data: d }; }); }, function () { return { status: 0, data: {} }; });
  }
  var KINDS = [
    ["lecture", L("المحاضرات الجديدة", "New lectures", "درس‌های جدید"), L("ملف جديد في مواد مرحلتك", "A new file in your stage's subjects", "فایل جدید در درس‌های مرحلهٔ شما")],
    ["announcement", L("التبليغات", "Announcements", "اطلاعیه‌ها"), L("من ممثل مرحلتك وإدارة المنصة", "From your representative and the platform", "از نمایندهٔ مرحله و مدیریت سامانه")],
    ["exam", L("الامتحانات", "Exams", "امتحان‌ها"), L("امتحان جديد أو تغيير في موعده", "A new exam or a changed date", "امتحان جدید یا تغییر زمان آن")],
    ["timetable", L("الجدول الدراسي", "Timetable", "برنامهٔ درسی"), L("تغيير في جدول مرحلتك", "A change in your stage's timetable", "تغییر در برنامهٔ مرحلهٔ شما")],
    ["message", L("الرسائل", "Messages", "پیام‌ها"), L("رسالة خاصة أو رد عليك", "A private message or a reply to you", "پیام خصوصی یا پاسخ به شما")],
    ["grade", L("الدرجات", "Grades", "نمره‌ها"), L("عند نشر درجاتك، بلا ذكر الدرجة", "When your grades are published; the grade is not shown", "هنگام انتشار نمره‌ها، بدون نمایش نمره")]
  ];

  /* ---------- حالة الجهاز ---------- */
  var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var installed = navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  var supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  function bytes(s) { var b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function b64(buf) { var s = "", a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function registration() {
    return navigator.serviceWorker.register("/sw.js").then(function () {
      return Promise.race([navigator.serviceWorker.ready, new Promise(function (_, no) { setTimeout(function () { no(new Error("sw")); }, 15000); })]);
    });
  }
  function current() {
    if (!supported) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration("/").then(function (r) { return r ? r.pushManager.getSubscription() : null; }).catch(function () { return null; });
  }
  function save(sub, uid) {
    return api("POST", "push/subscribe", { endpoint: sub.endpoint, keys: { p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")) } }).then(function (r) {
      if (r.status !== 200) throw new Error(r.data.error || "network");
      ls("iq.push.uid", String(uid)); ls("iq.push.t", String(Date.now()));
    });
  }
  function subscribe(key, uid) {
    return registration().then(function (reg) {
      return reg.pushManager.getSubscription().then(function (old) {
        // مفتاح الخادم تغيّر: الاشتراك القديم لا يصلح
        if (old && old.options && old.options.applicationServerKey && b64(old.options.applicationServerKey) !== key) return old.unsubscribe().then(function () { return null; });
        return old;
      }).then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); });
    }).then(function (sub) { return save(sub, uid); });
  }
  /* يُستدعى من ضغطة زر مباشرة: طلب الإذن أول ما يحدث (شرط سفاري) */
  function enable(key, uid) {
    return Promise.resolve(Notification.requestPermission()).then(function (p) {
      if (p !== "granted") throw new Error(p === "denied" ? "denied" : "dismissed");
      return subscribe(key, uid);
    });
  }
  function disable() {
    return current().then(function (sub) {
      ls("iq.push.uid", null); ls("iq.push.t", null);
      if (!sub) return null;
      return api("POST", "push/unsubscribe", { endpoint: sub.endpoint }).then(function () { return sub.unsubscribe(); });
    });
  }

  /* ---------- بصمت: تجديد الاشتراك، وإكمال الطابور ---------- */
  function background() {
    var uid = ls("iq.push.uid");
    if (!uid || !supported || Notification.permission !== "granted") return;
    var now = Date.now(), last = Number(ls("iq.push.t")) || 0;
    if (now - last > 86400000) {
      api("GET", "auth/me").then(function (r) {
        var u = r.status === 200 && r.data.user;
        if (!u) return null;
        if (String(u.id) !== uid) return disable(); // حساب آخر على الجهاز نفسه: لا يرث اشتراك غيره، ويفعّله بنفسه
        return api("GET", "push/key").then(function (k) { return k.data.ready ? subscribe(k.data.publicKey, u.id) : null; });
      }).catch(function () { /* المحاولة في الفتح التالي */ });
    } else if (now - (Number(ls("iq.push.d")) || 0) > 300000) {
      ls("iq.push.d", String(now));
      api("POST", "push/drain", {}).then(function (r) { if (r.data.more) return api("POST", "push/drain", {}); });
    }
  }
  if (document.readyState === "complete") setTimeout(background, 3000); else window.addEventListener("load", function () { setTimeout(background, 3000); });

  /* ---------- لوحة التفضيلات ---------- */
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function css() {
    if (document.querySelector('link[href*="css/push.css"]')) return;
    var l = h("link"); l.rel = "stylesheet"; l.href = "/css/push.css?v=1"; document.head.appendChild(l);
  }
  function mount(el) {
    css();
    el.classList.add("iqp"); el.setAttribute("data-i18n-skip", "");
    el.replaceChildren(h("div", "iqp-skel"), h("div", "iqp-skel"));
    el.setAttribute("aria-busy", "true");
    return Promise.all([api("GET", "push/key"), api("GET", "auth/me"), current()]).then(function (a) {
      var key = a[0], me = a[1].status === 200 ? a[1].data.user : null, sub = a[2];
      el.removeAttribute("aria-busy");
      if (key.status !== 200 || a[1].status === 0 || a[1].status >= 500) return retry(el);
      if (!key.data.ready) return note(el, L("الإشعارات غير متاحة حالياً", "Notifications are not available yet", "اعلان‌ها هنوز در دسترس نیست"), L("لم تُفعَّل على المنصة بعد. ستجد كل جديد داخل الموقع.", "They have not been switched on yet. Everything new is still in the site.", "هنوز فعال نشده است. همهٔ تازه‌ها داخل سایت هست."));
      if (!me) { var n = note(el, L("سجّل الدخول لتصلك الإشعارات", "Sign in to get notifications", "برای دریافت اعلان وارد شوید"), L("الإشعارات خاصة بمرحلتك، لذلك تحتاج حسابك.", "Notifications follow your stage, so they need your account.", "اعلان‌ها بر اساس مرحلهٔ شماست و به حساب نیاز دارد.")); var l = h("a", "iqp-btn is-main", L("تسجيل الدخول", "Sign in", "ورود")); l.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); n.appendChild(l); return null; }
      return api("GET", "push/prefs").then(function (p) {
        if (p.status !== 200) return retry(el);
        draw(el, { key: key.data.publicKey, uid: me.id, on: !!sub && supported && Notification.permission === "granted" && ls("iq.push.uid") === String(me.id), p: p.data });
      });
    });
  }
  function note(el, title, text) { var b = h("div", "iqp-card"); b.append(h("h3", "", title), h("p", "", text)); el.replaceChildren(b); return b; }
  function retry(el) {
    var b = note(el, L("تعذّر التحميل", "Could not load", "بارگیری نشد"), L("تحقق من الإنترنت ثم حاول مرة أخرى.", "Check your connection and try again.", "اینترنت را بررسی و دوباره تلاش کنید."));
    var t = h("button", "iqp-btn", L("إعادة المحاولة", "Try again", "تلاش دوباره")); t.type = "button"; t.onclick = function () { mount(el); }; b.appendChild(t);
  }
  function sw(label, hint, on, change) {
    var row = h("label", "iqp-row"), t = h("span", "iqp-t"), i = h("input"); i.type = "checkbox"; i.setAttribute("role", "switch"); i.checked = on;
    t.appendChild(h("strong", "", label)); if (hint) t.appendChild(h("small", "", hint));
    i.onchange = function () { i.disabled = true; change(i.checked).then(function (ok) { if (!ok) i.checked = !i.checked; i.disabled = false; }); };
    row.append(t, i); return row;
  }
  function draw(el, s) {
    var card = h("section", "iqp-card"), msg = h("p", "iqp-msg"); msg.setAttribute("role", "status");
    function say(t, bad) { msg.textContent = t; msg.classList.toggle("is-bad", !!bad); }
    card.appendChild(h("h3", "", s.on ? L("الإشعارات تصل إلى هذا الجهاز", "This device gets notifications", "اعلان‌ها به این دستگاه می‌رسد") : L("إشعارات على هذا الجهاز", "Notifications on this device", "اعلان روی این دستگاه")));
    if (s.on) {
      card.appendChild(h("p", "", L("تصلك حتى والموقع مغلق. عند تسجيل الخروج تتوقف تلقائياً.", "They arrive even when the site is closed, and stop when you sign out.", "حتی با سایت بسته می‌رسد و با خروج از حساب متوقف می‌شود.")));
      var acts = h("div", "iqp-acts"), test = h("button", "iqp-btn", L("إرسال إشعار تجريبي", "Send a test", "ارسال اعلان آزمایشی")), off = h("button", "iqp-btn is-quiet", L("إيقافها على هذا الجهاز", "Turn off on this device", "خاموش‌کردن در این دستگاه"));
      test.type = off.type = "button";
      test.onclick = function () {
        test.disabled = true;
        api("POST", "push/test", {}).then(function (r) {
          test.disabled = false;
          if (r.status === 429) return say(L("انتظر نصف دقيقة ثم أعد المحاولة.", "Wait half a minute and try again.", "نیم دقیقه صبر کنید و دوباره تلاش کنید."), true);
          if (r.status === 200 && r.data.sent) return say(L("أُرسل. إن لم يظهر خلال دقيقة فافحص إعدادات الإشعارات في جهازك.", "Sent. If it doesn't show within a minute, check your device's notification settings.", "ارسال شد. اگر تا یک دقیقه دیده نشد، تنظیمات اعلان دستگاه را بررسی کنید."));
          say(L("لم يُرسل. أوقف الإشعارات ثم فعّلها من جديد.", "Not sent. Turn notifications off and on again.", "ارسال نشد. اعلان‌ها را خاموش و دوباره روشن کنید."), true);
        });
      };
      off.onclick = function () { off.disabled = true; disable().catch(function () {}).then(function () { mount(el); }); };
      acts.append(test, off); card.append(acts, msg);
    } else if (ios && !installed) {
      card.appendChild(h("p", "", L("على iPhone وiPad تعمل الإشعارات بعد إضافة الموقع إلى الشاشة الرئيسية:", "On iPhone and iPad, notifications work after you add the site to the Home Screen:", "در آیفون و آیپد، پس از افزودن سایت به صفحهٔ اصلی کار می‌کند:")));
      var ol = h("ol", "iqp-steps");
      [L("افتح الموقع في سفاري واضغط زر المشاركة.", "Open the site in Safari and tap Share.", "سایت را در سافاری باز کنید و دکمهٔ اشتراک‌گذاری را بزنید."), L("اختر «إضافة إلى الشاشة الرئيسية».", "Choose “Add to Home Screen”.", "«افزودن به صفحهٔ اصلی» را انتخاب کنید."), L("افتح دفعتنا من أيقونتها، وعُد إلى هذه الصفحة لتفعيل الإشعارات.", "Open the site from its icon and return to this page to turn them on.", "سایت را از نمادش باز کنید و برای فعال‌سازی به همین صفحه برگردید.")].forEach(function (t) { ol.appendChild(h("li", "", t)); });
      card.append(ol, h("p", "iqp-small", L("يلزم الإصدار 16.4 من النظام أو أحدث.", "Needs iOS 16.4 or later.", "به نسخهٔ ۱۶٫۴ یا بالاتر نیاز دارد.")));
    } else if (!supported) {
      card.appendChild(h("p", "", L("هذا المتصفح لا يدعم الإشعارات. جرّب متصفحاً أحدث.", "This browser does not support notifications. Try a newer one.", "این مرورگر از اعلان پشتیبانی نمی‌کند. مرورگر جدیدتری را امتحان کنید.")));
    } else if (Notification.permission === "denied") {
      card.appendChild(h("p", "", L("الإشعارات محظورة لهذا الموقع. افتح إعدادات الموقع في المتصفح (أو إعدادات الجهاز)، واسمح بالإشعارات، ثم أعد فتح الصفحة.", "Notifications are blocked for this site. Allow them in the browser's site settings (or your device's settings), then reopen this page.", "اعلان‌ها برای این سایت مسدود است. در تنظیمات سایت مرورگر (یا دستگاه) اجازه دهید و صفحه را دوباره باز کنید.")));
    } else {
      card.appendChild(h("p", "", L("يصلك الجديد في مرحلتك وحدها، حتى والموقع مغلق. يمكنك إيقافها متى شئت.", "Get what's new in your own stage, even when the site is closed. Turn them off any time.", "تازه‌های مرحلهٔ خودتان، حتی با سایت بسته. هر وقت خواستید خاموش کنید.")));
      var on = h("button", "iqp-btn is-main", L("تفعيل الإشعارات", "Turn on notifications", "فعال‌کردن اعلان‌ها")); on.type = "button";
      on.onclick = function () {
        on.disabled = true; say("");
        enable(s.key, s.uid).then(function () { mount(el); }, function (e) {
          on.disabled = false;
          if (e.message === "denied") return mount(el);
          say(e.message === "dismissed" ? L("لم يُعطَ الإذن. اضغط الزر مرة أخرى واختر «السماح».", "Permission wasn't given. Tap again and choose Allow.", "اجازه داده نشد. دوباره بزنید و «اجازه» را انتخاب کنید.") : L("تعذّر التفعيل. تحقق من الإنترنت ثم حاول مرة أخرى.", "Couldn't turn them on. Check your connection and try again.", "فعال نشد. اینترنت را بررسی و دوباره تلاش کنید."), true);
        });
      };
      card.append(on, msg);
    }
    el.replaceChildren(card);
    if (!s.on && !s.p.devices) return;

    /* الأنواع والمواد: للحساب كله */
    var kinds = Object.assign({}, s.p.kinds), muted = (s.p.muted_subjects || []).slice(), box = h("section", "iqp-card"), out = h("p", "iqp-msg"); out.setAttribute("role", "status");
    function put() {
      return api("POST", "push/prefs", { kinds: kinds, muted_subjects: muted }).then(function (r) {
        var ok = r.status === 200; out.classList.toggle("is-bad", !ok);
        out.textContent = ok ? L("حُفظ.", "Saved.", "ذخیره شد.") : L("لم يُحفظ. حاول مرة أخرى.", "Not saved. Try again.", "ذخیره نشد. دوباره تلاش کنید."); return ok;
      });
    }
    box.append(h("h3", "", L("ما الذي يصلك؟", "What should reach you?", "چه چیزی برسد؟")), h("p", "", L("يسري على كل أجهزتك.", "Applies to all your devices.", "برای همهٔ دستگاه‌های شما.")));
    KINDS.forEach(function (k) { box.appendChild(sw(k[1], k[2], kinds[k[0]] !== false, function (v) { kinds[k[0]] = v; return put().then(function (ok) { if (!ok) kinds[k[0]] = !v; return ok; }); })); });
    box.appendChild(out); el.appendChild(box);
    var subs = s.p.subjects || [];
    if (subs.length) {
      var d = h("details", "iqp-card iqp-subs"), sum = h("summary", "", L("اختيار المواد", "Choose subjects", "انتخاب درس‌ها")); d.appendChild(sum);
      d.appendChild(h("p", "", L("أوقف مادة لا تريد إشعارات محاضراتها.", "Turn off a subject whose lectures you don't want to hear about.", "درسی را که اعلانش را نمی‌خواهید خاموش کنید.")));
      subs.forEach(function (x) {
        d.appendChild(sw(lang === "ar" ? x.name_ar : x.name_en || x.name_ar, "", muted.indexOf(x.id) < 0, function (v) {
          var before = muted.slice(); muted = muted.filter(function (i) { return i !== x.id; }); if (!v) muted.push(x.id);
          return put().then(function (ok) { if (!ok) muted = before; return ok; });
        }));
      });
      el.appendChild(d);
    }
  }
  window.IqPush = { mount: mount, disable: disable, supported: supported };
})();
