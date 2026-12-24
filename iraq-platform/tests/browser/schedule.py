"""فحص متصفح: الجدول الأسبوعي والامتحانات والمخطط والأدوات وقسما الرئيسية، على /api الحقيقية بقاعدة في الذاكرة.
التشغيل: python3 -I tests/browser/schedule.py [مجلد الصور]    (المنفذ 8831)"""
import datetime as D, json, os, subprocess, sys, urllib.error, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = "8831"; B = "http://127.0.0.1:" + PORT; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "schedule_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
fails, errs, n = [], [], 0
def ok(name, cond):
    global n; n += 1
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
def ck(u): return "%064x" % u
def api(u, path, body=None):
    r = urllib.request.Request(B + path, None if body is None else json.dumps(body).encode(), {"content-type": "application/json", "cookie": "ms_session=" + ck(u), "origin": B})
    try: return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return json.load(e)
T = D.date.today(); TOM = T + D.timedelta(1)
HOME = '<section class="section" id="ttHome" hidden></section><section class="section" id="examsHome" hidden></section>'
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u=0, w=390, lang="ar", theme="light", dept=True):
        c = b.new_context(viewport={"width": w, "height": 844}, service_workers="block", locale="ar")
        if u: c.add_cookies([{"name": "ms_session", "value": ck(u), "url": B}])
        c.add_init_script("if(!localStorage.getItem('ms.lang')){localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"');localStorage.setItem('ms.tour','1');%s}" % (lang, theme, "localStorage.setItem('iq.dept','{\"id\":1}');localStorage.setItem('iq.stage','{\"dept\":1,\"stage\":1}')" if dept else ""))
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(g.url + " " + str(e)[:200])); g.on("dialog", lambda d: d.accept())
        def route(r):
            url = r.request.url
            if B not in url: return r.abort()
            if "/platform.html" in url: # العنصران وسكربتاهما كما يضيفهما قالب الرئيسية
                x = r.fetch(); h = x.text()
                if 'id="ttHome"' not in h: h = h.replace('<section class="section" id="exams" hidden>', HOME + '<section class="section" id="exams" hidden>', 1).replace("</body>", '<script type="text/iq-defer" src="js/timetable-home.js?v=1"></script><script type="text/iq-defer" src="js/exams-home.js?v=1"></script></body>', 1)
                return r.fulfill(response=x, body=h)
            r.continue_()
        g.route("**/*", route); return g
    def go(g, path, wait=900): g.goto(B + "/" + path); g.wait_for_timeout(wait)
    def shot(g, name, full=False):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=full)
    def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth")

    # ---------- الإدارة: ممثل المرحلة يضيف وينشر من الواجهة ----------
    g = page(6); go(g, "timetable-admin.html")
    ok("الممثل يدخل إدارة مرحلته بلا اختيار", g.locator("#ttApp").is_visible() and not g.locator("#ttPick").is_visible())
    g.click("#ttAdd"); f = g.locator("dialog[open]")
    f.locator("[name=subject]").fill("الدوائر الكهربائية"); f.locator("[name=room]").fill("A"); f.locator("[name=weekday]").select_option(str((TOM.weekday() + 1) % 7))
    f.locator("[name=start]").fill("09:00"); f.locator("[name=end]").fill("10:30"); g.click("#ttEditSave"); g.wait_for_timeout(700)
    rows = api(6, "/api/timetable/admin/list?stage_id=11")["lectures"]
    ok("المحاضرة حُفظت على الخادم", len(rows) == 1 and rows[0]["start"] == "09:00")
    if rows and rows[0]["status"] == "draft": g.click("#ttPublishAll"); g.wait_for_timeout(300); g.locator("#ttConfirmOk").is_visible() and g.click("#ttConfirmOk"); g.wait_for_timeout(700)
    ok("نُشرت", api(6, "/api/timetable/admin/list?stage_id=11")["lectures"][0]["status"] == "published")
    g.click("#ttImportBtn"); g.click("#ttImport summary"); g.fill("#ttPaste", "الأحد 11:00-12:30 البرمجة | الحلقات | د. سارة | Lab 2"); g.click("#ttPasteGo"); g.wait_for_timeout(400)
    ok("النص الملصوق صار صفاً للمراجعة", g.locator("#ttRows tr:has(input)").count() == 1)
    shot(g, "admin390", True); g.context.close()
    g = page(3); go(g, "timetable-admin.html"); ok("الطالب لا يرى الإدارة", g.locator("#ttGate").is_visible() and not g.locator("#ttApp").is_visible()); g.context.close()
    g = page(1); go(g, "timetable-admin.html"); g.fill("#ttFind", "ثان"); g.wait_for_timeout(900)
    ok("المشرف العام يبحث عن قسم ويفتح مرحلته", g.locator("#ttApp").is_visible() and "stage_id=21" in g.url); g.context.close()

    # ---------- صفحة الطالب ----------
    for w, lang, theme in ((390, "ar", "light"), (820, "en", "dark"), (1280, "ar", "dark")):
        g = page(3, w, lang, theme); go(g, "timetable.html?date=" + str(TOM))
        ok("الجدول %d %s" % (w, lang), g.locator(".tt-card:visible").count() == 1 and fits(g))
        if lang == "en": ok("عنوان الجدول بالإنجليزية", "Weekly timetable" in g.inner_text("main") and g.locator("html").get_attribute("dir") == "ltr")
        shot(g, "tt%d" % w); g.context.close()
    g = page(); go(g, "timetable.html"); ok("الزائر: دعوة للدخول", g.locator("#ttGate").is_visible() and "login.html" in g.locator("#ttGate a").get_attribute("href")); g.context.close()
    g = page(8); go(g, "timetable.html"); ok("بلا مرحلة: اختيار القسم", g.locator("#ttGate a").get_attribute("href") == "join.html"); g.context.close()
    g = page(5); go(g, "timetable.html?stage_id=11"); ok("طالب قسم آخر مرفوض", g.locator("#ttGate").is_visible() and "الدوائر" not in g.content()); g.context.close()
    g = page(3); g.route("**/api/timetable?*", lambda r: r.abort()); go(g, "timetable.html"); ok("خطأ الشبكة: إعادة المحاولة", "إعادة المحاولة" in g.inner_text("#ttGate"))
    g.unroute("**/api/timetable?*"); g.click("#ttGate a"); g.wait_for_timeout(700); ok("إعادة المحاولة تعمل", g.locator("#ttMain").is_visible()); g.context.close()

    # ---------- الامتحانات ----------
    g = page(6); go(g, "exams.html"); g.click("#exAdd"); g.wait_for_timeout(500); f = g.locator("#exForm")
    ok("مواد المرحلة فقط في القائمة", f.locator("[name=subject_id] option").count() == 4)
    f.locator("[name=subject_id]").select_option(label="الدوائر الكهربائية"); f.locator("[name=subject]").fill("الدوائر — نصف الفصل"); f.locator("[name=date]").fill(str(TOM)); f.locator("[name=start]").fill("09:30"); f.locator("[type=submit]").click(); g.wait_for_timeout(700)
    ok("الامتحان ظهر بعد الحفظ", g.locator(".ex-card").count() == 1 and "غداً" in g.inner_text(".ex-card"))
    g.click(".ex-admin .ex-btn >> nth=0"); g.wait_for_timeout(400); f.locator("[name=room]").fill("القاعة الكبرى"); f.locator("[type=submit]").click(); g.wait_for_timeout(700)
    x = api(3, "/api/exams")["items"]; ok("التعديل لا يغيّر المادة ولا يكرّر", len(x) == 1 and x[0]["place"] == "القاعة الكبرى" and x[0]["course"] == "s11")
    g.context.close()
    for w, lang, theme in ((390, "ar", "dark"), (820, "en", "light"), (1280, "ar", "light")):
        g = page(3, w, lang, theme); go(g, "exams.html"); ok("الامتحانات %d %s" % (w, lang), g.locator(".ex-card").count() == 1 and fits(g) and not g.locator("#exAdd").is_visible() and g.locator(".ex-admin").count() == 0); shot(g, "ex%d" % w); g.context.close()

    # ---------- الرئيسية ----------
    for w, theme in ((390, "light"), (1280, "dark")):
        g = page(3, w, "ar", theme); go(g, "platform.html", 1800)
        ok("قسم الجدول في الرئيسية %d" % w, g.locator("#ttHome").is_visible() and g.locator("#ttHome .tt-card").count() == 1 and "محاضرات غداً" in g.inner_text("#ttHome"))
        ok("بطاقة الامتحان في الرئيسية %d" % w, g.locator("#examsHome").is_visible() and "الدوائر" in g.inner_text("#examsHome") and fits(g))
        g.locator("#ttHome").scroll_into_view_if_needed(); shot(g, "home%d" % w)
        g.click("#ttHide"); ok("الإخفاء", not g.locator("#ttHome").is_visible()); g.reload(); g.wait_for_timeout(1500); ok("الإخفاء يبقى بعد التحديث", not g.locator("#ttHome").is_visible())
        g.click(".tt-restore"); ok("الإظهار", g.locator("#ttHome").is_visible()); g.context.close()
    g = page(0); go(g, "platform.html", 1500); ok("الزائر لا يرى القسمين", not g.locator("#ttHome").is_visible() and not g.locator("#examsHome").is_visible()); g.context.close()
    g = page(5); go(g, "platform.html", 1500); ok("جدول فارغ: سطر واحد", g.locator("#ttHome.is-empty").count() == 1 and "لا محاضرات منشورة" in g.inner_text("#ttHome")); shot(g, "homeEmpty", True); g.context.close()

    # ---------- الأدوات والمخطط ----------
    g = page(3, 390, "en"); go(g, "platform.html", 1500); g.evaluate("new Promise(r=>{var s=document.createElement('script');s.src='js/quick.js?v=1';s.onload=r;document.head.append(s)})"); g.evaluate("IqQuick.ask()")
    ar = g.evaluate("[...document.querySelectorAll('dialog[open] *')].filter(e=>!e.children.length&&/[\\u0600-\\u06ff]/.test(e.textContent)).map(e=>e.textContent)"); ok("ابحث واسأل بالإنجليزية من الرئيسية " + str(ar[:2]), not ar); g.context.close()
    g = page(3); go(g, "workspace.html"); hrefs = g.eval_on_selector_all(".qt", "e=>e.map(a=>a.getAttribute('href'))")
    ok("بطاقات الأدوات بلا مختبر لغير الطب", len(hrefs) == 9 and not any("anatomy" in h for h in hrefs) and "بعد" not in g.inner_text(".qt-pill"))
    g.route("**/api/anatomy/access", lambda r: r.fulfill(json={"ok": True})); g.reload(); g.wait_for_timeout(900); ok("المختبر لطالب الطب", g.locator('.qt[href="anatomy/index.html"]').count() == 1)
    g.evaluate("IqQuick.ask()"); g.fill(".q-in", "الد"); g.wait_for_timeout(200); ok("ابحث واسأل يجد المادة", "الدوائر الكهربائية" in g.inner_text(".q-out")); shot(g, "ask390")
    g.keyboard.press("Escape"); g.evaluate("IqQuick.tools()"); ok("لوحة الأدوات", g.locator("dialog.q-sheet[open] .qt").count() == 10); g.context.close()
    g = page(3); go(g, "workspace.html?view=planner"); g.click(".pl-add"); d = g.locator("dialog[open]"); d.locator("select").first.select_option("s13"); d.locator("button[type=submit]").click(); g.wait_for_timeout(300)
    ok("جلسة جديدة باسم المادة", "البرمجة" in g.inner_text(".pl-list"))
    g.fill(".pl-new input", "واجب الرياضيات"); g.keyboard.press("Enter"); g.locator(".pl-go .btn-primary").click(); g.wait_for_timeout(2600)
    ok("مؤقت التركيز يعمل", g.locator(".pl-live").is_visible() and g.locator(".pl-ring b").inner_text() != "25:00"); shot(g, "planner390", True); g.context.close()
    s = api(3, "/api/sync").get("data", {}); ok("المخطط والمهام والتركيز وصلت إلى الحساب", all(k in s for k in ("ms.planner", "ms.tasks", "ms.focus")))
    g = page(3, 1280, "en", "dark"); go(g, "workspace.html?view=planner", 2200); ok("جهاز ثانٍ يرى المخطط نفسه", "واجب الرياضيات" in g.inner_text(".pl-tasks") and "Study planner" in g.inner_text("h1") and fits(g)); shot(g, "planner1280"); g.context.close()
    g = page(0); go(g, "workspace.html?view=planner"); ok("الزائر: المخطط محلي مع تنبيه", g.locator(".pl-guest").is_visible()); g.context.close()
    for v in ("favorites", "search&q=الد", "lectures", "professors", "settings"):
        g = page(3, 390); go(g, "workspace.html?view=" + v); ok("العرض " + v.split("&")[0], g.locator("#viewTitle").inner_text() != "" and fits(g) and (v[0:6] != "search" or "الدوائر" in g.inner_text("main"))); g.context.close()
    b.close()
finally:
    srv.kill()
ok("بلا أخطاء جافاسكربت: " + "; ".join(errs[:3]), not errs)
print("%d checks, %d failed" % (n, len(fails))); sys.exit(1 if fails else 0)
