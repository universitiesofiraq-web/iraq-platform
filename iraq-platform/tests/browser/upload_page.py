"""فحص متصفح: صفحة الرفع وأدوات المواد على /api الحقيقية (قاعدة في الذاكرة).
التشغيل: python3 -I tests/browser/upload_page.py [مجلد الصور]    (المنفذ 8875)"""
import os, subprocess, sys, re
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); B = "http://127.0.0.1:8875"; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
S = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "grades_server.mjs"), "8875"], stdout=subprocess.PIPE, text=True); S.stdout.readline()
PDF = subprocess.run(["node", "--input-type=module", "-e", "import {inkPdf} from '%s/../helpers/pdf.mjs';process.stdout.write(Buffer.from(inkPdf()))" % HERE], capture_output=True).stdout
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
f = lambda n: {"name": n, "mimeType": "application/pdf", "buffer": PDF}
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u=0, w=390, theme="light", path="/upload.html?dept=1&stage=1", h=844, lang="ar"):
        c = b.new_context(viewport={"width": w, "height": h}, service_workers="block", locale="ar")
        if u: c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": B}])
        c.add_init_script("localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')" % (lang, theme))
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e)[:200])); g.route("**/*", lambda r: r.continue_() if B in r.request.url else r.abort())
        g.goto(B + path); g.wait_for_timeout(1500); return g
    def shot(g, n):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, n + ".png"), full_page=True)
    fits = lambda g: g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    small = lambda g: g.evaluate("[...document.querySelectorAll('#appArea button,#appArea select,#appArea input:not([type=checkbox]):not([type=file]),#appArea a.btn')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<43.5).map(e=>e.id||e.className)")
    for u in (0, 3): g = page(u); ok("ممنوع %d" % u, g.locator("#loginCard").is_visible() and not g.locator("#appArea").is_visible()); g.context.close()
    # ممثل المرحلة: رفع دفعة
    g = page(6); ok("تدخل بلا رمز", g.locator("#appArea").is_visible()); ok("تبويب واحد ظاهر", g.locator(".up-pane:visible").count() == 1)
    g.select_option("#course", "s13"); g.set_input_files("#file", [f("Lecture 1 - intro.pdf"), f("Lecture 3 - loops.pdf")]); g.wait_for_timeout(300)
    g.wait_for_function("document.querySelectorAll('.up-row .is-ok').length === 2")   # كل ملف يُفحص قبل الرفع، والمفحوص وحده يُرسل
    ok("اقتراح الأرقام", [e.input_value() for e in g.locator(".r-number").all()] == ["1", "3"]); shot(g, "up-queue390"); ok("هاتف بلا فيض", fits(g)); ok("أهداف لمس %s" % small(g), not small(g))
    g.click("#send"); g.wait_for_timeout(2000); ok("تم الرفع", "تم رفع 2" in g.inner_text("#formMsg")); ok("الناقصة 2", g.locator(".up-chip.is-gap").first.inner_text().startswith("2"))
    g.locator("#tab-file").focus(); g.keyboard.press("ArrowLeft"); ok("الأسهم تنقل التبويب", g.locator("#pane-link").is_visible())
    g.select_option("#linkType", "quiz"); g.fill("#linkUrl", "example.org/q"); g.click("#linkSend"); g.wait_for_timeout(600); ok("رابط", "تمت" in g.inner_text("#linkMsg")); shot(g, "up-link390")
    g.click("#tab-list"); ok("ما رُفع", g.locator(".up-item").count() == 3); shot(g, "up-list390"); ok("القائمة بلا فيض", fits(g))
    g.locator(".up-edit").last.click(); g.locator(".e-title").fill("Intro to programming"); g.locator(".up-edit-form [type=submit]").click(); g.wait_for_timeout(700); ok("تعديل", "Intro to programming" in g.inner_text("#list"))
    # المواد
    g.click("#tab-subjects"); ok("قائمة المواد", g.locator(".sbj-row").count() == 3); shot(g, "up-subj390"); ok("المواد بلا فيض", fits(g)); ok("أهداف لمس %s" % small(g), not small(g))
    row = lambda t: g.locator(".sbj-row", has_text=t)
    row("الرياضيات").get_by_role("button", name="تعديل").click(); g.locator(".sbj-dialog input").first.fill(""); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(200); ok("الاسم مطلوب", g.locator(".sbj-err").is_visible()); shot(g, "up-edit390")
    g.locator(".sbj-dialog input").first.fill("الرياضيات ١"); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(900); ok("تغيّر الاسم في القائمتين", row("الرياضيات ١").count() == 1 and "الرياضيات ١" in g.inner_text("#course"))
    row("البرمجة").get_by_role("button", name="إخفاء").click(); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(900); ok("مخفية للفريق مع شارة", row("البرمجة").locator(".sbj-badge").count() == 1 and "مخفية" in g.inner_text("#course"))
    s = page(3, path="/semester.html?id=11&dept=1&stage=1"); t = s.inner_text("body"); ok("لا تظهر للطالب", "البرمجة" not in t and "الرياضيات ١" in t); s.context.close()
    g2 = page(6); ok("تبقى للفريق بعد إعادة الفتح", "البرمجة" in g2.inner_text("#course")); g2.context.close()
    row("البرمجة").get_by_role("button", name="إظهار").click(); g.wait_for_timeout(900); ok("عادت", row("البرمجة").locator(".sbj-badge").count() == 0)
    g.get_by_role("button", name="إضافة مادة").click(); g.wait_for_timeout(400); g.locator(".sbj-dialog input").first.fill("الفيزياء"); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(900); ok("أُضيفت", row("الفيزياء").count() == 1 and "الفيزياء" in g.inner_text("#course"))
    row("البرمجة").get_by_role("button", name="حذف").click(); g.locator(".sbj-dialog input").fill("لا"); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(300); ok("كلمة خاطئة لا تحذف", "غير مطابقة" in g.inner_text(".sbj-err")); shot(g, "up-del390")
    g.locator(".sbj-dialog input").fill("حذف"); g.locator(".sbj-dialog [type=submit]").click(); g.wait_for_timeout(1500); ok("حُذفت مع ملفاتها", row("البرمجة").count() == 0 and "البرمجة" not in g.inner_text("#course")); g.click("#tab-list"); ok("اختفت ملفاتها", g.locator(".up-item").count() == 0)
    row("الدوائر"); g.click("#tab-subjects"); row("الدوائر").locator(".sbj-main").click(); ok("اختيار المادة يفتح الرفع", g.input_value("#course") == "s11" and g.locator("#pane-file").is_visible()); g.context.close()
    # الرافع: يرفع ولا يدير، وملفه ينتظر المراجعة
    g = page(11); g.select_option("#course", "s11"); g.set_input_files("#file", f("Lecture 1 - ohm.pdf")); g.click("#send"); g.wait_for_timeout(1500); ok("الرافع: بعد الموافقة", "موافقة" in g.inner_text("#formMsg"))
    g.click("#tab-list"); ok("الرافع: لا مراجعة", "لممثل المادة" in g.inner_text("#list")); g.click("#tab-subjects"); ok("الرافع: بلا أزرار إدارة", g.locator(".sbj-row").count() == 3 and g.locator("#overview .btn").count() == 0); g.context.close()
    g = page(6, 1280); ok("عداد الانتظار", g.inner_text("#pendingCount") == "1"); g.click("#tab-list"); shot(g, "up-list1280"); g.click(".up-approve"); g.wait_for_timeout(800); ok("نُشر", g.locator(".up-type.is-pending").count() == 0 and not g.locator("#pendingCount").is_visible()); ok("كمبيوتر بلا فيض ولا فراغ جانبي", fits(g) and g.evaluate("document.querySelector('.iq-top').offsetWidth") > 1240); g.context.close()
    g = page(6, 1280, h=800); g.select_option("#course", "s11"); g.evaluate("document.body.style.minHeight='2400px';scrollTo(0,500)"); g.wait_for_timeout(300)
    ok("شريط المادة ثابت تحت الرأس", g.evaluate("(()=>{const b=document.querySelector('.up-bar').getBoundingClientRect(),h=document.querySelector('.iq-top').getBoundingClientRect();return b.top>=h.bottom-1||h.bottom<=0&&b.top>=0})()")); g.context.close()
    for w, theme in ((820, "dark"), (1280, "dark")):
        g = page(6, w, theme); g.select_option("#course", "s11"); shot(g, "up%d%s" % (w, theme)); g.click("#tab-subjects"); shot(g, "up-subj%d%s" % (w, theme)); ok("%d %s" % (w, theme), fits(g)); g.context.close()
    ok("لا أخطاء JavaScript " + "; ".join(errs[:3]), not errs); b.close()
finally: S.terminate()
print("FAILED %d: %s" % (len(fails), fails) if fails else "ALL OK"); sys.exit(bool(fails))
