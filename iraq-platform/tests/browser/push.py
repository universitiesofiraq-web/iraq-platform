"""فحص متصفح: لوحة الإشعارات وعامل الخدمة، على /api الحقيقية بقاعدة في الذاكرة وخدمة إشعارات وهمية.
التشغيل: python3 -I tests/browser/push.py [مجلد الصور]    (المنفذ 8821)
تسليم الإشعار إلى عامل الخدمة عبر CDP في Chromium الكامل (بلا واجهة)؛ لا يثبت سلوك iPhone أو Android حقيقي."""
import json, os, subprocess, sys, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = "8821"; B = "http://127.0.0.1:" + PORT; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "notify_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
# مدير اشتراك وهمي: بلا اتصال بخدمة حقيقية. المفتاح نقطة صحيحة على P-256
STUB = """(() => { if (!('PushManager' in window)) return; const G = Uint8Array.from(atob('BGsX0fLhLEJH+Lzm5WOkQPJ3A32BLeszoPShOUXYmMKWT+NC4v4af5uO5+tKfA+eFivOM1drMV7Oy7ZAaDe/UfU='), c => c.charCodeAt(0)), A = new Uint8Array(16).fill(7);
  let live = localStorage.getItem('t.sub') === '1';
  const sub = () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/test-' + (localStorage.getItem('t.id') || 'a'), options: {}, getKey: k => (k === 'auth' ? A : G).buffer, unsubscribe: async () => { localStorage.removeItem('t.sub'); live = false; return true; } });
  PushManager.prototype.getSubscription = async () => live ? sub() : null;
  PushManager.prototype.subscribe = async () => { live = true; localStorage.setItem('t.sub', '1'); return sub(); };
  if (window.__perm) { Object.defineProperty(Notification, 'permission', { get: () => window.__perm }); Notification.requestPermission = async () => window.__perm; } })()"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium")
    def ctx(u=0, w=390, lang="ar", theme="light", perm=None, ua=None, headers=None, grant=True):
        c = b.new_context(viewport={"width": w, "height": 844}, locale="ar", user_agent=ua, extra_http_headers=headers or {}, permissions=["notifications"] if grant else [])
        if u: c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": B}])
        c.add_init_script("if(!localStorage.getItem('ms.lang')){localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')}%s" % (lang, theme, ";window.__perm=%s" % json.dumps(perm) if perm else ""))
        c.add_init_script(STUB)
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(g.url + " " + str(e)[:200]))
        g.goto(B + "/notifications.html"); g.wait_for_selector("#pushPanel .iqp-card"); return c, g
    def shot(g, n):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, "push-" + n + ".png"), full_page=True)
    def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    c, g = ctx(); ok("الزائر يُطلب منه الدخول", g.locator("#pushPanel a.iqp-btn").get_attribute("href").startswith("login.html?next=notifications")); c.close()
    c, g = ctx(3, headers={"x-no-keys": "1"}); ok("بلا مفاتيح: رسالة صادقة بلا زر", g.locator("#pushPanel button").count() == 0 and "غير متاحة" in g.inner_text("#pushPanel")); c.close()
    c, g = ctx(3, ua="Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1"); ok("iPhone في سفاري: خطوات الإضافة إلى الشاشة", g.locator(".iqp-steps li").count() == 3); shot(g, "ios"); c.close()
    c, g = ctx(3, perm="denied"); ok("محظورة: شرح بلا زر معطل", "محظورة" in g.inner_text("#pushPanel") and g.locator("#pushPanel button").count() == 0); c.close()
    c, g = ctx(3); on = g.get_by_role("button", name="تفعيل الإشعارات"); ok("قبل التفعيل: زر واحد بلا تفضيلات", on.count() == 1 and g.locator(".iqp-row").count() == 0); shot(g, "off")
    on.click(); g.wait_for_selector(".iqp-row"); ok("بعد التفعيل: ستة أنواع ومواد المرحلة", g.locator(".iqp-card:not(.iqp-subs) .iqp-row").count() == 6 and g.locator(".iqp-subs .iqp-row").count() == 3)
    g.locator(".iqp-row input").nth(1).click(); g.wait_for_timeout(500); g.locator(".iqp-subs summary").click(); g.locator(".iqp-subs input").first.click(); g.wait_for_timeout(500); shot(g, "on")
    g.reload(); g.wait_for_selector(".iqp-row"); ok("التفضيل والمادة محفوظان", not g.locator(".iqp-row input").nth(1).is_checked() and g.locator(".iqp-subs input:not(:checked)").count() == 1)
    n = int(urllib.request.urlopen(B + "/__delivered").read()); g.get_by_role("button", name="إرسال إشعار تجريبي").click(); g.wait_for_timeout(700)
    ok("الاختبار يصل إلى خدمة الإشعارات", int(urllib.request.urlopen(B + "/__delivered").read()) == n + 1 and "أُرسل" in g.inner_text(".iqp-msg >> nth=0"))
    ok("أهداف اللمس 44 فأكثر", g.evaluate("[...document.querySelectorAll('.iqp-btn,.iqp-row,.iqp-subs summary')].filter(n=>n.offsetHeight).every(n=>n.offsetHeight>=44)"))
    # عامل الخدمة: استلام وعرض وفتح
    cdp = c.new_cdp_session(g); regs = []; cdp.on("ServiceWorker.workerRegistrationUpdated", lambda e: regs.extend(e["registrations"])); cdp.send("ServiceWorker.enable"); g.wait_for_timeout(500)
    def push(m): cdp.send("ServiceWorker.deliverPushMessage", {"origin": B, "registrationId": regs[-1]["registrationId"], "data": json.dumps(m)}); g.wait_for_timeout(500)
    shown = lambda: g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.getNotifications()).then(l=>l.map(n=>[n.title,n.body,n.tag,n.data.url,n.renotify]))")
    push({"title": "محاضرة جديدة", "body": "البرمجة", "url": "course.html?id=s11#lec-1", "tag": "course-11", "kind": "lecture", "ts": 1}); push({"title": "محاضرة جديدة", "body": "محاضرتان", "url": "course.html?id=s11", "tag": "course-11", "kind": "lecture"})
    ok("إشعار المادة يحلّ محل السابق", shown() == [["محاضرة جديدة", "محاضرتان", "course-11", "course.html?id=s11", False]])
    sw = c.service_workers[0]
    opened = sw.evaluate("""async () => { const go = []; const make = (url) => ({ url, focus: async function () { return this; }, navigate: async (u) => go.push('nav ' + u) });
      const run = async (url, wins) => { Object.defineProperty(self.clients, 'matchAll', { value: async () => wins.map(make), configurable: true }); Object.defineProperty(self.clients, 'openWindow', { value: async (u) => go.push('open ' + u), configurable: true });
        const e = new Event('notificationclick'); e.notification = { close() {}, data: { url } }; let w; e.waitUntil = (p) => { w = p; }; self.dispatchEvent(e); await w; };
      const o = self.location.origin; await run('https://evil.test/x', [o + '/course.html']); await run('exams.html', [o + '/pdf-notes.html?file=1']); return go; }""")
    ok("الفتح داخل الموقع فقط، والقارئ المفتوح لا يُنقل", opened == ["nav " + B + "/platform.html", "open " + B + "/exams.html"])
    g.evaluate("MSAuth.logout()"); g.wait_for_timeout(700); ok("الخروج يخفي الإشعارات المعروضة", shown() == [])
    g.reload(); g.wait_for_selector("#pushPanel .iqp-card"); ok("بعد الخروج: لوحة الزائر", g.locator(".iqp-row").count() == 0); c.close()
    for w, lang, theme in ((390, "ar", "dark"), (820, "en", "light"), (1280, "fa", "light"), (1280, "ar", "light"), (320, "en", "light")):
        c, g = ctx(5, w, lang, theme)
        g.locator("#pushPanel .is-main").click(); g.wait_for_selector(".iqp-row"); g.wait_for_timeout(300)
        ok("%d %s %s بلا تمرير أفقي" % (w, lang, theme), fits(g))
        if lang == "en": ok("الإنجليزية بلا عربية في اللوحة", not any("\u0600" <= ch <= "\u06ff" for ch in g.inner_text("#pushPanel .iqp-card >> nth=1")))
        shot(g, "%d-%s-%s" % (w, lang, theme)); c.close()
    # تعذّر الشبكة ← إعادة المحاولة
    c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block"); g = c.new_page(); g.route("**/api/push/key", lambda r: r.abort()); g.goto(B + "/notifications.html"); g.wait_for_selector("#pushPanel button"); g.unroute("**/api/push/key"); g.click("#pushPanel button"); g.wait_for_selector("#pushPanel a.iqp-btn"); ok("خطأ الشبكة ثم إعادة المحاولة", True); c.close()
    b.close()
finally: srv.terminate()
ok("بلا أخطاء في الصفحة " + "; ".join(errs[:3]), not errs)
print("%d فشل" % len(fails)); sys.exit(1 if fails else 0)
