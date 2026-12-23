"""فحص متصفح: صفحة بوت تلغرام على /api الحقيقية وتلغرام وهمي داخل الخادم.
التشغيل: python3 -I tests/browser/telegram.py [مجلد الصور]    (المنفذان 8873 و8874)"""
import hashlib, hmac, json, os, re, subprocess, sys, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); B = "http://127.0.0.1:8873"; OFF = "http://127.0.0.1:8874"; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
S = [subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "grades_server.mjs")] + a, stdout=subprocess.PIPE, text=True) for a in (["8873"], ["8874", "off"])]
for s in S: s.stdout.readline()
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
SEC = hmac.new(b"1:test-only-not-real", b"dafatna-telegram-hook:v1", hashlib.sha256).hexdigest()
def hook(m): urllib.request.urlopen(urllib.request.Request(B + "/api/telegram/hook", json.dumps({"message": m}).encode(), {"x-telegram-bot-api-secret-token": SEC})).read()
G = {"id": -1001, "type": "supergroup", "title": "مجموعة المرحلة الأولى"}
def doc(n, uid): hook({"message_id": 1, "chat": G, "from": {"id": 5, "first_name": "طالب"}, "document": {"file_id": "F" + uid, "file_unique_id": uid, "file_name": n, "mime_type": "application/pdf", "file_size": 500}})
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u=0, w=390, lang="ar", theme="light", base=B):
        c = b.new_context(viewport={"width": w, "height": 844}, service_workers="block", locale="ar")
        if u: c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": base}])
        c.add_init_script("localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')" % (lang, theme))
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e)[:200])); g.route("**/*", lambda r: r.continue_() if base in r.request.url else r.abort())
        g.goto(base + "/telegram-admin.html"); g.wait_for_timeout(1000); return g
    def shot(g, n):
        if SHOTS: g.screenshot(path=os.path.join(SHOTS, n + ".png"), full_page=True)
    def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    g = page(1, base=OFF); ok("غير مفعّل", "TELEGRAM_BOT_TOKEN" in g.inner_text("#tgGate")); g.context.close()
    for u in (0, 3): g = page(u); ok("ممنوع %d" % u, g.locator("#tgGate").is_visible() and not g.locator("#tgBody").is_visible()); g.context.close()
    g = page(6); ok("ممثل المرحلة: مرحلته مباشرة وبلا زر الاستقبال", g.locator("#tgApp").is_visible() and not g.locator("#tgHookBox").is_visible())
    g.click("#tgNew"); g.wait_for_timeout(500); code = g.inner_text(".gr-code"); ok("رمز ورابط الإضافة", "startgroup=" in g.locator("#tgCode a").get_attribute("href")); shot(g, "tg-code")
    hook({"message_id": 1, "chat": G, "from": {"id": 5}, "text": code}); doc("scan 001.pdf", "x1"); doc("Electric Circuits lec 2.pdf", "x2"); g.wait_for_timeout(400)
    g.click("#tgCode button"); g.wait_for_timeout(600); ok("المجموعة مربوطة بعد المراجعة", "بعد المراجعة" in g.inner_text("#tgGroups"))
    ok("الملف المجهول وحده ينتظر", g.locator("#tgFiles form").count() == 1); shot(g, "tg390"); ok("هاتف بلا فيض", fits(g))
    f = g.locator("#tgFiles form"); f.locator("select").first.select_option("14"); f.locator("[type=number]").fill("4"); f.locator("[type=submit]").click(); g.wait_for_timeout(900)
    ok("اكتمل الملف", g.locator("#tgFiles form").count() == 0)
    g.click("#tgGroups button:has-text('نشر تلقائي')"); g.click("#gaDlgYes"); g.wait_for_timeout(700); ok("النشر التلقائي بتأكيد", "نشر تلقائي" in g.inner_text("#tgGroups .gr-badge")); g.context.close()
    doc("unknown.pdf", "x3")
    for w, lang, theme in ((820, "en", "dark"), (1280, "fa", "light"), (390, "en", "light")):
        g = page(6, w, lang, theme); ok("%d %s %s" % (w, lang, theme), fits(g) and g.locator("#tgFiles form").count() == 1); shot(g, "tg%d%s" % (w, lang))
        if lang == "en": t = g.evaluate("(()=>{const c=document.getElementById('tgBody').cloneNode(true);c.querySelectorAll('bdi,option,small').forEach(e=>e.remove());return c.textContent})()"); ok("بلا نص عربي " + str(re.findall("[؀-ۿ ]{3,}", t)[:3]), not re.search("[؀-ۿ]", t))
        g.context.close()
    g = page(1); g.fill("#tgFind", "حاسوب"); g.wait_for_timeout(900); ok("المشرف: بحث وزر الاستقبال", g.locator("#tgStage option").count() == 3 and g.locator("#tgHookBox").is_visible()); g.context.close()
    ok("لا أخطاء JavaScript " + "; ".join(errs[:3]), not errs); b.close()
finally:
    for s in S: s.terminate()
print("FAILED %d: %s" % (len(fails), fails) if fails else "ALL OK"); sys.exit(bool(fails))
