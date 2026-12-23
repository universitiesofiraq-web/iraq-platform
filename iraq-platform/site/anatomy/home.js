/* home.js — رئيسية «مختبر التشريح» وصفحة المنطقة (طبقة المنصة).
   تُرسم داخل #app فوق شاشة «الجسم» في اللعبة، وبياناتها كلها من window.__mxLab (تعديل في patches.json).
   الوضع الليلي يتبع إعداد الموقع (ms.theme)، وشاشة التدريب لها إعدادها الخاص. زر رجوع المتصفح يعمل: تدريب ← منطقة ← الرئيسية. */
(function () {
  "use strict";
  var X = window.MXL || { lang: "ar", N: {}, count: function (n, a, b, c, d) { return n + " " + d; } };
  var ar = X.lang === "ar", en = X.lang === "en";
  var D = {
    ar: { title: "مختبر التشريح", sub: "تعلّم الأسماء على نماذج حقيقية", back: "العودة إلى دفعتنا", up: "كل المناطق", ai: "مساعد التشريح", cont: "تابع من حيث توقفت", go: "تابع التدريب", find: "ابحث بالإنجليزية أو العربية…", findL: "ابحث عن عظم أو عضلة أو عصب", pick: "اختر منطقة", all: "الكل", daily: "عظم اليوم", dailyS: "خمسة عظام من الذاكرة", none: "لا نتائج. جرّب الاسم الإنجليزي.", stars: "النجوم", of: "من", topics: "المواضيع", res: "النتائج" },
    en: { title: "Anatomy Lab", sub: "Learn the names on real models", back: "Back to Dafaatna", up: "All regions", ai: "Anatomy assistant", cont: "Pick up where you left off", go: "Continue", find: "Search bones, muscles, nerves…", findL: "Search for a bone, muscle or nerve", pick: "Choose a region", all: "All", daily: "Bone of the day", dailyS: "Five bones from memory", none: "Nothing found.", stars: "Stars", of: "of", topics: "Topics", res: "Results" },
    fa: { title: "آزمایشگاه آناتومی", sub: "نام‌ها را روی مدل‌های واقعی یاد بگیرید", back: "بازگشت به سکو", up: "همه نواحی", ai: "دستیار آناتومی", cont: "ادامه از جایی که بودید", go: "ادامه تمرین", find: "جستجو به انگلیسی…", findL: "جستجوی استخوان، عضله یا عصب", pick: "یک ناحیه انتخاب کنید", all: "همه", daily: "استخوان روز", dailyS: "پنج استخوان از حفظ", none: "نتیجه‌ای نیست.", stars: "ستاره‌ها", of: "از", topics: "موضوعات", res: "نتایج" }
  }[X.lang];
  var SYS = ["bones", "landmarks", "joints", "muscles", "vessels", "nerves", "organs"];
  var SYSN = { ar: X.N, en: { bones: "Bones", landmarks: "Landmarks", joints: "Joints", muscles: "Muscles", vessels: "Vessels", nerves: "Nerves", organs: "Organs" }, fa: { bones: "استخوان‌ها", landmarks: "برجستگی‌ها", joints: "مفاصل", muscles: "عضلات", vessels: "عروق", nerves: "اعصاب", organs: "اندام‌ها" } }[X.lang];
  var PIC = { c_head: "skull-0", c_neuro: "brain-0", c_spine: "spine-0", c_thorax: "heart-0", c_arm: "joints_arm-0", c_abdomen: "organs-0", c_pelvis: "pelvis-0", c_leg: "att_leg-0", c_body: "skeleton-0" };

  function nm(s) { return ar && X.N[s] || s; }
  function lv(n) { return ar ? X.count(n, "مستوى واحد", "مستويان", "مستويات", "مستوى") : en ? n + (n === 1 ? " level" : " levels") : n + " سطح"; }
  function names(n) { return ar ? X.count(n, "اسم واحد", "اسمان", "أسماء", "اسماً") : en ? n + " names" : n + " نام"; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === "button") e.type = "button"; return e; }
  function put(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function eng(s, shown) { if (s === shown) return null; var e = el("bdi", "mxh-en", s); e.lang = "en"; e.dir = "ltr"; return e; }
  function dark() { try { return JSON.parse(localStorage.getItem("ms.theme")) === "dark"; } catch (e) { return false; } }
  function pic(name) {
    var b = el("span", "mxh-pic"), i = el("img"); i.alt = ""; i.loading = "lazy"; i.decoding = "async";
    i.src = "/anatomy/game/thumbs/" + name + (dark() ? "" : "l") + ".webp"; i.onerror = function () { i.remove(); }; return put(b, i);
  }
  function stars(a) { var got = a.filter(Boolean).length, s = el("span", "mxh-st"); s.setAttribute("role", "img"); s.setAttribute("aria-label", D.stars + " " + got + " " + D.of + " 3");
    a.forEach(function (x) { s.appendChild(el("i", x ? "on" : "", "★")); }); return s; }
  function bar(p) { var b = el("span", "mxh-bar"), u = el("i"); u.style.setProperty("--p", p); return put(b, u); }

  var app, box, body, titleB, subB, backA, upB, data = [], view = null, sys = "", words = null, q = "";
  function levelsOf(r) { var o = []; r.secs.forEach(function (s) { s.topics.forEach(function (t) { o = o.concat(t.lv); }); }); return o; }
  function done(l) { return l.reduce(function (a, x) { return a + x.stars.filter(Boolean).length; }, 0) / (l.length * 3 || 1); }

  function build() {
    box = el("section", "mxh"); box.id = "mxHome"; box.lang = X.lang; box.dir = en ? "ltr" : "rtl"; box.hidden = true;
    var h = el("header", "mxh-hd"), t = el("div", "mxh-ht");
    backA = document.getElementById("mxBack"); backA.className = "mxh-rb"; backA.textContent = ""; backA.setAttribute("aria-label", D.back); backA.appendChild(el("span", "mxh-chev", "‹"));
    upB = el("button", "mxh-rb"); upB.setAttribute("aria-label", D.up); upB.appendChild(el("span", "mxh-chev", "‹")); upB.addEventListener("click", function () { history.back(); });
    titleB = el("h1"); titleB.tabIndex = -1; subB = el("p");
    var ai = el("button", "mxh-rb mxh-ai", "✦"); ai.setAttribute("aria-label", D.ai); ai.addEventListener("click", function () { if (window.__mxAsk) window.__mxAsk(); });
    put(h, backA, upB, put(t, titleB, subB), ai);
    body = el("div", "mxh-body");
    put(box, put(el("div", "mxh-in"), h, body)); app.appendChild(box);
  }

  function open(g, l) { try { localStorage.setItem("ms.labOpened", "1"); history.pushState({ mx: "play", r: view }, ""); } catch (e) {} __mxLab.open(g, l); }
  function goRegion(id) { try { history.pushState({ mx: "region", r: id }, ""); } catch (e) {} view = id; sys = ""; draw(true); }

  function levelRow(x, inTopic) {
    var b = el("button", "mxh-lv"), t = el("span", "mxh-tx"), shown = nm(x.name), top = nm(x.topic);
    var title = inTopic ? shown : (x.name.toLowerCase() === x.topic.toLowerCase() ? shown : top + " · " + shown);
    put(t, el("b", "", title), eng(inTopic ? x.name : x.topic + " · " + x.name, title), put(el("span", "mxh-mt"), el("span", "", names(x.n)), stars(x.stars)));
    b.dataset.g = x.g; b.dataset.l = x.l; b.addEventListener("click", function () { open(x.g, x.l); });
    return put(b, pic(x.g + "-" + x.l), t);
  }
  function topicRow(t) {
    if (t.lv.length === 1) return levelRow(t.lv[0]);
    var d = el("details", "mxh-tp"), s = el("summary", "mxh-lv"), x = el("span", "mxh-tx"), shown = nm(t.name), p = done(t.lv);
    var fin = t.lv.filter(function (l) { return l.stars[0]; }).length;
    put(x, el("b", "", shown), eng(t.name, shown), put(el("span", "mxh-mt"), el("span", "", lv(t.lv.length)), el("span", "", fin ? "✓ " + fin + "/" + t.lv.length : "")), p ? bar(p) : null);
    d.dataset.g = t.g; put(d, put(s, pic(t.g + "-" + t.lv[0].l), x, el("span", "mxh-dn", "⌄")));
    d.addEventListener("toggle", function () { if (d.open && d.children.length < 2) { var u = el("div", "mxh-sub"); t.lv.forEach(function (l) { u.appendChild(levelRow(l, true)); }); d.appendChild(u); } });
    return d;
  }

  function drawHome() {
    var L = __mxLab.last(), c;
    titleB.textContent = D.title; subB.textContent = D.sub; subB.dir = "auto";
    var opened = false; try { opened = localStorage.getItem("ms.labOpened") === "1"; } catch (e) {}
    if (L && (L.played || opened)) {
      var topic = nm(L.topic), name = nm(L.name), shown = L.topic === L.name ? topic : topic + " · " + name;
      c = el("button", "mxh-cont"); c.addEventListener("click", function () { open(L.g, L.l); });
      put(c, put(el("span", "mxh-ct"), el("small", "", D.cont), el("b", "", shown), eng(L.topic + " · " + L.name, shown), el("span", "mxh-cta", D.go)));
      var i = el("img"); i.alt = ""; i.src = "/anatomy/game/thumbs/" + L.g + "-" + L.l + ".webp"; i.onerror = function () { i.remove(); }; c.appendChild(i); body.appendChild(c);
    }
    var f = el("div", "mxh-sr"), n = el("input"), out = el("div", "mxh-out"), rest = el("div", "mxh-rest");
    n.type = "search"; n.placeholder = D.find; n.setAttribute("aria-label", D.findL); n.autocomplete = "off"; n.spellcheck = false; n.value = q;
    n.addEventListener("input", function () { q = n.value; search(out, rest); });
    n.addEventListener("keydown", function (e) { e.stopPropagation(); }); n.addEventListener("keyup", function (e) { e.stopPropagation(); });
    put(body, put(f, el("span", "mxh-lens", "⌕"), n), out, rest);
    rest.appendChild(el("h2", "", D.pick));
    var g = el("div", "mxh-grid");
    data.forEach(function (r) {
      var l = levelsOf(r), b = el("button", "mxh-rg"), shown = nm(r.name), p = done(l); b.dataset.r = r.id;
      put(b, pic(PIC[r.id] || l[0].g + "-" + l[0].l), el("b", "", shown), eng(r.name, shown), put(el("span", "mxh-mt"), el("span", "", lv(l.length)), el("span", "", p ? Math.max(1, Math.round(p * 100)) + "%" : "")), bar(p));
      b.addEventListener("click", function () { goRegion(r.id); }); g.appendChild(b);
    });
    var dl = el("button", "mxh-lv mxh-daily"); put(dl, el("span", "mxh-ico", "◎"), put(el("span", "mxh-tx"), el("b", "", D.daily), el("small", "", D.dailyS)));
    dl.addEventListener("click", function () { var b = document.getElementById("dailyBtn"); if (b) { try { history.pushState({ mx: "play", r: null }, ""); } catch (e) {} b.click(); } });
    put(rest, g, dl);
    if (q) search(out, rest);
  }
  function norm(s) { return String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").trim(); }
  function search(out, rest) {
    var k = norm(q); out.textContent = ""; rest.hidden = k.length > 1; if (k.length < 2) return;
    var by = {}, hits = [], seen = {};
    data.forEach(function (r) { levelsOf(r).forEach(function (x) { by[x.g + "/" + x.l] = by[x.g + "/" + x.l] || x; }); });
    function hit(x, w, score) { var id = x.g + "/" + x.l + "/" + (w || ""); if (!seen[id]) { seen[id] = 1; hits.push([score, x, w]); } }
    words = words || __mxLab.words();
    words.forEach(function (w) { var s = norm(w[0]), i = s.indexOf(k), x = by[w[1] + "/" + w[2]]; if (i >= 0 && x) hit(x, w[0], i === 0 ? 0 : s[i - 1] === " " ? 1 : 3); });
    Object.keys(by).forEach(function (id) { var x = by[id]; if (norm(nm(x.name) + " " + nm(x.topic) + " " + x.name + " " + x.topic).indexOf(k) >= 0) hit(x, "", 2); });
    hits.sort(function (a, b) { return a[0] - b[0]; });
    out.appendChild(el("h2", "", hits.length ? D.res : D.none));
    var one = {}; // البنية نفسها في أكثر من مستوى تظهر مرة واحدة
    hits.filter(function (h) { if (!h[2]) return true; if (one[h[2]]) return false; return one[h[2]] = true; }).slice(0, 24).forEach(function (h) {
      var row = levelRow(h[1]); if (h[2]) { var b = row.querySelector("b"), e = row.querySelector(".mxh-en"), was = b.textContent; b.textContent = h[2]; b.lang = "en"; b.dir = "ltr"; if (e) { e.textContent = was; e.lang = X.lang; e.dir = "auto"; } }
      out.appendChild(row);
    });
  }

  function drawRegion(r) {
    var all = levelsOf(r); titleB.textContent = nm(r.name); subB.textContent = "";
    put(subB, eng(r.name, nm(r.name)), el("span", "", lv(all.length))); subB.dir = "";
    var have = SYS.filter(function (k) { return r.secs.some(function (s) { return s.key === k; }); });
    if (have.indexOf(sys) < 0) sys = "";
    if (have.length > 1) {
      var tabs = el("div", "mxh-tabs"); tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", D.topics);
      [""].concat(have).forEach(function (k) { var b = el("button", "", k ? SYSN[k] || k : D.all); b.setAttribute("aria-pressed", String(sys === k)); b.dataset.k = k;
        b.addEventListener("click", function () { var x = tabs.scrollLeft; sys = k; draw(); var n = body.querySelector(".mxh-tabs"); n.scrollLeft = x; n.querySelector('[data-k="' + k + '"]').focus({ preventScroll: true }); }); tabs.appendChild(b); });
      body.appendChild(tabs);
    }
    r.secs.forEach(function (s) {
      if (sys && s.key !== sys) return;
      var name = s.chapter ? nm(s.chapter) : SYSN[s.key] || s.key, h = el("h2", "", name), list = el("div", "mxh-list");
      if (s.chapter) put(h, eng(s.chapter, name));
      // الفصل يعرض مستوياته مباشرة، والجهاز يعرض مواضيعه (ومستويات كل موضوع تنفتح تحته)
      s.topics.forEach(function (t) { if (s.chapter) t.lv.forEach(function (x) { list.appendChild(levelRow(x)); }); else list.appendChild(topicRow(t)); });
      put(body, h, list);
    });
  }
  function draw(top) {
    var r = view && data.filter(function (x) { return x.id === view; })[0]; if (!r) view = null;
    box.classList.toggle("is-dark", dark()); backA.hidden = !!r; upB.hidden = !r;
    var y = box.scrollTop; body.textContent = ""; if (r) drawRegion(r); else drawHome();
    box.scrollTop = top ? 0 : y; if (top) titleB.focus({ preventScroll: true });
  }

  var shown = false;
  function sync() {
    var on = app.classList.contains("map") && app.classList.contains("shelves");
    if (on === shown) return; shown = on; box.hidden = !on; document.documentElement.classList.toggle("mx-home", on);
    if (!on) return;
    var s = history.state; if (s && s.r !== undefined) view = s.r;
    data = __mxLab.data(); draw();
    if (s && s.mx === "play") history.back(); // خرج من التدريب بزر اللعبة: نزيل خطوة التدريب من سجل المتصفح
  }
  window.addEventListener("popstate", function (e) {
    var s = e.state || {}; if (s.mx === "play") { if (shown) history.back(); return; }
    var changed = view !== (s.r || null); view = s.r || null; if (!shown) __mxLab.map(); else if (changed) { sys = ""; draw(true); }
  });

  window.__mxHomeInit = function () {
    app = document.getElementById("app"); if (!app || !window.__mxLab || box) return;
    document.documentElement.classList.add("mx-on"); document.documentElement.classList.toggle("mx-ar", ar); build();
    new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ["class"] }); sync();
  };
})();
