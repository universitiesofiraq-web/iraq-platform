/* js/sw-push.js — استلام الإشعار وعرضه وفتحه، يحمّله sw.js بـ importScripts.
   الرسالة مشفّرة من الخادم: {title, body, url, tag, kind, ts, actions?: [{action, title, url}]}.
   الأزرار تظهر حيث يدعمها النظام؛ وفي iPhone وiPad الضغط على الإشعار نفسه يفتح الوجهة. */
(function () {
  "use strict";
  var HOME = "platform.html";
  function safeTarget(u) {
    var t;
    try { t = new URL(u || HOME, self.registration.scope); } catch (e) { t = null; }
    return t && t.origin === self.location.origin ? t : new URL(HOME, self.registration.scope);
  }
  function options(m) {
    var acts = Array.isArray(m.actions) ? m.actions.filter(function (a) { return a && a.action && a.title && a.url; }).slice(0, 2) : [];
    var max = (self.Notification && self.Notification.maxActions) || 0;
    var o = {
      body: String(m.body || ""), tag: String(m.tag || "dafatna"),
      icon: "/assets/icon-192.png", badge: "/assets/notify-badge.png",
      lang: "ar", dir: "rtl", timestamp: typeof m.ts === "number" ? m.ts : Date.now(),
      // رسالة جديدة من الشخص نفسه تنبّه من جديد؛ أما تحديث إشعار المادة فيحلّ محل السابق بصمت
      renotify: m.kind === "message", data: { url: m.url || HOME, actions: {} }
    };
    acts.forEach(function (a) { o.data.actions[a.action] = a.url; });
    if (max && acts.length) o.actions = acts.slice(0, max).map(function (a) { return { action: a.action, title: a.title }; });
    return o;
  }
  self.addEventListener("push", function (e) {
    var m = null;
    try { m = e.data ? e.data.json() : null; } catch (err) { m = null; }
    if (!m || typeof m !== "object") m = { title: "دفعتنا", body: "لديك إشعار جديد" };
    e.waitUntil(self.registration.showNotification(String(m.title || "دفعتنا"), options(m)));
  });
  self.addEventListener("notificationclick", function (e) {
    e.notification.close();
    var d = e.notification.data || {};
    var href = safeTarget((e.action && d.actions && d.actions[e.action]) || d.url).href;
    e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      var same = list.filter(function (c) { return c.url === href; })[0];
      if (same && "focus" in same) return same.focus();
      // لا ننقل نافذة قد يكون الطالب يكتب فيها: القارئ والدفتر والمحادثات والرفع
      var c = list.filter(function (x) { return "navigate" in x && !/\/(pdf-notes|dm|group-chat|upload|upload-center|announce|admin|manage|timetable-admin|qbank)/.test(new URL(x.url).pathname); })[0];
      if (!c) return self.clients.openWindow(href);
      return c.focus().then(function (f) { return (f || c).navigate(href); }).catch(function () { return self.clients.openWindow(href); });
    }));
  });
})();
