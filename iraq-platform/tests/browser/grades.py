"""فحص متصفح: «درجاتي الجامعية» وإدارة الدرجات على /api الحقيقية بقاعدة في الذاكرة وبيانات وهمية.
التشغيل: python3 -I tests/browser/grades.py [مجلد الصور]    (المنفذان 8871 و8872)"""
import json, os, re, subprocess, sys, urllib.error, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); B = "http://127.0.0.1:8871"; OFF = "http://127.0.0.1:8872"; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
S = [subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "grades_server.mjs")] + a, stdout=subprocess.PIPE, text=True) for a in (["8871"], ["8872", "off"])]
for s in S: s.stdout.readline()
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
def ck(u): return "%064x" % u
SECRET_ID = "20231077"
rows = ["اسم الطالب\tالرقم الجامعي\tالمادة\tالدرجة", "أحمد علي حسين\t%s\tالدوائر الكهربائية\t81" % SECRET_ID, "أحمد علي حسين\t%s\tالبرمجة\t90" % SECRET_ID]
for i in range(22): rows += ["طالب وهمي %d\t9000%02d\tالدوائر الكهربائية\t%d" % (i, i, 50 + i), "طالب وهمي %d\t9000%02d\tالبرمجة\t%d" % (i, i, 50 + i)]
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u=0, w=390, lang="ar", theme="light", base=B):
        c = b.new_context(viewport={"width": w, "height": 844}, service_workers="block", locale="ar", accept_downloads=True)
        if u: c.add_cookies([{"name": "ms_session", "value": ck(u), "url": base}])
        c.add_init_script("localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')" % (lang, theme))
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(g.url + " " + str(e)[:200]))
        g.route("**/*", lambda r: r.continue_() if base in r.request.url or r.request.url.startswith("blob:") else r.abort()); return g
    def go(g, path, base=B): g.goto(base + "/" + path); g.wait_for_timeout(900)
    def shot(g, name):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=True)
    def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    def small(g): return g.evaluate("[...document.querySelectorAll('#main button,#main select,#main input:not([type=file]),#main a.tt-btn,#main summary')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<43.5).map(e=>e.id||e.textContent)")

    g = page(3, base=OFF); go(g, "grades.html", OFF); ok("غير مفعّل للطالب", "غير مفعّلة" in g.inner_text("#grBody") and g.locator("#grId").count() == 0); shot(g, "off"); g.context.close()
    g = page(1, base=OFF); go(g, "grades-admin.html", OFF); ok("غير مفعّل للمشرف مع اسم المتغير", "GRADES_ENABLED" in g.inner_text("#gaGate")); g.context.close()
    g = page(); go(g, "grades.html"); ok("الزائر: دعوة للدخول", "login.html" in (g.locator("#grBody a").get_attribute("href") or "")); g.context.close()
    g = page(8); go(g, "grades.html"); ok("بلا مرحلة", g.locator("#grBody a").get_attribute("href") == "join.html"); g.context.close()
    g = page(10); go(g, "grades.html"); ok("غير مؤكد: لا نموذج", "بانتظار تأكيد" in g.inner_text("#grBody") and g.locator("#grId").count() == 0); g.context.close()
    for u, n in ((3, "الطالب"), (6, "ممثل المرحلة")):
        g = page(u); go(g, "grades-admin.html"); ok(n + " لا يدخل الإدارة", g.locator("#gaGate").is_visible() and not g.locator("#gaApp").is_visible()); g.context.close()

    # ---------- ممثل القسم يرفع وينشر ----------
    g = page(7); go(g, "grades-admin.html"); ok("ممثل القسم يرى مراحل قسمه فقط", g.locator("#gaStage option").count() == 3 and "قسم ثان" not in g.inner_text("#gaStage"))
    g.select_option("#gaStage", "11"); g.wait_for_timeout(500)
    g.fill("#gaPaste", "\n".join(rows)); g.wait_for_timeout(200)
    ok("المعاينة تخفي الأرقام", g.locator("#gaPrev tr").count() == 12 and SECRET_ID not in g.inner_text("#main") and "•••077" in g.inner_text("#gaPrev"))
    g.click("#gaSend"); ok("العنوان مطلوب", "عنوان" in g.inner_text("#gaMsg"))
    g.fill("#gaName", "نتائج الكورس الأول"); shot(g, "admin-upload390"); ok("الإدارة على الهاتف: بلا فيض ولمسات كافية", fits(g) and small(g) == [] or print(small(g)))
    g.click("#gaSend"); g.wait_for_timeout(700); ok("حُفظت مسودة ومُسح الجدول", "مسودة" in g.inner_text("#gaSheets") and g.input_value("#gaPaste") == "")
    s = page(3); go(s, "grades.html"); s.fill("#grId", SECRET_ID); s.click("#grBody button"); s.wait_for_timeout(500); ok("المسودة لا تُربط", "لم نجد" in s.inner_text("#grErr")); shot(s, "claim390")
    g.click("#gaSheets button:has-text('نشر')"); g.click("#gaDlgYes"); g.wait_for_timeout(700); ok("نُشر", "منشور" in g.inner_text("#gaSheets"))
    s.fill("#grId", SECRET_ID); s.click("#grBody button"); s.wait_for_timeout(600)
    ok("الطالب يرى درجاته فقط", s.locator(".gr-card tbody tr").count() == 2 and "85.5" in s.inner_text(".gr-foot") and "وهمي" not in s.content())
    ok("الرقم لا يُحفظ في المتصفح", SECRET_ID not in s.content() and SECRET_ID not in s.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)")); s.context.close()

    # ---------- التعليق والتعارض والموافقة ----------
    z = page(9); go(z, "grades.html"); z.fill("#grId", SECRET_ID); z.click("#grBody button"); z.wait_for_timeout(500); ok("رقم مربوط بحساب آخر", "بحساب آخر" in z.inner_text("#grErr"))
    z.fill("#grId", "900003"); z.click("#grBody button"); z.wait_for_timeout(500); ok("اختلاف الاسم: مراجعة", "قيد المراجعة" in z.inner_text("#grBody") and z.locator("#grBody table").count() == 0)
    g.reload(); g.wait_for_timeout(1200); ok("التعارض يظهر للإدارة", "زينب كاظم" in g.inner_text("#gaAlerts")); g.fill("#gaSearch", "زينب"); shot(g, "admin390")
    g.click("#gaPeople button:has-text('موافقة')"); g.click("#gaDlgYes"); g.wait_for_timeout(700); ok("الموافقة", "ينتظر" not in g.inner_text("#gaPeople"))
    g.click("#gaAlerts button"); g.wait_for_timeout(600); ok("إغلاق التنبيه", g.inner_text("#gaAlerts") == "")
    g.click("#gaSheets button:has-text('الأوائل')"); g.click("#gaDlgYes"); g.wait_for_timeout(600)
    with g.expect_download() as d: g.click("#gaRoster")
    t = open(d.value.path(), encoding="utf-8").read(); ok("القائمة بالرموز بلا بريد", "D3" in t and "@" not in t); g.context.close()
    z.reload(); z.wait_for_timeout(900); ok("تظهر الدرجات بعد الموافقة", z.locator(".gr-card").count() == 1); z.context.close()

    # ---------- المقاسات واللغات ----------
    for w, lang, theme in ((390, "ar", "dark"), (820, "en", "light"), (1280, "fa", "light"), (1280, "ar", "dark")):
        g = page(3, w, lang, theme); go(g, "grades.html"); g.locator(".gr-top summary").click()
        ok("درجاتي %d %s %s" % (w, lang, theme), fits(g) and small(g) == [] and g.locator(".gr-top li.is-me").count() == 1); shot(g, "me%d%s%s" % (w, lang, theme)); g.context.close()
        g = page(1, w, lang, theme); go(g, "grades-admin.html?stage_id=11"); ok("الإدارة %d %s %s" % (w, lang, theme), fits(g) and g.locator("#gaSheets .gr-item").count() == 1); shot(g, "adm%d%s%s" % (w, lang, theme))
        if lang == "en": ok("الإنجليزية بلا نص عربي في الواجهة", not re.search("[؀-ۿ]", g.inner_text("section:has(#gaPaste)")))
        g.context.close()
    g = page(3); g.route("**/api/grades/me", lambda r: r.abort()); go(g, "grades.html"); ok("خطأ الشبكة", "تعذّر" in g.inner_text("#grBody")); g.unroute("**/api/grades/me"); g.click("#grBody button"); g.wait_for_timeout(700); ok("إعادة المحاولة", g.locator(".gr-card").count() == 1); g.context.close()
    ok("لا أخطاء JavaScript " + "; ".join(errs[:3]), not errs); b.close()
finally:
    for s in S: s.terminate()
print("FAILED %d: %s" % (len(fails), fails) if fails else "ALL OK"); sys.exit(bool(fails))
