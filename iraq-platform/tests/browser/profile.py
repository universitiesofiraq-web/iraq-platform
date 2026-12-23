"""فحص متصفح: الدخول بكلمة مرور، والملف الشخصي، وعزل بيانات الحسابات على جهاز واحد، على /api الحقيقية بقاعدة في الذاكرة.
التشغيل: python3 -I tests/browser/profile.py [مجلد الصور]    (المنفذ 8861)"""
import os, subprocess, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = "8861"; B = "http://127.0.0.1:" + PORT; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "schedule_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
fails, errs, n = [], [], 0
def ok(name, cond):
    global n; n += 1
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
PW = "Kitab-2026-safe"
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u=0, w=390, lang="ar", theme="light"):
        c = b.new_context(viewport={"width": w, "height": 844}, service_workers="block", locale="ar")
        if u: c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": B}])
        c.add_init_script("if(!localStorage.getItem('ms.lang')){localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')}" % (lang, theme))
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(g.url + " " + str(e)[:200]))
        g.route("**/*", lambda r: r.continue_() if B in r.request.url else r.abort()); return g
    def go(g, path, wait=900): g.goto(B + "/" + path); g.wait_for_timeout(wait)
    def shot(g, name, full=True):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=full)
    def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    def small(g, sel): return g.evaluate("s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<43.5)).map(e=>e.outerHTML.slice(0,90))", sel)

    # ---------- الدخول ----------
    g = page(); go(g, "login.html"); ok("login: form hidden first", g.locator("#pwForm").is_hidden())
    g.click("#pwToggle"); g.click("#pwGo"); ok("login: asks for the name", g.locator("#pwErr").is_visible() and g.locator("#pwLogin").get_attribute("aria-invalid") == "true")
    g.fill("#pwLogin", "nobody.here"); g.fill("#pwPass", "wrong-pass-1"); g.click("#pwGo"); g.wait_for_timeout(700)
    ok("login: wrong credentials", "غير صحيحة" in g.inner_text("#pwErr")); shot(g, "login-err")
    g.click("#pwShow"); ok("login: show password", g.get_attribute("#pwPass", "type") == "text"); g.click("#pwShow")
    ok("login: touch sizes", not small(g, "#actions button, #actions input"))
    g.click("#pwUp"); g.fill("#pwName", "سارة أحمد"); g.fill("#pwLogin", "sara.one"); g.fill("#pwPass", "12345678"); g.click("#pwGo"); g.wait_for_timeout(700)
    ok("register: common password refused", "سهلة" in g.inner_text("#pwErr"))
    g.fill("#pwPass", PW); shot(g, "register"); g.click("#pwGo"); g.wait_for_url("**/join.html*", timeout=9000); ok("register: a new account goes on to choose its stage", True)

    # ---------- جهاز مشترك ----------
    set_fav = "localStorage.setItem('ms.fav', JSON.stringify(['x-1'])); localStorage.setItem('ms.ai','\"private\"'); localStorage.setItem('iq.dept','{\"id\":1}')"
    g.evaluate(set_fav); go(g, "profile.html", 1500)
    ok("profile: password account without a stage", "سجّل قسمك ومرحلتك" in g.inner_text("#pfRoot"))
    g.goto(B + "/profile.html#security"); g.reload(); g.wait_for_timeout(1300); shot(g, "security")
    g.get_by_role("button", name="تسجيل الخروج").last.click(); g.wait_for_url("**/login.html*"); g.wait_for_timeout(500)
    left = g.evaluate("Object.keys(localStorage).filter(k=>['ms.fav','ms.ai','iq.dept','ms.owner'].includes(k))"); ok("sign-out leaves nothing of the account in use: " + str(left), not left)
    g.click("#pwToggle"); g.click("#pwUp"); g.fill("#pwName", "نور علي"); g.fill("#pwLogin", "noor.two"); g.fill("#pwPass", PW); g.click("#pwGo"); g.wait_for_url("**/join.html*")
    go(g, "profile.html", 1500); ok("second account sees none of the first one's data", g.evaluate("!localStorage.getItem('ms.ai') && !/x-1/.test(localStorage.getItem('ms.fav')||'')") and "نور" in g.inner_text("#pfRoot"))
    g.goto(B + "/profile.html#delete"); g.reload(); g.wait_for_timeout(1300)
    g.click(".pf-del"); g.fill("#pfDelPass", "bad-password"); g.click(".pf-del.is-final"); g.wait_for_timeout(700); ok("delete: wrong password refused", "غير صحيحة" in g.inner_text("#pfDelete")); shot(g, "delete")
    g.fill("#pfDelPass", PW); g.click(".pf-del.is-final"); g.wait_for_url("**/login.html*"); ok("delete: account removed", g.evaluate("fetch('/api/auth/me').then(r=>r.status)") == 401)
    g.click("#pwToggle"); g.fill("#pwLogin", "sara.one"); g.fill("#pwPass", PW); g.click("#pwGo"); g.wait_for_url("**/join.html*"); go(g, "profile.html", 1800)
    ok("first account gets its data back", g.evaluate("/x-1/.test(localStorage.getItem('ms.fav')||'') && localStorage.getItem('ms.ai')==='\"private\"'"))
    g.goto(B + "/profile.html#security"); g.reload(); g.wait_for_timeout(1200)
    g.fill("#pfCur", PW); g.fill("#pfNew", "Another-Kitab-77"); g.locator(".pf-pane form button[type=submit]").click(); g.wait_for_timeout(900)
    ok("password changed and still signed in", g.evaluate("fetch('/api/auth/me').then(r=>r.status)") == 200 and g.input_value("#pfCur") == "")
    g.context.clear_cookies(); go(g, "profile.html", 1800)
    ok("expired session: device data put away", g.evaluate("!localStorage.getItem('ms.ai') && !localStorage.getItem('ms.owner')")); ok("guest gate", "سجّل الدخول" in g.inner_text("#pfRoot")); shot(g, "gate")

    # ---------- الملف الشخصي ----------
    g = page(3); go(g, "profile.html", 1500); t = g.inner_text("#pfRoot")
    ok("card shows the real place", all(x in t for x in ["جامعة البصرة", "كلية الهندسة", "هندسة الحاسوب", "المرحلة", "بانتظار تأكيد الممثل"])); shot(g, "card-390")
    ok("no overflow 390", fits(g)); ok("touch sizes on card", not small(g, "#pfRoot a:not(.pf-id-pick), #pfRoot button"))
    g.click('.pf-list a[href="#activity"]'); g.wait_for_timeout(700); ok("activity opens and list is hidden on a phone", g.locator(".pf-pane").is_visible() and g.locator(".pf-side").is_hidden()); shot(g, "activity-390")
    g.click(".pf-back"); g.wait_for_timeout(600); ok("back returns to the card", g.locator(".pf-id").is_visible())
    go(g, "profile.html#username", 100); g.reload(); g.wait_for_timeout(1300)
    g.fill("#pfUser", "ab"); g.wait_for_timeout(900); ok("username: short refused", "ثلاثة" in g.inner_text("#pfUserState"))
    g.fill("#pfUser", "student.three"); g.wait_for_timeout(900); ok("username: free", g.inner_text("#pfUserState") == "متاح"); g.locator(".pf-pane form button[type=submit]").click(); g.wait_for_timeout(900)
    ok("username: saved", g.input_value("#pfUser") == "student.three" and "@student.three" in g.inner_text("#pfToast")); shot(g, "username-390")
    g.goto(B + "/profile.html#info"); g.reload(); g.wait_for_timeout(1300); g.fill("#pfName", "أبو علي"); g.locator(".pf-pane form button[type=submit]").click(); g.wait_for_timeout(900); shot(g, "info-390")
    go(g, "profile.html", 1300); ok("display name and username on the card", "أبو علي" in g.inner_text(".pf-id") and "@student.three" in g.inner_text(".pf-id"))
    ok("google account deletes without a password field", (g.goto(B + "/profile.html#security"), g.reload(), g.wait_for_timeout(1200), g.locator("#pfCur").count())[-1] == 0)
    for w, lang, th in [(820, "ar", "dark"), (1280, "ar", "light"), (1280, "en", "light"), (1280, "en", "dark"), (390, "fa", "dark")]:
        g = page(3, w, lang, th); tag = "%d-%s-%s" % (w, lang, th)
        go(g, "profile.html", 1500); ok("fits " + tag, fits(g)); shot(g, "card-" + tag)
        ok("edit button covers nothing " + tag, g.evaluate("(()=>{const r=document.querySelector('.pf-edit').getBoundingClientRect();return [...document.querySelectorAll('.pf-v > *')].every(e=>{const q=e.getBoundingClientRect();return q.right<=r.left||q.left>=r.right||q.bottom<=r.top||q.top>=r.bottom})})()"))
        for v in ["activity", "settings", "security", "info", "work"]:
            g.evaluate("v=>location.hash=v", v); g.wait_for_timeout(500); ok("%s fits %s" % (v, tag), fits(g) and g.locator(".pf-pane-b").is_visible())
            if v in ("settings", "activity", "info"): shot(g, v + "-" + tag, False)
        if w > 390: # قائمة الحساب في الرأس
            g.click("#accountBtn"); g.wait_for_timeout(200); ok("account menu " + tag, g.locator("#accountMenu").is_visible()); shot(g, "menu-" + tag, False)
            g.keyboard.press("Escape"); ok("menu closes on Escape " + tag, g.locator("#accountMenu").is_hidden())
        go(g, "login.html", 900); ok("login signed in fits " + tag, fits(g))
        h = page(0, w, lang, th); go(h, "login.html"); h.click("#pwToggle"); h.click("#pwUp"); ok("login fits " + tag, fits(h)); shot(h, "login-" + tag)
        if lang == "en": ok("login has no Arabic in English " + tag, not h.evaluate("/[\\u0600-\\u06FF]/.test(document.querySelector('#actions').innerText)"))
        for d in ["privacy", "terms"]:
            go(h, d + ".html", 500); ok("%s fits %s" % (d, tag), fits(h))
            if lang == "en": ok("%s fully translated" % d, not h.evaluate("(()=>{const m=document.querySelector('main').cloneNode(true);return /[\\u0600-\\u06FF]/.test(m.textContent.replace(/دفعتنا/g,''))})()"))
    # الرسم البياني بأيام فيها نشاط (الأرقام تأتي من الخادم؛ نبدّل قسم النشاط وحده)
    import json
    for w, th in [(390, "light"), (1280, "dark")]:
        g = page(3, w, "ar", th)
        def busy(r):
            x = r.fetch(); d = x.json(); rec = d["activity"]["recent"]
            for i, q in enumerate(rec): q["site"] = (i % 5) * 1500; q["study"] = (i % 5) * 900
            d["activity"].update(site=86400, study=50400, days=11, streak=4); d["league"] = {"title": "دوري الخريف", "points": 120}
            r.fulfill(response=x, body=json.dumps(d))
        g.route("**/api/profile/overview", busy); go(g, "profile.html#activity", 1500)
        ok("activity chart %d" % w, g.locator(".pf-bar").count() == 14 and "14 ساعة" in g.inner_text(".pf-lead-t") and "دوري الخريف" in g.inner_text(".pf-pane-b") and fits(g)); g.locator(".pf-bar").nth(3).click(); shot(g, "chart-%d" % w, False)
    g = page(3); g.route("**/api/auth/me", lambda r: r.abort()); go(g, "profile.html", 1200); ok("offline: retry shown", g.get_by_role("button", name="إعادة المحاولة").is_visible())
    b.close()
finally:
    srv.terminate()
ok("no page errors " + str(errs[:3]), not errs)
print("%d checks, %d failed" % (n, len(fails))); sys.exit(1 if fails else 0)
