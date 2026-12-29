/* js/group-chat.js — دردشة المجموعة: قائمة مجموعاتي ومحادثة بفقاعات مجمّعة، علامات ✓ / ✓✓، فاصل «غير مقروءة»، ردود وتعديل وحذف،
   مرفقات وصور وصوت وتصويت. التحديث فوري عبر MsgX.live (js/msgx.js) والاستعلام الدوري احتياط.
   العضوية والصلاحيات يقررها الخادم في كل طلب؛ ما هنا إظهار وإخفاء فقط. نص المستخدم يُكتب بـ raw / textContent. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var el = MX.el, raw = MX.raw, t = MX.t; // el يترجم نص الواجهة، raw لنص المستخدم
  var room = null, last = 0, me = null, timer = null, seen = {}, since = 0, pend = null;
  var items = [];                  // [{id, m, node, mine, tmp, cont, dayNode, divNode, st}] بترتيب الظهور
  var lastRead = null, srvUnread = 0, divId = 0, readAck = 0, readMark = 0, vis = {}, readTimer = null, pollTimer = null, tmpN = 0, fresh = true, busy = false, epoch = 0;
  var live = null, typer = null, pins = [], subText = "", polling = false, pollAgain = false;
  var hasOlder = false, loadingOlder = false, olderBox = null; // السجل الأقدم: يُحمَّل عند التمرير للأعلى (50 رسالة كل مرة)
  var rooms = [], roomsAt = 0, roomSig = "", reqSig = "", myProfile = null;
  var EDIT_MS = 15 * 60000; // ما يقبله الخادم
  var ERR = { silenced: "أنت مكتوم مؤقتاً في هذه المجموعة.", slow_down: "تمهّل قليلاً قبل الرسالة التالية.", poll_closed: "انتهى التصويت", poll_limit: "وصلت إلى حد التصويتات اليومي (10).",
    photo_limit: "وصلت إلى حد الصور اليومي (30 صورة).", voice_limit: "وصلت إلى حد الرسائل الصوتية اليومي (60).", storage_full: "مساحة الرسائل ممتلئة حالياً. أخبر إدارة المنصة.",
    unauthorized: "يرجى تسجيل الدخول بحسابك أولاً.", forbidden: "ليس لديك صلاحية لهذه العملية أو لا تنتمي لهذه المجموعة.", not_found: "الرسالة لم تعد متاحة.", invalid_invite: "رمز الدعوة غير صحيح أو تغيّر.",
    bad_request: "تحقق من البيانات المدخلة.", bad_reply: "الرسالة الأصلية غير متاحة.", database_quota_exceeded: "بلغت الخدمة حد الاستخدام اليومي. حاول لاحقًا.", service_unavailable: "خدمة الدردشة غير متاحة مؤقتًا.",
    server: "تعذّر تحميل الدردشة حاليًا. أعد المحاولة بعد قليل.", feature_disabled: "لم تُفعّل إدارة المنصة الدردشة بعد.", not_configured: "خدمة الدردشة غير مهيأة." };
  var COARSE = window.matchMedia && matchMedia("(pointer: coarse)").matches;

  function note(text) { var n = $("chatNote"); n.textContent = text ? t(text) : ""; n.hidden = !text; }
  function api(method, path, body) { // كل كتابة تحمل رقم المجموعة المفتوحة
    var o = { method: method, credentials: "same-origin", headers: {} };
    if (body !== undefined) { if (body.room_id === undefined && room) body.room_id = room; o.body = JSON.stringify(body); o.headers["content-type"] = "application/json"; }
    return fetch("/api/group-chat/" + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.ok && !j.ok ? 500 : r.status, j: j || {} }; }); })
      .catch(function () { return { status: 0, j: {} }; });
  }
  function errText(r) { return r.status === 0 ? "تعذر الاتصال، تحقق من الإنترنت." : ERR[r.j && r.j.error] || (r.status === 401 ? ERR.unauthorized : "حدث خطأ، حاول مرة أخرى."); }
  function fail(r) { note(errText(r)); }
  /* رسالة الخادم ← شكل الفقاعة. الرد عمود في الجدول، فيُكتب هنا سطر اقتباس في أول النص (head) */
  function msg(m) {
    var head = m.reply_to ? RE + JSON.stringify({ id: m.reply_to, n: m.reply_sender || t("عضو"), t: m.reply_body ? MsgX.brief(MsgX.parts(m.reply_body)) : t("رسالة محذوفة") }) + "\n" : "";
    return { id: m.id, user_id: m.sender_id, user_name: m.sender, av: m.av, seen: m.seen || 0, head: head, body: head + (m.body || ""), created_at: m.created_at, edited_at: m.edited_at };
  }
  function shown(list) { return (list || []).filter(function (m) { return !m.deleted_at; }).map(msg); } // الحذف للجميع بلا أثر

  /* ---------- الأيقونات: علامات الإرسال (SVG مبني بالـDOM) ---------- */
  var NS = "http://www.w3.org/2000/svg";
  var TICK = { pending: ["circle"], sent: ["M6 6l3.4 3.4L16 2"], seen: ["M1 6l3.4 3.4L11 2", "M6 6l3.4 3.4L16 2"] };
  function tickSvg(state) {
    var sv = document.createElementNS(NS, "svg");
    sv.setAttribute("viewBox", "0 0 17 11"); sv.setAttribute("aria-hidden", "true"); sv.setAttribute("class", "chat-tick-svg");
    if (state === "pending") {
      var c = document.createElementNS(NS, "circle"); c.setAttribute("cx", "8.5"); c.setAttribute("cy", "5.5"); c.setAttribute("r", "4.2"); sv.appendChild(c);
      var h = document.createElementNS(NS, "path"); h.setAttribute("d", "M8.5 3.2v2.4l1.7 1"); sv.appendChild(h);
    } else TICK[state].forEach(function (d) { var pa = document.createElementNS(NS, "path"); pa.setAttribute("d", d); sv.appendChild(pa); });
    return sv;
  }
  var TICK_LBL = { pending: "قيد الإرسال", sent: "أُرسلت الرسالة", seen: "شاهدها عضو واحد على الأقل" };
  function setState(it, st) {
    if (!it.ticks || it.st === st) return;
    it.st = st;
    it.ticks.textContent = ""; it.ticks.appendChild(tickSvg(st));
    it.ticks.dataset.st = st;
    it.ticks.setAttribute("aria-label", t(TICK_LBL[st]));
    it.node.classList.toggle("is-seen", st === "seen");
  }

  /* ---------- التواريخ والتجميع ---------- */
  function loc() { return MX.lang === "en" ? "en-GB" : "ar"; }
  function startOf(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function sameDay(a, b) { return startOf(new Date(a)) === startOf(new Date(b)); }
  function dayLabel(ts) {
    var d = new Date(ts), now = new Date(), diff = Math.round((startOf(now) - startOf(d)) / 864e5);
    if (diff === 0 || diff === 1) { try { return new Intl.RelativeTimeFormat(loc(), { numeric: "auto" }).format(-diff, "day"); } catch (e) { /* قديم */ } }
    return d.toLocaleDateString(loc(), { day: "numeric", month: "long", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
  }
  function sep(it, key, want, make) {
    if (want && !it[key]) { it[key] = make(); $("conversation").insertBefore(it[key], it.node); }
    else if (!want && it[key]) { it[key].remove(); it[key] = null; }
  }
  /* الأسماء والصورة على أول/آخر رسالة في المجموعة (نفس الشخص خلال 5 دقائق في اليوم نفسه) */
  function layout() {
    var prev = null;
    items.forEach(function (it) {
      var day = !prev || !sameDay(prev.m.created_at, it.m.created_at);
      var dv = !!divId && it.id === divId;
      it.cont = !!prev && !day && !dv && prev.m.user_id === it.m.user_id && Math.abs(it.m.created_at - prev.m.created_at) < 300000;
      sep(it, "dayNode", day, function () { return el("div", "chat-day", dayLabel(it.m.created_at)); });
      sep(it, "divNode", dv, function () { return el("div", "chat-unread", "رسائل غير مقروءة"); });
      it.node.classList.toggle("g-first", !it.cont);
      prev = it;
    });
    items.forEach(function (it, i) { var nx = items[i + 1]; it.node.classList.toggle("g-last", !(nx && nx.cont)); });
  }
  function nearBottom(px) { var log = $("conversation"); return log.scrollHeight - log.scrollTop - log.clientHeight <= (px || 80); }
  var glide = 0, menuTop = 0; // أثناء النزول المتحرك نبقى «في الأسفل» حتى تصل رسالة ثانية بسرعة
  function following() { return nearBottom() || Date.now() < glide; }
  ["wheel", "touchstart"].forEach(function (e) { $("conversation").addEventListener(e, function () { glide = 0; }, { passive: true }); });
  function toEnd(smooth) {
    var log = $("conversation"); if (smooth) glide = Date.now() + 700;
    if (smooth && window.matchMedia && !matchMedia("(prefers-reduced-motion: reduce)").matches) log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    else log.scrollTop = log.scrollHeight;
  }

  /* الحذف للجميع: تُزال الفقاعة كأنها لم تكن، بلا أي أثر */
  function drop(id) {
    var i = items.findIndex(function (x) { return x.id === id; });
    if (i < 0) return;
    var it = items[i];
    if (io) io.unobserve(it.node);
    delete vis[id]; delete seen[id];
    [it.dayNode, it.divNode, it.node].forEach(function (n) { if (n) n.remove(); });
    items.splice(i, 1);
    if (divId === id) { var nx = items[i]; divId = nx && !nx.mine ? nx.id : 0; }
    layout(); badgeUpdate(); if (!items.length && !fresh) blankEmpty();
  }

  /* ---------- إضافة رسالة ---------- */
  function addMsg(m, tmp) {
    if (!tmp && seen[m.id]) return null;
    if (!fresh) clearBlank();
    var stick = following();
    var it = { id: m.id, m: m, mine: !!(me && m.user_id === me.id), tmp: !!tmp, st: "" };
    it.node = build(m, it);
    var idx = items.length;
    if (!tmp) while (idx > 0 && items[idx - 1].tmp) idx--;
    items.splice(idx, 0, it);
    var nx = items[idx + 1];
    $("conversation").insertBefore(it.node, nx ? (nx.dayNode || nx.divNode || nx.node) : null);
    seen[m.id] = it.node;
    if (!tmp && io) io.observe(it.node);
    if (!fresh) it.node.classList.add("pop");
    layout();
    if (it.mine) { setState(it, tmp ? "pending" : (m.seen > 0 ? "seen" : "sent")); toEnd(!fresh); }
    else if (stick && !fresh) toEnd(true);
    else if (!fresh) badgeUpdate();
    return it;
  }
  /* نص الرسالة: روابط http/https قابلة للضغط (عناصر DOM فقط)، وإيموجي وحده يظهر كبيراً بلا فقاعة */
  var URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
  function appendRich(node, text, at) {
    function put(s) { MsgX.atText(node, s, at, me && me.id); }
    var i = 0, m; text = String(text || ""); URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text))) {
      var url = m[0].replace(/[)\].,!?؛،:]+$/, "");
      if (m.index > i) put(text.slice(i, m.index));
      var a = document.createElement("a"); a.href = url; a.textContent = url; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; a.dir = "ltr";
      node.appendChild(a);
      i = m.index + url.length; URL_RE.lastIndex = i;
    }
    if (i < text.length) put(text.slice(i));
  }
  function emojiOnly(tx) {
    tx = String(tx || "").replace(/\s+/g, "");
    if (!tx || tx.length > 24) return false;
    try {
      if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f)+$/u.test(tx)) return false;
      var n = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(tx)).length : Array.from(tx).length;
      return n <= 3;
    } catch (e) { return false; }
  }
  function hue(id) { return 1 + (Math.abs(Number(id) || 0) % 6); }
  function build(m, it) {
    var mine = it.mine;
    var box = el("div", "chat-msg message hue-" + hue(m.user_id) + (mine ? " is-mine" : "") + (it.tmp ? " is-tmp" : ""));
    box.dataset.id = m.id;
    if (!mine) {
      var initial = (String(m.user_name || "?").trim().charAt(0) || "?").toUpperCase();
      var av = raw("span", "chat-avatar", initial);
      av.setAttribute("aria-hidden", "true");
      if (m.av) {
        var im = el("img"); im.alt = ""; im.decoding = "async";
        im.src = "/api/avatar/" + m.user_id + "?v=" + m.av;
        im.addEventListener("load", function () { av.textContent = ""; av.appendChild(im); av.classList.add("has-img"); });
      }
      box.appendChild(av);
    }
    var bub = el("div", "chat-bubble bubble"); bub.tabIndex = 0;
    if (!mine) { var nm = raw("strong", "chat-name", m.user_name); bub.appendChild(nm); }
    var parsed = parseAtt(m.body);
    it.parsed = parsed;
    if (parsed.fw) bub.appendChild(MsgX.fwBox(parsed.fw));
    if (parsed.re) bub.appendChild(quoteBox(parsed.re));
    if (parsed.att) bub.appendChild(attCard(parsed.att));
    if (parsed.img) { bub.appendChild(MsgX.photoBox(parsed.img)); box.classList.add("is-photo"); if (!parsed.text) box.classList.add("is-bare"); }
    if (parsed.voice) { bub.appendChild(MsgX.voiceBox(parsed.voice)); box.classList.add("is-voice"); if (!parsed.text) box.classList.add("is-bare"); }
    if (parsed.video) { bub.appendChild(MsgX.videoBox(parsed.video)); if (!parsed.text) box.classList.add("is-bare"); }
    if (parsed.file) { bub.appendChild(MsgX.fileBox(parsed.file)); if (!parsed.text) box.classList.add("is-bare"); }
    var body = el("p", "chat-body msg-text"); body.setAttribute("dir", "auto");
    if (parsed.poll) { box.classList.add("is-poll", "is-bare"); it.pollNode = el("div"); bub.appendChild(it.pollNode); paintPoll(it); }
    if (parsed.at && !mine && (parsed.at.u || []).some(function (x) { return me && x[0] === me.id; })) box.classList.add("is-tome");
    appendRich(body, parsed.text, parsed.at);
    var big = !parsed.re && !parsed.att && !parsed.img && !parsed.voice && !parsed.video && !parsed.file && !parsed.fw && emojiOnly(parsed.text);
    if (big) box.classList.add("is-emoji");
    var meta = el("span", "chat-meta");
    if (m.edited_at) meta.appendChild(el("span", "chat-edited", "مُعدَّلة"));
    meta.appendChild(el("span", "chat-time", new Date(m.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })));
    if (mine) { it.ticks = el("span", "chat-ticks"); it.ticks.setAttribute("role", "img"); meta.appendChild(it.ticks); }
    if (big) { bub.appendChild(body); bub.appendChild(meta); } // الإيموجي الكبير: الوقت تحته في حبة
    else { body.appendChild(meta); bub.appendChild(body); }
    var more = el("button", "chat-more"); more.type = "button"; more.setAttribute("aria-label", t("خيارات الرسالة")); more.setAttribute("aria-haspopup", "menu");
    more.addEventListener("click", function (e) { e.stopPropagation(); var r = more.getBoundingClientRect(); openMenu(it, r.left, r.bottom); });
    bub.appendChild(more);
    it.rxNode = null; it.bub = bub; paintRx(it);
    box.appendChild(bub);
    gestures(box, bub, it);
    return box;
  }

  /* ---------- التفاعلات ---------- */
  function rxOf(it) { return { kind: "room", id: it.id, rx: it.rx || [], set: function (rx) { setRx(it, rx); }, fail: fail }; }
  function paintRx(it) {
    if (it.rxNode) { it.rxNode.remove(); it.rxNode = null; }
    if (it.rx && it.rx.length) { it.rxNode = MsgX.rxRow(rxOf(it)); it.bub.appendChild(it.rxNode); }
  }
  function setRx(it, rx) { if (MsgX.same(it.rx, rx)) return; var stick = following(); it.rx = rx || []; paintRx(it); if (stick) toEnd(false); }

  /* ---------- التصويت ---------- */
  function paintPoll(it) {
    var n = MsgX.pollBox(it.parsed.poll, { st: it.poll, off: it.tmp, sel: it.pollSel || (it.pollSel = []), vote: function (v) { return sendVote(it, v); } });
    it.pollNode.replaceWith(n); it.pollNode = n;
  }
  function setPoll(it, st) { if (!it.pollNode || !st || JSON.stringify(it.poll) === JSON.stringify(st)) return; var stick = following(); it.poll = st; paintPoll(it); if (stick) toEnd(false); }
  function sendVote(it, v) {
    return api("POST", "vote", { message_id: it.id, opts: v }).then(function (r) { if (r.status === 200) { if (!v.length) it.pollSel = []; setPoll(it, r.j.poll); note(""); } else { fail(r); paintPoll(it); } });
  }
  function newPoll() {
    var to = room;
    MsgX.pollForm(function (p) {
      return api("POST", "send", { room_id: to, client_id: MsgX.uid(), body: "", poll: p }).then(function (r) {
        if (r.status === 201) { note(""); if (to === room) { toEnd(false); poll(); } return ""; }
        return errText(r);
      });
    });
  }

  /* ---------- الرسائل المثبتة ---------- */
  function paintPin() {
    MsgX.pinBar($("pinBar"), { pins: pins, canUnpin: !!(me && me.mod), jump: function (id) { jumpTo(id, 10); }, unpin: function (id) { setPin(id, false); } });
  }
  function setPin(id, on) { api("POST", "pin", { message_id: id, pinned: on }).then(function (r) { if (r.status === 200) poll(); else fail(r); }); }

  /* ---------- قائمة الرسالة (ضغطة مطوّلة / زر أيمن / لوحة المفاتيح) والسحب للرد ---------- */
  var menuFor = null;
  function closeMenu() { var c = $("ctx"); if (!c.hidden) c.hidden = true; if (menuFor) { menuFor.node.classList.remove("is-picked"); menuFor = null; } }
  function copyText(tx) {
    var done = function () { MX.toast("تم النسخ."); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(tx).then(done, function () { /* محجوب */ }); return; }
    var ta = el("textarea"); ta.value = tx; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* لا نسخ */ }
    ta.remove();
  }
  function openMenu(it, x, y) {
    if (it.tmp) return;
    closeMenu();
    var c = $("ctx"), mine = it.mine, mod = me && me.mod;
    c.textContent = "";
    c.appendChild(MsgX.rxBar(rxOf(it), closeMenu));
    function row(label, fn, danger, ico) {
      var b = el("button", "chat-ctx-row" + (danger ? " is-danger" : ""), label); b.type = "button"; b.setAttribute("role", "menuitem");
      if (ico) b.dataset.ico = ico;
      b.addEventListener("click", function () { closeMenu(); fn(); });
      c.appendChild(b);
    }
    row("رد", function () { startReply({ id: it.id, n: it.m.user_name, t: replyText(it.parsed) }); }, false, "reply");
    var txt = it.parsed.text || (it.parsed.att && it.parsed.att.title) || "";
    if (txt) row("نسخ الرسالة", function () { copyText(txt); }, false, "copy");
    var pl = it.parsed.poll, ps = it.poll;
    if (pl && ps && !ps.x && ps.me.length) row("سحب صوتي", function () { sendVote(it, []); }, false, "retry");
    if (pl && !(ps && ps.x) && (mine || mod)) row("إنهاء التصويت", function () { api("POST", "closepoll", { message_id: it.id }).then(function (r) { if (r.status === 200) setPoll(it, r.j.poll); else fail(r); }); }, false, "check");
    if (!pl) row("إعادة توجيه", function () { MsgX.forward({ kind: "room", id: it.id }, function (to) { if (to.room && to.id === room) poll(); }); }, false, "forward");
    if (mine && Date.now() - it.m.created_at < EDIT_MS && it.parsed.text && !it.parsed.fw) row("تعديل", function () { startEdit(it); }, false, "edit");
    if (mod) { var isPin = pins.some(function (p) { return p.id === it.id; }); row(isPin ? "إلغاء التثبيت" : "تثبيت", function () { setPin(it.id, !isPin); }, false, "pin"); }
    if (mine || (me && me.mod)) row("شوهدت بواسطة", function () { showSeenBy(it); }, false, "seen");
    if (!mine) row("رسالة خاصة", function () { location.href = "dm.html?u=" + it.m.user_id; }, false, "dm");
    if (!mine) row("إبلاغ", function () {
      var why = window.prompt(t("اكتب سبب البلاغ"));
      if (why && why.trim()) api("POST", "report", { message_id: it.id, reason: why.trim() }).then(function (r) { r.status < 300 && r.status ? MX.toast("أُرسل البلاغ للمراجعة.") : fail(r); });
    }, false, "report");
    if (mod && !mine) row("كتم العضو 10 دقائق", function () {
      api("POST", "silence", { user_id: it.m.user_id, minutes: 10 }).then(function (r) { r.status === 200 ? MX.toast("تم الكتم.") : fail(r); });
    }, false, "mute");
    row("حذف من عندي", function () { api("POST", "hide", { message_id: it.id }).then(function (r) { r.status === 200 ? drop(it.id) : fail(r); }); }, true, "hide");
    var canDel = mod || (mine && Date.now() - it.m.created_at <= EDIT_MS); // ما يقبله الخادم فقط
    if (canDel) row("حذف للجميع", function () { if (window.confirm(t("حذف هذه الرسالة من عند الجميع؟"))) api("POST", "delete", { message_id: it.id }).then(function (r) { r.status === 200 ? drop(it.id) : fail(r); }); }, true, "delete");
    c.hidden = false; menuFor = it; menuTop = $("conversation").scrollTop; it.node.classList.add("is-picked");
    var w = c.offsetWidth, h = c.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.min(Math.max(8, x), vw - w - 8), top = y + 6 + h > vh - 8 ? Math.max(8, y - h - 6) : y + 6;
    c.style.setProperty("--cx", left + "px"); c.style.setProperty("--cy", top + "px");
    var f = c.querySelector(".chat-ctx-row"); if (f) f.focus({ preventScroll: true });
  }
  document.addEventListener("pointerdown", function (e) { if (!$("ctx").hidden && !e.target.closest("#ctx")) closeMenu(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeMenu(); closeSeen(); $("emojiPanel").hidden = true; if (editing || replyTo) { if (editing) stopEdit(); replyTo = null; paintPending(); } } });
  $("conversation").addEventListener("scroll", function () { if (Math.abs(this.scrollTop - menuTop) > 24) closeMenu(); badgeUpdate(); if ($("conversation").scrollTop < 240) loadOlder(); }, { passive: true });
  window.addEventListener("resize", closeMenu);

  function gestures(box, bub, it) {
    var timer = null, sx = 0, sy = 0, dx = 0, swiping = false, fired = false, active = false;
    function clear() { clearTimeout(timer); timer = null; }
    bub.addEventListener("contextmenu", function (e) { e.preventDefault(); clear(); openMenu(it, e.clientX, e.clientY); });
    bub.addEventListener("dblclick", function (e) { if (!COARSE && !it.tmp && !e.target.closest("a, button")) { closeMenu(); startReply({ id: it.id, n: it.m.user_name, t: replyText(it.parsed) }); } }); // الكمبيوتر: نقرتان للرد
    bub.addEventListener("keydown", function (e) {
      if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey) || (e.key === "Enter" && e.target === bub)) {
        e.preventDefault(); var r = bub.getBoundingClientRect(); openMenu(it, r.left + 12, r.bottom - 8);
      }
    });
    bub.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" || e.target.closest("a, button") || it.tmp) return;
      active = true; fired = false; swiping = false; sx = e.clientX; sy = e.clientY; dx = 0;
      timer = setTimeout(function () { fired = true; active = false; openMenu(it, sx, sy); }, 460);
    });
    bub.addEventListener("pointermove", function (e) {
      if (!active) return;
      var mx = e.clientX - sx, my = e.clientY - sy;
      if (!swiping && Math.abs(mx) + Math.abs(my) > 8) clear();
      if (!swiping && mx < -10 && Math.abs(mx) > Math.abs(my) * 1.5) { swiping = true; try { bub.setPointerCapture(e.pointerId); } catch (x) { /* لا التقاط */ } }
      if (swiping) { dx = Math.max(mx, -88); box.style.setProperty("--sw", dx + "px"); box.style.setProperty("--swp", Math.min(1, Math.abs(dx) / 56)); }
    });
    function end() {
      clear();
      if (swiping && dx <= -56) startReply({ id: it.id, n: it.m.user_name, t: replyText(it.parsed) });
      box.classList.remove("is-swiping"); box.style.removeProperty("--sw"); box.style.removeProperty("--swp");
      active = false; swiping = false;
    }
    bub.addEventListener("pointerup", end); bub.addEventListener("pointercancel", end);
    bub.addEventListener("pointermove", function () { if (swiping) box.classList.add("is-swiping"); });
    bub.addEventListener("click", function (e) { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    bub.addEventListener("click", function (e) { // ضغطة واحدة على الرسالة تفتح خياراتها
      if (it.tmp || e.detail > 1 || e.target.closest("a, button") || String(window.getSelection && getSelection())) return;
      openMenu(it, e.clientX, e.clientY);
    });
  }

  /* «شوهدت بواسطة»: لصاحب الرسالة وللمشرف فقط (الخادم يتحقق) */
  function closeSeen() { $("seenSheet").hidden = true; }
  function showSeenBy(it) {
    var sh = $("seenSheet"), list = $("seenList"); list.textContent = "";
    $("seenCount").textContent = ""; sh.hidden = false;
    list.appendChild(el("p", "chat-sheet-empty", "جارٍ التحميل…"));
    api("GET", "seenby?room_id=" + room + "&message_id=" + it.id).then(function (r) {
      list.textContent = "";
      if (r.status !== 200) { list.appendChild(el("p", "chat-sheet-empty", "لا يمكن عرض هذه القائمة.")); return; }
      if (!r.j.items.length) { list.appendChild(el("p", "chat-sheet-empty", "لم يشاهدها أحد بعد.")); return; }
      $("seenCount").textContent = String(r.j.total != null ? r.j.total : r.j.items.length);
      r.j.items.forEach(function (u) {
        var row = el("div", "chat-seen-row hue-" + hue(u.id));
        var av = raw("span", "chat-avatar", (String(u.name || "?").trim().charAt(0) || "?").toUpperCase()); av.setAttribute("aria-hidden", "true");
        if (u.av) { var im = el("img"); im.alt = ""; im.src = "/api/avatar/" + u.id + "?v=" + u.av; im.addEventListener("load", function () { av.textContent = ""; av.appendChild(im); }); }
        row.appendChild(av);
        var nm = raw("strong", "", u.name); row.appendChild(nm);
        list.appendChild(row);
      });
    });
  }
  $("seenX").addEventListener("click", closeSeen);
  $("seenSheet").addEventListener("click", function (e) { if (e.target === $("seenSheet")) closeSeen(); });

  /* ---------- القراءة: لا تُرسل إلا حين تظهر الرسالة فعلاً والصفحة مرئية ---------- */
  var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { var id = Number(e.target.dataset.id); if (!id) return; if (e.isIntersecting) vis[id] = 1; else delete vis[id]; });
    scheduleRead();
  }, { root: $("conversation"), threshold: 0.5 }) : null;
  function maxVisible() {
    var mx = 0;
    if (io) for (var k in vis) mx = Math.max(mx, Number(k));
    else if (nearBottom(40) && items.length) mx = items[items.length - 1].id;
    return mx;
  }
  function scheduleRead() {
    var mv = maxVisible();
    if (mv > readMark && !document.hidden) { readMark = mv; badgeUpdate(); }
    clearTimeout(readTimer);
    readTimer = setTimeout(sendRead, 500);
  }
  var countTimer = null; // بعد القراءة يُحدَّث عدّاد القائمة
  function sendRead() {
    if (!room || document.hidden || busy) return;
    var up = Math.max(maxVisible(), 0);
    if (up <= Math.max(readAck, lastRead || 0) || up <= 0) return;
    busy = true;
    var rm = room;
    api("POST", "read", { room_id: rm, last_read_id: up }).then(function (r) {
      busy = false;
      if (rm !== room) return;
      if (r.status === 200) { readAck = Math.max(readAck, up); clearTimeout(countTimer); countTimer = setTimeout(function () { setUnread(rm, unreadLocal()); }, 300); }
      else if (r.status !== 429) return; // يعيد الاستعلام التالي المحاولة
      else if (r.status === 429) { clearTimeout(readTimer); readTimer = setTimeout(sendRead, 1200); }
      if (maxVisible() > readAck) { clearTimeout(readTimer); readTimer = setTimeout(sendRead, 800); }
    });
  }

  /* ---------- زر النزول وعدّاد غير المقروء ---------- */
  function unreadLocal() {
    var n = 0, from = Math.max(readMark, readAck, lastRead || 0);
    items.forEach(function (it) { if (!it.mine && !it.tmp && it.id > from) n++; });
    return n;
  }
  function badgeUpdate() {
    var down = $("toBottom"), far = !nearBottom(160), n = far ? unreadLocal() : 0;
    down.classList.toggle("show", far);
    var b = $("toBottomN"); b.textContent = n ? String(n) : ""; b.hidden = !n;
    down.setAttribute("aria-label", t("انتقل إلى آخر الرسائل") + (n ? " (" + n + ")" : ""));
  }
  $("toBottom").addEventListener("click", function () { toEnd(true); });

  /* ---------- المرفقات ---------- */
  var ATT = "[[att]]";
  var RE = "[[re]]";
  var HREF_OK = /^(?!\/\/)[\w\-.\/?=&#%]+$/;
  function parseAtt(body) { var p = MsgX.parts(body); if (p.att && !HREF_OK.test(p.att.href || "")) delete p.att; if (p.re && !p.re.id) delete p.re; return p; }
  var ATT_ICO = { file: "book", announcement: "megaphone" };
  var ATT_LBL = { file: "ملف محاضرة", announcement: "تبليغ" };
  function attCard(a) {
    var c = el("a", "chat-att att-card att-" + a.type);
    c.href = a.href;
    var ico = el("span", "chat-att-ico"); ico.appendChild(MX.icon(ATT_ICO[a.type] || "book", 20)); c.appendChild(ico);
    var x = el("span", "chat-att-txt");
    x.appendChild(el("small", "", ATT_LBL[a.type] || ""));
    x.appendChild(raw("strong", "", a.title));
    if (a.sub) x.appendChild(raw("span", "chat-att-sub", a.sub));
    c.appendChild(x);
    return c;
  }
  var replyTo = null, editing = null;
  function startEdit(it) {
    replyTo = null; pend = null; editing = it;
    $("messageInput").value = it.parsed.text; $("messageInput").dispatchEvent(new Event("input")); paintPending(); $("messageInput").focus();
  }
  /* استبدال فقاعة بعد تعديل نصها (من المرسل أو من الاستعلام) */
  function rebuild(it) {
    var old = it.node; it.node = build(it.m, it);
    if (it.mine) { var st = it.st; it.st = ""; setState(it, st || "sent"); }
    if (io) { io.unobserve(old); io.observe(it.node); }
    old.replaceWith(it.node); seen[it.id] = it.node; layout();
  }
  function replyText(p) { return MsgX.brief(p); }
  function quoteBox(r) {
    var q = el("button", "chat-quote"); q.type = "button";
    q.appendChild(raw("strong", "", r.n || ""));
    q.appendChild(raw("span", "", r.t || ""));
    q.addEventListener("click", function (e) {
      e.stopPropagation();
      jumpTo(Number(r.id), 6);
    });
    return q;
  }
  function stopEdit() { editing = null; setMsg(MsgX.draft(dkey())); } // يعود النص الذي كان يكتبه قبل التعديل
  function startReply(r) { if (editing) stopEdit(); replyTo = r; paintPending(); $("messageInput").focus(); }
  function paintPending() {
    var box = $("attachBar"); box.textContent = ""; box.hidden = !pend && !replyTo && !editing;
    $("sendBtn").classList.toggle("is-edit", !!editing); $("sendBtn").setAttribute("aria-label", t(editing ? "حفظ التعديل" : "إرسال"));
    if (editing) {
      var eb = el("div", "chat-pending-row chat-replying is-edit");
      var eq = el("span", "chat-quote is-static"); eq.appendChild(el("strong", "", "تعديل الرسالة"));
      var es = raw("span", "", editing.parsed.text); eq.appendChild(es);
      eb.appendChild(eq);
      var ex = el("button", "chat-pending-x", "✕"); ex.type = "button"; ex.setAttribute("aria-label", t("إلغاء التعديل"));
      ex.addEventListener("click", function () { stopEdit(); paintPending(); });
      eb.appendChild(ex); box.appendChild(eb);
    }
    if (replyTo) {
      var rb = el("div", "chat-pending-row chat-replying");
      var q = el("span", "chat-quote is-static"); q.appendChild(raw("strong", "", replyTo.n || "")); q.appendChild(raw("span", "", replyTo.t || ""));
      rb.appendChild(q);
      var rx = el("button", "chat-pending-x", "✕"); rx.type = "button"; rx.setAttribute("aria-label", t("إلغاء الرد"));
      rx.addEventListener("click", function () { replyTo = null; paintPending(); });
      rb.appendChild(rx); box.appendChild(rb);
    }
    if (pend) {
      var ab = el("div", "chat-pending-row"); ab.appendChild(attCard(pend));
      var x = el("button", "chat-pending-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("إزالة المرفق"));
      x.addEventListener("click", function () { pend = null; paintPending(); });
      ab.appendChild(x); box.appendChild(ab);
    }
    sendBtnState();
  }
  function pick(a) { pend = a; paintPending(); closeSheet(); $("messageInput").focus(); }

  /* ورقة الاختيار: قائمة بخطوات (نوع المرفق ← المادة ← المحاضرة) */
  var stack = [];
  function showSheet(title, rows) {
    $("attachSheet").hidden = false;
    $("sheetTitle").textContent = t(title);
    $("sheetBack").hidden = stack.length <= 1;
    var list = $("sheetList"); list.textContent = "";
    if (!rows.length) list.appendChild(el("p", "chat-sheet-empty", "لا يوجد شيء للاختيار."));
    rows.forEach(function (r) { list.appendChild(sheetRow(r)); });
  }
  function sheetRow(r) { // r: {icon, title, sub, own (نص مستخدم لا يُترجم), go}
    var b = el("button", "chat-sheet-row sheet-row"), mk = r.own ? raw : el, x = el("span", "chat-sheet-txt"), i = el("span", "chat-sheet-ico"); b.type = "button";
    i.appendChild(MX.icon(r.icon, 20)); b.appendChild(i);
    x.appendChild(mk("strong", "", r.title)); if (r.sub) x.appendChild(mk("small", "", r.sub)); b.appendChild(x);
    b.addEventListener("click", r.go); return b;
  }
  function closeSheet() { $("attachSheet").hidden = true; stack = []; $("attachBtn").focus(); }
  function push(title, rows) { stack.push({ title: title, rows: rows }); showSheet(title, rows); }
  function back() { stack.pop(); var top = stack[stack.length - 1]; if (top) showSheet(top.title, top.rows); else closeSheet(); }
  /* ملفات مرحلتي في القسم (من /api/platform كما تعرضها المنصة)، مع بحث */
  var deptFiles = {};
  function stageFiles(r) {
    if (deptFiles[r.id]) return Promise.resolve(deptFiles[r.id]);
    return fetch("/api/platform?dept=" + r.department_id, { credentials: "same-origin" }).then(function (x) { if (!x.ok) throw 0; return x.json(); }).then(function (d) {
      var out = [];
      (d.courses || []).forEach(function (c) {
        if (r.stage && Math.floor(Number(c.semester) / 10) !== Number(r.stage)) return;
        (c.lectures || []).forEach(function (l) {
          if (!(l.files || []).length) return;
          out.push({ type: "file", title: String(l.title || t("المحاضرة") + " " + l.number).slice(0, 120), sub: String(c.name || "").slice(0, 160), href: "course.html?id=" + c.id + "&dept=" + r.department_id + "#lec-" + l.number });
        });
      });
      return (deptFiles[r.id] = out);
    });
  }
  function filesSheet() {
    var r = roomOf(room); if (!r) return;
    push("اختر ملفاً", []); $("sheetBack").hidden = false;
    var list = $("sheetList"); list.textContent = ""; list.appendChild(el("p", "chat-sheet-empty", "جارٍ التحميل…"));
    stageFiles(r).then(function (all) {
      if ($("attachSheet").hidden || stack.length < 2) return;
      list.textContent = "";
      var q = el("input", "chat-sheet-search mx-find-in"), box = el("div"); q.type = "search"; q.placeholder = t("ابحث عن ملف أو مادة"); q.setAttribute("aria-label", t("ابحث عن ملف أو مادة"));
      function paint() {
        var key = MX.norm(q.value), hit = all.filter(function (f) { return !key || MX.norm(f.title + " " + f.sub).indexOf(key) >= 0; }).slice(0, 80);
        box.textContent = "";
        if (!hit.length) box.appendChild(el("p", "chat-sheet-empty", key ? "لا نتائج." : "لا توجد ملفات لمرحلتك بعد."));
        hit.forEach(function (f) { box.appendChild(sheetRow({ icon: "book", own: true, title: f.title, sub: f.sub, go: function () { pick(f); } })); });
      }
      q.addEventListener("input", paint); list.appendChild(q); list.appendChild(box); paint();
    }).catch(function () { list.textContent = ""; list.appendChild(el("p", "chat-sheet-empty", "تعذّر التحميل.")); });
  }
  function announcementRows() {
    var r = roomOf(room); if (!r) return;
    push("اختر تبليغاً", []); var list = $("sheetList"); list.textContent = ""; list.appendChild(el("p", "chat-sheet-empty", "جارٍ التحميل…"));
    fetch("/api/stage-announcements", { credentials: "same-origin" }).then(function (x) { if (!x.ok) throw 0; return x.json(); }).then(function (d) {
      var rows = (d.items || []).slice(0, 30).map(function (a) {
        return { icon: "megaphone", own: true, title: a.title, sub: String(a.body || "").slice(0, 100), go: function () { pick({ type: "announcement", title: String(a.title).slice(0, 120), sub: String(a.body || "").slice(0, 160), href: "platform.html?dept=" + r.department_id + "&stage=" + r.stage + "#announcements" }); } };
      });
      if ($("attachSheet").hidden || stack.length < 2) return;
      stack[stack.length - 1].rows = rows; showSheet("اختر تبليغاً", rows);
    }).catch(function () { list.textContent = ""; list.appendChild(el("p", "chat-sheet-empty", "تعذّر التحميل.")); });
  }
  function openSheet() {
    stack = [];
    push("إرفاق", [
      { icon: "photo", title: "صورة", sub: "من جهازك أو الكاميرا، حتى 5 صور", go: function () { closeSheet(); MsgX.choose(photo); } },
      { icon: "photo", title: "فيديو", sub: "حتى 20 ميغابايت", go: function () { closeSheet(); MsgX.pickFiles("video/*", false, big); } },
      { icon: "book", title: "ملف من جهازك", sub: "PDF وWord وPowerPoint وExcel حتى 20 ميغابايت", go: function () { closeSheet(); MsgX.pickFiles(MsgX.DOCS, false, big); } },
      { icon: "chart", title: "إنشاء تصويت", sub: "سؤال وخيارات لأعضاء المجموعة", go: function () { closeSheet(); newPoll(); } },
      { icon: "book", title: "ملفات المنصة", sub: "محاضرات مرحلتك في القسم", go: filesSheet },
      { icon: "megaphone", title: "تبليغ", sub: "من تبليغات مرحلتك", go: announcementRows }
    ]);
  }
  $("attachBtn").addEventListener("click", openSheet);
  /* لوحة إيموجي صغيرة (رموز النظام فقط، لا صور) */
  var EMOJI = "😀 😂 🤣 😊 😍 🥰 😘 😎 🤔 😅 😢 😭 😡 😴 🤗 🙏 👍 👎 👏 🙌 💪 👌 ✌️ 🤝 ❤️ 💙 💚 💔 🔥 ⭐ ✨ 🎉 💯 ✅ ❌ ⚠️ 📚 📖 📝 📌 🎓 💻 📐 🧠 🧪 🏆 🕐 ☕".split(" ");
  $("emojiBtn").addEventListener("click", function () {
    var pn = $("emojiPanel");
    if (!pn.hidden) { pn.hidden = true; return; }
    if (!pn.childNodes.length) EMOJI.forEach(function (e) {
      var b = el("button", "chat-emoji-k", e); b.type = "button";
      b.addEventListener("click", function () {
        var x = $("messageInput"), a = x.selectionStart == null ? x.value.length : x.selectionStart, z = x.selectionEnd == null ? a : x.selectionEnd;
        x.value = x.value.slice(0, a) + e + x.value.slice(z); x.selectionStart = x.selectionEnd = a + e.length; x.dispatchEvent(new Event("input"));
      });
      pn.appendChild(b);
    });
    pn.hidden = false;
  });
  document.addEventListener("pointerdown", function (e) { if (!$("emojiPanel").hidden && !e.target.closest("#emojiPanel, #emojiBtn")) $("emojiPanel").hidden = true; });
  $("sheetX").addEventListener("click", closeSheet);
  $("sheetBack").addEventListener("click", back);
  $("attachSheet").addEventListener("click", function (e) { if (e.target === $("attachSheet")) closeSheet(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("attachSheet").hidden) closeSheet(); });

  /* ---------- السجل الأقدم: عند الاقتراب من أعلى القائمة، مع تثبيت موضع القراءة ---------- */
  function olderState(on) {
    if (!olderBox) return;
    olderBox.hidden = !on;
  }
  function prependMsgs(list, rx, polls) { // list بترتيب تصاعدي
    var log = $("conversation"), h0 = log.scrollHeight, t0 = log.scrollTop;
    var anchor = items[0] ? (items[0].dayNode || items[0].divNode || items[0].node) : null;
    var add = [];
    list.forEach(function (m) {
      if (seen[m.id]) return;
      var it = { id: m.id, m: m, mine: !!(me && m.user_id === me.id), tmp: false, st: "", rx: (rx || {})[m.id], poll: (polls || {})[m.id] };
      it.node = build(m, it);
      log.insertBefore(it.node, anchor);
      seen[m.id] = it.node; add.push(it);
    });
    items = add.concat(items);
    layout();
    add.forEach(function (it) { if (it.mine) setState(it, it.m.seen > 0 ? "seen" : "sent"); if (io) io.observe(it.node); });
    log.scrollTop = t0 + (log.scrollHeight - h0);
  }
  function loadOlder(done, upto) {
    var first = items.filter(function (x) { return !x.tmp; })[0];
    if (!room || !hasOlder || loadingOlder || fresh || !first) { if (done) done(false); return; }
    loadingOlder = true; olderState(true);
    var mine = room, ep = epoch;
    api("GET", "messages?room_id=" + room + "&before=" + first.id + (upto ? "&upto=" + upto : "")).then(function (r) {
      if (mine !== room || ep !== epoch) return;
      loadingOlder = false; olderState(false);
      if (r.status !== 200) { if (r.status !== 0) fail(r); if (done) done(false); return; }
      hasOlder = !!r.j.has_more;
      prependMsgs(shown(r.j.items), r.j.rx, r.j.polls);
      if (done) done(true);
      else if (hasOlder && $("conversation").scrollHeight <= $("conversation").clientHeight + 40) loadOlder(); // الشاشة لم تمتلئ بعد
    });
  }
  /* الانتقال إلى رسالة مقتبسة: يحمّل الأقدم حتى يجدها (حد أقصى tries صفحات) */
  function jumpTo(id, tries) {
    var n = seen[id];
    if (n) {
      n.scrollIntoView({ block: "center", behavior: "smooth" });
      n.classList.add("flash"); setTimeout(function () { n.classList.remove("flash"); }, 1200);
      return;
    }
    if (!hasOlder || tries <= 0) { note("الرسالة الأصلية غير متاحة."); return; }
    loadOlder(function (ok) { if (ok) jumpTo(id, tries - 1); }, id);
  }

  /* ---------- الاستعلام: يوقظه التحديث الفوري؛ والدوري احتياط ولعلامات القراءة ---------- */
  function applySeen(id, n) { var i = items.findIndex(function (x) { return x.id === id; }); if (i >= 0 && items[i].mine && !items[i].tmp) setState(items[i], n > 0 ? "seen" : "sent"); }
  function waitingRead() {
    for (var i = items.length - 1; i >= 0; i--) { var it = items[i]; if (it.mine && !it.tmp) return it.st !== "seen" && Date.now() - it.m.created_at < 180000; }
    return false;
  }
  function schedule() {
    clearTimeout(pollTimer);
    if (!room) return;
    var rs = MsgX.rest(); // خامل: تتباعد ثم تتوقف حتى أول لمسة
    if (rs < 0) return;
    pollTimer = setTimeout(poll, Math.max(rs * 2, live && live.ok ? (waitingRead() ? 10000 : 60000) : (waitingRead() ? 6000 : 15000)));
  }
  function poll() {
    if (!room || document.hidden) { schedule(); return; }
    if (polling === room) { pollAgain = true; return; }
    var mine = room, first0 = items.filter(function (x) { return !x.tmp; })[0];
    polling = room; pollAgain = false;
    var ep = epoch;
    api("GET", "messages?room_id=" + room + (fresh ? "" : "&after=" + last + "&since=" + since + (first0 ? "&from=" + first0.id : ""))).then(function (r) {
      if (mine !== room || ep !== epoch) return;
      polling = false;
      if (r.status !== 200) {
        if (r.status === 401 || r.status === 403 || (r.j && r.j.error === "feature_disabled")) { lostRoom(r); return; } // خرج من المجموعة أو انتهت الجلسة
        if (fresh) blank(errText(r), poll); else fail(r);
        schedule(); return;
      }
      if (fresh) { note(""); clearBlank(); } else if (!$("chatNote").hidden && r.j.now) note("");
      var got = shown(r.j.items); (r.j.items || []).forEach(function (m) { last = Math.max(last, m.id); if (m.deleted_at) drop(m.id); });
      if (r.j.now) since = r.j.now;
      (r.j.gone || []).forEach(function (id) { drop(id); });
      (r.j.edited || []).forEach(function (e) {
        var it = items.filter(function (x) { return x.id === e.id; })[0];
        var nb = it ? (it.m.head || "") + (e.body || "") : "";
        if (it && (it.m.body !== nb || it.m.edited_at !== e.edited_at)) { it.m.body = nb; it.m.edited_at = e.edited_at; rebuild(it); }
      });
      var firstLoad = fresh;
      if (firstLoad) { lastRead = r.j.last_read != null ? r.j.last_read : null; readAck = lastRead || 0; readMark = readAck; srvUnread = r.j.unread || 0; hasOlder = !!r.j.has_more; }
      else if (r.j.last_read != null) lastRead = Math.max(lastRead || 0, r.j.last_read);
      if (firstLoad && lastRead != null && srvUnread > 0) {
        var f = got.filter(function (m) { return m.id > lastRead && !(me && m.user_id === me.id); })[0];
        if (f) divId = f.id;
      }
      got.forEach(function (m) {
        if (me && me.id === m.user_id) { // رسالتي: قد تكون الفقاعة المتفائلة ما زالت قائمة
          var tp = items.filter(function (x) { return x.tmp && !x.m.body.localeCompare(m.body); })[0];
          if (tp) { settle(tp, m); last = Math.max(last, m.id); return; }
        }
        addMsg(m); last = Math.max(last, m.id);
      });
      items.forEach(function (it) { if (r.j.rx && !it.tmp && it.id >= (r.j.rx_from || 0)) { setRx(it, (r.j.rx || {})[it.id]); setPoll(it, (r.j.polls || {})[it.id]); } });
      if (r.j.pins) { pins = r.j.pins; paintPin(); }
      Object.keys(r.j.ticks || {}).forEach(function (id) { applySeen(Number(id), r.j.ticks[id]); });
      got.forEach(function (m) { if (m.seen) applySeen(m.id, m.seen); });
      if (firstLoad) {
        fresh = false; if (!items.length) blankEmpty();
        var dn = items.filter(function (x) { return x.id === divId; })[0];
        if (dn) $("conversation").scrollTop = Math.max(0, (dn.divNode || dn.node).offsetTop - 12);
        else toEnd(false);
        badgeUpdate();
        if (hasOlder && $("conversation").scrollHeight <= $("conversation").clientHeight + 40) loadOlder();
      }
      scheduleRead();
      if (r.j.more || pollAgain) { clearTimeout(pollTimer); pollTimer = setTimeout(poll, 300); } // وصل أكثر من صفحة: أكمل فوراً
      else schedule();
    });
  }
  function roomOf(id) { return rooms.filter(function (x) { return x.id === id; })[0] || null; }
  function clearBlank() { var b = $("conversation").querySelector(".chat-blank"); if (b) b.remove(); }
  function blank(text, again) {
    clearBlank(); var b = el("div", "chat-blank"); b.appendChild(el("span", "", text)); b.setAttribute("role", "status");
    if (again) { var x = el("button", "", "إعادة المحاولة"); x.type = "button"; x.addEventListener("click", function () { again(); }); b.appendChild(el("br")); b.appendChild(x); }
    $("conversation").appendChild(b);
  }
  function blankEmpty() { blank("ابدأ المحادثة مع زملائك في مجموعتك."); }
  function clearThread() {
    epoch++; clearTimeout(pollTimer); clearTimeout(readTimer);
    editing = null; replyTo = null; pend = null; polling = false; pollAgain = false; pins = []; last = 0; since = 0; seen = {}; items = []; vis = {}; lastRead = null; readAck = 0; readMark = 0; divId = 0; srvUnread = 0; fresh = true; busy = false;
    hasOlder = false; loadingOlder = false; mic.cancel(); find.close(); MsgX.stopVoice(); closeMenu(); closeSeen(); if (!$("attachSheet").hidden) { $("attachSheet").hidden = true; stack = []; }
    $("conversation").textContent = ""; if (io) io.disconnect();
    olderBox = el("div", "chat-older", "جارٍ تحميل الرسائل الأقدم…"); olderBox.hidden = true; olderBox.setAttribute("role", "status"); $("conversation").appendChild(olderBox);
  }
  function open(id) {
    var r = roomOf(id); if (!r) return;
    clearThread(); room = id; note(""); $("chatLayout").dataset.view = "thread";
    me.mod = isModerator(r);
    $("activeTitle").textContent = r.name; $("roomAv").textContent = String(r.name || "؟").trim().charAt(0).toUpperCase();
    $("roomAv").parentNode.className = $("roomAv").parentNode.className.replace(/ ?hue-\d/, "") + " hue-" + hue(r.id);
    subText = (r.members ? Number(r.members).toLocaleString(loc()) + " " + t("عضو") + " · " : "") + [r.department, t("المرحلة") + " " + r.stage].filter(Boolean).join(" · ");
    $("activeSubtitle").textContent = subText; $("activeSubtitle").title = [r.university, r.college, r.department].filter(Boolean).join(" / "); $("activeSubtitle").classList.remove("is-live");
    ["sendForm", "muteBtn", "findBtn"].forEach(function (x) { $(x).hidden = false; });
    paintMute(r); $("manageLink").hidden = !me.mod; $("manageLink").href = "group-chat-admin.html?" + new URLSearchParams({ stage_id: r.stage_id, room: r.id });
    blank("جارٍ تحميل المحادثة…"); badgeUpdate(); renderRooms();
    paintPin(); paintPending(); setMsg(MsgX.draft(dkey())); at.reset(); at.ready($("messageInput").value); poll();
    if (live) live.restart();
    try { history.replaceState({}, "", "group-chat.html?room=" + id); } catch (e) { /* لا يهم */ }
  }
  /* العودة إلى القائمة بلا محادثة مفتوحة */
  function closeRoom() {
    room = null; clearThread(); if (live) live.restart(); delete $("chatLayout").dataset.view;
    $("activeTitle").textContent = t("اختر مجموعتك"); $("activeSubtitle").textContent = t("ستظهر هنا رسائل مجموعتك الدراسية"); $("roomAv").textContent = "";
    ["sendForm", "muteBtn", "findBtn", "manageLink"].forEach(function (x) { $(x).hidden = true; });
    paintPin(); paintPending(); badgeUpdate(); blank("اختر مجموعة من القائمة لعرض الرسائل."); renderRooms();
    try { history.replaceState({}, "", "group-chat.html"); } catch (e) { /* لا يهم */ }
  }
  function lostRoom(r) {
    rooms = rooms.filter(function (x) { return x.id !== room; }); roomSig = ""; closeRoom(); $("joinStatus").textContent = t(errText(r));
    if (r.status === 401) init(); else refreshRooms();
  }

  /* ---------- قائمة مجموعاتي ---------- */
  function isModerator(r) { // للإظهار فقط؛ الخادم يتحقق من النطاق في كل عملية
    return !!(me && (me.admin || (me.scopes || []).some(function (s) {
      return s.level === "rep" && s.node_id === ({ stage: r.stage_id, department: r.department_id, college: r.college_id, university: r.university_id })[s.type];
    })));
  }
  function setUnread(id, n) { var r = roomOf(id); if (r && r.unread !== n) { r.unread = n; roomSig = JSON.stringify(rooms); renderRooms(); } }
  function renderRooms() {
    var root = $("roomList"); root.textContent = ""; $("roomCount").textContent = rooms.length;
    if (!rooms.length) {
      root.appendChild(el("p", "muted", myProfile && myProfile.membership === "pending"
        ? "ستنضم إلى مجموعة مرحلتك تلقائياً بعد أن يؤكّد ممثل المرحلة عضويتك. يمكنك مراسلته الآن من «الرسائل الخاصة»."
        : myProfile ? "لا توجد مجموعة لمرحلتك بعد؛ ستُنشأ تلقائياً عند تأكيد أول طالب فيها." : "سجّل قسمك ومرحلتك لتنضم إلى مجموعة مرحلتك تلقائياً."));
    }
    rooms.forEach(function (r) {
      var b = el("button", "room hue-" + hue(r.id) + (r.id === room ? " is-active" : "")), av = raw("span", "chat-head-av", String(r.name || "؟").trim().charAt(0).toUpperCase()), info = el("span", "room-info");
      b.type = "button"; b.dataset.roomId = r.id; if (r.id === room) b.setAttribute("aria-current", "true"); av.setAttribute("aria-hidden", "true"); b.appendChild(av);
      info.appendChild(raw("strong", "", r.name)); info.appendChild(raw("small", "", r.department + " · " + t("المرحلة") + " " + r.stage)); b.appendChild(info);
      if (r.muted) { var q = MX.icon("bellOff", 16); q.setAttribute("role", "img"); q.setAttribute("aria-label", t("الإشعارات مكتومة")); b.appendChild(q); }
      if (r.unread) b.appendChild(raw("span", "unread", r.unread > 99 ? "99+" : r.unread));
      b.addEventListener("click", function () { if (r.id !== room) open(r.id); else $("chatLayout").dataset.view = "thread"; });
      root.appendChild(b);
    });
  }
  function refreshRooms() {
    return api("GET", "rooms").then(function (r) {
      if (r.status !== 200) return r;
      roomsAt = Date.now();
      var sig = JSON.stringify(r.j.items || []), rq = r.j.requests || [], rs = JSON.stringify(rq);
      if (sig !== roomSig) { roomSig = sig; rooms = r.j.items || []; renderRooms(); var cur = roomOf(room); if (cur) paintMute(cur); }
      if (rs !== reqSig) {
        reqSig = rs; var LBL = { pending: "بانتظار الموافقة", rejected: "رُفض الطلب", revoked: "سُحبت العضوية" }, ul = $("requestList"); ul.textContent = "";
        rq.forEach(function (x) { ul.appendChild(raw("li", "", x.name + " — " + t(LBL[x.status] || ""))); }); ul.hidden = !rq.length;
        if (!rq.some(function (x) { return x.status === "pending"; })) $("joinStatus").textContent = "";
      }
      if (room && !roomOf(room)) closeRoom();
      return r;
    });
  }
  function paintMute(r) {
    var b = $("muteBtn"); b.textContent = ""; b.appendChild(MX.icon(r.muted ? "bellOff" : "bell", 22)); b.setAttribute("aria-pressed", String(!!r.muted));
    b.title = t(r.muted ? "تفعيل إشعارات المجموعة" : "كتم إشعارات المجموعة"); b.setAttribute("aria-label", b.title);
  }

  /* ---------- الإرسال المتفائل: ساعة ← ✓ ← ✓✓ ---------- */
  function settle(tp, real) { // تثبيت الفقاعة المؤقتة برقمها الحقيقي
    if (seen[real.id]) { removeTmp(tp); return; }
    delete seen[tp.id]; clearBlank();
    tp.id = real.id; tp.m = real; setPoll(tp, tp.poll); tp.tmp = false; tp.node.dataset.id = real.id; tp.node.classList.remove("is-tmp");
    seen[real.id] = tp.node;
    tp.node.querySelector(".chat-time").textContent = new Date(real.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    items.sort(function (a, b) { return (a.tmp ? 1 : 0) - (b.tmp ? 1 : 0) || a.id - b.id; });
    if (io) io.observe(tp.node);
    setState(tp, real.seen > 0 ? "seen" : "sent");
    layout();
  }
  function removeTmp(tp) {
    var i = items.indexOf(tp); if (i < 0) return;
    [tp.dayNode, tp.divNode, tp.node].forEach(function (n) { if (n) n.remove(); });
    delete seen[tp.id]; items.splice(i, 1); layout();
  }
  /* صورة أو صوت: فقاعة فورية بالملف المحلي ريثما يُرفع. line(id) ← سطر الملف في نص الرسالة */
  /* الخادم يقبل رسالة كل 1.2 ثانية: كل ما يُرسل يمرّ في دور واحد بترتيبه، وما يُرفض للسرعة يُعاد مرة واحدة.
     prep() وعد يعيد جسم الطلب (بعد رفع الصورة إن وُجدت) */
  var sendQ = Promise.resolve(), sentAt = 0;
  function wait(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }
  function postMsg(prep) {
    var go = function (pl) { return api("POST", "send", pl).then(function (r) { sentAt = Date.now(); return r; }); };
    var job = sendQ.then(prep).then(function (pl) {
      return wait(sentAt + 1250 - Date.now()).then(function () { return go(pl); }).then(function (r) { return r.status === 429 && r.j.error === "slow_down" ? wait(1400).then(function () { return go(pl); }) : r; });
    });
    sendQ = job.catch(function () { /* يعالجه صاحبه */ });
    return job;
  }
  function sendMedia(line, url, cap, upload) {
    var cid = MsgX.uid(), rt = replyTo, to = room, head = rt ? RE + JSON.stringify({ id: rt.id, n: rt.n, t: rt.t }) + "\n" : "", tail = cap ? "\n" + cap : "";
    var tp = addMsg({ id: "tmp" + (++tmpN), user_id: me.id, user_name: "", body: head + line(url) + tail, created_at: Date.now() }, true);
    replyTo = null; pend = null; paintPending(); note("");
    postMsg(function () {
      return upload().then(function (pid) { MsgX.keep(pid, url); tp.m.body = head + line(pid) + tail; var pl = { room_id: to, client_id: cid, body: cap, media: pid }; if (rt) pl.reply_to = rt.id; return pl; });
    }).then(function (r) {
      if (r.status !== 201) { removeTmp(tp); fail(r); return; }
      if (to !== room) return;
      if (items.indexOf(tp) >= 0) settle(tp, msg(r.j.item));
      schedule();
    }).catch(function (e) { removeTmp(tp); note(e.message); });
  }
  function photo(files) {
    if (!room || editing) return;
    MsgX.compose(files, $("messageInput").value.trim(), function (p, cap) {
      clearMsg();
      sendMedia(function (id) { return MsgX.IMG + JSON.stringify({ id: id, w: p.w, h: p.h }); }, p.url, cap, function () { return MsgX.upload(p); });
    }, note);
  }
  /* فيديو أو مستند: يُرفع أولاً خارج طابور الإرسال حتى لا يوقف الرسائل النصية */
  function big(files) {
    if (!room || editing) return;
    var to0 = room;
    MsgX.composeBig(files[0], $("messageInput").value.trim(), function (p, cap) {
      if (to0 !== room) return;
      clearMsg();
      MsgX.uploadBig(p, note).then(function (id) {
        if (to0 !== room) { note("لم يُرسل الملف لأنك غيّرت المجموعة أثناء الرفع."); return; }
        sendMedia(function (x) { return MsgX.bigLine(p, x); }, p.url, cap, function () { return Promise.resolve(id); });
      }, function (e) { if (to0 === room && cap) setMsg(cap); note(e.message); });
    }, note);
  }
  var mic = MsgX.recorder({ form: $("sendForm"), btn: $("micBtn"), note: note, ready: function () { return !!room && !editing; }, send: function (p) {
    sendMedia(function (id) { return MsgX.VOICE + JSON.stringify({ id: id, d: p.d, w: p.w }); }, p.url, "", function () { return MsgX.uploadVoice(p); });
  } });
  var find = MsgX.finder({ btn: $("findBtn"), box: $("findBar"), path: function (q) { return "group-chat/search?room_id=" + room + "&q=" + q; }, who: function (m) { return me && m.by === me.id ? t("أنت") : m.n; }, jump: function (id) { jumpTo(id, 6); } });
  MsgX.onPaste($("messageInput"), photo);
  /* المسودة: ما كُتب ولم يُرسل يبقى لكل غرفة. setMsg يكتب في الحقل، وclearMsg يفرغه ويمسح المسودة */
  function dkey() { return "r" + room; }
  function fit() { var x = $("messageInput"); x.style.height = "auto"; x.style.height = Math.min(x.scrollHeight, 140) + "px"; x.style.overflowY = x.scrollHeight > 140 ? "auto" : "hidden"; sendBtnState(); }
  function setMsg(v) { $("messageInput").value = v; fit(); }
  function clearMsg() { setMsg(""); MsgX.draft(dkey(), ""); }
  var at = MsgX.mentions({ input: $("messageInput"), form: $("sendForm"), load: function () { var rm = room; return api("GET", "members?room_id=" + rm).then(function (r) { return r.status === 200 && rm === room ? r.j.items : null; }); } });
  function sendBtnState() { var on = !!($("messageInput").value.trim() || pend); $("sendBtn").classList.toggle("show", on); $("sendBtn").classList.toggle("is-empty", !on); }
  $("sendForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var body = $("messageInput").value.trim();
    if ((!body && !pend) || !room) return;
    if (editing) {
      var ed = editing; stopEdit(); paintPending();
      if (body === ed.parsed.text) return;
      api("POST", "edit", { message_id: ed.id, body: body }).then(function (r) {
        if (r.status === 200) { ed.m.body = (ed.m.head || "") + r.j.item.body; if (r.j.item.edited_at) ed.m.edited_at = r.j.item.edited_at; rebuild(ed); }
        else fail(r);
      });
      return;
    }
    var rt = replyTo, pa = pend, saved = $("messageInput").value;
    var payload = { room_id: room, client_id: MsgX.uid(), body: body };
    if (pa) payload.attach = pa;
    if (rt) payload.reply_to = rt.id;
    var who = at.find(body); if (who.length) payload.mentions = who.map(function (x) { return x[0]; });
    /* فقاعة مؤقتة فوراً: النص كما سيظهر (الاقتباس والمرفق يُعاد رسمهما من الخادم عند التثبيت) */
    var look = (who.length ? "[[at]]" + JSON.stringify({ u: who }) + "\n" : "") + (rt ? RE + JSON.stringify({ id: rt.id, n: rt.n, t: rt.t }) + "\n" : "") + (pa ? ATT + JSON.stringify(pa) + (body ? "\n" : "") : "") + body;
    clearBlank();
    var tp = addMsg({ id: "tmp" + (++tmpN), user_id: me.id, user_name: "", body: look, created_at: Date.now() }, true);
    pend = null; replyTo = null; paintPending(); clearMsg(); note(""); if (typer) typer.reset();
    postMsg(function () { return payload; }).then(function (r) {
      if (payload.room_id !== room) { if (r.status !== 201) fail(r); return; } // انتقل إلى غرفة أخرى أثناء الإرسال
      if (r.status === 201) {
        if (tp && items.indexOf(tp) >= 0) settle(tp, msg(r.j.item)); // last يتقدم من الاستعلام وحده حتى لا تفوت رسالة وصلت قبلها
        schedule();
      } else {
        if (tp) removeTmp(tp);
        if (!$("messageInput").value) { setMsg(saved); MsgX.draft(dkey(), saved); } pend = pa; replyTo = rt; paintPending();
        fail(r);
      }
    });
  });
  $("messageInput").addEventListener("input", function () { fit(); if (!editing && room) MsgX.draft(dkey(), this.value); });
  $("messageInput").addEventListener("keydown", function (e) {
    /* الكمبيوتر: Enter يرسل (Shift+Enter سطر جديد). اللمس: Enter سطر جديد والإرسال بالزر */
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !COARSE) { e.preventDefault(); if (this.value.trim() || pend) $("sendForm").requestSubmit(); }
  });
  document.addEventListener("mx:unread", function (e) { var n = e.detail.dm; $("dmLinkN").hidden = !n; $("dmLinkN").textContent = n > 99 ? "99+" : n || ""; });
  window.addEventListener("pageshow", function (e) { if (e.persisted) { MX.unread(); poll(); } });
  document.addEventListener("visibilitychange", function () { if (document.hidden) { clearTimeout(pollTimer); return; } if (!me) return; MX.unread(); poll(); scheduleRead(); if (Date.now() - roomsAt > 60000) refreshRooms(); });
  ["pointerdown", "keydown"].forEach(function (n) { window.addEventListener(n, function () { if (me && Date.now() - roomsAt > 120000) { roomsAt = Date.now(); refreshRooms(); if (room) poll(); } }, { passive: true }); });
  live = MsgX.live({
    target: function () { return room ? "room=" + room : ""; },
    onChange: function (first) { if (!first) poll(); },
    onInbox: function () { MX.unread(); },
    onTyping: function (names) { if (!room) return; var s = MsgX.typingText(names, true); $("activeSubtitle").textContent = s || subText; $("activeSubtitle").classList.toggle("is-live", !!s); }
  });
  typer = MsgX.typing($("messageInput"), function () { return room && !editing ? { room: room } : null; });

  $("muteBtn").addEventListener("click", function () {
    var r = roomOf(room); if (!r) return; var on = !r.muted;
    api("POST", "mute", { room_id: r.id, muted: on }).then(function (x) { if (x.status !== 200) { fail(x); return; } r.muted = on ? 1 : 0; roomSig = JSON.stringify(rooms); paintMute(r); renderRooms(); MX.toast(on ? "لن تصلك إشعارات هذه المجموعة." : "ستصلك إشعارات هذه المجموعة."); });
  });
  $("backToRooms").addEventListener("click", function () {
    if (rooms.length === 1) { /* مجموعة واحدة: الرجوع إلى المنصة */
      var dept = (myProfile && myProfile.department_id) || 0;
      if (!dept) { try { var s = JSON.parse(localStorage.getItem("iq.dept") || "null"); dept = s && Number(s.id) || 0; } catch (e) { /* لا قسم محفوظ */ } }
      location.href = dept ? "platform.html?dept=" + dept + (myProfile && myProfile.stage ? "&stage=" + myProfile.stage : "") : "index.html";
      return;
    }
    var id = room; closeRoom(); var b = $("roomList").querySelector("[data-room-id='" + id + "']"); if (b) b.focus();
  });
  $("joinForm").addEventListener("submit", function (e) {
    e.preventDefault(); var button = this.querySelector("button"); button.disabled = true;
    api("POST", "join", { room_id: null, invite_code: $("joinCode").value.trim() }).then(function (r) {
      button.disabled = false;
      if (r.status === 0 || r.status >= 300) { $("joinStatus").textContent = t(errText(r)); return; }
      $("joinCode").value = ""; $("joinPanel").open = false;
      $("joinStatus").textContent = r.j.status === "pending" ? t("أُرسل الطلب إلى ممثل المرحلة للمراجعة.") : "";
      refreshRooms().then(function () { if (r.j.status === "member") open(r.j.id); });
    });
  });

  /* المجموعة تتبع المرحلة المسجّلة في الحساب (وليس القسم الذي تتصفحه): نوضّح ذلك ونعطي رابط التغيير */
  function profileBanner() {
    return fetch("/api/catalog/me", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (d) {
      var p = d && d.profile, box = $("profileBanner"); myProfile = p || null; box.textContent = "";
      if (!p) box.appendChild(el("span", "", "لم تسجّل قسمك ومرحلتك بعد."));
      else {
        box.appendChild(raw("span", "", t("مجموعتك تتبع مرحلتك المسجّلة:") + " " + p.department + " · " + p.university + " · " + t("المرحلة") + " " + p.stage + "."));
        var here = null; try { here = JSON.parse(localStorage.getItem("iq.dept") || "null"); } catch (e) { /* لا قسم محفوظ */ }
        if (here && here.id && Number(here.id) !== Number(p.department_id)) { box.appendChild(document.createTextNode(" ")); box.appendChild(el("span", "muted", "(القسم الذي تتصفحه الآن مختلف عن قسمك المسجّل.)")); }
      }
      box.appendChild(document.createTextNode(" "));
      var a = el("a", "", p ? "تغيير مرحلتي المسجّلة" : "سجّل قسمك ومرحلتك"); a.href = "join.html"; box.appendChild(a);
      box.hidden = false; if (!rooms.length && roomsAt) renderRooms();
    }).catch(function () { /* اختياري */ });
  }
  function hideSplash() { var sp = $("chatSplash"); if (!sp) return; sp.classList.add("dfa-out"); setTimeout(function () { sp.remove(); }, 300); }
  function stopped(r) { // لا جلسة أو خطأ: رسالة واضحة وزر مناسب
    me = null; $("roomList").textContent = ""; $("joinPanel").hidden = true; var b = $("authBanner"); b.hidden = false; b.textContent = t(errText(r)) + " "; clearBlank();
    if (r.status === 401) { var a = el("a", "", "تسجيل الدخول"); a.href = "login.html?next=group-chat.html"; b.appendChild(a); }
    else { var x = el("button", "", "إعادة المحاولة"); x.type = "button"; x.addEventListener("click", init); b.appendChild(x); }
  }
  function init() {
    $("authBanner").hidden = true;
    fetch("/api/auth/me", { credentials: "same-origin" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status === 200 && !j.user ? 401 : r.status, j: j }; }); }, function () { return { status: 0, j: {} }; }).then(function (r) {
      if (r.status !== 200) { stopped(r); return; }
      me = r.j.user; MsgX.setMe(me.id); $("joinPanel").hidden = false; profileBanner();
      return refreshRooms().then(function (x) {
        if (x.status !== 200) { stopped(x); return; }
        var want = Number(new URLSearchParams(location.search).get("room")), first = want || (rooms[0] && rooms[0].id);
        if (rooms.length === 1) $("backToRooms").setAttribute("aria-label", t("العودة إلى المنصة"));
        if (!room) blank(rooms.length ? "اختر مجموعة من القائمة لعرض الرسائل." : "ستظهر هنا رسائل مجموعتك الدراسية");
        if (want && !roomOf(want)) $("joinStatus").textContent = t("هذه المجموعة تظهر للأعضاء المقبولين.");
        else if (first) open(first);
        MX.unread();
      });
    }).then(hideSplash, hideSplash);
  }
  setTimeout(hideSplash, 8000); /* أمان: لا تبقى الشاشة إن تعطّل الطلب */
  init();
})();
