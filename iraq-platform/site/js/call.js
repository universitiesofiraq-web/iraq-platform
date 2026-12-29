/* js/call.js — اتصال صوتي ومرئي بين شخصين (WebRTC) من الرسائل الخاصة. الصوت والصورة بين الجهازين مباشرة؛ الخادم ينقل الإشارة فقط (/api/call/*).
   STUN مجاني بلا خادم ترحيل (TURN): بعض الشبكات (خصوصاً بيانات الهاتف) تمنع الاتصال المباشر، فنقولها صراحة.
   Calls.start(peer, name, video) للمتصل، وCalls.check() يستدعيه التحديث الفوري (msgx.js) ليظهر الرنين. */
(function () {
  "use strict";
  var ICE = [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
  var RING_MS = 45000, CONNECT_MS = 25000;
  var cur = null, seen = "", asking = false;
  function t(s) { return window.MsgX && MsgX.t ? MsgX.t(s) : s; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function api(method, path, body) {
    var o = { method: method, credentials: "same-origin", cache: "no-store", keepalive: method === "POST" && path === "end" };
    if (body) { o.headers = { "content-type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch("/api/call/" + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); }, function () { return { status: 0, j: {} }; });
  }
  var ERR = {
    no_reply_yet: "يمكنك الاتصال بعد أن يردّ عليك الطرف الآخر برسالة.", cant_message: "لا يمكنك مراسلة هذا الحساب.",
    slow_down: "اتصالات كثيرة، تمهّل قليلاً.", ended: "انتهت المكالمة.", no_media: "اسمح للموقع باستعمال الميكروفون (والكاميرا) ثم أعد المحاولة.",
    unsupported: "متصفحك لا يدعم المكالمات.", direct: "تعذر الاتصال المباشر بين الشبكتين. جرّبا شبكة Wi‑Fi أو أرسلا رسالة صوتية."
  };
  function supported() { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  /* ---------- الشاشة ---------- */
  function screen(name, video, status) {
    var v = el("div", "mx-call" + (video ? " is-video" : "")); v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", t(video ? "اتصال مرئي" : "اتصال صوتي")); v.setAttribute("data-i18n-skip", "");
    var remote = el("video", "mx-call-remote"); remote.autoplay = true; remote.playsInline = true; remote.setAttribute("playsinline", ""); v.appendChild(remote);
    var top = el("div", "mx-call-top"); top.appendChild(el("span", "mx-call-av", (String(name || "?").trim().charAt(0) || "?").toUpperCase()));
    var nm = el("strong", "mx-call-name"); var bdi = el("bdi", "", name); nm.appendChild(bdi); top.appendChild(nm);
    var st = el("p", "mx-call-st", t(status)); st.setAttribute("role", "status"); top.appendChild(st); v.appendChild(top);
    var local = el("video", "mx-call-local"); local.autoplay = true; local.muted = true; local.playsInline = true; local.setAttribute("playsinline", ""); local.hidden = true; v.appendChild(local);
    var bar = el("div", "mx-call-bar"); v.appendChild(bar);
    document.body.appendChild(v);
    return { root: v, remote: remote, local: local, bar: bar, st: st };
  }
  function button(cls, label, fn) {
    var b = el("button", "mx-call-b " + cls); b.type = "button"; b.appendChild(el("span", "mx-call-ico")); b.appendChild(el("small", "", t(label)));
    b.addEventListener("click", function () { fn(b); }); return b;
  }
  function say(c, s) { if (c.ui) c.ui.st.textContent = t(s); }
  function talkBar(c) {
    var bar = c.ui.bar; bar.textContent = "";
    function toggle(kind, b) { if (!c.stream) return; var on = true; c.stream.getTracks().forEach(function (x) { if (x.kind === kind) { x.enabled = !x.enabled; on = x.enabled; } }); b.classList.toggle("is-off", !on); b.setAttribute("aria-pressed", String(!on)); }
    bar.appendChild(button("is-mic", "الميكروفون", function (b) { toggle("audio", b); }));
    if (c.video) bar.appendChild(button("is-cam", "الكاميرا", function (b) { toggle("video", b); }));
    var hang = button("is-end", "إنهاء", function () { hangup(c, true); }); bar.appendChild(hang); hang.focus({ preventScroll: true });
  }

  /* ---------- دورة المكالمة ---------- */
  function stop(c) {
    clearInterval(c.poll); clearInterval(c.clock); clearTimeout(c.limit); clearTimeout(c.drop); if (navigator.vibrate) try { navigator.vibrate(0); } catch (e) { /* لا شيء */ }
    if (c.stream) c.stream.getTracks().forEach(function (x) { x.stop(); });
    if (c.dc) c.dc.onclose = c.dc.onmessage = null;
    if (c.pc) { c.pc.onconnectionstatechange = null; var pc = c.pc; setTimeout(function () { pc.close(); }, 300); }
    c.dead = true;
  }
  /* why: نص يُعرض ثم تُغلق الشاشة؛ بلا why تُغلق فوراً */
  function close(c, why) {
    if (c.dead) return; stop(c);
    var done = function () { if (c.ui) c.ui.root.remove(); if (cur === c) cur = null; };
    if (!why) { done(); return; }
    say(c, why); c.ui.local.hidden = true; c.ui.bar.textContent = ""; c.ui.bar.appendChild(button("is-end", "إغلاق", done)); setTimeout(done, 6000);
  }
  function hangup(c, byMe, why) {
    if (c.dead) return;
    if (byMe && c.dc && c.dc.readyState === "open") try { c.dc.send("bye"); } catch (e) { /* أُغلق */ }
    if (c.id) api("POST", "end", { id: c.id });
    close(c, why);
  }
  function media(video) { return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } : false }); }
  function wire(c) {
    var pc = c.pc = new RTCPeerConnection({ iceServers: ICE });
    c.stream.getTracks().forEach(function (x) { pc.addTrack(x, c.stream); });
    if (c.video) { c.ui.local.srcObject = c.stream; c.ui.local.hidden = false; var lp = c.ui.local.play(); if (lp && lp.catch) lp.catch(function () { /* autoplay */ }); }
    pc.ontrack = function (e) { if (c.ui.remote.srcObject !== e.streams[0]) c.ui.remote.srcObject = e.streams[0]; var p = c.ui.remote.play(); if (p && p.catch) p.catch(function () { /* autoplay */ }); };
    pc.onconnectionstatechange = function () {
      var s = pc.connectionState;
      if (s === "connected") {
        clearTimeout(c.limit); clearTimeout(c.drop); c.ui.root.classList.add("is-live");
        if (!c.since) c.since = Date.now();
        clearInterval(c.clock); c.clock = setInterval(function () { var n = Math.floor((Date.now() - c.since) / 1000); c.ui.st.textContent = "\u2066" + Math.floor(n / 60) + ":" + ("0" + n % 60).slice(-2) + "\u2069"; }, 500);
      } else if (s === "disconnected") { clearInterval(c.clock); say(c, "ضعف الاتصال…"); c.drop = setTimeout(function () { hangup(c, true, "انقطع الاتصال."); }, 12000); }
      else if (s === "failed") hangup(c, true, c.since ? "انقطع الاتصال." : ERR.direct);
    };
    return pc;
  }
  function channel(c, dc) { c.dc = dc; dc.onmessage = function (e) { if (e.data === "bye") hangup(c, false, "انتهت المكالمة."); }; }
  /* ننتظر جمع العناوين ثم نرسل الوصف كاملاً (رسالتان فقط بدل إشارات متتابعة) */
  function gathered(pc) {
    return new Promise(function (ok) {
      if (pc.iceGatheringState === "complete") return ok();
      var timer = setTimeout(done, 3500);
      function check() { if (pc.iceGatheringState === "complete") done(); }
      function done() { clearTimeout(timer); pc.removeEventListener("icegatheringstatechange", check); ok(); }
      pc.addEventListener("icegatheringstatechange", check);
    });
  }
  function connectLimit(c) { c.limit = setTimeout(function () { hangup(c, true, ERR.direct); }, CONNECT_MS); }

  function start(peer, name, video, note) {
    if (cur) return;
    if (!supported()) { note(ERR.unsupported); return; }
    var c = cur = { video: !!video, ui: screen(name, video, "جارٍ الاتصال…") };
    c.ui.bar.appendChild(button("is-end", "إلغاء", function () { hangup(c, true); }));
    media(video).then(function (stream) {
      if (c.dead) { stream.getTracks().forEach(function (x) { x.stop(); }); return; }
      c.stream = stream; var pc = wire(c); channel(c, pc.createDataChannel("m")); talkBar(c);
      return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return gathered(pc); }).then(function () {
        if (c.dead) return;
        return api("POST", "start", { peer: peer, video: !!video, offer: pc.localDescription.sdp }).then(function (r) {
          if (r.status !== 201) { close(c, ERR[r.j.error] || "تعذر الاتصال، حاول مرة أخرى."); return; }
          if (c.dead) { api("POST", "end", { id: r.j.id }); return; }
          c.id = r.j.id; say(c, "يرنّ…");
          var until = Date.now() + RING_MS, busy = false;
          c.poll = setInterval(function () {
            if (Date.now() > until) { hangup(c, true, "لا رد."); return; }
            if (busy) return; busy = true;
            api("GET", "state?id=" + c.id).then(function (s) {
              busy = false; if (c.dead || s.status !== 200) return;
              if (s.j.state === "active" && s.j.answer) { clearInterval(c.poll); say(c, "جارٍ التوصيل…"); connectLimit(c); pc.setRemoteDescription({ type: "answer", sdp: s.j.answer }).catch(function () { hangup(c, true, ERR.direct); }); }
              else if (s.j.state === "ended") close(c, "لم يتم الرد.");
            });
          }, 1500);
        });
      });
    }).catch(function (e) { hangup(c, true, e && /NotAllowed|NotFound|NotReadable|Overconstrained/.test(e.name) ? ERR.no_media : "تعذر الاتصال، حاول مرة أخرى."); });
  }

  function ring(call) {
    var c = cur = { id: call.id, video: call.video, ui: screen(call.name, call.video, call.video ? "اتصال مرئي وارد…" : "اتصال صوتي وارد…") };
    if (navigator.vibrate) try { navigator.vibrate([600, 400, 600, 400, 600]); } catch (e) { /* غير مدعوم */ }
    c.ui.bar.appendChild(button("is-end", "رفض", function () { hangup(c, true); }));
    var yes = button("is-yes", "رد", function () {
      if (!supported()) { hangup(c, true, ERR.unsupported); return; }
      clearInterval(c.poll); c.ui.bar.textContent = ""; say(c, "جارٍ التوصيل…");
      media(c.video).then(function (stream) {
        if (c.dead) { stream.getTracks().forEach(function (x) { x.stop(); }); return; }
        c.stream = stream; var pc = wire(c); pc.ondatachannel = function (e) { channel(c, e.channel); }; talkBar(c);
        return pc.setRemoteDescription({ type: "offer", sdp: call.offer }).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return gathered(pc); }).then(function () {
          if (c.dead) return;
          return api("POST", "answer", { id: c.id, answer: pc.localDescription.sdp }).then(function (r) {
            if (r.status !== 200) close(c, r.status === 409 ? ERR.ended : "تعذر الاتصال، حاول مرة أخرى."); else if (!c.since) connectLimit(c);
          });
        });
      }).catch(function (e) { hangup(c, true, e && /NotAllowed|NotFound|NotReadable|Overconstrained/.test(e.name) ? ERR.no_media : "تعذر الاتصال، حاول مرة أخرى."); });
    });
    c.ui.bar.appendChild(yes); yes.focus({ preventScroll: true });
    var busy = false;
    c.poll = setInterval(function () { // ألغى المتصل أو رُدّ من جهاز آخر
      if (busy) return; busy = true;
      api("GET", "state?id=" + c.id).then(function (s) { busy = false; if (s.status === 200 && s.j.state !== "ringing") close(c); });
    }, 2000);
  }
  function check() {
    if (cur || asking) return; asking = true;
    api("GET", "incoming").then(function (r) {
      asking = false; var call = r.status === 200 && r.j.call;
      if (call && !cur && call.id !== seen) { seen = call.id; ring(call); }
    });
  }
  window.addEventListener("pagehide", function () { if (cur && !cur.dead) hangup(cur, true); });
  window.Calls = { start: start, check: check };
})();
