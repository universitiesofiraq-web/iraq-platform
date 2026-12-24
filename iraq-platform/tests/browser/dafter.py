"""دفتري (رف المواد) وملفاتي الخاصة ودفاتري من المتصفح إلى دوال الخادم الحقيقية — python3 -I tests/browser/dafter.py [مجلد صور]
الرفع والقراءة والكتابة والتسمية والنقل والحذف، والعزل بين حسابين على الجهاز نفسه، والزائر، والعودة من القارئ إلى المادة، والمقاسات واللغات."""
import json, os, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8814; B = "http://127.0.0.1:%d/" % PORT; ALI, SARA = 2, 3
def make_pdf():
    s = b"BT /F1 26 Tf 60 740 Td (Private summary) Tj ET"
    objs = [b"<</Type/Catalog/Pages 2 0 R>>", b"<</Type/Pages/Count 1/Kids[4 0 R]>>", b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>", b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents 5 0 R>>", b"<</Length %d>>stream\n%s\nendstream" % (len(s), s)]
    out, at = b"%PDF-1.4\n", []
    for i, o in enumerate(objs): at.append(len(out)); out += b"%d 0 obj%s endobj\n" % (i + 1, o)
    x = len(out); return out + b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % a for a in at) + b"trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % x
tmp = tempfile.mkdtemp(prefix="dafter-"); PDF = os.path.join(tmp, "ملخص المنشآت.pdf"); BAD = os.path.join(tmp, "x.pdf")
open(PDF, "wb").write(make_pdf()); open(BAD, "wb").write(b"not a pdf at all")
res = []
def ck(name, ok, info=""): res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "reader_server.mjs"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        def device(w, h=850, theme="light", lang="ar", touch=False):
            c = b.new_context(viewport={"width": w, "height": h}, service_workers="block", has_touch=touch, is_mobile=touch); c.set_default_timeout(15000)
            c.add_init_script("localStorage.setItem('iq.dept','{\"id\":41}');localStorage.setItem('iq.stage','{\"dept\":41,\"stage\":1}');localStorage.setItem('ms.theme','\"%s\"');localStorage.setItem('ms.lang','\"%s\"')" % (theme, lang))
            g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e)[:200])); return g
        def login(g, uid): g.context.clear_cookies(); uid and g.context.add_cookies([{"name": "t_user", "value": str(uid), "url": B}])
        def home(g, h=""): g.goto(B + "404"); g.goto(B + "dafter.html" + h); g.wait_for_selector(".daf-part, #dfEmpty:not([hidden])"); g.wait_for_timeout(900)
        def shot(g, n): OUT and g.screenshot(path=os.path.join(OUT, "daf-%s.png" % n))
        tab = lambda g, t: g.click('.daf-tabs button:has-text("%s")' % t)
        files = lambda g: g.locator(".is-file .daf-name").all_inner_texts()
        nbs = lambda g: g.locator(".is-book .daf-name").all_inner_texts()
        flat = lambda g: g.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        opened = lambda g: (g.wait_for_url("**/pdf-notes.html*"), g.wait_for_selector("#pages canvas", state="attached"), g.wait_for_timeout(1500))
        ids = lambda g: g.evaluate("MedixaStudio.getItems().map(x => x.id).join()")
        def draw(g, i, page): g.evaluate("([i,p]) => { MedixaStudio.addItem({id:i,v:2,rev:1,page:p,tool:'pen',points:[[.1,.1],[.5,.5]],color:'#e43d56',width:3}); MedixaStudio.markDirty(); }", [i, page]); g.wait_for_timeout(8000)

        g = device(390, 844, touch=True); g.on("dialog", lambda x: x.accept())
        home(g); ck("guest: the shelf shows my stage's subjects as books", g.locator(".is-course").count() == 3 and g.locator(".daf-term").all_inner_texts() == ["الكورس الأول", "الكورس الثاني"])
        ck("books stand apart (no shared ledge) with the count inside the cover", g.locator(".daf-ledge").count() == 0 and g.locator(".is-course .daf-cv .daf-label").count() == 3)
        g.click("#dfAdd"); ck("guest is asked to sign in before uploading", g.locator('#dfMenu a[href*="login"]').count() == 1 and g.locator('#dfMenu button:has-text("PDF")').count() == 0); shot(g, "guest-390"); g.keyboard.press("Escape")
        ck("390: no horizontal overflow", flat(g)); ck("390: controls are at least 44px", g.evaluate("[...document.querySelectorAll('.daf-acts button')].every(b => b.getBoundingClientRect().height >= 44)"), g.evaluate("[...document.querySelectorAll('.daf-acts button')].map(b => b.getBoundingClientRect().height)"))
        ck("one guide button", g.locator("main [data-open-guide]").count() == 1); g.click("#dfGuide"); g.wait_for_url("**/assistant.html"); ck("it opens the one assistant page", g.locator(".ai-input").count() == 1); g.go_back(); g.wait_for_selector("#dfAdd")

        login(g, ALI); home(g); g.click("#dfAdd"); g.click('#dfMenu button:has-text("دفتر")'); g.fill("#dfName", "دفتر علي"); g.click("#dfForm .btn-primary"); opened(g)
        home(g); g.set_input_files("#dfPick", BAD); g.wait_for_selector(".daf-up.is-err"); ck("a file that is not a PDF is refused with the reason", "ليس PDF" in g.inner_text(".daf-up")); g.click(".daf-up button")
        g.set_input_files("#dfPick", PDF); g.wait_for_selector(".is-file img"); ck("my PDF is on the shelf with its first page", files(g) == ["ملخص المنشآت"], files(g)); shot(g, "files-390")
        g.click(".is-file .daf-hit"); opened(g); url = g.url; ck("the reader's tab has my file's name", "ملخص المنشآت" in g.evaluate("JSON.stringify(MedixaStudio.tabs.state().open)"))
        draw(g, "A1", 1); g.click("#st-back"); g.wait_for_url("**/dafter.html*"); ck("back from the reader returns to دفتري", True)

        login(g, SARA); home(g); ck("another account on the same device sees nothing of Ali's", files(g) == [] and nbs(g) == [] and g.locator(".daf-tabs").count() == 0)
        st = g.evaluate("async u => (await fetch('/' + new URL(u).searchParams.get('file'), {headers: {'X-Reader-Owner': '3'}})).status", url); ck("nor opens his file by its link", st == 404, st)
        ck("nor reads his writing", g.evaluate("async () => (await (await fetch('/api/mine', {headers: {'X-Reader-Owner': '3'}})).json()).files.length") == 0)
        # صفحة علي مفتوحة ثم دخلت سارة من تبويب آخر: الكتابة تُرفض
        login(g, ALI); home(g); login(g, SARA); st = g.evaluate("async () => (await fetch('/api/mine/notebooks', {method: 'POST', headers: {'content-type': 'application/json', 'X-Reader-Owner': ReaderStorage.owner}, body: '{\"items\":[]}'})).status"); ck("an open page of Ali cannot write into Sara's account", st == 403, st)

        d = device(1280, 860, "dark"); d.on("dialog", lambda x: x.accept()); login(d, ALI); home(d); shot(d, "home-1280-dark"); tab(d, "ملفاتي"); ck("second device: file", files(d) == ["ملخص المنشآت"]); tab(d, "دفاتري"); ck("second device: notebook", nbs(d) == ["دفتر علي"])
        d.goto(url); d.wait_for_timeout(5000); ck("second device: handwriting on the private file", "A1" in ids(d), ids(d))
        home(d); tab(d, "ملفاتي"); d.click(".is-file .daf-dots"); shot(d, "menu-1280-dark"); d.click('#dfMenu button:has-text("إعادة التسمية")'); d.fill("#dfName", "ملخص جديد"); d.click("#dfForm .btn-primary"); d.wait_for_timeout(600); ck("rename", files(d) == ["ملخص جديد"], files(d))
        d.click(".is-file .daf-dots"); d.click('#dfMenu button:has-text("نقل إلى مادة")'); d.wait_for_selector("#dfMenu:not([hidden])"); d.click('#dfMenu button:has-text("تحليل المنشآت")'); d.wait_for_timeout(700)
        login(g, ALI); home(g, "#s=s5"); ck("subject: each lecture with its own files", g.locator(".daf-lec").count() == 2 and g.locator(".daf-lec").first.locator(".daf-doc > b").all_inner_texts() == ["Slides", "Notes"], g.locator(".daf-doc > b").all_inner_texts()); shot(g, "subject-390"); ck("subject: no overflow", flat(g))
        ck("subject: a single-file lecture is one row, the others are cards", g.locator(".daf-lec.is-row .daf-row").count() == 1 and g.locator(".daf-lec:not(.is-row) .daf-pages").count() == 1)
        ck("subject: the back link is a labelled button", g.locator("a.daf-back").inner_text().strip() == "دفتري" and g.evaluate("parseFloat(getComputedStyle(document.querySelector('.daf-back')).borderTopWidth) >= 1"))
        g.click(".daf-check >> nth=0"); ck("subject: mark as read", g.locator(".daf-check[aria-pressed=true]").count() == 1 and "قرأت 1 من 2" in g.inner_text("#dfSub"), g.inner_text("#dfSub"))
        tab(g, "ملفاتي"); ck("subject: my file moved here from the other device", files(g) == ["ملخص جديد"], files(g))
        g.click("#dfAdd"); g.click('#dfMenu button:has-text("دفتر")'); g.fill("#dfName", "ملاحظات المادة"); g.click("#dfForm .btn-primary"); opened(g); draw(g, "N1", 100001); nurl = g.url
        g.click("#st-back"); g.wait_for_url("**/dafter.html*"); g.wait_for_timeout(1200); ck("back returns to the same subject", g.url.endswith("#s=s5") and "تحليل المنشآت" in g.inner_text("#dfTitle"), g.url); ck("and the notebook is inside it", nbs(g) == ["ملاحظات المادة"], nbs(g))
        home(g, "#s=s6"); ck("other subjects do not show it", g.locator(".daf-nb").count() == 0); ck("an empty subject says what to do", g.is_visible("#dfEmpty"))
        home(g, "#s=s5"); tab(g, "ملفاتي"); g.locator(".is-book .daf-dots").click(); g.wait_for_timeout(400); shot(g, "sheet-390"); g.click('#dfMenu button:has-text("حذف الدفتر")'); g.wait_for_timeout(900)
        nid = nurl.split("%3A")[-1]; ck("delete: gone with its writing from this device", nbs(g) == [] and g.evaluate("i => Object.keys(localStorage).filter(k => k.includes(i)).length", nid) == 0)
        home(d); tab(d, "دفاتري"); ck("delete: gone from the second device", nbs(d) == ["دفتر علي"], nbs(d)); g.goto(nurl); g.wait_for_timeout(3500); ck("delete: its writing is gone from the account", "N1" not in ids(g))
        home(d, "#s=s5"); tab(d, "ملفاتي"); d.click(".is-file .daf-dots"); d.click("#dfMenu .is-danger"); d.wait_for_timeout(900); ck("delete a file", files(d) == [])

        # القائمة المفضلة والبحث والترتيب (كما كانت)
        home(d); d.click("#dfMore"); ck("filter and sort menu", all(x in d.inner_text("#dfMenu") for x in ("المفضلة", "الأحدث أولاً", "حسب الاسم"))); d.click('#dfMenu button:has-text("ابحث")'); d.fill("#dfQ", "رياضيات"); d.wait_for_timeout(300); ck("search", d.locator(".is-course").count() == 1); shot(d, "search-1280-dark")
        # فشل الخادم: رسالة وزر إعادة
        g.route("**/api/mine", lambda r: r.fulfill(status=503, content_type="application/json", body="{}")); home(g); ck("server error: shown with a retry", g.locator("[role=alert] button").count() == 1 and g.locator(".is-course").count() == 3); shot(g, "error-390"); g.unroute("**/api/mine"); g.click("[role=alert] button"); g.wait_for_timeout(700); ck("retry works", g.locator("[role=alert] button").count() == 0)
        # المقاسات واللغات
        for w, theme, lang in ((390, "dark", "en"), (820, "dark", "ar"), (1280, "light", "ar"), (1280, "light", "en")):
            c = device(w, 1100 if w == 820 else 850, theme, lang); login(c, ALI)
            for h, n in (("", "home"), ("#s=s5", "subject")):
                home(c, h); ck("%d %s %s %s: fits" % (w, theme, lang, n), flat(c)); shot(c, "%s-%d-%s-%s" % (n, w, theme, lang))
                if lang == "en":
                    c.click("#dfMore"); left = c.evaluate("[...document.querySelectorAll('main, #dfMenu')].flatMap(r => { const w = document.createTreeWalker(r, 4), o = []; while (w.nextNode()) { const t = w.currentNode; if (/[\\u0600-\\u06ff]/.test(t.data) && !t.parentElement.closest('[data-i18n-skip]')) o.push(t.data); } return o; })"); ck("%d en %s: no Arabic left in the interface" % (w, n), left == [], left)
            c.context.close()
        ck("no page errors", not errs, errs[:3]); b.close()
finally: srv.terminate()
print("%d/%d" % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
