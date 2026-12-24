"""فحص متصفح لـ«جولة في المنصة» (js/tour.js) ببيانات وهمية للـAPI. التشغيل: python3 -I tests/browser/tour.py [مجلد صور]  (المنفذ 8894)"""
import json, os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "site"); OUT = sys.argv[1] if len(sys.argv) > 1 else None
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); H.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8894), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = "http://127.0.0.1:8894/platform.html?dept=41&stage=1"
PLAT = {"ok": True, "dept": {"id": 41, "name": "هندسة مدنية"}, "site": {"department": "هندسة مدنية", "university": "جامعة الدليل", "college": "كلية الهندسة"},
  "semesters": [{"id": 11, "name": "الكورس الأول", "nameEn": "1st", "current": True}],
  "courses": [{"id": "s5", "semester": 11, "name": "تحليل المنشآت", "nameEn": "Structural Analysis", "category": "general", "professors": [], "lectures": []}]}
MED_FILES = ("assets/lab/", "medical-banner", "brain-pearl", "lab-card", "/anatomy/")
res = []
def ck(name, ok, info=""): res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(signed, med, w=390, h=844, lang="ar", theme="light"):
        c = b.new_context(service_workers="block", viewport={"width": w, "height": h}); c.set_default_timeout(15000)
        c.add_init_script("if(!sessionStorage.getItem('t')){sessionStorage.setItem('t',1);localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')}" % (lang, theme))
        g = c.new_page(); errs, asked = [], []
        g.on("pageerror", lambda e: errs.append(str(e))); g.on("request", lambda r: asked.append(r.url))
        def route(r):
            u = r.request.url
            def j(o, s=200): r.fulfill(status=s, content_type="application/json", body=json.dumps(o))
            if "/api/platform" in u: return j(PLAT)
            if "/api/auth/me" in u: return j({"ok": True, "user": {"id": 7, "name": "Sara", "email": "s@x", "scopes": []}}) if signed else j({"ok": False}, 401)
            if "/api/anatomy/access" in u: return j({"ok": True}) if med else j({"ok": False}, 403)
            if "/api/" in u or u.endswith("uploads.js"): return j({}, 404)
            r.continue_()
        g.route("**/*", route); g.goto(B); g.wait_for_selector(".mv-nav", state="attached"); return c, g, errs, asked
    opened = lambda g: g.locator("dialog.tour[open]").count() == 1
    def walk(g, shot=None):
        titles = []
        while True:
            g.wait_for_timeout(350); titles.append(g.inner_text(".tr-title"))
            if OUT and shot: g.screenshot(path=os.path.join(OUT, "tour-%s-%d.png" % (shot, len(titles))))
            if g.locator("dialog.tour.is-map").count(): return titles
            g.click(".tr-next")

    c, g, errs, asked = page(True, False)
    g.wait_for_selector("dialog.tour[open]"); ck("signed-in student: the tour opens by itself", True)
    titles = walk(g, "gen")
    ck("7 steps for other colleges, no anatomy step", len(titles) == 7 and not any("التشريح" in t for t in titles), titles)
    ck("map: 12 links, none to the lab", g.locator(".tr-map a").count() == 12 and g.locator('.tr-map a[href*="anatomy"]').count() == 0)
    for href in g.locator(".tr-map a").evaluate_all("a => a.map(x => x.getAttribute('href'))"):
        ck("page exists " + href, os.path.exists(os.path.join(ROOT, href.split("?")[0].split("#")[0])))
    ck("no medical file requested", not [u for u in asked if any(m in u for m in MED_FILES) and "/api/" not in u], [u for u in asked if any(m in u for m in MED_FILES) and "/api/" not in u])
    ck("fits the phone", g.evaluate("document.querySelector('dialog.tour').scrollWidth <= innerWidth + 1"))
    g.click(".tr-skip"); ck("close", not opened(g))
    g.reload(); g.wait_for_selector(".mv-nav"); g.wait_for_timeout(900); ck("does not open again on the same device", not opened(g))
    g.evaluate("location.hash = '#tour'"); g.wait_for_selector("dialog.tour[open]"); ck("the #tour link reopens it", True)
    g.keyboard.press("Escape"); ck("Escape closes and clears the hash", not opened(g) and "#tour" not in g.url)
    g.click(".mv-me"); g.click('.mv-sheet a[href="#tour"]'); g.wait_for_selector("dialog.tour[open]"); ck("account sheet entry opens it", True)
    ck("no page errors", not errs, errs); c.close()

    c, g, errs, asked = page(True, True, lang="en", theme="dark")
    g.wait_for_selector("dialog.tour[open]"); titles = walk(g, "med")
    ck("medicine: 8 steps with the anatomy lab", len(titles) == 8 and "See anatomy in 3D" in titles, titles)
    ck("medicine map has the lab", g.locator('.tr-map a[href="anatomy/index.html"]').count() == 1)
    ck("English has no Arabic titles", not any(any("\u0600" <= ch <= "\u06ff" for ch in t) for t in titles), titles)
    ck("no page errors (med)", not errs, errs); c.close()

    c, g, errs, asked = page(False, False, w=1280, h=860)
    g.wait_for_timeout(1200); ck("visitor: never opens by itself", not opened(g))
    g.click('.footer a[href="#tour"]'); g.wait_for_selector("dialog.tour[open]"); ck("visitor opens it from the footer", True)
    g.click(".tr-next"); g.wait_for_timeout(400); ck("visitor sees what needs an account on the reader step", True)
    g.click(".tr-next"); g.wait_for_timeout(2500); ck("account note shown to a visitor", g.locator(".tr-login").is_visible())
    OUT and g.screenshot(path=os.path.join(OUT, "tour-desk.png"))
    ck("no page errors (visitor)", not errs, errs); c.close(); b.close()
srv.shutdown()
print("%d/%d" % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
