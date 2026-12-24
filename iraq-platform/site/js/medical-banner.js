/* js/medical-banner.js — حركة البانر الطبي (css/medical-banner.css)، يحمّله js/medical-home.js لطلاب كليات الطب المؤكَّدين فقط.
   دورة 18 ثانية من أربع مراحل: استكشف ← افهم ← طبّق ← اربط ← عودة سلسة. حلقة رسم واحدة تتوقف خارج الشاشة وعند إخفاء الصفحة
   ومع prefers-reduced-motion. كل ما يظهر من بيانات حقيقية (آخر مادة، الحساب، التبليغات). IqMedBanner.destroy() يزيل المستمعين. */
(function () {
  "use strict";
  var root = document.querySelector(".mm-banner");
  if (!root || root.getAttribute("data-mm-ready")) return;
  root.setAttribute("data-mm-ready", "1");

  function q(s) { return root.querySelector(s); }
  var hero = q(".mm-hero"), visual = q(".mm-visual"), world = q(".mm-world"), scroller = q(".mm-scroll");
  var els = {
    brain: q(".mm-brain"), floor: q(".mm-floor"), orbit: q(".mm-orbit"),
    tag: q(".mm-tag"), note: q(".mm-note"), clinical: q(".mm-clinical"), physio: q(".mm-physio"),
    resume: q(".mm-resume"), ann: q(".mm-ann")
  };
  var glint = q(".mm-brain-light > i"), wave = q(".mm-wave-lit"), pick = q(".mm-row-last");
  var stages = [].slice.call(root.querySelectorAll(".mm-stage > span"));
  var toggle = q(".mm-toggle");
  if (!world || !els.brain) return;

  var DURATION = 18;            // ثانية
  var KEY = "ms.bannerMotion";  // تفضيل الإيقاف لهذا الجهاز فقط
  var reduce = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  var finePointer = window.matchMedia ? matchMedia("(hover: hover) and (pointer: fine)").matches : false;

  // ---- منحنيات التسارع ----
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  var EASE = {
    io: function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },          // دخول وخروج ناعمان
    out: function (x) { return 1 - Math.pow(1 - x, 4); },                                             // دخول يتباطأ عند الوصول
    in: function (x) { return x * x * x; },                                                            // مغادرة تتسارع بهدوء
    sine: function (x) { return -(Math.cos(Math.PI * x) - 1) / 2; }
  };

  // الوضع: [x, y, rotateX, rotateY, rotateZ, scale]. الإطار: [t (0..1), وضع, شفافية, منحنى المقطع الداخل إليه]
  // لا عمق z: الترتيب من z-index وحده (الدماغ فوق البطاقات)، فلا تخترق بطاقة مائلة الدماغ ولا تقصّ حافته.
  // مواضع البطاقات الأساسية في CSS؛ والدماغ في كل مرحلة يترك محتوى البطاقات ظاهراً.
  var HOME = [0, -16, 2, -10, -5, .89];
  var T = {
    brain: [
      [0, HOME, 1], [.17, HOME, 1],
      [.30, [-46, -34, 5, 8, -4, .74], 1, "io"], [.40, [-48, -35, 5, 6, -4, .74], 1, "sine"],
      [.53, [-106, -52, 7, -12, -8, .62], 1, "io"], [.62, [-104, -50, 7, -10, -8, .63], 1, "sine"],
      [.75, [-4, -28, 3, 7, -2, .7], 1, "io"], [.84, [-2, -27, 3, 5, -2, .7], 1, "sine"],
      [1, HOME, 1, "io"]
    ],
    tag: [
      [0, [0, 0, 0, 0, 0, 1], 1], [.15, [0, 0, 0, 0, 0, 1], 1],
      [.24, [-6, 18, 0, 0, 0, .92], 0, "in"], [.92, [6, 14, 0, 0, 0, .94], 0],
      [1, [0, 0, 0, 0, 0, 1], 1, "out"]
    ],
    physio: [
      [0, [50, -50, 10, -15, -4, .8], 0], [.20, [50, -50, 10, -15, -4, .8], 0],
      [.32, [0, 0, 4, 9, -3, 1], 1, "out"], [.43, [-1, -1, 4, 8, -3, 1], 1, "sine"],
      [.51, [-14, 14, 6, 0, -3, .94], 0, "in"], [.64, [20, -130, 6, 12, -4, .8], 0],
      [.75, [-38, -165, 4, 9, -4, .9], 1, "out"], [.85, [-39, -166, 4, 8, -4, .9], 1, "sine"],
      [.93, [10, -140, 10, -5, -4, .8], 0, "in"], [1, [50, -50, 10, -15, -4, .8], 0]
    ],
    note: [
      [0, [-60, 30, 15, -30, 6, .7], 0], [.21, [-60, 30, 15, -30, 6, .7], 0],
      [.34, [0, 0, 4, -9, 4, 1], 1, "out"], [.42, [0, -1, 4, -8, 4, 1], 1, "sine"],
      [.51, [34, 12, 4, -20, 7, .9], 0, "in"], [.65, [-40, 30, 6, -20, 6, .74], 0],
      [.76, [14, 16, 3, -9, 4, .86], 1, "out"], [.87, [14, 15, 3, -8, 4, .86], 1, "sine"],
      [.97, [-20, 24, 10, -24, 8, .74], 0, "in"], [1, [-60, 30, 15, -30, 6, .7], 0]
    ],
    clinical: [
      [0, [-70, 30, 14, 20, -5, .72], 0], [.41, [-70, 30, 14, 20, -5, .72], 0],
      [.54, [0, 0, 0, -7, -3, 1], 1, "out"], [.63, [0, -1, 0, -6, -3, 1], 1, "sine"],
      [.75, [-188, 62, 5, 10, -5, .62], 1, "io"], [.86, [-188, 61, 5, 9, -5, .62], 1, "sine"],
      [.96, [-150, 40, 12, 16, -5, .55], 0, "in"], [1, [-70, 30, 14, 20, -5, .72], 0]
    ],
    // «تابع»: يرافق الوسم في مرحلة الاستكشاف (أسفل يمين المشهد)
    resume: [
      [0, [0, 0, 0, 0, 0, 1], 1], [.15, [0, -1, 0, 0, 0, 1], 1, "sine"],
      [.24, [6, 16, 0, 0, 0, .94], 0, "in"], [.92, [-6, 14, 0, 0, 0, .95], 0],
      [1, [0, 0, 0, 0, 0, 1], 1, "out"]
    ],
    // آخر تبليغ: يظهر في مرحلة الربط (أعلى المشهد، بعيداً عن البطاقات)
    ann: [
      [0, [6, -14, 0, 0, 0, .94], 0], [.66, [6, -14, 0, 0, 0, .94], 0],
      [.77, [0, 0, 0, 0, 0, 1], 1, "out"], [.87, [0, -1, 0, 0, 0, 1], 1, "sine"],
      [.93, [6, -14, 0, 0, 0, .94], 0, "in"], [1, [6, -14, 0, 0, 0, .94], 0]
    ]
  };
  // عمق كل طبقة عند ميلان المشهد بالمؤشر أو اللمس (بكسل من العالم): الأقرب يتحرك أكثر
  var DEPTH = { brain: 55, tag: 30, physio: 8, note: 12, clinical: 20, resume: 34, ann: 40 };

  // ---- «تابع من حيث توقفت»: آخر مادة فتحها الطالب فعلاً على هذا الجهاز أو حسابه ----
  function applyResume() {
    var c = null; try { c = window.MS && MS.course && MS.getLast ? MS.course(MS.getLast()) : null; } catch (e) { c = null; }
    if (!c || !els.resume) return;
    els.resume.href = "course.html?id=" + encodeURIComponent(c.id);
    q(".mm-resume-name").textContent = c.name;
    els.resume.hidden = false;
  }

  // ---- ترحيب باسم الطالب (من الحساب فقط؛ الزائر يرى النص الأصلي) ----
  var greet = q("#mmGreet");
  function applyUser(u) {
    if (!u || !greet) return;
    var first = String(u.name || "").trim().split(/\s+/)[0].slice(0, 24);
    if (!first) return;
    var lang = window.I18N && I18N.lang ? I18N.lang : "ar";
    var name = document.createElement("bdi"); name.textContent = first; // يعزل الاسم اللاتيني داخل النص العربي
    greet.textContent = lang === "en" ? "Welcome, " : "أهلاً، ";
    greet.appendChild(name);
    greet.setAttribute("data-i18n-skip", "");
    greet.classList.add("is-greet");
  }
  function onUser(e) { applyUser(e.detail); }

  // ---- آخر تبليغ (من api/announcements عبر حدث ms:announcements في الصفحة) ----
  function onAnnouncements(e) {
    var it = e.detail && e.detail[0];
    if (!it || !it.title || !els.ann) return;
    q(".mm-ann-title").textContent = String(it.title).slice(0, 140);
    els.ann.hidden = false;
    if (!raf) draw(elapsed / DURATION, clock);
  }
  // متى تنشط كل مرحلة (لعنوان المرحلة الصغير أعلى المشهد)
  var STAGE_AT = [[0, .24], [.24, .48], [.48, .71], [.71, .9]];

  function sample(track, t) {
    var a = track[0], b = track[track.length - 1];
    for (var i = 1; i < track.length; i++) { if (t <= track[i][0]) { a = track[i - 1]; b = track[i]; break; } }
    var span = b[0] - a[0], k = span > 0 ? (EASE[b[3] || "io"])(clamp((t - a[0]) / span)) : 1, p = [];
    for (var j = 0; j < 6; j++) p[j] = a[1][j] + (b[1][j] - a[1][j]) * k;
    return { p: p, o: a[2] + (b[2] - a[2]) * k };
  }
  function pose(el, p, depth) {
    var x = p[0] + depth * Math.sin(tiltY * Math.PI / 180), y = p[1] - depth * Math.sin(tiltX * Math.PI / 180);
    el.style.transform = "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0) rotateX(" + p[2].toFixed(2) + "deg) rotateY(" + p[3].toFixed(2) + "deg) rotateZ(" + p[4].toFixed(2) + "deg) scale(" + p[5].toFixed(4) + ")";
  }
  function fade(el, o) {
    el.style.opacity = o < .002 ? "0" : o.toFixed(3); el.style.visibility = o < .002 ? "hidden" : "";
    if (el.classList.contains("mm-link")) el.classList.toggle("is-faint", o < .6); // لا يُضغط على بطاقة باهتة أو مختفية
  }
  function win(t, a, b) { return EASE.io(clamp((t - a) / (b - a))); }

  // ---- مقاس العالم + ميل خفيف يتبع المؤشر على الكمبيوتر ----
  var scale = 1, compact = false, tiltX = 0, tiltY = 0, aimX = 0, aimY = 0;
  function resize() {
    var w = visual.clientWidth, h = visual.clientHeight;
    scale = Math.min(w / 460, h / 360) || 1;
    compact = root.clientWidth <= 560; // نفس حد @container في CSS
    world.style.setProperty("--mm-inv", (1 / scale).toFixed(4));                                   // نص بحجم ثابت على الشاشة
    world.style.setProperty("--mm-ey", Math.max(0, (h / scale - 360) / 2).toFixed(1) + "px");      // ما يزيد من ارتفاع البانر فوق العالم وتحته
  }

  var stageOn = 0, hold = false;
  function draw(t, secs) {
    // تنفّس دائم للدماغ مستقل عن الدورة (زمن حقيقي، فلا انقطاع عند إعادتها). ميلان محدود: لا دوران كامل.
    var b = sample(T.brain, t), bp = b.p.slice();
    bp[1] += Math.sin(secs * 2 * Math.PI / 6.5) * 4;
    if (compact && els.ann && !els.ann.hidden) bp[1] += 18 * win(t, .64, .75) * (1 - win(t, .86, .95)); // مسافة تحت التبليغ
    bp[2] += Math.sin(secs * 2 * Math.PI / 6.5 + 1) * 1.4;
    bp[3] += Math.sin(secs * 2 * Math.PI / 9.5) * 3.2;
    pose(els.brain, bp, DEPTH.brain); fade(els.brain, b.o);

    // ظل الأرض يتبع الدماغ ويثبت في مكانه (لا يتحرك عمودياً)
    els.floor.style.transform = "translate3d(" + (bp[0] * .55).toFixed(2) + "px,0,0) scale(" + (.55 + bp[5] * .45).toFixed(3) + "," + (.7 + bp[5] * .3).toFixed(3) + ")";
    els.floor.style.opacity = (.85 * b.o * (.5 + .5 * bp[5])).toFixed(3);

    ["tag", "physio", "note", "clinical", "resume", "ann"].forEach(function (k) {
      if (!els[k] || els[k].hidden) return;
      var s = sample(T[k], t);
      if (k === "physio" && t > .64 && compact && els.ann && !els.ann.hidden) s.o = 0; // على الهاتف يأخذ التبليغ مكانها أعلى المشهد
      pose(els[k], s.p, DEPTH[k]); fade(els[k], s.o);
    });

    var c = win(t, .64, .76) * (1 - win(t, .86, .93));
    els.orbit.style.transform = "rotateX(68deg) rotateZ(" + (-10 + c * 4).toFixed(2) + "deg) scale(" + (.92 + .08 * c).toFixed(3) + ")";
    els.orbit.style.opacity = (c * .18).toFixed(3);
    world.style.setProperty("--mm-label", (1 - win(t, .62, .68) * (1 - win(t, .98, 1))).toFixed(3)); // مرحلة الربط رسوم بلا كلمات: البطاقات فيها أصغر من أن تُقرأ

    // لمعة ضوء على الدماغ: في الاستكشاف ثم لمعة أخف في الربط
    var g1 = win(t, .03, .21), g2 = win(t, .76, .9);
    var gx = t < .5 ? -60 + 120 * g1 : -60 + 120 * g2;
    glint.style.transform = "translateX(" + gx.toFixed(2) + "%)";
    glint.style.opacity = (t < .5 ? .9 * (1 - win(t, .19, .26)) : .5 * win(t, .74, .78) * (1 - win(t, .88, .93))).toFixed(3);

    wave.style.strokeDashoffset = (-(secs * 48) % 380).toFixed(1);
    pick.style.setProperty("--mm-pick", (win(t, .56, .61) * (1 - win(t, .9, .96))).toFixed(3));

    var on = 0;
    for (var i = 0; i < STAGE_AT.length; i++) if (t >= STAGE_AT[i][0] && t < STAGE_AT[i][1]) on = i;
    if (t >= .9) on = 0;
    if (on !== stageOn) { stages[stageOn].classList.remove("is-on"); stages[on].classList.add("is-on"); stageOn = on; }

    tiltX += (aimX - tiltX) * .06; tiltY += (aimY - tiltY) * .06;
    world.style.transform = "translate(-50%,-50%) scale(" + scale.toFixed(4) + ") rotateX(" + tiltX.toFixed(2) + "deg) rotateY(" + tiltY.toFixed(2) + "deg)";
    paintScroll();
  }

  // ---- حركة مع التمرير: المشهد يبتعد ويخفت بنعومة والنص ثابت ----
  var scrollP = 0;
  function readScroll() {
    var r = hero.getBoundingClientRect();
    var p = reduce && reduce.matches ? 0 : clamp(-r.top / (r.height * .9));
    if (Math.abs(p - scrollP) < .0005) return false;
    scrollP = p; return true;
  }
  function paintScroll() {
    var e = EASE.sine(scrollP);
    scroller.style.transform = scrollP ? "translate3d(0," + (e * 26).toFixed(2) + "px,0) scale(" + (1 - e * .07).toFixed(4) + ")" : "";
    scroller.style.opacity = scrollP ? (1 - e * .65).toFixed(3) : "";
  }
  function onScroll() { if (readScroll() && !raf) paintScroll(); }

  // ---- التشغيل: حلقة واحدة فقط ----
  var stored = null; try { stored = localStorage.getItem(KEY); } catch (e) { /* لا شيء */ }
  var paused = stored === "off" || !!(reduce && reduce.matches);
  var visible = true, raf = 0, last = 0, elapsed = 0, clock = 0;
  var STILL = .8; // تكوين ثابت جميل: مرحلة «اربط» كل العناصر في أماكنها

  function running() { return !paused && visible && !document.hidden && root.isConnected; }
  function tick(now) {
    raf = 0;
    if (!root.isConnected) { destroy(); return; }
    if (!running()) return;
    var dt = last ? Math.min((now - last) / 1000, .08) : 0; last = now;
    if (!hold) elapsed = (elapsed + dt) % DURATION; // يثبت المشهد ما دام المؤشر على بطاقة، فلا تهرب منه
    clock += dt;
    draw(elapsed / DURATION, clock);
    raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf && running()) { last = 0; raf = requestAnimationFrame(tick); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  function label() {
    var txt = paused ? "تشغيل الحركة" : "إيقاف الحركة";
    if (window.I18N && I18N.t) txt = I18N.t(txt);
    toggle.setAttribute("aria-pressed", paused ? "true" : "false");
    toggle.setAttribute("aria-label", txt); toggle.setAttribute("title", txt);
  }
  function onToggle() {
    paused = !paused;
    try { localStorage.setItem(KEY, paused ? "off" : "on"); } catch (e) { /* لا شيء */ }
    label();
    if (paused) stop(); else start();
  }
  function onVisibility() { if (document.hidden) stop(); else start(); }
  function onMove(e) {
    var r = hero.getBoundingClientRect();
    aimY = ((e.clientX - r.left) / r.width - .5) * 6;
    aimX = -((e.clientY - r.top) / r.height - .5) * 4;
    if (paused && !raf) draw(elapsed / DURATION, clock);
  }
  function onLeave() { aimX = 0; aimY = 0; }
  // ميلان باللمس (iPad والهاتف): السحب الأفقي يميل المشهد قليلاً ويثبّته، والعمودي يبقى لتمرير الصفحة
  var touch = null;
  function onTouchDown(e) { if (e.pointerType !== "touch" || reduce && reduce.matches) return; touch = { x: e.clientX, y: e.clientY }; }
  function onTouchMove(e) {
    if (!touch || e.pointerType !== "touch") return;
    var dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    aimY = Math.max(-9, Math.min(9, dx * .09)); aimX = Math.max(-5, Math.min(5, -dy * .05));
    if (Math.abs(dx) > 6) hold = true;
    if (!raf) draw(elapsed / DURATION, clock);
  }
  function onTouchEnd() { if (!touch) return; touch = null; aimX = 0; aimY = 0; hold = false; start(); }
  function onOver(e) { hold = !!(e.target.closest && e.target.closest(".mm-link")); }
  function onOut(e) { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest(".mm-link")) hold = false; }
  function onReduce() { if (reduce.matches) { paused = true; stop(); label(); elapsed = STILL * DURATION; draw(STILL, clock); } }

  var ro = window.ResizeObserver ? new ResizeObserver(function () { resize(); if (!raf) draw(elapsed / DURATION, clock); }) : null;
  var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
    visible = es[0].isIntersecting;
    if (!root.isConnected) destroy(); else if (visible) start(); else stop();
  }) : null;

  function destroy() {
    stop();
    if (ro) ro.disconnect();
    if (io) io.disconnect();
    toggle.removeEventListener("click", onToggle);
    document.removeEventListener("visibilitychange", onVisibility);
    hero.removeEventListener("pointermove", onMove);
    hero.removeEventListener("pointerleave", onLeave);
    visual.removeEventListener("pointerover", onOver);
    visual.removeEventListener("pointerout", onOut);
    visual.removeEventListener("pointerdown", onTouchDown);
    visual.removeEventListener("pointermove", onTouchMove);
    visual.removeEventListener("pointerup", onTouchEnd);
    visual.removeEventListener("pointercancel", onTouchEnd);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("ms:user", onUser);
    document.removeEventListener("ms:announcements", onAnnouncements);
    if (reduce && reduce.removeEventListener) reduce.removeEventListener("change", onReduce);
    window.removeEventListener("resize", resize);
    if (window.IqMedBanner && window.IqMedBanner.root === root) delete window.IqMedBanner;
  }

  toggle.addEventListener("click", onToggle);
  document.addEventListener("visibilitychange", onVisibility);
  if (finePointer) { hero.addEventListener("pointermove", onMove); hero.addEventListener("pointerleave", onLeave); visual.addEventListener("pointerover", onOver); visual.addEventListener("pointerout", onOut); }
  visual.addEventListener("pointerdown", onTouchDown);
  visual.addEventListener("pointermove", onTouchMove);
  visual.addEventListener("pointerup", onTouchEnd);
  visual.addEventListener("pointercancel", onTouchEnd);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("ms:user", onUser);
  document.addEventListener("ms:announcements", onAnnouncements);
  if (reduce && reduce.addEventListener) reduce.addEventListener("change", onReduce);
  if (ro) ro.observe(visual); else window.addEventListener("resize", resize);
  if (io) io.observe(root);

  applyResume();
  resize();
  readScroll();
  if (paused) elapsed = STILL * DURATION;
  draw(elapsed / DURATION, clock);
  label();
  start();
  // seek(t): يعرض لحظة محددة من الدورة (0..1) — للفحص والمعاينة
  function seek(t) { elapsed = clamp(t) * DURATION; draw(elapsed / DURATION, clock); }
  window.IqMedBanner = { root: root, destroy: destroy, seek: seek };
})();
