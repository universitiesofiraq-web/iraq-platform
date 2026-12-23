"""فحص متصفح: نافذة البلاغ ومركز الحسابات والبلاغات والسجل، على /api الحقيقية بقاعدة في الذاكرة.
التشغيل: python3 -I tests/browser/admin_center.py [مجلد الصور]    (المنفذ 8822)"""
import os, subprocess, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = "8822"; B = "http://127.0.0.1:" + PORT; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "notify_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium")
    def ctx(u, path, wait, w=390, lang="ar", theme="light"):
        c = b.new_context(viewport={"width": w, "height": 844}, locale="ar", service_workers="block")
        if u: c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": B}])
        c.add_init_script("localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')" % (lang, theme))
        g = c.new_page(); g.set_default_timeout(12000); g.on("pageerror", lambda e: errs.append(g.url + " " + str(e)[:200]))
        g.goto(B + path); g.wait_for_selector(wait); g.wait_for_timeout(500); return c, g
    def shot(g, n, full=False):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, "ac-" + n + ".png"), full_page=full)
    fits = lambda g: g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    big = lambda g, q: g.evaluate("q=>[...document.querySelectorAll(q)].filter(n=>n.offsetHeight&&n.offsetHeight<44).map(n=>n.outerHTML.slice(0,80))", q)
    # نافذة البلاغ
    for lang, theme in (("ar", "light"), ("en", "dark")):
        c, g = ctx(3, "/notifications.html#report", "#reportDialog[open]", lang=lang, theme=theme); shot(g, "report-" + lang)
        ok("نافذة البلاغ " + lang, fits(g) and big(g, "#reportDialog button,#reportDialog select,#reportDialog input") == [])
        ok("الاتجاه " + lang, g.evaluate("getComputedStyle(reportDialog).direction") == ("ltr" if lang == "en" else "rtl")); c.close()
    c, g = ctx(3, "/notifications.html#report", "#reportDialog[open]")
    g.click(".rp-send"); ok("نص قصير: رسالة", "5 أحرف" in g.inner_text(".rp-msg"))
    g.select_option("#rpCat", "content"); ok("يعرف من يقرأ", "بلا اسمك" in g.inner_text("#rpWho"))
    g.fill("#rpBody", "الملف الثاني فيه صفحات ناقصة"); g.click(".rp-send"); g.wait_for_selector(".rp-done:not([hidden])"); g.wait_for_selector(".rp-item >> nth=1")
    ok("البلاغ في «بلاغاتي»", "صفحات ناقصة" in g.inner_text(".rp-mine")); shot(g, "report-done"); g.click(".rp-close"); g.wait_for_timeout(200); ok("الإغلاق يزيل الوسم", "#report" not in g.url); c.close()
    c, g = ctx(0, "/notifications.html#report", "#reportDialog[open]"); g.fill("#rpBody", "زائر يبلّغ عن خلل"); g.click(".rp-send"); g.wait_for_selector(".rp-done:not([hidden])"); ok("الزائر يرسل بلا قائمة", g.locator(".rp-mine").is_hidden()); c.close()
    # الحسابات: المشرف
    for w in (390, 820, 1280):
        c, g = ctx(1, "/admin.html?view=accounts", ".ac-row", w=w, theme="dark" if w == 820 else "light"); ok("الحسابات تتسع %d" % w, fits(g) and g.locator(".ac-row").count() == 7); shot(g, "accounts-%d" % w, True)
        if w == 390: ok("أهداف اللمس", big(g, "#content button,#content select,#content input") == [] or print(big(g, "#content button,#content select,#content input")))
        g.locator(".ac-row", has_text="هندسة الحاسوب").last.click(); g.wait_for_selector(".ac-bars"); g.wait_for_timeout(300); shot(g, "detail-%d" % w); ok("نافذة التفاصيل تتسع %d" % w, g.evaluate("(d=>d.scrollWidth<=d.clientWidth)(document.querySelector('.ac-dlg'))")); c.close()
    c, g = ctx(1, "/admin.html?view=accounts", ".ac-row", w=1280)
    g.fill(".ac-tools input", "ممثل"); g.wait_for_timeout(700); ok("البحث", g.locator(".ac-row").count() == 1)
    g.locator(".ac-row").click(); g.wait_for_selector(".ac-acts"); g.click("text=إنهاء كل الجلسات"); g.wait_for_timeout(200); shot(g, "confirm"); g.click("#dialog-confirm"); g.wait_for_timeout(700)
    ok("إنهاء الجلسات يحدّث النافذة", g.locator(".ac-acts >> text=إنهاء كل الجلسات").count() == 0 and "إنهاء كل الجلسات" in g.inner_text(".ac-dlg"))
    g.click(".ac-x"); g.fill(".ac-tools input", "لاشيء"); g.wait_for_timeout(700); ok("حالة فارغة", "لا حساب يطابق" in g.inner_text(".ac-list")); g.fill(".ac-tools input", ""); g.wait_for_timeout(700)
    g.locator(".ac-places select").first.select_option("2"); g.wait_for_timeout(700); ok("تصفية بالجامعة", g.locator(".ac-row").count() == 1 and g.locator(".ac-places select").count() == 2); c.close()
    c, g = ctx(1, "/admin.html?view=accounts", ".ac-row"); g.route("**/center/accounts*", lambda r: r.abort()); g.select_option("select[aria-label='الصفة']", "student"); g.wait_for_selector("text=إعادة المحاولة"); g.unroute("**/center/accounts*"); g.click("text=إعادة المحاولة"); g.wait_for_selector(".ac-row"); ok("خطأ ثم إعادة المحاولة", True); c.close()
    # حدود أسئلة المساعد: طلب ينتظر القرار، وحد خاص من نافذة الحساب
    c, g = ctx(1, "/admin.html?view=accounts", ".ac-row")
    g.wait_for_selector("text=طلبات زيادة أسئلة المساعد"); ok("طلب الزيادة يظهر للمشرف", "عندي امتحان غداً" in g.inner_text("#content") and fits(g)); shot(g, "limit-request", True)
    g.click("text=اقبل 100"); g.click("#dialog-confirm"); g.wait_for_timeout(900); ok("بعد القبول يختفي الطلب", g.locator("text=طلبات زيادة أسئلة المساعد").count() == 0)
    g.locator(".ac-row", has_text="student@example.test").click(); g.wait_for_selector(".ac-acts"); g.click(".ac-acts >> text=حد أسئلة المساعد"); g.wait_for_selector("#dialog[open]")
    ok("نافذة الحد تعرض الحالي", "سؤالاً يومياً" in g.inner_text("#dialog")); g.select_option("#dialog select", "open"); g.click("#dialog-confirm"); g.wait_for_timeout(700)
    g.click(".ac-acts >> text=حد أسئلة المساعد"); g.wait_for_selector("#dialog[open]"); ok("حُفظ الحد المفتوح", "بلا حد شخصي" in g.inner_text("#dialog")); shot(g, "limit-dialog"); c.close()
    # البلاغات
    c, g = ctx(1, "/admin.html?view=problems", ".ac-rep"); ok("المشرف يرى كل البلاغات", g.locator(".ac-rep").count() == 4 and fits(g)); shot(g, "problems-390", True); n = g.locator(".ac-rep").count()
    g.locator(".ac-rep", has_text="شكوى سرية").get_by_text("رد وإغلاق").click(); g.locator("#dialog textarea").fill("راجعنا الموضوع"); g.click("#dialog-confirm"); g.wait_for_timeout(700); ok("الرد يغلق البلاغ", g.locator(".ac-rep").count() == n - 1); c.close()
    c, g = ctx(1, "/admin.html?view=log", ".ac-log", w=820); ok("السجل", "معالجة بلاغ" in g.inner_text("#content") and "إنهاء كل الجلسات" in g.inner_text("#content") and "الأجهزة المفعّلة" in g.inner_text("#content")); shot(g, "log", True); c.close()
    # جلسة الممثل انتهت أعلاه، فنبدأ خادماً جديداً لفحصه
finally:
    srv.terminate()
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "notify_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
try:
  with sync_playwright() as p:
    b = p.chromium.launch(channel="chromium")
    c, g = ctx(6, "/admin.html?view=accounts&type=stage&id=11", ".ac-row"); t = g.inner_text("#content")
    ok("الممثل: طلاب مرحلته بلا بريد", "طالب ثان" not in t and "@" not in t and g.locator("select[aria-label='الصفة']").count() == 0 and fits(g)); shot(g, "rep-accounts", True)
    g.locator(".ac-row").first.click(); g.wait_for_selector(".ac-facts"); ok("الممثل: تفاصيل محدودة بلا أفعال", g.locator(".ac-acts,.ac-bars").count() == 0); g.click(".ac-x")
    g.click("#page-actions >> text=إرسال إشعار"); g.wait_for_timeout(600); shot(g, "notify"); ok("الإشعار يعرض عدد الأجهزة", "جهاز" in g.inner_text("#dialog")); c.close()
    c, g = ctx(6, "/admin.html?view=problems", ".ac-rep"); t = g.inner_text("#content"); ok("الممثل: بلاغ المحتوى وحده بلا اسم", g.locator(".ac-rep").count() == 1 and "شكوى" not in t and "طالب أول" not in t); shot(g, "rep-problems", True); c.close()
    # إعلان المرحلة: نشر ثم حالة الإرسال ثم حذف
    c, g = ctx(6, "/admin.html?type=stage&id=11", "#stage-announcements"); g.wait_for_timeout(800); g.click("#stage-announcements >> text=نشر إعلان"); g.fill("#dialog input", "امتحان الدوائر"); g.fill("#dialog textarea", "يوم الأحد"); g.click("#dialog-confirm"); g.wait_for_timeout(1200)
    ok("الإعلان: يظهر ومعه حالة الإرسال: " + g.inner_text("#notice"), "امتحان الدوائر" in g.inner_text("#stage-announcements") and "نُشر الإعلان" in g.inner_text("#notice")); shot(g, "announce", True)
    g.locator("#stage-announcements >> text=حذف").first.click(); g.click("#dialog-confirm"); g.wait_for_timeout(900); ok("حذف الإعلان", "امتحان الدوائر" not in g.inner_text("#stage-announcements")); c.close()
    c, g = ctx(6, "/admin.html?view=accounts&type=stage&id=12", "#notice:not([hidden]), .ac-list button"); g.wait_for_timeout(500); ok("نطاق غيره: لا بيانات", g.locator(".ac-row").count() == 0); c.close()
    c, g = ctx(3, "/admin.html?view=accounts", "#notice:not([hidden])"); ok("الطالب: لا صلاحية", g.locator(".ac-row").count() == 0); c.close()
finally:
    srv.terminate()
ok("بلا أخطاء جافاسكربت " + str(errs[:3]), not errs)
print("الإخفاقات:", len(fails)); sys.exit(1 if fails else 0)
