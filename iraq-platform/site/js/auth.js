/* js/auth.js — حساب الطالب ومزامنة المفضلة والتقدم بين الأجهزة (Cloudflare D1 عبر /api).
   بلا حساب يبقى كل شيء محلياً كما كان. مع الحساب: تُحفظ نسخة على الخادم وتُدمج عند الدخول. */
(function () {
  "use strict";
  var SYNC = ["ms.fav", "ms.read", "ms.last", "ms.exam", "ms.review", "ms.study", "ms.planner", "ms.tasks", "ms.focus"];
  var TKEY = "ms.sync.t"; // وقت آخر تعديل محلي لكل مفتاح
  var MS = window.MS || null;
  var user = null;
  var timer = null;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* لا شيء */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* لا شيء */ } }
  function notifyReaderTabs() {
    lsSet("iq.reader.session-change", Date.now() + ":" + Math.random());
  }
  /* الإشعارات: يُجدَّد الاشتراك مع الجلسة الجديدة (js/push.js)، وعند الخروج يختفي ما عُرض منها على الشاشة */
  function resetPush(close) {
    lsDel("iq.push.t");
    if (close && typeof navigator !== "undefined" && "serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then(function (r) {
      return r && r.getNotifications ? r.getNotifications().then(function (l) { l.forEach(function (n) { n.close(); }); }) : null;
    }).catch(function () { /* لا شيء */ });
  }
  function tmap() { try { return JSON.parse(lsGet(TKEY)) || {}; } catch (e) { return {}; } }
  function localVal(k) { var s = lsGet(k); if (s === null) return undefined; try { return JSON.parse(s); } catch (e) { return undefined; } }

  /* ---------- لمن بيانات هذا الجهاز؟ ----------
     ms.owner = صاحب البيانات المحفوظة هنا. عند الخروج، أو انتهاء الجلسة، أو دخول حساب آخر تُنقل بياناته إلى خزنة
     باسمه (iqv:<رقم الحساب>:) وتعود عند دخوله، فلا يراها من يستعمل الجهاز بعده ولا تختلط بحسابه.
     بيانات قارئ PDF معزولة وحدها في js/reader-storage.js.
     مفتاح جديد فيه محتوى للطالب ولا يُزامَن: ابدأه بـ iq.my. أو أضفه إلى MINE. */
  var OWNER = "ms.owner", VAULT = "iqv:", swapped = false;
  var MINE = /^(iq\.(my\.|msgdraft|sa\.idx\.|guide\.history$|dept$|stage$)|ms\.(ai|sem|notes|quizHistory|uploadCode|uploadCourse)$)/;
  function lsKeys(test) { var out = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (test(k)) out.push(k); } } catch (e) { /* لا شيء */ } return out; }
  function mineNow() {
    var known = SYNC.concat([TKEY, "iq.dept", "iq.stage"]);
    return known.filter(function (k) { return lsGet(k) !== null; }).concat(lsKeys(function (k) { return MINE.test(k) && known.indexOf(k) === -1; }));
  }
  function move(from, to) { // المفتاح يُحذف أولاً حتى لا نحتاج ضعف المساحة
    var v = lsGet(from); lsDel(from); lsSet(to, v);
  }
  function stash(id) { mineNow().forEach(function (k) { move(k, VAULT + id + ":" + k); }); }
  function unstash(id) {
    var pre = VAULT + id + ":", had = 0, times = null;
    lsKeys(function (k) { return k.indexOf(pre) === 0; }).forEach(function (k) {
      var to = k.slice(pre.length), guest = lsGet(to), v = lsGet(k);
      had++; lsDel(k);
      if (to === TKEY) { try { times = JSON.parse(v); } catch (e) { times = null; } return; }
      if (guest === null || SYNC.indexOf(to) === -1) { lsSet(to, v); return; }
      // كتب الزائر شيئاً بعد خروجه: يُضم، ويُعامل كأول مزامنة لهذا المفتاح حتى يُدمج مع نسخة الحساب
      try { lsSet(to, JSON.stringify(union(JSON.parse(guest), JSON.parse(v)))); } catch (e) { lsSet(to, v); }
      merged[to] = 1;
    });
    if (times) { Object.keys(merged).forEach(function (k) { delete times[k]; }); lsSet(TKEY, JSON.stringify(times)); }
    return had;
  }
  var merged = {};
  function own(u) {
    var cur = lsGet(OWNER), id = String(u.id);
    if (cur === id) return;
    if (cur) { stash(cur); swapped = true; }
    lsSet(OWNER, id);
    if (unstash(id)) swapped = true;
    notifyReaderTabs();
  }
  function disown() {
    var cur = lsGet(OWNER);
    if (!cur) return;
    stash(cur); lsDel(OWNER); swapped = true; notifyReaderTabs();
  }
  function tidy() { // ما تخبئه القائمة وصفحة المختبر عن صاحب الجلسة
    try { sessionStorage.removeItem("iq.nav.user"); sessionStorage.removeItem("ms.unread"); } catch (e) { /* محجوب */ }
    lsDel("iq.lab.ok");
    if (window.caches) caches.delete("ms-anatomy-1");
  }
  function stillMine() { return !!user && lsGet(OWNER) === String(user.id); }
  // دخل حساب آخر أو خرج صاحبه في تبويب ثانٍ: هذه الصفحة مرسومة ببياناته، فتُعاد
  if (window.addEventListener) window.addEventListener("storage", function (e) { if (e.key === OWNER && user && !stillMine()) location.reload(); });

  function api(method, path, body) {
    var opts = { method: method, credentials: "same-origin", headers: {} };
    if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["content-type"] = "application/json"; }
    return fetch("api/" + path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { status: res.status, data: data }; });
    }, function () { return { status: 0, data: { error: "network" } }; });
  }

  /* ---------- مزامنة ---------- */
  function applyLocal(k, v, t) {
    window.__msApplying = true; // حتى لا يُعاد رفع ما نزل للتو
    try { if (MS && MS.save) MS.save(k, v); else lsSet(k, JSON.stringify(v)); } finally { window.__msApplying = false; }
    var m = tmap(); m[k] = t; lsSet(TKEY, JSON.stringify(m));
  }

  function union(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) { return a.concat(b.filter(function (x) { return a.indexOf(x) === -1; })); }
    if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
      var out = {};
      Object.keys(a).forEach(function (k) { out[k] = a[k]; });
      Object.keys(b).forEach(function (k) { out[k] = k in out ? union(out[k], b[k]) : b[k]; });
      return out;
    }
    return b; // قيمة مفردة: نفضّل ما في الحساب
  }

  function push(items) {
    if (!stillMine()) return Promise.resolve({ status: 0, data: {} }); // تبدّل الحساب في تبويب آخر
    return api("PUT", "sync", { items: items, user: user.id });
  }

  function flush() {
    clearTimeout(timer); timer = null;
    if (!stillMine()) return Promise.resolve(false);
    var m = tmap(), items = {};
    SYNC.forEach(function (k) {
      var v = localVal(k);
      if (v !== undefined && m[k] && m[k] > (m.__pushed && m.__pushed[k] || 0)) items[k] = { v: v, t: m[k] };
    });
    if (!Object.keys(items).length) return Promise.resolve(true);
    return push(items).then(function (r) {
      if (r.status === 200) {
        var mm = tmap(); mm.__pushed = mm.__pushed || {};
        Object.keys(items).forEach(function (k) { mm.__pushed[k] = items[k].t; });
        lsSet(TKEY, JSON.stringify(mm));
      }
      return r.status === 200;
    });
  }

  function onSave(k) { // بلا إنترنت لا نعرف الجلسة، لكن صاحب الجهاز معروف: نسجّل وقت التعديل ليُرفع لاحقاً
    if (window.__msApplying || !lsGet(OWNER) || SYNC.indexOf(k) === -1) return;
    var m = tmap(); m[k] = Date.now(); lsSet(TKEY, JSON.stringify(m));
    clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  }
  if (MS) MS.onSave = onSave;

  function pull() {
    return api("GET", "sync").then(function (r) {
      if (r.status !== 200 || !r.data.data) return false;
      var server = r.data.data, m = tmap(), changed = false, up = {};
      SYNC.forEach(function (k) {
        var s = server[k], lv = localVal(k), lt = m[k] || 0;
        if (!s && lv === undefined) return;
        if (!s) { var t0 = lt || Date.now(); up[k] = { v: lv, t: t0 }; return; }
        if (lv === undefined) { applyLocal(k, s.v, s.t); changed = true; return; }
        if (!lt) { // أول مزامنة لهذا الجهاز: ندمج ولا نضيّع شيئاً
          var merged = union(s.v, lv);
          var now = Date.now();
          if (JSON.stringify(merged) !== JSON.stringify(lv)) changed = true;
          applyLocal(k, merged, now);
          up[k] = { v: merged, t: now };
        } else if (s.t > lt) { applyLocal(k, s.v, s.t); changed = true; }
        else if (lt > s.t) { up[k] = { v: lv, t: lt }; }
      });
      var p = Object.keys(up).length ? push(up).then(function (res) {
        if (res.status === 200) {
          var mm = tmap(); mm.__pushed = mm.__pushed || {};
          Object.keys(up).forEach(function (k) { mm.__pushed[k] = up[k].t; if (!mm[k]) mm[k] = up[k].t; });
          lsSet(TKEY, JSON.stringify(mm));
        }
      }) : Promise.resolve();
      return p.then(function () { return changed; });
    });
  }

  /* ---------- الرأس: الزائر يرى «تسجيل الدخول»، وصاحب الحساب قائمة قصيرة (ملفه وخروجه) ---------- */
  var LANG = "ar"; try { LANG = JSON.parse(lsGet("ms.lang")) || "ar"; } catch (e) { /* العربية */ }
  function L(ar, en, fa) { return LANG === "en" ? en : LANG === "fa" ? fa : ar; }
  function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function paintHeader() {
    var box = document.querySelector(".header-actions");
    if (!box || document.getElementById("accountBtn")) return;
    if (!user) {
      var a = make("a", "btn btn-secondary btn-sm", "تسجيل الدخول");
      a.id = "accountBtn";
      a.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
      box.insertBefore(a, box.firstChild);
      return;
    }
    var css = make("link"); css.rel = "stylesheet"; css.href = "css/account.css?v=1"; document.head.appendChild(css);
    var wrap = make("div", "acct"), btn = make("button", "acct-btn"), menu = make("div", "acct-menu"), face = make("span", "acct-face"), label = make("span", "acct-name");
    wrap.setAttribute("data-i18n-skip", "");
    btn.id = "accountBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "accountMenu");
    menu.id = "accountMenu"; menu.hidden = true;
    var who = make("p", "acct-who"), strong = make("strong", ""), sub = make("small", "", user.email || user.login || "");
    sub.dir = "ltr"; who.appendChild(strong); who.appendChild(sub); menu.appendChild(who);
    function link(text, href) { var x = make("a", "", text); x.href = href; menu.appendChild(x); }
    link(L("الملف الشخصي", "Profile", "نمایه"), "profile.html");
    link(L("الدخول والأمان", "Sign-in and security", "ورود و امنیت"), "profile.html#security");
    var out = make("button", "acct-out", L("تسجيل الخروج", "Sign out", "خروج")), msg = make("p", "acct-msg"); out.type = "button"; msg.setAttribute("role", "status");
    out.addEventListener("click", function () {
      out.disabled = true; msg.textContent = "";
      MSAuth.logout().then(function () { location.href = "login.html"; }, function () {
        out.disabled = false; msg.textContent = L("تعذّر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.", "Could not sign out. Check your connection and try again.", "خروج انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.");
      });
    });
    menu.appendChild(out); menu.appendChild(msg);
    function show(on) { menu.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (on) menu.querySelector("a").focus(); }
    btn.addEventListener("click", function () { show(menu.hidden); });
    document.addEventListener("click", function (e) { if (!menu.hidden && !wrap.contains(e.target)) show(false); });
    wrap.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { show(false); btn.focus(); } });
    wrap.addEventListener("focusout", function (e) { if (!menu.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget)) show(false); });
    function paint(name, photo) {
      strong.textContent = name; label.textContent = name.split(" ")[0];
      btn.setAttribute("aria-label", L("حسابي: ", "My account: ", "حساب من: ") + name);
      face.textContent = photo ? "" : name.trim().charAt(0).toUpperCase();
      if (photo) { var im = make("img"); im.alt = ""; im.src = photo; im.onerror = function () { im.remove(); face.textContent = name.trim().charAt(0).toUpperCase(); }; face.appendChild(im); }
    }
    paint(user.name || L("حسابي", "Account", "حساب"), "");
    btn.appendChild(face); btn.appendChild(label); wrap.appendChild(btn); wrap.appendChild(menu);
    box.insertBefore(wrap, box.firstChild);
    api("GET", "profile/public").then(function (r) {
      if (r.status === 200) paint(r.data.display_name || user.name, r.data.has_avatar ? "api/avatar/" + user.id + "?v=" + r.data.updated_at : "");
    });
  }

  window.MSAuth = {
    api: api,
    user: function () { return user; },
    me: function () {
      return api("GET", "auth/me").then(function (r) {
        user = r.status === 200 ? r.data.user : null;
        if (user) own(user);
        else if (r.status === 401) disown(); // انتهت الجلسة: لا تبقى بيانات صاحبها لمن يستعمل الجهاز بعده
        return user;
      });
    },
    afterLogin: function (u) { user = u; own(u); resetPush(false); notifyReaderTabs(); },
    deleteAccount: function (password) {
      return api("POST", "auth/delete", { confirm: "DELETE", password: password }).then(function (r) {
        if (r.status !== 200) throw new Error(r.data.error || "delete_failed");
        var pre = user ? VAULT + user.id + ":" : "";
        resetPush(true);
        mineNow().concat(pre ? lsKeys(function (k) { return k.indexOf(pre) === 0; }) : [], [OWNER]).forEach(lsDel);
        tidy();
        user = null; notifyReaderTabs();
      });
    },
    logout: function () {
      return flush().then(function (saved) {
        return api("POST", "auth/logout").then(function (r) {
          if (r.status !== 200 || !r.data.ok) throw new Error("logout_failed");
          // ما وصل إلى الحساب لا يبقى على الجهاز؛ وما لم يُرفع (انقطع الاتصال) يبقى في خزنة صاحبه
          if (saved) SYNC.concat([TKEY]).forEach(lsDel);
          tidy();
          resetPush(true); disown(); mineNow().forEach(lsDel); // حتى لو تعذّرت الكتابة في الخزنة لا يبقى شيء
          user = null; notifyReaderTabs();
        });
      });
    }
  };

  // صفحة الدخول تدير نفسها (js/login.js)
  if (/\/(login|admin|announce)(\.html)?$/.test(location.pathname)) return;

  MSAuth.me().then(function () {
    if (swapped) { location.reload(); return; } // رُسمت الصفحة ببيانات صاحبها السابق
    paintHeader();
    if (!user) return;
    if (!window.IqActivity) { var act = make("script"); act.src = "js/activity.js?v=1"; document.head.appendChild(act); }
    pull().then(function (changed) {
      var guard = "ms.sync.reloaded";
      var did = false; try { did = sessionStorage.getItem(guard) === "1"; } catch (e) { /* لا شيء */ }
      if (changed && !did) { try { sessionStorage.setItem(guard, "1"); } catch (e) { /* لا شيء */ } location.reload(); }
    });
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
})();
