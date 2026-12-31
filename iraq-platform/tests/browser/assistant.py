"""صفحة المساعد الحقيقية ببيانات وهمية — python3 -I tests/browser/assistant.py [مجلد صور]
محادثات، بث، مصادر، خطوات، إيقاف وسؤال مؤجَّل، اختبار وخطأ يُحفظ، خريطة، لغات، زائر، مساعد غير مفعّل، والرابط القديم."""
import http.server, functools, json, os, re, sys, threading
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(HERE, "..", "..", "site"); OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8850; B = "http://127.0.0.1:%d/" % PORT
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []
def ck(name, ok, info=""): res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)[:400]))
C1 = "11111111-1111-4111-8111-111111111111"; C2 = "22222222-2222-4222-8222-222222222222"
SRC = [{"n": 1, "courseId": "s1", "course": "ميكانيك الموائع", "number": 3, "title": "معادلة برنولي", "page": 4, "file": "api/file/f1", "href": "course.html?id=s1&dept=1&stage=2#lec-3"}]
ME = {"ok": True, "ready": True, "vision": True, "name": "نور", "quota": {"limit": 50, "used": 3, "remaining": 47}, "knows": 12, "mistakes": 1, "medical": False,
  "stage": {"department": "الهندسة المدنية", "college": "كلية الهندسة", "number": 2, "departmentId": 1}, "subjects": [{"id": "s1", "name": "ميكانيك الموائع", "en": "Fluid Mechanics"}],
  "files": [{"id": "f1", "course": "s1", "number": 3, "title": "معادلة برنولي", "type": "lecture"}]}
QUIZ = [{"q": "ما الكمية الثابتة على خط الانسياب؟", "options": ["الضغط", "الطاقة الكلية", "السرعة", "الارتفاع"], "correct": 1, "why": "بحسب معادلة برنولي.", "page": 4}]
def sse(ev): return "".join("data: " + json.dumps(e, ensure_ascii=False) + "\n\n" for e in ev)
ANS = "**معادلة برنولي**\n\nمجموع الضغط والطاقة الحركية وطاقة الوضع ثابت (م1، ص 4).\n\n| الحد | المعنى |\n|---|---|\n| P | الضغط |\n\n- سائل غير لزج\n- جريان مستقر"
def app(b, w, h, theme="light", lang="ar", me=ME, status=200, extra=None):
    c = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=w < 1000, service_workers="block"); c.set_default_timeout(8000)
    c.add_init_script("localStorage.setItem('ms.theme','\"%s\"');localStorage.setItem('ms.lang','\"%s\"')" % (theme, lang)); seen = {"ask": [], "calls": [], "hold": False}
    def api(r):
        u, m = r.request.url, r.request.method; seen["calls"].append(m + " " + u.split("/api/")[1])
        def js(o, s=200): r.fulfill(status=s, content_type="application/json", body=json.dumps(o, ensure_ascii=False))
        if "/assistant/me" in u: return js(me, status)
        if "/assistant/ask" in u:
            q = json.loads(r.request.post_data); seen["ask"].append(q)
            if seen["hold"]: seen["held"] = r; return
            if q["mode"] in ("quiz", "cards"): return js({"ok": True, "mode": q["mode"], "items": QUIZ, "file": "f1", "course": "s1"})
            if q["mode"] == "map": return js({"ok": True, "map": {"title": "معادلة برنولي", "branches": [{"label": "الفروض", "page": 2, "children": [{"label": "جريان مستقر", "page": 2}]}, {"label": "التطبيقات", "children": [{"label": "أنبوب فنتوري"}]}]}})
            return r.fulfill(status=200, content_type="text/event-stream", body=sse([{"step": {"tool": "search_lectures", "what": "برنولي", "state": "run"}}, {"step": {"tool": "search_lectures", "what": "برنولي", "state": "done", "n": 3}}, {"sources": SRC}, {"d": ANS[:40]}, {"d": ANS[40:]}, {"done": True, "conversation": C1, "msg": "9", "quota": {"limit": 50, "used": 4, "remaining": 46}}]))
        if "/assistant/conversations/" in u and m == "GET": return js({"ok": True, "id": C2, "title": "إجهاد القص", "messages": [{"id": 1, "role": "user", "content": "ما إجهاد القص؟"}, {"id": 2, "role": "assistant", "content": "قوة على وحدة المساحة.", "sources": SRC, "rating": 0}]})
        if "/assistant/conversations" in u: return js({"ok": True, "items": [{"id": C2, "title": "إجهاد القص", "updated_at": 1766400000000, "pinned": True}, {"id": C1, "title": "معادلة برنولي", "updated_at": 1766300000000}]})
        if "/assistant/mistakes" in u: return js({"ok": True, "items": [], "count": 1})
        if "/assistant/kb" in u: return js({"ok": True, "canManage": False, "status": {"files": 4, "indexed": 3, "waiting": 1, "failed": 0, "noText": 0}})
        if "department/knowledge" in u: return js({"ok": True, "departmentKey": "1", "canManage": False, "items": [{"id": "k", "title": "موعد الشهر الثاني", "content": "الأحد", "updated_at": "2026-12-01"}]})
        if "study-assistant/grades" in u: return js({"ok": True, "count": 1, "averagePercent": 80, "items": [{"id": 1, "subject": "ميكانيك الموائع", "kind": "سعي", "score": 40, "max": 50}]})
        if "/api/mine" in u: return js({"ok": True, "files": [{"id": "m1", "name": "ملخصي"}], "notebooks": []})
        return js({"ok": True, "items": []})
    c.route("**/api/**", api); g = c.new_page(); g.errs = []; g.on("pageerror", lambda e: g.errs.append(str(e)[:200])); 
    if extra: c.add_init_script(extra)
    return c, g, seen
def shot(g, n):
    if OUT: g.screenshot(path=os.path.join(OUT, n + ".png"))
wide = lambda g: g.evaluate("document.documentElement.scrollWidth - innerWidth")
def ask(g, q): g.fill(".ai-input", q); g.click(".ai-send")
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, theme, lang in ((390, 844, "dark", "ar"), (820, 1180, "light", "ar"), (1280, 860, "light", "en")):
            t = "%d %s %s" % (w, theme, lang); c, g, seen = app(b, w, h, theme, lang); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-input"); g.wait_for_timeout(700)
            ck(t + ": greets by name, no overflow", "نور" in g.inner_text(".ai-hello") and wide(g) <= 0, g.inner_text(".ai-hello")); shot(g, "home-%d-%s-%s" % (w, theme, lang))
            if lang == "en":
                txt = g.evaluate("document.querySelector('.ai-app').innerText"); left = [x for x in txt.split("\n") if re.search("[\u0600-\u06ff]", x) and x not in ("إجهاد القص", "معادلة برنولي") and "نور" not in x and x != "ن" and "دفعتنا" not in x and "العربية" not in x]; ck(t + ": no Arabic left in English", not left, left)
            ask(g, "اشرح معادلة برنولي"); g.wait_for_selector(".ai-src", state="attached"); g.wait_for_timeout(500)
            ck(t + ": streamed answer with table, citation, source", g.locator(".ai-table table, table.ai-table, .ai-ans table").count() >= 1 and g.locator(".ai-cite").count() >= 1 and "course.html?id=s1" in g.get_attribute(".ai-src", "href"))
            ck(t + ": the tool step is translated", g.locator(".ai-steps").count() == 1 and (lang != "en" or "Search" in g.inner_text(".ai-steps") or "Search" in g.text_content(".ai-steps")), g.text_content(".ai-steps")); ck(t + ": sends no department or stage", not any(k in seen["ask"][0] for k in ("department", "stage", "dept")), seen["ask"][0].keys())
            ck(t + ": no overflow in the answer", wide(g) <= 0); shot(g, "answer-%d-%s-%s" % (w, theme, lang)); ck(t + ": no page errors", not g.errs, g.errs)
            if w == 390:
                small = g.evaluate("[...document.querySelectorAll('.ai-app button, .ai-app a')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 43 || e.getBoundingClientRect().width < 43)).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))"); ck(t + ": touch targets", not small, small)
            c.close()
        # موضوع بلا ملف: يرسله الطالب بنفسه، ويراه من يدير المرحلة
        c, g, seen = app(b, 390, 844); sent = []
        c.route("**/api/assistant/ask", lambda r: r.fulfill(status=200, content_type="text/event-stream", body=sse([{"d": "شرح عام."}, {"done": True, "conversation": C1, "msg": "9", "missing": 1, "quota": {"limit": 50, "used": 4, "remaining": 46}}])))
        c.route("**/api/assistant/kb/missing", lambda r: (sent.append(json.loads(r.request.post_data)), r.fulfill(status=200, content_type="application/json", body='{"ok": true}')))
        g.goto(B + "assistant.html"); g.wait_for_selector(".ai-input"); g.wait_for_timeout(600); ask(g, "موضوع بلا ملف"); g.wait_for_selector("button.ai-cut-go"); shot(g, "missing-offer")
        ck("nothing is sent before the student taps", not sent and wide(g) <= 0, sent); g.click("button.ai-cut-go"); g.wait_for_selector("text=وصل إلى ممثل القسم."); ck("the question reaches the representative", sent == [{"question": "موضوع بلا ملف"}], sent)
        c.route("**/api/assistant/kb", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "canManage": True, "status": {"files": 4, "indexed": 4, "noText": 0, "items": []}, "missing": [{"key": "k1", "question": "موضوع بلا ملف", "students": 3}]}, ensure_ascii=False)))
        g.click(".ai-composer .ai-plus"); g.click(".ai-menu .ai-mi:has-text('مذاكرتي')"); g.click(".ai-menu .ai-mi:has-text('معلومات قسمي')"); g.wait_for_selector("text=عدد الطلاب: 3"); shot(g, "missing-rep")
        g.click(".am-dialog .am-del"); g.click(".am-dialog .am-del"); g.wait_for_timeout(500); ck("the manager can remove a topic", sent[-1] == {"done": "k1"}, sent); ck("no errors with missing topics", not g.errs, g.errs); c.close()
        # أزرار البداية تذكر مادة الطالب وامتحانه القادم
        c, g, seen = app(b, 390, 844, me={**ME, "focus": {"subject": "ميكانيك الموائع", "exam": {"title": "امتحان منتصف الفصل", "date": "2026-12-25", "days": 5}}}); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-sg:has-text('امتحان منتصف الفصل')"); g.wait_for_timeout(2000); shot(g, "starters")
        txt = g.inner_text(".ai-sugg") if g.locator(".ai-sugg").count() else g.inner_text(".ai-start")
        ck("starters name the subject and the exam, once each, no overflow", "ميكانيك الموائع" in txt and txt.count("خطة مذاكرة") == 1 and wide(g) <= 0, txt)
        g.click(".ai-sg:has-text('خطة مذاكرة قبل')"); g.wait_for_timeout(600)
        ck("the exam button asks for a plan until that exam", seen["ask"] and "«امتحان منتصف الفصل»" in seen["ask"][0]["question"] and "2026-12-25" in seen["ask"][0]["question"], seen["ask"]); c.close()
        # الأدوات والمحادثات
        c, g, seen = app(b, 1280, 860); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-conv")
        g.click(".ai-conv-open"); g.wait_for_function("document.querySelector('.ai-log').innerText.includes('وحدة المساحة')"); ck("opens a saved conversation", "وحدة المساحة" in g.inner_text(".ai-log"))
        g.click(".ai-new"); seen["hold"] = True; ask(g, "السؤال الأول"); g.wait_for_selector(".ai-stop"); g.fill(".ai-input", "السؤال الثاني"); g.click(".ai-send"); ck("a question typed during an answer is queued", g.locator(".ai-queued").is_visible()); shot(g, "queued")
        seen["hold"] = False; g.click(".ai-stop"); g.wait_for_timeout(1500); ck("stop ends the answer; the queued question is kept or sent", len(seen["ask"]) == 2 or "الثاني" in g.input_value(".ai-input") or g.locator(".ai-queued").is_visible(), len(seen["ask"]))
        g.goto(B + "assistant.html"); g.wait_for_selector(".ai-input"); g.wait_for_timeout(500); g.click(".ai-composer .ai-plus"); g.wait_for_selector(".ai-menu"); shot(g, "menu"); menu = g.inner_text(".ai-menu")
        ck("the tools menu is short: no disabled rows, lecture tools only after choosing one", "مذاكرتي" in menu and "خريطة ذهنية" not in menu and g.locator(".ai-menu .ai-mi:disabled").count() == 0 and g.locator(".ai-menu .ai-mi").count() <= 4, menu)
        g.click(".ai-menu .ai-mi:has-text('مذاكرتي')"); menu = g.inner_text(".ai-menu"); ck("my studying page has the study tools", all(x in menu for x in ("ماذا أراجع اليوم؟", "سجل درجاتي", "معلومات قسمي")), menu)
        ck("a student sees no source selector and no admin tools", g.locator(".ai-mode").is_hidden() and g.locator(".ai-admin").is_hidden())
        g.click(".ai-menu .ai-mi:has-text('سجل درجاتي')"); g.wait_for_selector(".am-row"); shot(g, "grades"); g.click(".am-head .ai-ib"); g.click(".ai-composer .ai-plus"); g.click(".ai-menu .ai-mi:has-text('مذاكرتي')"); g.click(".ai-menu .ai-mi:has-text('معلومات قسمي')"); g.wait_for_selector("text=موعد الشهر الثاني"); shot(g, "dept"); ck("the department dialog shows how much is indexed", "3" in g.inner_text(".am-dialog section >> nth=0") and g.locator(".am-dialog progress").count() == 1); ck("a student sees no management buttons", g.locator(".am-dialog .btn").count() == 0); g.click(".am-head .ai-ib"); ck("no errors in tools", not g.errs, g.errs); c.close()
        # المساعد المحسَّن: اختيار المصدر، جلسة مذاكرة، طلب زيادة الحد، وأدوات المشرف
        STUB = "\nwindow.pdfjsLib={GlobalWorkerOptions:{},getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:n=>Promise.resolve({getTextContent:()=>Promise.resolve({items:[{str:'Bernoulli equation page '+n+' steady flow energy pressure velocity',transform:[1,0,0,1,0,0]}]})})})})};"
        c, g, seen = app(b, 390, 844, me={**ME, "v14": True, "admin": True, "medConfirmed": False, "request": None}); c.route("**/js/ai-chat.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body=open(os.path.join(SITE, "js/ai-chat.js"), encoding="utf-8").read() + STUB))
        def session(r):
            q = json.loads(r.request.post_data)
            if q["mode"] == "session":
                seen["ask"].append(q); return r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "mode": "session", "title": "Bernoulli", "explain": "شرح الجزء", "items": QUIZ}, ensure_ascii=False))
            if q["question"] == "over":
                return r.fulfill(status=429, content_type="application/json", body=json.dumps({"ok": False, "error": "quota", "message": "انتهت حصتك اليومية من الأسئلة. عد غداً، أو اطلب من المشرف زيادة حدك.", "quota": {"limit": 50, "used": 50, "remaining": 0}, "request": None, "can_request": True}, ensure_ascii=False))
            return r.fallback()
        c.route("**/api/assistant/ask", session)
        c.route("**/api/assistant/limit-request", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "request": {"id": 1, "status": "open"} if r.request.method == "POST" else None})))
        c.route("**/api/assistant/eval**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "targets": [{"id": "gemini-lite"}], "list": [{"id": "gen-math"}], "item": {"id": "gen-math", "ms": 900, "correct": True}})))
        g.goto(B + "assistant.html"); g.wait_for_selector(".ai-mode:not([hidden])")
        g.click(".ai-mode"); ck("the source selector offers the three modes, general wording outside medicine", g.locator(".ai-menu [role=menuitemradio]").count() == 6 and "طبية" not in g.inner_text(".ai-menu"), g.inner_text(".ai-menu")); shot(g, "modes")
        g.click(".ai-menu .ai-mi:has-text('محاضراتي فقط')"); ask(g, "سؤال"); g.wait_for_selector(".ai-src", state="attached"); ck("the chosen source goes to the server", seen["ask"][-1].get("kmode") == "source" and "محاضراتي فقط" in g.inner_text(".ai-mode"), seen["ask"][-1].get("kmode"))
        g.click(".ai-composer .ai-plus"); g.click(".ai-menu .ai-mi:has-text('محاضرة') >> nth=0"); g.click(".ai-pick-it:has-text('معادلة برنولي')"); g.wait_for_timeout(400)
        g.click(".ai-composer .ai-plus"); box = g.locator(".ai-menu").bounding_box(); ck("the menu stays on screen above the composer", box["y"] >= 0 and box["y"] + box["height"] <= g.locator(".ai-composer").bounding_box()["y"] + 2, box)
        g.click(".ai-menu .ai-mi:has-text('جلسة مذاكرة')"); g.wait_for_selector(".ai-opt"); ck("a study session explains a part then quizzes", seen["ask"][-1]["mode"] == "session" and seen["ask"][-1]["part"] == {"n": 1, "of": 1} and "شرح الجزء" in g.inner_text(".ai-log")); g.click(".ai-opt >> nth=0"); g.click(".ai-save button:has-text('أنهِ الجلسة')"); ck("the session ends by repeating what was missed", "انتهت جلسة المذاكرة" in g.inner_text(".ai-log") and g.locator(".ai-q").count() == 2); shot(g, "session")
        ask(g, "over"); g.wait_for_selector(".ai-limit-btn"); g.click(".ai-limit-btn"); g.wait_for_function("document.querySelector('.ai-limit-st').innerText.includes('أُرسل طلبك')"); ck("a student out of questions can ask for more", True); shot(g, "limit")
        g.click(".ai-hist"); g.click(".ai-admin"); ck("admin tools sit behind their own button", "قارن النماذج" in g.inner_text(".ai-menu") and "مذاكرتي" not in g.inner_text(".ai-menu"), g.inner_text(".ai-menu")); g.click(".ai-menu .ai-mi:has-text('قارن النماذج')"); g.wait_for_selector(".ai-eval li.is-pass"); ck("the model comparison runs one model at a time", "1/1" in g.inner_text(".ai-eval")); ck("no errors in the new tools", not g.errs and wide(g) <= 0, g.errs); c.close()
        # محاضرة مختارة: خريطة واختبار
        c, g, seen = app(b, 390, 844); c.route("**/js/ai-chat.js*", lambda r: r.fulfill(status=200, content_type="text/javascript", body=open(os.path.join(SITE, "js/ai-chat.js"), encoding="utf-8").read() + "\nwindow.pdfjsLib={GlobalWorkerOptions:{},getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:n=>Promise.resolve({getTextContent:()=>Promise.resolve({items:[{str:'Bernoulli equation page '+n+' steady flow energy pressure velocity',transform:[1,0,0,1,0,0]}]})})})})};"))
        g.goto(B + "assistant.html"); g.wait_for_selector(".ai-input"); g.wait_for_timeout(700); g.click(".ai-composer .ai-plus"); g.click(".ai-menu .ai-mi:has-text('محاضرة') >> nth=0"); g.wait_for_selector(".ai-pick-it"); lst = g.inner_text(".ai-pick-list"); ck("the picker lists the stage lectures and private files", "معادلة برنولي" in lst and "ملخصي" in lst, lst); shot(g, "picker"); g.click(".ai-pick-it:has-text('معادلة برنولي')"); g.wait_for_timeout(500)
        g.click(".ai-composer .ai-ib >> nth=0"); g.click(".ai-menu .ai-mi:has-text('خريطة ذهنية')"); g.wait_for_selector(".ai-branch"); ck("a mind map is drawn with pages", g.locator(".ai-branch").count() == 2 and seen["ask"][-1]["mode"] == "map" and (seen["ask"][-1].get("pages") or seen["ask"][-1].get("doc"))); shot(g, "map"); g.wait_for_timeout(300)
        g.click(".ai-composer .ai-ib >> nth=0"); g.click(".ai-menu .ai-mi:has-text('اختبر') >> nth=0"); g.wait_for_selector(".ai-opt"); g.click(".ai-opt >> nth=0"); g.wait_for_timeout(500); ck("a wrong answer is kept for review", any(x.startswith("POST assistant/mistakes") for x in seen["calls"]), seen["calls"][-4:]); shot(g, "quiz"); ck("no overflow in quiz", wide(g) <= 0); c.close()
        # سؤال البحث السريع
        c, g, seen = app(b, 390, 844, extra="if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); sessionStorage.setItem('ms.askNow', 'ما قانون نيوتن الثاني؟'); }"); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-src", state="attached"); ck("the quick question is asked once and cleared", seen["ask"][0]["question"].startswith("ما قانون") and g.evaluate("sessionStorage.getItem('ms.askNow')") is None); g.reload(); g.wait_for_timeout(800); ck("a reload does not ask again", len(seen["ask"]) == 1); c.close()
        # زائر، غير مفعّل، والرابط القديم
        c, g, seen = app(b, 390, 844, me={"ok": False, "error": "unauthorized", "message": "سجّل الدخول"}, status=401); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-signin"); ck("a guest gets a sign-in link that returns here", "login.html?next=assistant.html" in g.get_attribute(".ai-signin", "href"), g.get_attribute(".ai-signin", "href")); shot(g, "guest"); c.close()
        c, g, seen = app(b, 390, 844, me={**ME, "ready": False}); g.goto(B + "assistant.html"); g.wait_for_selector(".ai-note.is-quota"); ck("a server without AI says so", "غير مفعّل" in g.inner_text(".ai-note")); c.close()
        c, g, seen = app(b, 390, 844); g.goto(B + "study-assistant.html?x=1"); g.wait_for_selector(".ai-input"); ck("the old address opens the one assistant", "/assistant.html" in g.url, g.url); c.close()
        # وضع الدراسة: محاضرة بلا محتوى معدّ تُدرس من ملفها، وبمحتوى معدّ تظهر المواضيع والمساعد معاً
        PDFJS = "window.pdfjsLib={GlobalWorkerOptions:{},getDocument:()=>({promise:Promise.resolve({numPages:1,getPage:n=>Promise.resolve({getTextContent:()=>Promise.resolve({items:[{str:'Contract law offer and acceptance consideration',transform:[1,0,0,1,0,0]}]})})})})};"
        LEC = {"number": 1, "title": "تكوين العقد", "files": [{"label": "PDF", "url": "/api/file/x1"}]}
        TOP = "window.STUDY=window.STUDY||{};STUDY['s5-2']={topics:[{id:'a',term:'Offer',pron:'أو-فر',facts:[{en:'An offer is a promise.',ar:'وعد بالتعاقد.',tip:'عرض'}],quiz:[{q:'What is an offer?',options:['A promise','A gift'],answer:0,why:'وعد'}]},{id:'exam',term:'Exam',pron:'إك-زام',facts:[{en:'Past.',ar:'سابق.',tip:'سابق'}],quiz:[{q:'Q?',options:['A','B'],answer:0,why:'-'}]}]};"
        plat = {"ok": True, "dept": {"id": 41, "name": "القانون"}, "site": {"department": "القانون", "university": "جامعة بغداد", "college": "كلية القانون"}, "semesters": [{"id": 11, "name": "الكورس الأول", "nameEn": "1st", "current": True}], "courses": [{"id": "s5", "semester": 11, "name": "القانون المدني", "nameEn": "Civil Law", "category": "general", "professors": [], "lectures": [LEC, {**LEC, "number": 2, "study": True}]}]}
        for w, h, lang, lec in ((390, 844, "ar", 1), (1280, 860, "en", 1), (390, 844, "ar", 2)):
            c, g, seen = app(b, w, h, lang=lang, extra=PDFJS); c.route("**/api/platform**", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(plat)))
            c.route("**/api/auth/me", lambda r: r.fulfill(status=200, content_type="application/json", body='{"ok":true,"user":{"id":7,"name":"نور","scopes":[]}}')); c.route("**/data/study/**", lambda r: r.fulfill(status=200, content_type="text/javascript", body=TOP))
            t = "study %d %s lecture %d" % (w, lang, lec); g.goto(B + "study.html?id=s5&lec=%d&dept=41&stage=2%s" % (lec, "&exam=1" if lec == 2 else "")); g.wait_for_selector("#aiPanel .ai-input"); g.wait_for_timeout(600); shot(g, "study-%d-%d" % (w, lec))
            ck(t + ": the assistant is ready for the lecture file", g.locator("#aiPanel .ai-sg").count() >= 2 and wide(g) <= 0 and not g.errs, (g.errs, wide(g)))
            if lec == 2: ck(t + ": the prepared topics open at the past-exam topic", g.locator(".study-step").count() == 2 and "Exam" in g.inner_text(".study-card"))
            ask(g, "اشرح العرض"); g.wait_for_function("document.querySelector('#aiPanel .ai-log').innerText.includes('سائل')"); ck(t + ": the question carries the file text", "offer" in json.dumps(seen["ask"][0]["pages"]) and seen["ask"][0]["courseName"] == "القانون المدني", seen["ask"][0]); c.close()
        b.close()
finally: srv.shutdown()
print("%d/%d" % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
