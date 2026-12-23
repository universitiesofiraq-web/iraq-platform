/* js/ai-chat.js — المساعد الذكي (منقول من ميدكسا): قائمة محادثات، بث، أدوات، ومصادر من محاضرات الطالب.
   AIChat.mount(عنصر, opts) أو AIChat.popup(زر, opts).
   opts: full, picker, home, note, placeholder, courseName, lectureTitle, context (ملخص نصي)، file (رابط PDF)، course (معرّف المادة).
   داخل قارئ PDF (assistant.html?in=reader): page() = رقم الصفحة الظاهرة، وsave(mode, items) = الحفظ عبر مخزن القارئ المفتوح.
   - يقرأ ملف PDF المختار في المتصفح (pdf.js) ويرسل الصفحات الأقرب للسؤال مع أرقامها. الملف الخاص نصه يُرسل مع السؤال فقط ولا يُحفظ.
   - الخادم يحدد مواد الطالب من حسابه؛ هذه الصفحة لا ترسل قسماً ولا مرحلة. */
(function () {
  "use strict";
  var LATIN = /([A-Za-z][A-Za-z0-9'’\-\/ ]*[A-Za-z0-9])/;
  var PDFJS = new URL("vendor/pdfjs/", location.href).href;
  var BUDGET = 13000;
  // النص العربي هو المفتاح: [English, فارسی]
  var STR = {
    "اليوم": ["Today", "امروز"],
    "أمس": ["Yesterday", "دیروز"],
    "آخر 7 أيام": ["Last 7 days", "۷ روز گذشته"],
    "هذا العام": ["This year", "امسال"],
    "أقدم": ["Older", "قدیمی‌تر"],
    "يُرسل بعد الجواب:": ["Sends after the answer:", "پس از پاسخ ارسال می‌شود:"],
    "إلغاء السؤال المنتظر": ["Cancel the waiting question", "لغو پرسش در انتظار"],
    "إلغاء": ["Cancel", "لغو"],
    "المحادثات": ["Chats", "گفتگوها"],
    "إغلاق القائمة": ["Close menu", "بستن منو"],
    "محادثة جديدة": ["New conversation", "گفتگوی جدید"],
    "ابحث في محادثاتك": ["Search your chats", "جستجو در گفتگوها"],
    "الرئيسية": ["Home", "خانه"],
    "المحادثات السابقة": ["Previous chats", "گفتگوهای قبلی"],
    "صباح الخير": ["Good morning", "صبح بخیر"],
    "مساء الخير": ["Good evening", "عصر بخیر"],
    "، ": [", ", "، "],
    "اسألني عن هذه المحاضرة:": ["Ask me about this lecture:", "درباره این جلسه بپرس:"],
    "كيف أساعدك في مذاكرتك اليوم؟": ["How can I help you study today?", "امروز چطور در مطالعه کمکت کنم؟"],
    "اكتب سؤالك": ["Type your question", "سؤال خود را بنویسید"],
    "اسأل أي سؤال في موادك…": ["Ask anything about your courses…", "هر سؤالی درباره درس‌هایت بپرس…"],
    "الأدوات": ["Tools", "ابزارها"],
    "إرسال": ["Send", "ارسال"],
    "إيقاف الجواب": ["Stop answer", "توقف پاسخ"],
    "قد يخطئ المساعد؛ راجع الملف للتأكد.": ["The assistant can make mistakes; check the file.", "دستیار ممکن است اشتباه کند؛ فایل را بررسی کن."],
    "إلى آخر المحادثة": ["Jump to latest", "رفتن به آخر گفتگو"],
    "المتبقي اليوم:": ["Left today:", "باقی‌مانده امروز:"],
    "تابع من حيث توقفت": ["Continue where you left off", "ادامه از جایی که ماندید"],
    "محادثة": ["Chat", "گفتگو"],
    "لا نتائج.": ["No results.", "نتیجه‌ای نیست."],
    "محادثاتك تظهر هنا.": ["Your chats appear here.", "گفتگوهایت اینجا دیده می‌شوند."],
    "المثبّتة": ["Pinned", "سنجاق‌شده"],
    "خيارات المحادثة": ["Chat options", "گزینه‌های گفتگو"],
    "إعادة التسمية": ["Rename", "تغییر نام"],
    "إلغاء التثبيت": ["Unpin", "برداشتن سنجاق"],
    "تثبيت": ["Pin", "سنجاق کردن"],
    "حذف": ["Delete", "حذف"],
    "اضغط مرة أخرى للحذف": ["Tap again to delete", "برای حذف دوباره بزن"],
    "اسم المحادثة": ["Chat name", "نام گفتگو"],
    "غيّر المحاضرة": ["Change lecture", "تغییر جلسه"],
    "اختر محاضرة": ["Choose a lecture", "انتخاب جلسه"],
    "يجيب من ملفها مع رقم الصفحة": ["Answers from its file with page numbers", "از فایل آن با شماره صفحه پاسخ می‌دهد"],
    "أرفق صورة": ["Attach a photo", "پیوست عکس"],
    "سؤال امتحان أو شكل أو جدول": ["An exam question, figure or table", "سؤال امتحان، شکل یا جدول"],
    "من المحاضرة": ["From the lecture", "از جلسه"],
    "اشرح الصفحة التي أمامي": ["Explain the page I'm on", "صفحه‌ای را که جلوی من است توضیح بده"],
    "اختبرني من المحاضرة": ["Quiz me on the lecture", "از جلسه از من آزمون بگیر"],
    "اختر محاضرة أولاً": ["Choose a lecture first", "اول یک جلسه انتخاب کن"],
    "اصنع 5 أسئلة اختيار من متعدد من هذه المحاضرة.": ["Make 5 multiple-choice questions from this lecture.", "از این جلسه ۵ سؤال چهارگزینه‌ای بساز."],
    "بطاقات مراجعة": ["Review cards", "کارت‌های مرور"],
    "اصنع 8 بطاقات مراجعة من هذه المحاضرة.": ["Make 8 review cards from this lecture.", "از این جلسه ۸ کارت مرور بساز."],
    "ورقة مذاكرة": ["Study sheet", "برگه مطالعه"],
    "المصطلح والنطق والشرح وحيلة الحفظ": ["Term, pronunciation, explanation and memory trick", "اصطلاح، تلفظ، توضیح و ترفند حفظ"],
    "اكتب لي ورقة مذاكرة لهذه المحاضرة.": ["Write me a study sheet for this lecture.", "برای این جلسه یک برگه مطالعه بنویس."],
    "لغة الشرح": ["Explanation language", "زبان توضیح"],
    "مذاكرتي": ["My study", "مطالعه من"],
    "راجع أخطائي": ["Review my mistakes", "مرور اشتباه‌هایم"],
    "الأسئلة التي أخطأت فيها": ["Questions you missed", "سؤال‌هایی که اشتباه کردید"],
    "خطة مذاكرة للمادة": ["Study plan for the course", "برنامه مطالعه درس"],
    "تغطي كل المحاضرات حتى الامتحان": ["Covers every lecture until the exam", "همه جلسات را تا امتحان پوشش می‌دهد"],
    "ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان.": ["Build me a study plan covering every lecture of my courses until the exam.", "یک برنامه مطالعه بساز که همه جلسات درس‌هایم را تا امتحان پوشش دهد."],
    "أسئلة الأساتذة السابقة": ["Professors' past questions", "سؤال‌های قبلی استادان"],
    "ماذا يُسأل عادة": ["What is usually asked", "معمولاً چه می‌پرسند"],
    "؟": ["?", "؟"],
    "ماذا يسأل الأساتذة عادة في موادي؟": ["What do professors usually ask in my courses?", "استادان معمولاً در درس‌هایم چه می‌پرسند؟"],
    "ماذا أراجع اليوم؟": ["What should I review today?", "امروز چه چیزی را مرور کنم؟"],
    "جارٍ التحميل…": ["Loading…", "در حال بارگذاری…"],
    "سجّل الدخول لتستخدم المساعد الذكي": ["Sign in to use the AI assistant", "برای استفاده از دستیار هوشمند وارد شوید"],
    "حدث خطأ، حاول مرة أخرى.": ["Something went wrong. Please try again.", "خطایی رخ داد. دوباره تلاش کنید."],
    "لا توجد أخطاء محفوظة. كل سؤال تخطئ فيه في الاختبارات يُحفظ هنا لتراجعه، ويختفي بعد أن تجيبه صحيحاً مرتين.": ["No saved mistakes yet. Every quiz question you get wrong is kept here to review, and it leaves once you answer it right twice.", "هنوز اشتباهی ذخیره نشده. هر سؤالی که در آزمون اشتباه بزنی اینجا می‌ماند و بعد از دو پاسخ درست حذف می‌شود."],
    "تعذر الاتصال، تحقق من الإنترنت.": ["Could not connect. Check your internet.", "اتصال برقرار نشد. اینترنت را بررسی کنید."],
    "اشرح لي الصفحة": ["Explain page", "توضیح بده صفحه"],
    "لخّص لي هذه المحاضرة": ["Summarize this lecture", "این جلسه را خلاصه کن"],
    "اختبرني بخمسة أسئلة": ["Quiz me with five questions", "با پنج سؤال امتحانم کن"],
    "ما أهم ما في هذه المحاضرة للامتحان؟": ["What matters most in this lecture for the exam?", "مهم‌ترین نکات این جلسه برای امتحان چیست؟"],
    "متى امتحاني القادم؟": ["When is my next exam?", "امتحان بعدی من کی است؟"],
    "ابنِ لي خطة مذاكرة": ["Build me a study plan", "یک برنامه مطالعه برایم بساز"],
    "ابحث عن محاضرة": ["Find a lecture", "جستجوی جلسه"],
    "إغلاق": ["Close", "بستن"],
    "بلا محاضرة: سؤال عام أو عن المنصة": ["No lecture: a general or platform question", "بدون جلسه: سؤال عمومی یا درباره سایت"],
    "بلا محاضرة": ["No lecture", "بدون جلسه"],
    "الصورة المرفقة": ["Attached photo", "عکس پیوست‌شده"],
    "احذف الصورة": ["Remove photo", "حذف عکس"],
    "حاول مرة أخرى": ["Try again", "دوباره امتحان کن"],
    "مراجعة أخطائك": ["Your mistakes to review", "مرور اشتباه‌هایت"],
    "بطاقة": ["Card", "کارت"],
    "سؤال": ["questions", "پرسش"],
    "من": ["from", "از"],
    "أظهر الجواب": ["Show the answer", "نمایش پاسخ"],
    "نتيجتك:": ["Your score:", "نتیجه تو:"],
    "ممتاز! أجبت عن كل الأسئلة صحيحاً.": ["Excellent! You answered every question correctly.", "عالی! همه سؤال‌ها را درست جواب دادی."],
    "الأسئلة التي أخطأت فيها محفوظة في «راجع أخطائي».": ["Questions you missed are saved in “Review my mistakes”.", "سؤال‌هایی که اشتباه زدی در «مرور اشتباه‌هایم» ذخیره شده‌اند."],
    "صفحة الجواب في الملف:": ["Answer page in the file:", "صفحه پاسخ در فایل:"],
    "احفظها في أدوات الدراسة لهذا الملف": ["Save them to this file's study tools", "در ابزارهای مطالعه این فایل ذخیره کن"],
    "افتح الملف في القارئ": ["Open the file in the reader", "فایل را در خواننده باز کن"],
    "حُفظت ✓ تجدها في أدوات الدراسة داخل القارئ": ["Saved ✓ find them in the reader's study tools", "ذخیره شد ✓ در ابزارهای مطالعه خواننده پیدایشان کنید"],
    "تعذّر الحفظ على هذا الجهاز": ["Could not save on this device", "ذخیره روی این دستگاه ممکن نشد"],
    "المصادر": ["Sources", "منابع"],
    "محاضرة": ["Lecture", "جلسه"],
    "ص": ["p.", "ص"],
    "نسخ": ["Copy", "کپی"],
    "جواب جيد": ["Good answer", "پاسخ خوب"],
    "جواب غير جيد": ["Bad answer", "پاسخ نامناسب"],
    "أعد الجواب": ["Regenerate answer", "پاسخ دوباره"],
    "تابع المذاكرة": ["Keep studying", "ادامه مطالعه"],
    "اختبرني عليها": ["Quiz me on it", "از آن امتحانم کن"],
    "لخّصها": ["Summarize it", "خلاصه‌اش کن"],
    "عدّل السؤال": ["Edit question", "ویرایش سؤال"],
    "أرسل": ["Send", "بفرست"],
    "نُسخ ✓": ["Copied ✓", "کپی شد ✓"],
    "خطوات البحث": ["Search steps", "مراحل جستجو"],
    "أكمل الجواب": ["Continue the answer", "ادامهٔ پاسخ"],
    "كمل من حيث توقفت": ["Continue from where you stopped", "از همان‌جا که ماند ادامه بده"],
    "جارٍ التفكير…": ["Thinking…", "در حال فکر کردن…"],
    "تأخر الجواب كثيراً. حاول مرة أخرى.": ["The answer is taking too long. Please try again.", "پاسخ خیلی طول کشید. دوباره امتحان کن."],
    "الجواب طويل ولم يكتمل.": ["The answer is long and isn't finished yet.", "پاسخ طولانی است و هنوز تمام نشده."],
    "انقطع الجواب قبل أن يكتمل.": ["The answer was cut off before it finished.", "پاسخ پیش از تمام شدن قطع شد."],
    "أوقفتَ الجواب قبل أن يكتمل.": ["You stopped the answer before it finished.", "پاسخ را پیش از تمام شدن متوقف کردید."],
    "يُرسل بعد انتهاء الجواب": ["Sends when the answer ends", "پس از پایان پاسخ ارسال می‌شود"],
    "اشرح لي ما في هذه الصورة.": ["Explain what is in this photo.", "توضیح بده در این عکس چیست."],
    "أقرأ ملف المحاضرة…": ["Reading the lecture file…", "در حال خواندن فایل جلسه…"],
    "تعذّرت قراءة الملف؛ سأجيب بلا نصه.": ["Could not read the file; answering without its text.", "فایل خوانده نشد؛ بدون متن آن پاسخ می‌دهم."],
    "هذا الملف صور بلا نص قابل للقراءة؛ سأجيب بلا نصه.": ["This file is images without readable text; answering without it.", "این فایل تصویر است و متن خواندنی ندارد؛ بدون آن پاسخ می‌دهم."],
    "أوقفتَ الجواب.": ["You stopped the answer.", "پاسخ را متوقف کردید."],
    "المساعد الذكي": ["AI assistant", "دستیار هوشمند"],
    "ابنِ لي خطة مذاكرة تغطي كل محاضرات مادة": ["Build me a study plan covering every lecture of", "یک برنامهٔ مطالعه برای همهٔ جلسات این درس بساز:"],
    "حتى الامتحان.": ["until the exam.", "تا روز امتحان."],
    "ماذا يسأل الأساتذة عادة في مادة": ["What do professors usually ask in", "استادان معمولاً چه می‌پرسند در درس"],
    "اختبرني بخمسة أسئلة على": ["Quiz me with five questions on", "با پنج سؤال از من امتحان بگیر از"],
    "لخّص لي": ["Summarize", "خلاصه کن:"],
    "اختبرني بخمسة أسئلة مثل أسئلة الأستاذ على": ["Quiz me with five questions in the professor's style on", "با پنج سؤال به سبک استاد از من امتحان بگیر از"],
    "ملفاتي الخاصة": ["My private files", "فایل‌های خصوصی من"],
    "المساعد غير مفعّل بعد على الخادم.": ["The assistant is not enabled on the server yet.", "دستیار هنوز روی سرور فعال نشده است."],
    "المساعد الذكي غير مفعّل بعد على الخادم.": ["The assistant is not enabled on the server yet.", "دستیار هنوز روی سرور فعال نشده است."],
    "أكمل قسمك ومرحلتك ليعرف المساعد موادك": ["Set your department and stage so the assistant knows your subjects", "رشته و مرحله‌ات را کامل کن تا دستیار درس‌هایت را بشناسد"],
    "خريطة ذهنية": ["Mind map", "نقشهٔ ذهنی"],
    "ارسم لي خريطة ذهنية لهذه المحاضرة.": ["Draw a mind map of this lecture.", "یک نقشهٔ ذهنی از این جلسه بکش."],
    "لغة المحادثة": ["Language of the chat", "زبان گفتگو"],
    "العربية": ["Arabic", "عربی"],
    "English": ["English", "English"],
    "سجل درجاتي": ["My grades record", "ثبت نمره‌هایم"],
    "تكتبها أنت، ويراها المساعد معك فقط": ["You type them; only you and your assistant see them", "خودت می‌نویسی و فقط تو و دستیارت می‌بینید"],
    "معلومات قسمي": ["My department info", "اطلاعات رشته‌ام"],
    "ملاحظات القسم وفهرس المحاضرات": ["Department notes and the lecture index", "یادداشت‌های رشته و نمایهٔ جلسات"],
    "يعمل على طلبك": ["Working on it", "در حال انجام"],
    "لا نتائج": ["No results", "بدون نتیجه"],
    "يبحث في محاضراتك": ["Searching your lectures", "جستجو در جلسات تو"],
    "يبحث في أسئلة السنوات السابقة": ["Searching past exam questions", "جستجو در سؤالات سال‌های قبل"],
    "يقرأ المحاضرة": ["Reading the lecture", "خواندن جلسه"],
    "يراجع قائمة محاضراتك": ["Checking your lecture list", "بررسی فهرست جلسات"],
    "يصنع الأسئلة": ["Writing the questions", "ساختن سؤال‌ها"],
    "يكتب ورقة المذاكرة": ["Writing the study sheet", "نوشتن برگهٔ مطالعه"],
    "يجمع محاضرات المادة للخطة": ["Collecting the lectures for the plan", "جمع‌آوری جلسات برای برنامه"],
    "يبحث في ويكيبيديا": ["Searching Wikipedia", "جستجو در ویکی‌پدیا"],
    "يفتح أخطاءك السابقة": ["Opening your past mistakes", "باز کردن اشتباهات قبلی"],
    "انتهت حصتك اليومية من الأسئلة. عد غداً.": ["You have used today's questions. Come back tomorrow.", "سؤال‌های امروزت تمام شد. فردا برگرد."],
    "المساعد مزدحم حالياً. حاول لاحقاً.": ["The assistant is busy now. Try again later.", "دستیار الان شلوغ است. بعداً امتحان کن."],
    "تعذّر الحصول على جواب الآن. حاول بعد قليل.": ["No answer could be obtained now. Try again shortly.", "الان پاسخی دریافت نشد. کمی بعد امتحان کن."],
    "المساعد قيد التجهيز. أعد المحاولة بعد دقيقة.": ["The assistant is being prepared. Try again in a minute.", "دستیار در حال آماده‌سازی است. یک دقیقهٔ دیگر امتحان کن."],
    "الصورة غير صالحة أو كبيرة جداً.": ["The image is invalid or too large.", "تصویر نامعتبر یا خیلی بزرگ است."],
    "الرسالة أو الصورة كبيرة جداً.": ["The message or image is too large.", "پیام یا تصویر خیلی بزرگ است."],
    "اختر محاضرة أولاً.": ["Choose a lecture first.", "اول یک جلسه انتخاب کن."],
    "يعرف موادك ويذكر المحاضرة والصفحة. قد يخطئ، فراجع الملف.": ["Knows your subjects and cites the lecture and page. It can be wrong, so check the file.", "درس‌هایت را می‌شناسد و جلسه و صفحه را ذکر می‌کند. ممکن است اشتباه کند، فایل را بررسی کن."],
    "اسأل عن هذا الملف…": ["Ask about this file…", "دربارهٔ این فایل بپرس…"],
    "يقرأ الملف ويجيب مع رقم الصفحة. قد يخطئ، فراجع الملف.": ["Reads the file and answers with the page number. It can be wrong, so check the file.", "فایل را می‌خواند و با شمارهٔ صفحه پاسخ می‌دهد. ممکن است اشتباه کند، فایل را بررسی کن."]
  };
  function T(s) { var l = lang(), x = STR[s]; return x && l !== "ar" ? x[l === "fa" ? 1 : 0] : s; }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function lang() { try { return JSON.parse(localStorage.getItem("ms.lang")) || "ar"; } catch (e) { return "ar"; } }
  // لغة شرح المساعد: لغة المحادثة نفسها (الأصل)، أو العربية، أو الإنجليزية
  function explainLang() { try { var v = JSON.parse(localStorage.getItem("ms.explain")); return v === "ar" || v === "en" ? v : "auto"; } catch (e) { return "auto"; } }
  function setExplain(v) { if (window.MS && MS.save) MS.save("ms.explain", v); else try { localStorage.setItem("ms.explain", JSON.stringify(v)); } catch (e) { /* لا شيء */ } }

  /* ما يعرفه الخادم عن الطالب: موادّه وملفاتها، وحصته. طلب واحد للصفحة */
  var meP = null;
  function me() {
    return meP || (meP = fetch("api/assistant/me", { credentials: "same-origin" }).then(function (r) { return r.json().then(function (j) { j.status = r.status; return j; }); }).catch(function () { meP = null; return { ok: false, status: 0 }; }));
  }

  /* نص عادي ← عقد DOM: المصطلحات اللاتينية في عناصر مستقلة حتى لا يختلط الاتجاه */
  function plain(parent, text) {
    text.split(LATIN).forEach(function (part, i) {
      if (!part) return;
      if (i % 2) parent.appendChild(el("span", "en", part));
      else parent.appendChild(document.createTextNode(part));
    });
  }
  function inline(parent, text) {
    // **غامق**، و*مائل* (كانت النجمة المفردة تظهر كما هي)، ورموز $…$ الرياضية تُكتب نصاً عادياً
    text = text.replace(/\$([^$\n]{1,40})\$/g, function (m, x) { return x.replace(/\\pi\s*/g, "π").replace(/[_{}\\]/g, ""); });
    text.split(/(\*\*[^*]+\*\*|(?:^|(?<=[\s(]))\*[^*\s][^*]*[^*\s]\*(?=[\s).,:;!?،]|$))/).forEach(function (seg) {
      if (!seg) return;
      if (/^\*\*[^*]+\*\*$/.test(seg)) { var s = el("strong"); plain(s, seg.slice(2, -2)); parent.appendChild(s); }
      else if (/^\*[^*]+\*$/.test(seg)) { var em = el("em"); plain(em, seg.slice(1, -1)); parent.appendChild(em); }
      else plain(parent, seg);
    });
  }
  function cells(line) { return line.replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); }
  function render(box, text) {
    box.textContent = "";
    // جواب إنجليزي في أغلبه: يُكتب من اليسار إلى اليمين
    var lat = (text.match(/[A-Za-z]/g) || []).length, arc = (text.match(/[\u0600-\u06FF]/g) || []).length;
    var ltr = lat > 40 && lat > arc * 2;
    box.dir = ltr ? "ltr" : "rtl"; box.classList.toggle("ai-ltr", ltr);
    var list = null, table = null;
    text.split("\n").forEach(function (raw) {
      var line = raw.trim();
      /* جدول ماركداون: | a | b | ثم سطر |---|---| */
      if (/^\|.*\|$/.test(line)) {
        list = null;
        if (/^\|[\s:|-]+\|$/.test(line)) return;
        if (!table) { var wrap = el("div", "ai-table"); table = el("table"); wrap.appendChild(table); box.appendChild(wrap); table._head = true; }
        var tr = el("tr");
        cells(line).forEach(function (c) { var td = el(table._head ? "th" : "td"); td.dir = "auto"; inline(td, c); tr.appendChild(td); });
        table.appendChild(tr); table._head = false;
        return;
      }
      table = null;
      if (!line || /^-{3,}$/.test(line)) { list = null; return; }
      var li = /^(?:[*-]|\d+[.)])\s+(.*)$/.exec(line);
      if (li) {
        if (!list) { list = el("ul", "ai-list"); box.appendChild(list); }
        var item = list.appendChild(el("li"));
        // نقطة فرعية (مسافتان أو أكثر قبل الشرطة) تظهر تحت أصلها بإزاحة
        if (/^(?: {2,}|\t)/.test(raw) && list.children.length > 1) item.className = "ai-sub";
        inline(item, li[1]);
        return;
      }
      list = null;
      var h = /^#{1,6}\s+(.*)$/.exec(line);
      if (h) { var hh = el("p", "ai-h"); inline(hh, h[1]); box.appendChild(hh); return; }
      var bare = line.replace(/\*\*/g, "");
      // سطر المصطلح الإنجليزي وحده: يظهر بارزاً من اليسار إلى اليمين
      if (!ltr && !ARABIC.test(bare) && /[A-Za-z]/.test(bare) && bare.length <= 90) { var tm = el("p", "ai-p ai-term"); tm.dir = "ltr"; tm.lang = "en"; tm.textContent = bare; box.appendChild(tm); return; }
      // سطور بعنوان (النطق، الشرح، حيلة الحفظ…): العنوان شارة صغيرة، وحيلة الحفظ في صندوق مميز
      var lb = LABELS.exec(bare) || LABELS_EN.exec(bare);
      if (lb) {
        var kind = /النطق|pronunc/i.test(lb[1]) ? "say" : /حيل|تذك|trick|mnemonic|remember/i.test(lb[1]) ? "tip" : /ملاحظ|انتب|note|careful/i.test(lb[1]) ? "note" : /مثال|example/i.test(lb[1]) ? "ex" : "def";
        var lp = el("p", "ai-p ai-lab ai-lab-" + kind); lp.dir = ltr ? "ltr" : "rtl";
        lp.appendChild(el("span", "ai-lbl", lb[1]));
        inline(lp, line.replace(/^\**[^:：]*[:：]\**\s*/, ""));
        box.appendChild(lp); return;
      }
      var p = el("p", "ai-p");
      inline(p, line);
      box.appendChild(p);
    });
    cites(box);
  }
  var ARABIC = /[\u0600-\u06FF]/;
  var LABELS = /^(النطق|الشرح|حيلة الحفظ|حيلة للحفظ|الحيلة|تذكّر|تذكر|ملاحظة|انتبه|مثال|التعريف)\s*[:：]/;
  var LABELS_EN = /^(Pronunciation|Memory trick|Mnemonic|Remember|Note|Careful|Example|Definition|Explanation)\s*:/i;
  /* «(م1، ص 2)» داخل الجواب ← شارة صغيرة واضحة */
  var CITE = /\((م\d+)\s*[،,]\s*(ص\s*\d+)\)/;
  function cites(box) {
    if (!document.createTreeWalker) return;
    var w = document.createTreeWalker(box, 4), nodes = [], n;
    while ((n = w.nextNode())) if (CITE.test(n.nodeValue)) nodes.push(n);
    nodes.forEach(function (t) {
      var parts = t.nodeValue.split(/\((م\d+)\s*[،,]\s*(ص\s*\d+)\)/), frag = document.createDocumentFragment();
      for (var i = 0; i < parts.length; i += 3) {
        if (parts[i]) frag.appendChild(document.createTextNode(parts[i]));
        if (i + 2 < parts.length) {
          // الشارة والنقطة بعدها في سطر واحد، فلا تبقى النقطة وحدها في أول السطر التالي
          var chip = el("span", "ai-cite", box.classList.contains("ai-ltr") ? "S" + parts[i + 1].replace(/\D/g, "") + " · p. " + parts[i + 2].replace(/\D/g, "") : parts[i + 1] + " · " + parts[i + 2].replace(/\s+/, " "));
          var nx = parts[i + 3] || "", pm = /^[.،,؛:!؟]+/.exec(nx);
          if (pm) { var keep = el("span", "ai-cite-w"); keep.appendChild(chip); keep.appendChild(document.createTextNode(pm[0])); frag.appendChild(keep); parts[i + 3] = nx.slice(pm[0].length); }
          else frag.appendChild(chip);
        }
      }
      t.parentNode.replaceChild(frag, t);
    });
  }

  /* ---------- ملفات المحاضرات ---------- */
  function lectureFiles(m) {
    var names = {}; (m.subjects || []).forEach(function (x) { names[x.id] = lang() === "en" && x.en ? x.en : x.name; });
    return (m.files || []).filter(function (f) { return names[f.course]; }).sort(function (a, b) { return a.course === b.course ? (a.number || 0) - (b.number || 0) : names[a.course] < names[b.course] ? -1 : 1; })
      .map(function (f) { return { course: names[f.course], courseId: f.course, number: f.number, title: f.title || "", url: "api/file/" + f.id }; });
  }
  /* ملفات الطالب الخاصة من دفتري: يقرؤها متصفحه وحده، ونصها يُرسل مع سؤاله فقط */
  function privateFiles() {
    return fetch("api/mine", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      return (j.files || []).map(function (f) { return { course: T("ملفاتي الخاصة"), mine: true, number: null, title: f.name, url: "api/mine/file/" + f.id }; });
    }).catch(function () { return []; });
  }

  /* ---------- قراءة PDF ---------- */
  var textCache = {};
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = PDFJS + "pdf.min.js";
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js"; ok(window.pdfjsLib); };
      s.onerror = function () { fail(new Error("pdfjs")); };
      document.head.appendChild(s);
    });
  }
  function pdfText(url) {
    if (textCache[url]) return textCache[url];
    textCache[url] = loadPdfJs().then(function (lib) {
      return lib.getDocument({ url: new URL(url, location.href).href, disableFontFace: true, isEvalSupported: false, withCredentials: true, cMapUrl: PDFJS + "cmaps/", cMapPacked: true, standardFontDataUrl: PDFJS + "standard_fonts/" }).promise;
    }).then(function (doc) {
      var n = Math.min(doc.numPages, 150), pages = [], i = 0;
      function next() {
        if (++i > n) return pages;
        return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var t = tc.items.map(function (x) { return x.str; }).join(" ").replace(/\s+/g, " ").trim();
          if (t) pages.push({ p: i, t: t });
          return next();
        });
      }
      return next();
    });
    textCache[url].catch(function () { delete textCache[url]; });
    return textCache[url];
  }
  /* صورة صفحة من ملف المحاضرة (للأشكال والجداول): pdf.js يرسمها ثم JPEG صغير */
  var docCache = {};
  function pdfDoc(url) {
    if (!docCache[url]) {
      docCache[url] = loadPdfJs().then(function (lib) { return lib.getDocument({ url: new URL(url, location.href).href, disableFontFace: true, isEvalSupported: false, withCredentials: true, cMapUrl: PDFJS + "cmaps/", cMapPacked: true, standardFontDataUrl: PDFJS + "standard_fonts/" }).promise; });
      docCache[url].catch(function () { delete docCache[url]; });
    }
    return docCache[url];
  }
  function pageImage(url, n) {
    return pdfDoc(url).then(function (doc) {
      if (n < 1 || n > doc.numPages) return null;
      return doc.getPage(n).then(function (pg) {
        var v1 = pg.getViewport({ scale: 1 }), scale = Math.min(2, MAX_SIDE / Math.max(v1.width, v1.height));
        var vp = pg.getViewport({ scale: scale }), c = document.createElement("canvas");
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        return pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () { return c.toDataURL("image/jpeg", 0.75); });
      });
    });
  }
  /* يطلب الطالب شكلاً أو جدولاً في صفحة محددة: «ما الشكل في صفحة 4» */
  var FIG = /(صور|شكل|جدول|مخطط|رسم|figure|fig\.?|table|diagram|image|chart|graph)/i;
  function pageNamed(q) {
    var m = /(?:صفحة|الصفحة|ص|page|p\.?)\s*(\d{1,3})/i.exec(String(q || ""));
    return m ? Number(m[1]) : 0;
  }
  function pageAsked(q) { return FIG.test(q) ? pageNamed(q) : 0; }
  /* صورة من الجهاز: تصغير إلى 1280 بكسل JPEG حتى تبقى صغيرة */
  var MAX_SIDE = 1280;
  function shrinkImage(file) {
    return new Promise(function (ok, fail) {
      var r = new FileReader();
      r.onerror = function () { fail(new Error("read")); };
      r.onload = function () {
        var img = new Image();
        img.onerror = function () { fail(new Error("img")); };
        img.onload = function () {
          var k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          var q = 0.75, out = c.toDataURL("image/jpeg", q);
          while (out.length > 1500000 && q > 0.4) { q -= 0.15; out = c.toDataURL("image/jpeg", q); }
          ok(out);
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* الصفحات الأقرب للسؤال أولاً حتى سقف الحجم؛ بلا تطابق (سؤال عربي عن ملف إنجليزي) تُرسل كل الصفحات مختصرة بالتساوي */
  var STOP = /^(the|and|for|with|what|which|from|that|this|are|how|why|ما|ماذا|هل|كيف|لماذا|في|من|على|عن|الى|إلى|هو|هي|اشرح|لي)$/i;
  function pickPages(pages, question, whole) {
    if (!pages.length) return [];
    var total = pages.reduce(function (n, x) { return n + x.t.length; }, 0);
    if (total <= BUDGET) return pages;
    var named = pageNamed(question);
    var words = String(question || "").toLowerCase().split(/[^a-z0-9؀-ۿ]+/).filter(function (w) { return w.length > 2 && !STOP.test(w); });
    var scored = pages.map(function (x) {
      var low = x.t.toLowerCase(), s = 0;
      words.forEach(function (w) { var i = low.indexOf(w); while (i !== -1) { s++; i = low.indexOf(w, i + w.length); } });
      return { x: x, s: x.p === named ? 1e6 : s }; // الصفحة المذكورة في السؤال أولاً
    });
    if (!whole && scored.some(function (y) { return y.s > 0; })) {
      var out = [], used = 0;
      scored.sort(function (a, b) { return b.s - a.s; }).forEach(function (y) {
        if (!y.s || used >= BUDGET) return;
        var t = y.x.t.slice(0, Math.min(3000, BUDGET - used)); used += t.length; out.push({ p: y.x.p, t: t });
      });
      return out.sort(function (a, b) { return a.p - b.p; });
    }
    var share = Math.max(120, Math.floor(BUDGET / pages.length));
    return pages.map(function (x) { return { p: x.p, t: x.t.slice(0, share) }; });
  }

  /* ---------- الحفظ في أدوات الدراسة لملف PDF (نفس مخزن قارئ PDF: medixa.study.v1) ---------- */
  function uid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random(); }
  function saveToStudy(url, mode, items) {
    var key = "medixa.study.v1:" + new URL(url, location.href).href, data;
    try {
      var raw = localStorage.getItem(key);
      data = raw === null ? {} : JSON.parse(raw);
      if (!data || typeof data !== "object" || Array.isArray(data)) return false; // تالف: لا نكتب فوقه
    } catch (e) { return false; }
    ["masks", "cards", "notes", "quiz", "maps"].forEach(function (k) { if (!Array.isArray(data[k])) data[k] = []; });
    items.forEach(function (it) {
      var page = it.page || 1;
      if (mode === "cards") data.cards.push({ id: uid(), question: it.q, answer: it.a, page: page, source: "ai" });
      else {
        var q = { id: uid(), question: it.q, options: it.options.slice(), correct: it.correct, page: page, source: "ai" };
        if (it.why) q.explanation = it.why;
        data.quiz.push(q);
      }
    });
    try { var s = JSON.stringify(data); localStorage.setItem(key, s); return localStorage.getItem(key) === s; } catch (e) { return false; }
  }

  /* ---------- أيقونات صغيرة (SVG) ---------- */
  var ICONS = {
    menu: "M4 6h16M4 12h16M4 18h10",
    edit: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
    plus: "M12 5v14M5 12h14",
    send: "M12 19V5M5 12l7-7 7 7",
    stop: "M7 7h10v10H7z",
    close: "M6 6l12 12M18 6L6 18",
    search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    pin: "M9 4h6l-1 6 4 3H6l4-3-1-6zM12 13v7",
    trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    book: "M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3V4zM5 17a3 3 0 013-3h10",
    image: "M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15 9h.01",
    quiz: "M9 9a3 3 0 115 2c-1 1-2 1.5-2 3M12 17h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
    cards: "M4 7h12v12H4zM8 3h12v12",
    sheet: "M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3",
    plan: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4",
    past: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z",
    today: "M5 12l4 4 10-10",
    back: "M15 6l-6 6 6 6",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
    up: "M7 11v9H4v-9h3zM7 11l4-7c1.5 0 2.5 1 2 3l-1 3h6c1 0 2 1 1.7 2.2l-1.8 6.6c-.2.7-.9 1.2-1.6 1.2H7",
    down: "M7 13V4H4v9h3zM7 13l4 7c1.5 0 2.5-1 2-3l-1-3h6c1 0 2-1 1.7-2.2l-1.8-6.6C17.7 4.5 17 4 16.3 4H7",
    down2: "M12 5v14M6 13l6 6 6-6",
    chev: "M6 9l6 6 6-6",
    redo: "M20 12a8 8 0 11-2.3-5.7M20 4v5h-5",
    mistakes: "M12 3a9 9 0 100 18 9 9 0 000-18zM9 9l6 6M15 9l-6 6",
    check: "M4 12l5 5L20 6",
    gauge: "M4 18a8 8 0 1116 0M12 18l4-5",
    alert: "M12 8v5M12 16.5h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
    arrow: "M15 6l-6 6 6 6",
    map: "M12 5h.01M5 19h.01M12 19h.01M19 19h.01M12 6v12M12 10c0 5-7 3-7 8M12 10c0 5 7 3 7 8",
    spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6",
    chat: "M5 5h14v10H9l-4 4V5z",
    bulb: "M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z",
    home: "M4 11l8-7 8 7M6 10v10h12V10"
  };
  function ico(name) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "ai-ico");
    p.setAttribute("d", ICONS[name] || ""); s.appendChild(p); return s;
  }
  function iconBtn(name, label, cls) {
    var b = el("button", "ai-ib" + (cls ? " " + cls : "")); b.type = "button";
    b.setAttribute("aria-label", T(label)); b.title = T(label); b.appendChild(ico(name)); return b;
  }
  function mark(cls) { var i = el("img", "ai-mark" + (cls ? " " + cls : "")); i.src = "assets/brand.svg"; i.alt = ""; return i; }
  /* نقاط الضعف: كل خطأ في اختبار يُحفظ في حساب الطالب، وكل إجابة صحيحة تُحتسب في مراجعته (إجابتان ← أُتقن) */
  function noteAnswer(it, right, file, course) {
    if (!it || !it.options) return;
    fetch("api/assistant/mistakes", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item: { q: it.q, options: it.options, correct: it.correct, why: it.why || "", page: it.page || null }, right: right, file: file || it.file || null, course: course || it.course || null })
    }).catch(function () {});
  }
  /* تجميع المحادثات حسب التاريخ مثل القوائم المعتادة: اليوم، أمس، آخر 7 أيام، أقدم */
  function dayGroup(ts, now) {
    var d = new Date(ts), n = new Date(now);
    var start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    if (ts >= start) return "اليوم";
    if (ts >= start - 864e5) return "أمس";
    if (ts >= start - 7 * 864e5) return "آخر 7 أيام";
    return d.getFullYear() === n.getFullYear() ? "هذا العام" : "أقدم";
  }

  function mount(root, opts) {
    opts = opts || {};
    root.hidden = false;
    var history = [];
    var current = opts.file ? { url: opts.file, course: opts.courseName || "", courseId: opts.course || null, title: opts.lectureTitle || "" } : null;
    var conv = null, busy = false, ctl = null, picked = null, convs = [], convsLoaded = false, gen = 0;
    // جواب جارٍ ثم «محادثة جديدة» أو فتح محادثة أخرى: نوقفه ولا نترك نتيجته تدخل المحادثة الجديدة
    function dropCurrent() { setQueued(null); if (!busy) return; gen++; if (ctl) ctl.abort(); ctl = null; setBusy(false); }
    var queued = null;
    function setQueued(q) {
      queued = q || null; queuedBox.textContent = "";
      if (queued) {
        queuedBox.appendChild(el("span", "ai-queued-h", T("يُرسل بعد الجواب:")));
        var qt = el("span", "ai-queued-t", queued); qt.dir = "auto"; queuedBox.appendChild(qt);
        var qx = el("button", "ai-queued-x"); qx.type = "button"; qx.setAttribute("aria-label", T("إلغاء السؤال المنتظر")); qx.title = T("إلغاء"); qx.appendChild(ico("close"));
        qx.addEventListener("click", function () { var back = queued; setQueued(null); if (!input.value.trim()) { input.value = back; grow(); } input.focus(); });
        queuedBox.appendChild(qx);
      }
      queuedBox.hidden = !queued; busyRow.hidden = stop.hidden && queuedBox.hidden;
    }
    function flushQueued() { if (!queued || busy) return; var q = queued; setQueued(null); ask(q, "ask"); }

    /* ===== الهيكل: قائمة المحادثات + المحادثة ===== */
    var app = el("div", "ai-app" + (opts.full ? " ai-full" : ""));
    var side = el("aside", "ai-side"); side.setAttribute("aria-label", T("المحادثات"));
    var scrim = el("div", "ai-scrim");
    var main = el("section", "ai-main");
    app.appendChild(side); app.appendChild(scrim); app.appendChild(main);
    root.appendChild(app);

    // القائمة الجانبية
    var sideHead = el("div", "ai-side-head");
    var brand = el("div", "ai-brand"); brand.appendChild(mark()); brand.appendChild(el("strong", "", T("المساعد الذكي")));
    var sideClose = iconBtn("close", "إغلاق القائمة", "ai-side-x");
    sideHead.appendChild(brand); sideHead.appendChild(sideClose);
    var newBtn = el("button", "ai-new"); newBtn.type = "button"; newBtn.appendChild(ico("edit")); newBtn.appendChild(el("span", "", T("محادثة جديدة")));
    var searchWrap = el("label", "ai-search"); searchWrap.appendChild(ico("search"));
    var search = el("input"); search.type = "search"; search.placeholder = T("ابحث في محادثاتك"); search.setAttribute("aria-label", T("ابحث في محادثاتك"));
    searchWrap.appendChild(search);
    var list = el("div", "ai-convs"); list.setAttribute("role", "list");
    side.appendChild(sideHead); side.appendChild(newBtn); side.appendChild(searchWrap); side.appendChild(list);
    if (opts.home) {
      var foot = el("div", "ai-side-foot");
      var av = el("span", "ai-av"), nm = el("span", "ai-me"); nm.dir = "auto"; av.hidden = true; foot.appendChild(av); foot.appendChild(nm);
      var hm = el("a", "ai-ib ai-side-home"); hm.href = opts.home; hm.setAttribute("aria-label", T("الرئيسية")); hm.title = T("الرئيسية"); hm.appendChild(ico("home")); foot.appendChild(hm);
      side.appendChild(foot);
    }

    // الرأس
    var top = el("div", "ai-top");
    var histBtn = iconBtn("menu", "المحادثات السابقة", "ai-hist");
    var titleEl = el("div", "ai-ttl"); titleEl.dir = "auto"; titleEl.setAttribute("data-brand", T("المساعد الذكي"));
    var newTop = iconBtn("edit", "محادثة جديدة", "ai-new-top");
    if (opts.home) { var homeA = el("a", "ai-ib ai-home"); homeA.href = opts.home; homeA.setAttribute("aria-label", T("الرئيسية")); homeA.title = T("الرئيسية"); homeA.appendChild(ico("back")); top.appendChild(homeA); }
    top.appendChild(histBtn); top.appendChild(titleEl); top.appendChild(newTop);
    main.appendChild(top);

    // المحادثة
    var scroller = el("div", "ai-scroll");
    var hero = el("div", "ai-hero");
    var greet = el("div", "ai-greet");
    greet.appendChild(mark("ai-mark-lg"));
    var h = new Date().getHours(), hi = h >= 5 && h < 12 ? T("صباح الخير") : T("مساء الخير"), hello = el("h2", "ai-hello", hi);
    hello.dir = "auto";
    greet.appendChild(hello);
    hero.appendChild(greet);
    var sub = el("p", "ai-sub", opts.lectureTitle ? T("اسألني عن هذه المحاضرة:") + " " + opts.lectureTitle : T(opts.placeholderHero || "كيف أساعدك في مذاكرتك اليوم؟"));
    sub.dir = "auto";
    hero.appendChild(sub);
    // نقطة البداية: بطاقات سريعة + آخر المحادثات (تحت صندوق الكتابة في الشاشة الواسعة، وتحت التحية في الهاتف)
    var starters = el("div", "ai-start");
    var sugg = el("div", "ai-sugg");
    var recent = el("div", "ai-recent"); recent.hidden = true;
    starters.appendChild(sugg); starters.appendChild(recent);
    hero.appendChild(starters);
    var log = el("div", "ai-log"); log.setAttribute("aria-live", "polite");
    scroller.appendChild(hero); scroller.appendChild(log);
    main.appendChild(scroller);

    // صندوق الكتابة
    var dock = el("div", "ai-dock");
    var ctxRow = el("div", "ai-ctx");
    var lecChip = el("div", "ai-lec"); lecChip.hidden = true;
    var chip = el("div", "ai-pic"); chip.hidden = true;
    ctxRow.appendChild(chip);
    var form = el("form", "ai-form ai-composer");
    var label = el("label", "ai-label ai-sr", T("اكتب سؤالك"));
    var input = el("textarea", "ai-input");
    input.rows = 1; input.maxLength = 500; input.dir = "auto";
    input.id = "aiQuestion" + Math.floor(Math.random() * 1e6); label.htmlFor = input.id;
    input.placeholder = T(opts.placeholder || "اسأل أي سؤال في موادك…");
    var toolsBtn = iconBtn("plus", "الأدوات", "ai-plus"); toolsBtn.setAttribute("aria-haspopup", "menu"); toolsBtn.setAttribute("aria-expanded", "false");
    var send = el("button", "ai-send"); send.type = "submit"; send.setAttribute("aria-label", T("إرسال")); send.title = T("إرسال"); send.appendChild(ico("send"));
    // زر الإيقاف في مكان مستقل فوق صندوق الكتابة، فلا يُضغط بدل «إرسال» (زر الإرسال يبقى في مكانه أثناء الجواب)
    var busyRow = el("div", "ai-busy"); busyRow.hidden = true;
    var stop = el("button", "ai-stop"); stop.type = "button"; stop.setAttribute("aria-label", T("إيقاف الجواب")); stop.appendChild(ico("stop")); stop.appendChild(el("span", "", T("إيقاف الجواب"))); stop.hidden = true;
    // سؤال كُتب أثناء الجواب: ينتظر ويُرسل بعده، ويمكن إلغاؤه
    var queuedBox = el("div", "ai-queued"); queuedBox.hidden = true; queuedBox.setAttribute("role", "status");
    busyRow.appendChild(stop); busyRow.appendChild(queuedBox);
    var fileIn = el("input"); fileIn.type = "file"; fileIn.accept = "image/*"; fileIn.hidden = true;
    form.appendChild(label); form.appendChild(input); form.appendChild(toolsBtn); form.appendChild(lecChip); form.appendChild(send); form.appendChild(fileIn);
    var note = el("p", "ai-note", T(opts.note || "قد يخطئ المساعد؛ راجع الملف للتأكد."));
    dock.appendChild(busyRow); dock.appendChild(ctxRow); dock.appendChild(form); dock.appendChild(note);
    main.appendChild(dock);

    // قائمة الأدوات (زر +)
    var menu = el("div", "ai-menu"); menu.setAttribute("role", "menu"); menu.hidden = true;
    main.appendChild(menu);
    // اختيار المحاضرة
    var pickSheet = el("div", "ai-pickbox"); pickSheet.hidden = true;
    main.appendChild(pickSheet);

    // نتبع الجواب للأسفل فقط إن كان الطالب عند آخر الصفحة؛ إن صعد ليقرأ لا نسحبه، ويظهر زر «إلى الأسفل»
    function nearEnd() { return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140; }
    function toEnd(force) { if (force === true || nearEnd()) scroller.scrollTop = scroller.scrollHeight; jumpShow(); }
    var jump = el("button", "ai-jump"); jump.type = "button"; jump.setAttribute("aria-label", T("إلى آخر المحادثة")); jump.title = T("إلى آخر المحادثة"); jump.appendChild(ico("down2")); jump.hidden = true;
    main.appendChild(jump);
    function jumpShow() { jump.hidden = app.classList.contains("ai-empty") || nearEnd(); }
    jump.addEventListener("click", function () { scroller.scrollTop = scroller.scrollHeight; jumpShow(); });
    function setQuota(q) { if (!q) return; note.textContent = T("المتبقي اليوم:") + " " + q.remaining + " / " + q.limit; note.classList.toggle("is-quota", q.remaining <= 5); }
    function hasLecture() { return !!(current || opts.context); }
    function showHero(on) { hero.hidden = !on; starters.hidden = !on; app.classList.toggle("ai-empty", on); if (on) drawRecent(); }
    /* آخر المحادثات في شاشة البداية: تكمل من حيث توقفت بضغطة */
    function drawRecent() {
      recent.textContent = "";
      var items = convs.filter(function (c) { return c.id !== conv; }).slice(0, 3);
      recent.hidden = !items.length;
      if (!items.length) return;
      recent.appendChild(el("div", "ai-recent-h", T("تابع من حيث توقفت")));
      var now = Date.now();
      items.forEach(function (c) {
        var b = el("button", "ai-recent-it"); b.type = "button";
        b.appendChild(ico("chat"));
        var t = el("span", "ai-recent-t", c.title || T("محادثة")); t.dir = "auto"; b.appendChild(t);
        b.appendChild(el("small", "ai-recent-d", T(dayGroup(c.updated_at, now))));
        b.addEventListener("click", function () { openConv(c.id, c.title); });
        recent.appendChild(b);
      });
    }

    /* ===== العرض حسب العرض المتاح: عمود جانبي ثابت في الشاشات الواسعة، ودرج في الضيقة ===== */
    function layout() {
      var w = root.getBoundingClientRect().width || window.innerWidth;
      app.classList.toggle("ai-wide", w >= 860);
      app.classList.toggle("ai-mid", w >= 700);
      var mw = main.getBoundingClientRect().width || w;
      app.classList.toggle("ai-roomy", mw >= 880);
      // البطاقات السريعة تحت صندوق الكتابة حين يكون في وسط الشاشة
      var wantAfterDock = app.classList.contains("ai-mid");
      // المصادر مفتوحة بجانب الجواب في الشاشة الواسعة، ومطوية في سطر واحد في الهاتف
      [].forEach.call(log.querySelectorAll("details.ai-sources"), function (d) { if (app.classList.contains("ai-roomy")) d.open = true; });
      if (wantAfterDock && starters.parentNode !== main) main.insertBefore(starters, dock.nextSibling);
      else if (!wantAfterDock && starters.parentNode !== hero) hero.appendChild(starters);
    }
    layout();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(root); else window.addEventListener("resize", layout);
    function openSide(on) {
      app.classList.toggle("ai-side-open", on);
      histBtn.setAttribute("aria-expanded", on ? "true" : "false");
      if (on) { loadConvs(); setTimeout(function () { search.focus(); }, 60); }
    }
    histBtn.addEventListener("click", function () {
      if (app.classList.contains("ai-wide")) { app.classList.toggle("ai-side-hidden"); layout(); }
      else openSide(!app.classList.contains("ai-side-open"));
      loadConvs();
    });
    scroller.addEventListener("scroll", function () { top.classList.toggle("is-scrolled", scroller.scrollTop > 4); jumpShow(); }, { passive: true });
    sideClose.addEventListener("click", function () { openSide(false); });
    scrim.addEventListener("click", function () { openSide(false); });
    if (opts.full) loadConvs();

    /* ===== المحادثات المحفوظة: القائمة، البحث، إعادة التسمية، التثبيت، الحذف ===== */
    var searchTimer = null;
    function loadConvs(q) {
      if (convsLoaded && q === undefined) return;
      convsLoaded = true;
      return fetch("api/assistant/conversations" + (q ? "?q=" + encodeURIComponent(q) : ""), { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : { items: [] }; })
        .then(function (j) { if (q === undefined || q === search.value.trim()) { if (!q) { convs = j.items || []; if (!hero.hidden) drawRecent(); } drawConvs(j.items || [], q); } })
        .catch(function () { convsLoaded = false; });
    }
    search.addEventListener("input", function () {
      clearTimeout(searchTimer);
      var q = search.value.trim();
      searchTimer = setTimeout(function () { if (q) loadConvs(q); else drawConvs(convs); }, 220);
    });
    function drawConvs(items, q) {
      list.textContent = "";
      if (!items.length) { list.appendChild(el("p", "ai-convs-empty", q ? T("لا نتائج.") : T("محادثاتك تظهر هنا."))); return; }
      var now = Date.now(), last = null;
      items = items.slice().sort(function (a, b) { return (!!b.pinned - !!a.pinned) || (b.updated_at - a.updated_at); });
      items.forEach(function (c) {
        var g = c.pinned ? "المثبّتة" : dayGroup(c.updated_at, now);
        if (g !== last) { list.appendChild(el("div", "ai-convs-h", T(g))); last = g; }
        list.appendChild(convRow(c));
      });
    }
    function convRow(c) {
      var row = el("div", "ai-conv" + (c.id === conv ? " is-on" : "")); row.setAttribute("role", "listitem"); row.dataset.id = c.id;
      var open = el("button", "ai-conv-open"); open.type = "button";
      var t = el("span", "ai-conv-t", c.title || T("محادثة")); t.dir = "auto"; open.appendChild(t);
      if (c.hit) { var hit = el("small", "ai-conv-hit", c.hit); hit.dir = "auto"; open.appendChild(hit); }
      if (c.pinned) { var pi = ico("pin"); pi.classList.add("ai-conv-pin"); open.appendChild(pi); }
      var more = iconBtn("dots", "خيارات المحادثة", "ai-conv-more");
      row.appendChild(open); row.appendChild(more);
      open.addEventListener("click", function () { openConv(c.id, c.title); });
      more.addEventListener("click", function (e) { e.stopPropagation(); rowMenu(row, c); });
      return row;
    }
    function closeRowMenus() { [].forEach.call(list.querySelectorAll(".ai-conv-menu"), function (m) { m.remove(); }); }
    function rowMenu(row, c) {
      var had = row.querySelector(".ai-conv-menu"); closeRowMenus(); if (had) return;
      var m = el("div", "ai-conv-menu"); m.setAttribute("role", "menu");
      function item(icon, label, fn, cls) { var b = el("button", "ai-mi" + (cls ? " " + cls : "")); b.type = "button"; b.setAttribute("role", "menuitem"); b.appendChild(ico(icon)); b.appendChild(el("span", "", T(label))); b.addEventListener("click", fn); m.appendChild(b); return b; }
      item("edit", "إعادة التسمية", function () { closeRowMenus(); renameRow(row, c); });
      item("pin", c.pinned ? "إلغاء التثبيت" : "تثبيت", function () {
        closeRowMenus(); patchConv(c.id, { pinned: !c.pinned }).then(function () { c.pinned = !c.pinned; convs.sort(function (a, b) { return (b.pinned - a.pinned) || (b.updated_at - a.updated_at); }); drawConvs(convs); });
      });
      var del = item("trash", "حذف", function () {
        if (!del.classList.contains("is-confirm")) { del.classList.add("is-confirm"); del.lastChild.textContent = T("اضغط مرة أخرى للحذف"); return; }
        closeRowMenus();
        fetch("api/assistant/conversations/" + encodeURIComponent(c.id), { method: "DELETE", credentials: "same-origin" }).then(function (r) {
          if (!r.ok) return;
          convs = convs.filter(function (x) { return x.id !== c.id; }); drawConvs(convs);
          if (conv === c.id) newChat();
        });
      }, "ai-mi-danger");
      row.appendChild(m);
    }
    document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest(".ai-conv")) closeRowMenus(); });
    function patchConv(id, body) {
      return fetch("api/assistant/conversations/" + encodeURIComponent(id), { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { if (!r.ok) throw new Error("patch"); return r.json(); });
    }
    function renameRow(row, c) {
      var inp = el("input", "ai-rename"); inp.value = c.title || ""; inp.maxLength = 80; inp.dir = "auto"; inp.setAttribute("aria-label", T("اسم المحادثة"));
      var open = row.querySelector(".ai-conv-open"); open.hidden = true; row.insertBefore(inp, open);
      inp.focus(); inp.select();
      var done = false;
      function finish(save) {
        if (done) return; done = true;
        var v = inp.value.replace(/\s+/g, " ").trim();
        inp.remove(); open.hidden = false;
        if (!save || !v || v === c.title) return;
        patchConv(c.id, { title: v }).then(function () { c.title = v; row.querySelector(".ai-conv-t").textContent = v; if (conv === c.id) titleEl.textContent = v; });
      }
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") finish(false); });
      inp.addEventListener("blur", function () { finish(true); });
    }
    function markOn() { [].forEach.call(list.querySelectorAll(".ai-conv"), function (r) { r.classList.toggle("is-on", r.dataset.id === conv); }); }
    function setUrl() {
      if (!opts.full || !window.history || !window.history.replaceState) return;
      var u = new URL(location.href);
      if (conv) u.searchParams.set("c", conv); else u.searchParams.delete("c");
      window.history.replaceState(null, "", u.pathname.split("/").pop() + u.search + u.hash);
    }
    function newChat() {
      dropCurrent();
      conv = null; history = []; log.textContent = ""; titleEl.textContent = "";
      showHero(true); markOn(); setUrl(); openSide(false);
      input.focus();
    }
    newBtn.addEventListener("click", newChat); newTop.addEventListener("click", newChat);
    function openConv(id, title) {
      dropCurrent();
      var mine = ++gen;
      openSide(false);
      return fetch("api/assistant/conversations/" + encodeURIComponent(id), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok || mine !== gen) return;
        conv = id; history = []; log.textContent = ""; titleEl.textContent = j.title || title || "";
        var ms = j.messages || [], lastQ = "", lastU = null;
        ms.forEach(function (m, i) {
          if (m.role === "user") { var u = add("ai-user"); u.dir = "auto"; u.appendChild(document.createTextNode(m.content)); lastQ = m.content; lastU = u; }
          else {
            var b = add("ai-bot"); var body = el("div", "ai-body"); b.appendChild(body); render(body, m.content); showSources(b, m.sources);
            tools(b, m.content, m.sources, { mid: m.id, rating: m.rating, q: i === ms.length - 1 && lastQ && !/ \[صورة\]$/.test(lastQ) ? lastQ : "" });
          }
        });
        if (lastU && ms.length && ms[ms.length - 1].role === "assistant" && !/ \[صورة\]$/.test(lastQ)) editable(lastU, lastQ);
        showHero(!log.children.length); markOn(); setUrl(); toEnd(true);
      }).catch(function () {});
    }
    function onConv(id, q) {
      if (!id) return;
      if (id === conv && convs.some(function (c) { return c.id === id; })) { touchConv(id); return; }
      conv = id; setUrl();
      if (!titleEl.textContent) titleEl.textContent = String(q || "").replace(/\s+/g, " ").slice(0, 70);
      convs = convs.filter(function (c) { return c.id !== id; });
      convs.unshift({ id: id, title: titleEl.textContent, updated_at: Date.now(), pinned: false });
      convs.sort(function (a, b) { return (b.pinned - a.pinned) || (b.updated_at - a.updated_at); });
      if (convsLoaded) drawConvs(convs); markOn();
    }
    function touchConv(id) {
      var c = convs.filter(function (x) { return x.id === id; })[0];
      if (!c) return; c.updated_at = Date.now();
      convs.sort(function (a, b) { return (b.pinned - a.pinned) || (b.updated_at - a.updated_at); });
      if (convsLoaded && !search.value.trim()) drawConvs(convs);
    }

    /* ===== الأدوات خلف زر واحد ===== */
    var files = [], info = null, canManage = false;
    me().then(function (m) {
      info = m;
      if (m.status === 401) { if (!hero.hidden) signIn(sub); return; }
      if (!m.ok) { if (m.message) note.textContent = T(m.message); return; }
      if (m.name) { hello.textContent = hi + T("، ") + m.name; if (opts.home) { av.textContent = m.name.charAt(0); av.hidden = false; nm.textContent = m.name; } }
      if (!m.ready) { note.textContent = T("المساعد غير مفعّل بعد على الخادم."); note.classList.add("is-quota"); }
      else if (m.quota.remaining <= 5) setQuota(m.quota);
      if (!m.stage && opts.picker) { var a = el("a", "", T("أكمل قسمك ومرحلتك ليعرف المساعد موادك")); a.href = "index.html"; sub.textContent = ""; sub.appendChild(a); }
      if (opts.picker) { files = lectureFiles(m); privateFiles().then(function (p) { files = files.concat(p); }); }
    });
    function signIn(box) { box.textContent = ""; var a = el("a", "ai-signin", T("سجّل الدخول لتستخدم المساعد الذكي")); a.href = "login.html?next=" + encodeURIComponent(opts.back || location.pathname.split("/").pop() + location.search); box.appendChild(a); }
    function menuHead(text) { menu.appendChild(el("div", "ai-menu-h", T(text))); }
    function menuItem(icon, label, hint, fn, enabled) {
      var b = el("button", "ai-mi"); b.type = "button"; b.setAttribute("role", "menuitem");
      b.appendChild(ico(icon));
      var tx = el("span", "ai-mi-t"); tx.appendChild(el("span", "", T(label))); if (hint && enabled === false) tx.appendChild(el("small", "", T(hint))); else if (hint) b.title = T(hint);
      b.appendChild(tx);
      b.disabled = enabled === false;
      b.addEventListener("click", function () { showMenu(false); fn(); });
      menu.appendChild(b);
      return b;
    }
    function buildMenu() {
      menu.textContent = "";
      var lec = hasLecture();
      if (files.length) menuItem("book", current ? "غيّر المحاضرة" : "اختر محاضرة", "يجيب من ملفها مع رقم الصفحة", openPicker);
      menuItem("image", "أرفق صورة", "سؤال امتحان أو شكل أو جدول", function () { fileIn.click(); });
      menuHead("من المحاضرة");
      if (opts.page && lec) menuItem("book", "اشرح الصفحة التي أمامي", "", askPage);
      menuItem("quiz", "اختبرني من المحاضرة", lec ? "" : "اختر محاضرة أولاً", function () { ask(T("اصنع 5 أسئلة اختيار من متعدد من هذه المحاضرة."), "quiz"); }, lec);
      menuItem("cards", "بطاقات مراجعة", lec ? "" : "اختر محاضرة أولاً", function () { ask(T("اصنع 8 بطاقات مراجعة من هذه المحاضرة."), "cards"); }, lec);
      menuItem("sheet", "ورقة مذاكرة", lec ? "المصطلح والنطق والشرح وحيلة الحفظ" : "اختر محاضرة أولاً", function () { ask(T("اكتب لي ورقة مذاكرة لهذه المحاضرة."), "sheet"); }, lec);
      menuItem("map", "خريطة ذهنية", lec ? "" : "اختر محاضرة أولاً", function () { ask(T("ارسم لي خريطة ذهنية لهذه المحاضرة."), "map"); }, lec);
      menuHead("لغة الشرح");
      var ex = explainLang();
      [["auto", "لغة المحادثة"], ["ar", "العربية"], ["en", "English"]].forEach(function (x) { menuItem(ex === x[0] ? "check" : "chat", x[1], "", function () { setExplain(x[0]); }).setAttribute("aria-checked", ex === x[0] ? "true" : "false"); });
      menuHead("مذاكرتي");
      menuItem("mistakes", "راجع أخطائي", "الأسئلة التي أخطأت فيها", reviewMistakes);
      if (opts.picker) {
        menuItem("plan", "خطة مذاكرة للمادة", "تغطي كل المحاضرات حتى الامتحان", function () {
          ask(current ? T("ابنِ لي خطة مذاكرة تغطي كل محاضرات مادة") + " " + current.course + " " + T("حتى الامتحان.") : T("ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان."), "ask", { noFile: true });
        });
        menuItem("past", "أسئلة الأساتذة السابقة", "ماذا يُسأل عادة", function () {
          ask(current ? T("ماذا يسأل الأساتذة عادة في مادة") + " " + current.course + T("؟") : T("ماذا يسأل الأساتذة عادة في موادي؟"), "ask", { noFile: true });
        });
        menuItem("today", "ماذا أراجع اليوم؟", "", function () { ask(T("ماذا أراجع اليوم؟"), "ask", { noFile: true }); });
        if (window.AIMore) {
          menuItem("gauge", "سجل درجاتي", "تكتبها أنت، ويراها المساعد معك فقط", function () { AIMore.grades(root); });
          menuItem("sheet", "معلومات قسمي", "ملاحظات القسم وفهرس المحاضرات", function () { AIMore.dept(root); });
        }
      }
    }
    function reviewMistakes() {
      if (busy) return;
      showHero(false);
      var b = add("ai-bot", T("جارٍ التحميل…"));
      fetch("api/assistant/mistakes?limit=10" + (current && current.courseId ? "&course=" + encodeURIComponent(current.courseId) : ""), { credentials: "same-origin" })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.status === 401) { b.textContent = T("سجّل الدخول لتستخدم المساعد الذكي"); return; }
          if (!res.ok) { fail(b, T("حدث خطأ، حاول مرة أخرى.")); return; }
          if (!res.j.items.length) { b.textContent = T("لا توجد أخطاء محفوظة. كل سؤال تخطئ فيه في الاختبارات يُحفظ هنا لتراجعه، ويختفي بعد أن تجيبه صحيحاً مرتين."); return; }
          var f = res.j.items[0].file;
          showItems(b, "quiz", res.j.items, f && res.j.items.every(function (x) { return x.file === f; }) ? f : null, { review: true });
        })
        .catch(function () { fail(b, T("تعذر الاتصال، تحقق من الإنترنت.")); })
        .then(toEnd);
    }
    function showMenu(on, byKey) {
      if (on) buildMenu();
      menu.hidden = !on; toolsBtn.setAttribute("aria-expanded", on ? "true" : "false");
      if (on && byKey) { var f = menu.querySelector(".ai-mi:not(:disabled)"); if (f) f.focus(); } // بلوحة المفاتيح فقط
    }
    toolsBtn.addEventListener("click", function (e) { e.stopPropagation(); showMenu(menu.hidden, e.detail === 0); });
    document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target)) showMenu(false); });
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!menu.hidden) { showMenu(false); toolsBtn.focus(); } else if (!pickSheet.hidden) pickClose(); else if (app.classList.contains("ai-side-open")) openSide(false); } });

    // اقتراحات البداية (تختفي بعد أول سؤال)
    function suggestion(text, fn, icon, hue) {
      var b = el("button", "ai-sg hue-" + (hue || 2)); b.type = "button"; b.dir = "auto";
      var tile = el("span", "ai-sg-i"); tile.appendChild(ico(icon || "spark")); b.appendChild(tile);
      b.appendChild(el("span", "ai-sg-t", T(text)));
      b.addEventListener("click", fn); sugg.appendChild(b);
    }
    function askPage() { ask(T("اشرح لي الصفحة") + " " + opts.page(), "ask"); }
    function buildSugg() {
      sugg.textContent = "";
      if (hasLecture()) {
        if (opts.page) suggestion("اشرح الصفحة التي أمامي", askPage, "book", 5);
        suggestion("لخّص لي هذه المحاضرة", function () { ask(T("اكتب لي ورقة مذاكرة لهذه المحاضرة."), "sheet"); }, "sheet", 2);
        suggestion("اختبرني بخمسة أسئلة", function () { ask(T("اصنع 5 أسئلة اختيار من متعدد من هذه المحاضرة."), "quiz"); }, "quiz", 4);
        suggestion("بطاقات مراجعة", function () { ask(T("اصنع 8 بطاقات مراجعة من هذه المحاضرة."), "cards"); }, "cards", 3);
        suggestion("ما أهم ما في هذه المحاضرة للامتحان؟", function () { ask(T("ما أهم ما في هذه المحاضرة للامتحان؟"), "ask"); }, "past", 1);
      } else {
        suggestion("ماذا أراجع اليوم؟", function () { ask(T("ماذا أراجع اليوم؟"), "ask"); }, "today", 2);
        suggestion("متى امتحاني القادم؟", function () { ask(T("متى امتحاني القادم؟"), "ask"); }, "plan", 1);
        if (opts.picker) suggestion("ابنِ لي خطة مذاكرة", function () { ask(T("ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان."), "ask", { noFile: true }); }, "sheet", 4);
        suggestion("راجع أخطائي", reviewMistakes, "mistakes", 3);
      }
    }

    // اختيار المحاضرة: قائمة بحث بدل قائمة منسدلة طويلة
    function openPicker() {
      pickSheet.textContent = "";
      var head = el("div", "ai-pick-head");
      var f = el("input", "ai-pick-q"); f.type = "search"; f.placeholder = T("ابحث عن محاضرة"); f.setAttribute("aria-label", T("ابحث عن محاضرة"));
      var x = iconBtn("close", "إغلاق", "ai-pick-x");
      head.appendChild(f); head.appendChild(x);
      var box = el("div", "ai-pick-list");
      pickSheet.appendChild(head); pickSheet.appendChild(box);
      function draw() {
        box.textContent = "";
        var q = f.value.trim().toLowerCase(), last = null;
        if (current && !q) {
          var none = el("button", "ai-pick-it ai-pick-none", T("بلا محاضرة: سؤال عام أو عن المنصة")); none.type = "button";
          none.addEventListener("click", function () { setLecture(null); pickClose(); }); box.appendChild(none);
        }
        files.forEach(function (it) {
          var label = [it.number || "", it.title].filter(Boolean).join(" — ");
          if (q && (it.course + " " + label).toLowerCase().indexOf(q) === -1) return;
          if (it.course !== last) { box.appendChild(el("div", "ai-pick-h", it.course)); last = it.course; }
          var b = el("button", "ai-pick-it" + (current && current.url === it.url ? " is-on" : "")); b.type = "button"; b.dir = "auto";
          plain(b, label);
          b.addEventListener("click", function () { setLecture(it); pickClose(); });
          box.appendChild(b);
        });
        if (!box.children.length) box.appendChild(el("p", "ai-convs-empty", T("لا نتائج.")));
      }
      f.addEventListener("input", draw); x.addEventListener("click", pickClose);
      draw(); pickSheet.hidden = false; f.focus();
    }
    function pickClose() { pickSheet.hidden = true; input.focus(); }
    function setLecture(it) {
      current = it;
      lecChip.textContent = "";
      lecChip.hidden = !it;
      if (it) {
        pdfText(it.url).catch(function () {}); // نبدأ القراءة مبكراً
        lecChip.appendChild(ico("book"));
        var t = el("span", "ai-lec-t"); t.dir = "auto"; plain(t, [it.course, it.number].filter(Boolean).join(" · ") + (it.title ? (it.course || it.number ? " — " : "") + it.title : "")); lecChip.appendChild(t);
        if (opts.picker) { var rm = iconBtn("close", "بلا محاضرة", "ai-lec-x"); rm.addEventListener("click", function () { setLecture(null); }); lecChip.appendChild(rm); }
      }
      buildSugg();
    }
    if (current) setLecture(current); else buildSugg();

    /* إرفاق صورة: سؤال امتحان أو شكل أو جدول من الكاميرا أو المعرض */
    function clearPic() { picked = null; chip.hidden = true; chip.textContent = ""; fileIn.value = ""; }
    fileIn.addEventListener("change", function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      if (!/^image\//.test(f.type)) { clearPic(); return; }
      shrinkImage(f).then(function (url) {
        picked = url; chip.textContent = "";
        var im = el("img"); im.src = url; im.alt = T("الصورة المرفقة"); chip.appendChild(im);
        var x = el("button", "ai-pic-x", "✕"); x.type = "button"; x.setAttribute("aria-label", T("احذف الصورة"));
        x.addEventListener("click", clearPic); chip.appendChild(x);
        chip.hidden = false; input.focus();
      }, function () { clearPic(); });
    });

    // صندوق يكبر مع النص حتى حد
    function grow() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 200) + "px"; }
    input.addEventListener("input", grow);
    stop.addEventListener("click", function () { if (ctl) ctl.abort(); });
    input.addEventListener("keydown", function (e) {
      // Enter يرسل على الحاسوب؛ على الهاتف يبقى سطراً جديداً (زر الإرسال ظاهر)
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !(window.matchMedia && matchMedia("(pointer: coarse)").matches)) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : send.click(); }
    });
    showHero(true);

    function add(cls, text) {
      var m = el("div", "ai-msg " + cls);
      if (text) m.appendChild(document.createTextNode(text));
      log.appendChild(m);
      toEnd();
      return m;
    }
    function fail(m, text) {
      m.className = "ai-msg ai-err"; m.textContent = "";
      m.appendChild(ico("alert"));
      var t = el("span", "ai-err-t", text); t.dir = "auto"; m.appendChild(t);
      if (typeof m._retry === "function") {
        var again = el("button", "ai-retry"); again.type = "button"; again.appendChild(ico("redo")); again.appendChild(el("span", "", T("حاول مرة أخرى")));
        again.addEventListener("click", function () { if (!busy) m._retry(); });
        m.appendChild(again);
      }
    }

    function showItems(box, mode, items, fileUrl, extra) {
      extra = extra || {};
      var fileNow = fileUrl ? { url: new URL(fileUrl, location.href).href } : current;
      var fileRef = fileUrl || (current && current.url) || null, course = extra.course || (current && current.courseId) || null;
      box.textContent = "";
      box.classList.add("ai-items");
      if (extra.review) box.appendChild(el("p", "ai-sheet-h", T("مراجعة أخطائك") + " (" + items.length + ")"));
      var total = items.length, answered = 0, right = 0, LET = lang() === "en" ? ["A", "B", "C", "D"] : ["أ", "ب", "ج", "د"];
      var score = el("div", "ai-score"); score.hidden = true;
      items.forEach(function (it, n) {
        var c = el("div", "ai-q" + (mode === "cards" ? " ai-flash" : ""));
        c.appendChild(el("span", "ai-qn", (mode === "cards" ? T("بطاقة") : T("سؤال")) + " " + (n + 1) + " " + T("من") + " " + total));
        var head = el("p", "ai-qh", it.q); head.dir = "auto"; c.appendChild(head);
        if (mode === "cards") {
          var d = el("details", "ai-ans"); var s = el("summary", "", T("أظهر الجواب")); d.appendChild(s);
          var p = el("p", "ai-p", it.a); p.dir = "auto"; d.appendChild(p); c.appendChild(d);
          d.addEventListener("toggle", function () { c.classList.toggle("is-open", d.open); });
        } else {
          var opts_ = el("div", "ai-opts"), why = el("p", "ai-why"); why.dir = "auto";
          why.hidden = true;
          it.options.forEach(function (o, i) {
            var b = el("button", "ai-opt"); b.type = "button"; b.dir = "auto";
            b.appendChild(el("span", "ai-opt-l", LET[i] || String(i + 1)));
            var ot = el("span", "ai-opt-t", o); ot.dir = "auto"; b.appendChild(ot);
            b.addEventListener("click", function () {
              if (c.dataset.done) return; c.dataset.done = "1";
              b.classList.add(i === it.correct ? "is-right" : "is-wrong");
              opts_.children[it.correct].classList.add("is-right");
              c.classList.add(i === it.correct ? "is-right" : "is-wrong");
              why.hidden = false;
              noteAnswer(it, i === it.correct, fileRef, course);
              answered++; if (i === it.correct) right++;
              if (answered === total) {
                score.hidden = false; score.textContent = "";
                score.appendChild(el("strong", "", T("نتيجتك:") + " " + right + " " + T("من") + " " + total));
                var bar = el("span", "ai-score-bar"), fill = el("span"); fill.style.width = Math.round(100 * right / total) + "%"; bar.appendChild(fill); score.appendChild(bar);
                score.appendChild(el("small", "", right === total ? T("ممتاز! أجبت عن كل الأسئلة صحيحاً.") : T("الأسئلة التي أخطأت فيها محفوظة في «راجع أخطائي».")));
              }
            });
            opts_.appendChild(b);
          });
          c.appendChild(opts_);
          plain(why, (it.why ? it.why : ""));
          c.appendChild(why);
        }
        if (it.page) c.appendChild(el("small", "ai-page", T("صفحة الجواب في الملف:") + " " + it.page));
        box.appendChild(c);
      });
      if (mode !== "cards") box.appendChild(score);
      if (fileNow && fileNow.url) {
        var row = el("div", "ai-save");
        var sv = el("button", "btn btn-primary btn-sm", T("احفظها في أدوات الدراسة لهذا الملف")); sv.type = "button";
        var openA = el("a", "btn btn-secondary btn-sm", T("افتح الملف في القارئ"));
        openA.href = "pdf-notes.html?file=" + encodeURIComponent(fileNow.url);
        sv.addEventListener("click", function () {
          var done = opts.save ? opts.save(mode, items) : saveToStudy(fileNow.url, mode, items);
          sv.disabled = true;
          sv.textContent = done ? T("حُفظت ✓ تجدها في أدوات الدراسة داخل القارئ") : T("تعذّر الحفظ على هذا الجهاز");
        });
        row.appendChild(sv); if (!opts.save) row.appendChild(openA); box.appendChild(row);
      }
    }

    /* لوحة الجواب: المصادر وأدوات المتابعة. بجانب الجواب في الشاشة الواسعة، وتحته في الهاتف */
    function rail(box) {
      var r = null;
      [].forEach.call(box.children, function (c) { if (c.classList.contains("ai-rail")) r = c; });
      if (!r) { r = el("aside", "ai-rail"); r.setAttribute("aria-label", T("المصادر")); box.appendChild(r); box.classList.add("has-rail"); }
      return r;
    }
    /* المصادر: المحاضرات والصفحات التي اعتمد عليها الجواب (روابط تفتح المادة) */
    function showSources(box, list) {
      var old = box.querySelector(".ai-sources"); if (old) old.remove();
      if (!list || !list.length) return;
      var seen = {}, wrap = el("details", "ai-sources");
      var h = el("summary", "ai-rail-h"); h.appendChild(ico("book")); var hc = el("span", "", T("المصادر")); h.appendChild(hc); h.appendChild(ico("chev")); wrap.appendChild(h);
      wrap.open = app.classList.contains("ai-roomy");
      list.forEach(function (s) {
        var label = s.course + (s.number ? " · " + T("محاضرة") + " " + s.number : "") + (s.page ? " · " + T("ص") + " " + s.page : "");
        if (seen[label]) return; seen[label] = 1;
        var a = el("a", "ai-src"); a.href = s.href; a.title = (s.title ? s.title + " — " : "") + label;
        if (s.n) a.appendChild(el("b", "ai-src-n", "م" + s.n));
        var tx = el("span", "ai-src-t");
        var c1 = el("span", "ai-src-c", s.course); c1.dir = "auto"; tx.appendChild(c1);
        var where = (s.number ? T("محاضرة") + " " + s.number : "") + (s.page ? (s.number ? " · " : "") + T("ص") + " " + s.page : "");
        if (where) tx.appendChild(el("span", "ai-src-w", where));
        a.appendChild(tx);
        wrap.appendChild(a);
      });
      hc.textContent = T("المصادر") + " · " + wrap.querySelectorAll(".ai-src").length;
      var r = rail(box); r.insertBefore(wrap, r.firstChild);
    }
    /* أدوات هادئة تحت الجواب: نسخ، 👍/👎، إعادة الجواب (آخر جواب فقط)، واقتراحات تكمل الحديث عن المحاضرة المذكورة */
    function tools(box, text, sources, meta) {
      meta = meta || {};
      [].forEach.call(log.querySelectorAll(".ai-bot.is-latest"), function (b) { b.classList.remove("is-latest"); });
      box.classList.add("is-latest");
      var row = el("div", "ai-tools");
      var acts = el("div", "ai-acts");
      var cp = iconBtn("copy", "نسخ", "ai-act");
      cp.addEventListener("click", function () {
        var ok = function () { cp.replaceChild(ico("check"), cp.firstChild); setTimeout(function () { cp.replaceChild(ico("copy"), cp.firstChild); }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () {});
      });
      acts.appendChild(cp);
      if (meta.mid && conv) {
        var rate = meta.rating || 0, up = iconBtn("up", "جواب جيد", "ai-act"), down = iconBtn("down", "جواب غير جيد", "ai-act");
        var paint = function () { up.setAttribute("aria-pressed", rate === 1 ? "true" : "false"); down.setAttribute("aria-pressed", rate === -1 ? "true" : "false"); };
        var setRate = function (v) {
          var before = rate; rate = rate === v ? 0 : v; paint();
          fetch("api/assistant/conversations/" + encodeURIComponent(conv) + "/messages/" + encodeURIComponent(meta.mid), { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating: rate }) })
            .then(function (r) { if (!r.ok) throw new Error("rate"); }).catch(function () { rate = before; paint(); });
        };
        up.addEventListener("click", function () { setRate(1); }); down.addEventListener("click", function () { setRate(-1); });
        paint(); acts.appendChild(up); acts.appendChild(down);
      }
      if (meta.q) {
        [].forEach.call(log.querySelectorAll(".ai-regen"), function (b) { b.remove(); });
        var rg = iconBtn("redo", "أعد الجواب", "ai-act ai-regen");
        rg.addEventListener("click", function () { redo(box, meta.q); });
        acts.appendChild(rg);
      }
      row.appendChild(acts);
      var lec = (sources || []).filter(function (s) { return s.number; })[0];
      if (lec) {
        var next = el("div", "ai-next");
        var nh = el("div", "ai-rail-h"); nh.appendChild(ico("spark")); nh.appendChild(el("span", "", T("تابع المذاكرة"))); next.appendChild(nh);
        var name = lec.course + " — " + T("محاضرة") + " " + lec.number;
        [["اختبرني عليها", "اختبرني بخمسة أسئلة على"], ["لخّصها", "لخّص لي"]].forEach(function (x) {
          var c = el("button", "ai-chip", T(x[0])); c.type = "button"; c.title = name;
          c.addEventListener("click", function () { ask(T(x[1]) + " " + name + (lec.title ? ": " + lec.title : ""), "ask"); });
          next.appendChild(c);
        });
        rail(box).appendChild(next);
      }
      var rl = null; [].forEach.call(box.children, function (c) { if (c.classList.contains("ai-rail")) rl = c; });
      box.insertBefore(row, rl);
    }
    /* آخر سؤال: قلم صغير لتعديله (يُرسل من جديد ويحلّ محل الجواب القديم) */
    function editable(ub, q) {
      [].forEach.call(log.querySelectorAll(".ai-edit"), function (b) { b.remove(); });
      if (ub.querySelector(".ai-user-pic")) return;
      var b = iconBtn("edit", "عدّل السؤال", "ai-act ai-edit");
      b.addEventListener("click", function () {
        if (busy) return;
        var box = el("div", "ai-editbox");
        var ta = el("textarea", "ai-edit-in"); ta.value = q; ta.dir = "auto"; ta.rows = Math.min(6, Math.max(2, q.split("\n").length + 1)); ta.setAttribute("aria-label", T("عدّل السؤال"));
        var row = el("div", "ai-edit-row");
        var cancel = el("button", "btn btn-secondary btn-sm", T("إلغاء")); cancel.type = "button";
        var save = el("button", "btn btn-primary btn-sm", T("أرسل")); save.type = "button";
        row.appendChild(cancel); row.appendChild(save); box.appendChild(ta); box.appendChild(row);
        ub.hidden = true; ub.parentNode.insertBefore(box, ub.nextSibling);
        ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
        cancel.addEventListener("click", function () { box.remove(); ub.hidden = false; });
        var go = function () { var v = ta.value.trim(); if (!v) return; box.remove(); ub.hidden = false; redo(ub, v, true); };
        save.addEventListener("click", go);
        ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } else if (e.key === "Escape") cancel.click(); });
      });
      ub.appendChild(b);
    }
    /* إعادة آخر تبادل: يُحذف من الشاشة ومن المحادثة المحفوظة ثم يُسأل من جديد */
    function redo(fromEl, q, isUser) {
      if (busy) return;
      var users = log.querySelectorAll(".ai-user"), lastU = users[users.length - 1];
      if (!lastU || (isUser && fromEl !== lastU)) return;
      while (lastU.nextSibling) lastU.nextSibling.remove();
      lastU.remove();
      if (history.length >= 2 && history[history.length - 1].role === "assistant") history = history.slice(0, -2);
      ask(q, "ask", { noFile: !current, replaceLast: true });
    }
    /* ورقة المذاكرة: تُعرض كاملة مع نسخ و«اختبرني عليها» */
    function showSheet(box, text, src) {
      box.textContent = "";
      var name = src ? src.course + (src.number ? " — " + T("محاضرة") + " " + src.number : "") : "";
      box.appendChild(el("p", "ai-sheet-h", T("ورقة مذاكرة") + (name ? ": " + name : "")));
      var body = el("div", "ai-body"); box.appendChild(body); render(body, String(text || ""));
      var row = el("div", "ai-tools");
      var cp = el("button", "ai-chip", T("نسخ")); cp.type = "button";
      cp.addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { cp.textContent = T("نُسخ ✓"); }, function () {});
      });
      row.appendChild(cp);
      if (name) {
        var qz = el("button", "ai-chip", T("اختبرني عليها")); qz.type = "button";
        qz.addEventListener("click", function () { ask(T("اختبرني بخمسة أسئلة مثل أسئلة الأستاذ على") + " " + name, "ask"); });
        row.appendChild(qz);
      }
      box.appendChild(row);
    }
    var STEPS = { search_lectures: "يبحث في محاضراتك", search_past_questions: "يبحث في أسئلة السنوات السابقة", read_lecture: "يقرأ المحاضرة", list_lectures: "يراجع قائمة محاضراتك", make_quiz: "يصنع الأسئلة", make_study_sheet: "يكتب ورقة المذاكرة", make_study_plan: "يجمع محاضرات المادة للخطة", search_web: "يبحث في ويكيبيديا", review_mistakes: "يفتح أخطاءك السابقة" };
    /* الخريطة الذهنية: فروع تُفتح وتُطوى */
    function showMap(box, m) {
      box.textContent = ""; box.classList.add("ai-items");
      box.appendChild(el("p", "ai-sheet-h", m.title || T("خريطة ذهنية")));
      var tree = el("div", "ai-map");
      function label(p, n) { var t = el("span", "", n.label); t.dir = "auto"; p.appendChild(t); if (n.page) p.appendChild(el("small", "ai-page", T("ص") + " " + n.page)); }
      m.branches.forEach(function (b, i) {
        var de = el("details", "ai-branch hue-" + (i % 6 + 1)), sm = el("summary"); de.open = true; label(sm, b); de.appendChild(sm);
        var ul = el("ul"); b.children.forEach(function (c) { var li = el("li"); label(li, c); ul.appendChild(li); }); de.appendChild(ul); tree.appendChild(de);
      });
      box.appendChild(tree);
    }
    /* خطوات الوكيل: ما يفعله الآن (يبحث، يقرأ، يصنع اختباراً) */
    function stepLine(stepsBox, st) {
      var key = st.tool + "|" + (st.what || "");
      var line = stepsBox.querySelector('[data-k="' + key.replace(/"/g, "") + '"]:not(.is-done)');
      if (!line) {
        line = el("div", "ai-step"); line.dataset.k = key.replace(/"/g, "");
        line.appendChild(el("span", "ai-step-dot"));
        var t = el("span", "ai-step-t"); t.appendChild(el("span", "", T(STEPS[st.tool] || "يعمل على طلبك")));
        if (st.what) { var w = el("bdi", "ai-step-w"); plain(w, st.what); t.appendChild(w); }
        line.appendChild(t);
        stepsBox.appendChild(line); stepsBox.hidden = false;
      }
      if (st.state === "done" && !line.classList.contains("is-done")) {
        line.classList.add("is-done"); line.replaceChild(ico("check"), line.firstChild);
        if (st.n === 0) line.appendChild(el("small", "ai-step-i", T("لا نتائج")));
      }
    }

    function foldSteps(box) {
      var n = box.querySelectorAll(".ai-step").length;
      if (!n) return;
      var hd = el("button", "ai-steps-h"); hd.type = "button"; hd.setAttribute("aria-expanded", "false");
      hd.appendChild(ico("check")); hd.appendChild(el("span", "", T("خطوات البحث") + " · " + n)); hd.appendChild(ico("chev"));
      hd.addEventListener("click", function () { var open = box.classList.toggle("is-folded") === false; hd.setAttribute("aria-expanded", open ? "true" : "false"); });
      box.insertBefore(hd, box.firstChild); box.classList.add("is-folded");
    }
    function finishJson(res, wait, mode, q) {
      wait.classList.remove("ai-pending");
      if (res.ok && res.j.map) showMap(wait, res.j.map);
      else if (res.ok && res.j.items) showItems(wait, mode, res.j.items);
      else if (res.ok && res.j.answer && mode === "sheet") {
        wait.classList.add("ai-sheet");
        showSheet(wait, String(res.j.answer), current ? { course: current.course, number: current.number, title: current.title } : null);
      }
      else if (res.ok && res.j.answer) {
        wait.textContent = "";
        var body = el("div", "ai-body"); wait.appendChild(body);
        render(body, String(res.j.answer));
        showSources(wait, res.j.sources); tools(wait, String(res.j.answer), res.j.sources, { q: mode === "ask" ? q : "" });
        history.push({ role: "user", content: q }, { role: "assistant", content: String(res.j.answer) });
        history = history.slice(-6);
      } else if (res.status === 401) {
        wait.className = "ai-msg ai-err"; signIn(wait);
      } else fail(wait, T(res.j.message || "حدث خطأ، حاول مرة أخرى."));
      if (res.j && res.j.quota) setQuota(res.j.quota);
    }

    /* جواب لم يكتمل (أوقفه الطالب أو انقطع الاتصال أو طال): يبقى ما وصل، ويدخل الذاكرة، وزر «أكمل الجواب» */
    function keepPartial(q, text) { history.push({ role: "user", content: q }, { role: "assistant", content: text + "\n…" }); history = history.slice(-6); }
    function cutShort(m, msg, canGo) {
      var old = m.querySelector(".ai-cut"); if (old) old.remove();
      var row = el("div", "ai-cut"); row.setAttribute("role", "status");
      row.appendChild(el("span", "ai-cut-t", msg));
      if (canGo !== false) {
        var go = el("button", "ai-cut-go"); go.type = "button"; go.appendChild(ico("redo")); go.appendChild(el("span", "", T("أكمل الجواب")));
        go.addEventListener("click", function () { if (busy) return; row.remove(); ask(T("كمل من حيث توقفت"), "ask", { noFile: false }); });
        row.appendChild(go);
      }
      m.appendChild(row);
    }

    /* البث: الخطوات والكلمات تظهر فور وصولها */
    function readStream(r, wait, q, hadPic, mine, mode) {
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = "", text = "", sources = null, end = null, queued = false, closed = false;
      // دقيقة بلا أي بيانات (الخادم يرسل نبضة كل 15 ثانية) = الاتصال معلّق: نوقفه ونقول ذلك بدل الانتظار بلا نهاية
      var slow = false, idle = null, myCtl = ctl;
      function arm() { clearTimeout(idle); idle = setTimeout(function () { slow = true; try { reader.cancel(); } catch (e) { /* مغلق */ } if (myCtl) myCtl.abort(); }, opts.idleMs || 60000); }
      arm();
      wait.textContent = ""; wait.classList.remove("ai-pending");
      var stepsBox = el("div", "ai-steps"); stepsBox.hidden = true; wait.appendChild(stepsBox);
      var body = el("div", "ai-body ai-typing"); wait.appendChild(body);
      body.appendChild(el("span", "ai-dots", T("جارٍ التفكير…")));
      function paint() { queued = false; if (closed) return; render(body, text); toEnd(); }
      function onEvent(o) {
        if (o.sources) { sources = o.sources; }
        else if (o.step) { stepLine(stepsBox, o.step); toEnd(); }
        else if (o.quiz) {
          var qb = el("div", "ai-msg ai-bot");
          log.insertBefore(qb, wait.nextSibling);
          showItems(qb, o.quiz.mode, o.quiz.items, o.quiz.file, { review: o.quiz.review, course: o.quiz.source && o.quiz.source.courseId });
        }
        else if (o.sheet) {
          var sb = el("div", "ai-msg ai-bot ai-sheet");
          log.insertBefore(sb, wait.nextSibling);
          showSheet(sb, o.sheet.text, o.sheet.source);
        }
        else if (typeof o.d === "string") { text += o.d; if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(paint); } }
        else if (o.reset) { text = ""; if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(paint); } }
        else if (o.done || o.error) end = o;
      }
      function pump() {
        return reader.read().then(function (x) {
          if (mine !== gen) { clearTimeout(idle); return; } // المستخدم انتقل إلى محادثة أخرى
          if (!x.done) {
            arm();
            buf += dec.decode(x.value, { stream: true });
            var i;
            while ((i = buf.indexOf("\n\n")) !== -1) {
              var line = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
              if (line.indexOf("data:") === 0) { try { onEvent(JSON.parse(line.slice(5))); } catch (e) { /* سطر ناقص */ } }
            }
            return pump();
          }
          closed = true; clearTimeout(idle); body.classList.remove("ai-typing");
          if (slow) { fail(wait, T("تأخر الجواب كثيراً. حاول مرة أخرى.")); return; }
          if (end && end.done && text) {
            if (mode === "sheet") { wait.classList.add("ai-sheet"); showSheet(wait, text, current && current.course ? current : null); if (end.quota) setQuota(end.quota); return; }
            foldSteps(stepsBox);
            render(body, text); showSources(wait, sources);
            if (end.conversation) onConv(end.conversation, q);
            tools(wait, text, sources, { mid: end.msg, q: hadPic ? "" : q });
            history.push({ role: "user", content: q }, { role: "assistant", content: text }); history = history.slice(-6);
            if (end.cut) cutShort(wait, T("الجواب طويل ولم يكتمل."), true);
          } else if (!end && text.trim()) { foldSteps(stepsBox); render(body, text); keepPartial(q, text); cutShort(wait, T("انقطع الجواب قبل أن يكتمل."), true); }
          else fail(wait, T((end && end.message) || "حدث خطأ، حاول مرة أخرى."));
          if (end && end.quota) setQuota(end.quota);
        }, function (err) {
          closed = true; clearTimeout(idle); body.classList.remove("ai-typing");
          if (mine !== gen) return;
          if (slow) { fail(wait, T("تأخر الجواب كثيراً. حاول مرة أخرى.")); return; }
          if (err && err.name === "AbortError") { foldSteps(stepsBox); render(body, text); if (text.trim()) keepPartial(q, text); cutShort(wait, T("أوقفتَ الجواب قبل أن يكتمل."), !!text.trim()); }
          else if (text.trim()) { foldSteps(stepsBox); render(body, text); keepPartial(q, text); cutShort(wait, T("انقطع الجواب قبل أن يكتمل."), true); }
          else throw err;
        });
      }
      return pump();
    }


    function setBusy(on) {
      busy = on; stop.hidden = !on; busyRow.hidden = !on && queuedBox.hidden;
      send.classList.toggle("is-wait", on); send.title = T(on ? "يُرسل بعد انتهاء الجواب" : "إرسال");
      toolsBtn.disabled = on;
    }
    function ask(q, mode, how) {
      if (busy) return;
      showMenu(false);
      var noFile = !!(how && how.noFile);
      var file = noFile ? null : current;
      var img = mode === "ask" ? picked : null;
      if (!q && !img) return;
      if (!q) q = T("اشرح لي ما في هذه الصورة.");
      // «هذه الصفحة» داخل القارئ: يُضاف رقم الصفحة الظاهرة حتى يعرف المساعد أي صفحة
      if (opts.page && file && !pageNamed(q) && /(?:هذه الصفحة|الصفحة (?:التي )?(?:أمامي|امامي|الحالية)|(?:this|current) page|این صفحه)/i.test(q)) q += " (" + T("ص") + " " + opts.page() + ")";
      showHero(false);
      var ub = add("ai-user"); ub.dir = "auto"; ub.appendChild(document.createTextNode(q));
      if (img) { var th = el("img", "ai-user-pic"); th.src = img; th.alt = T("الصورة المرفقة"); ub.appendChild(th); clearPic(); }
      [].forEach.call(log.querySelectorAll(".ai-edit, .ai-regen"), function (b) { b.remove(); });
      var replaceLast = !!(how && how.replaceLast) && mode === "ask";
      setBusy(true);
      var mine = ++gen;
      var wait = add("ai-bot ai-pending", file ? T("أقرأ ملف المحاضرة…") : T("جارٍ التفكير…"));
      toEnd(true);
      // خطأ في الاتصال أو تأخر: زر «حاول مرة أخرى» يعيد السؤال نفسه (لا يُحفظ شيء في المحادثة قبل نجاح الجواب)
      if (!img) wait._retry = function () { if (ub.parentNode) ub.remove(); if (wait.parentNode) wait.remove(); ask(q, mode, how); };
      toEnd();
      ctl = window.AbortController ? new AbortController() : null;
      var pagesP = file ? pdfText(file.url).then(function (pg) { return pickPages(pg, q, mode !== "ask"); }, function () { return null; }) : Promise.resolve(null);
      var pageNo = !img && file && mode === "ask" ? pageAsked(q) : 0;
      var imgP = pageNo ? pageImage(file.url, pageNo).catch(function () { return null; }) : Promise.resolve(img);
      // «اشرح لي الصفحة 7» وهي صورة بلا نص: نرسل صورتها
      if (!pageNo && !img && file && mode === "ask" && pageNamed(q)) imgP = pagesP.then(function (pg) {
        var n = pageNamed(q);
        if (!pg || pg.some(function (x) { return x.p === n && x.t.length > 40; })) return null;
        return pageImage(file.url, n).catch(function () { return null; });
      });
      Promise.all([pagesP, imgP]).then(function (got) {
        var pages = got[0]; img = got[1];
        if (file && !pages) wait.textContent = T("تعذّرت قراءة الملف؛ سأجيب بلا نصه.");
        else if (file && !pages.length) wait.textContent = T("هذا الملف صور بلا نص قابل للقراءة؛ سأجيب بلا نصه.");
        else wait.textContent = T("جارٍ التفكير…");
        var streamIt = (mode === "ask" || mode === "sheet") && !!(window.ReadableStream && window.TextDecoder);
        return fetch("api/assistant/ask", {
          method: "POST", credentials: "same-origin", signal: ctl ? ctl.signal : undefined,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: q, mode: mode, explain: explainLang(), stream: streamIt, conversation: mode === "ask" ? conv : null, replaceLast: replaceLast || undefined,
            courseName: file ? file.course : (noFile ? "" : opts.courseName),
            lectureTitle: file ? file.title : (noFile ? "" : opts.lectureTitle),
            pages: pages || [], context: (pages && pages.length) || noFile ? "" : opts.context,
            history: mode === "ask" ? history : [],
            image: img || undefined
          })
        });
      })
        .then(function (r) {
          if (mine !== gen) return;
          if (r.ok && r.body && /event-stream/.test(r.headers.get("content-type") || "")) return readStream(r, wait, q, !!img, mine, mode);
          return r.json().catch(function () { return {}; }).then(function (j) { if (mine === gen) finishJson({ ok: r.ok, status: r.status, j: j }, wait, mode, q); });
        })
        .catch(function (err) {
          if (mine !== gen) return;
          if (err && err.name === "AbortError") { if (!wait.querySelector(".ai-body")) fail(wait, T("أوقفتَ الجواب.")); }
          else fail(wait, T("تعذر الاتصال، تحقق من الإنترنت."));
        })
        .then(function () {
          if (mine !== gen) return;
          ctl = null; setBusy(false); setTimeout(flushQueued, 0);
          if (mode === "ask" && !img && wait.querySelector(".ai-tools") && ub.parentNode) editable(ub, q);
          toEnd();
        });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q && !picked) return;
      if (busy) { if (!q) return; input.value = ""; grow(); setQueued(queued ? queued + "\n" + q : q); return; } // الجواب يُكتب: السؤال ينتظر ولا يوقفه
      input.value = ""; grow();
      ask(q, "ask");
    });
    if (opts.conversation) openConv(opts.conversation);
    return { ask: ask, openConversation: openConv, newChat: newChat, setLecture: setLecture };
  }

  /* نافذة منبثقة: الزر trigger يفتحها، والصندوق يُبنى عند أول فتح */
  function popup(trigger, opts) {
    if (!trigger) return;
    var overlay = null;
    function build() {
      overlay = el("div", "ai-modal"); overlay.hidden = true;
      var dlg = el("div", "ai-dialog");
      dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true");
      dlg.setAttribute("aria-label", opts.title || T("المساعد الذكي"));
      var close = el("button", "ai-close", "✕"); close.type = "button"; close.setAttribute("aria-label", T("إغلاق"));
      var host = el("div", "ai-host");
      dlg.appendChild(close); dlg.appendChild(host); overlay.appendChild(dlg);
      var o = typeof opts.get === "function" ? Object.assign({}, opts, opts.get()) : opts;
      (o.host || document.body).appendChild(overlay); // host: داخل <dialog> العارض حتى تظهر النافذة فوقه
      mount(host, o);
      close.addEventListener("click", hide);
      overlay.addEventListener("click", function (e) { if (e.target === overlay) hide(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && overlay && !overlay.hidden) hide(); });
    }
    function show() {
      if (overlay && opts.get) { overlay.remove(); overlay = null; } // ملف مختلف كل مرة (عارض المادة)
      if (!overlay) build();
      overlay.hidden = false; document.body.classList.add("ai-modal-open");
      var t = overlay.querySelector("textarea"); if (t) setTimeout(function () { t.focus(); }, 60);
    }
    function hide() { overlay.hidden = true; document.body.classList.remove("ai-modal-open"); trigger.focus(); }
    trigger.addEventListener("click", function (e) { e.preventDefault(); show(); });
  }

  window.AIChat = { mount: mount, me: me, popup: popup, _pickPages: pickPages, _saveToStudy: saveToStudy, _pdfText: pdfText };
})();
