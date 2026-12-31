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
  // النص العربي هو المفتاح: [English]
  var STR = {
    "لم أجد ملفاً لهذا في محاضرات مرحلتك.": ["I found no file for this in your stage's lectures."],
    "أرسله إلى ممثل القسم (بلا اسمك)": ["Send it to your representative (without your name)"],
    "وصل إلى ممثل القسم.": ["Sent to your representative."],
    "اليوم": ["Today"],
    "أمس": ["Yesterday"],
    "آخر 7 أيام": ["Last 7 days"],
    "هذا العام": ["This year"],
    "أقدم": ["Older"],
    "يُرسل بعد الجواب:": ["Sends after the answer:"],
    "إلغاء السؤال المنتظر": ["Cancel the waiting question"],
    "إلغاء": ["Cancel"],
    "المحادثات": ["Chats"],
    "إغلاق القائمة": ["Close menu"],
    "محادثة جديدة": ["New conversation"],
    "ابحث في محادثاتك": ["Search your chats"],
    "الرئيسية": ["Home"],
    "المحادثات السابقة": ["Previous chats"],
    "صباح الخير": ["Good morning"],
    "مساء الخير": ["Good evening"],
    "، ": [", ", "، "],
    "اسألني عن هذه المحاضرة:": ["Ask me about this lecture:"],
    "كيف أساعدك في مذاكرتك اليوم؟": ["How can I help you study today?"],
    "اكتب سؤالك": ["Type your question"],
    "اسأل أي سؤال في موادك…": ["Ask anything about your courses…"],
    "الأدوات": ["Tools"],
    "إرسال": ["Send"],
    "إيقاف الجواب": ["Stop answer"],
    "قد يخطئ المساعد؛ راجع الملف للتأكد.": ["The assistant can make mistakes; check the file."],
    "إلى آخر المحادثة": ["Jump to latest"],
    "المتبقي اليوم:": ["Left today:"],
    "تابع من حيث توقفت": ["Continue where you left off"],
    "محادثة": ["Chat"],
    "لا نتائج.": ["No results."],
    "محادثاتك تظهر هنا.": ["Your chats appear here."],
    "المثبّتة": ["Pinned"],
    "خيارات المحادثة": ["Chat options"],
    "إعادة التسمية": ["Rename"],
    "إلغاء التثبيت": ["Unpin"],
    "تثبيت": ["Pin"],
    "حذف": ["Delete"],
    "اضغط مرة أخرى للحذف": ["Tap again to delete"],
    "اسم المحادثة": ["Chat name"],
    "غيّر المحاضرة": ["Change lecture"],
    "اختر محاضرة": ["Choose a lecture"],
    "يجيب من ملفها مع رقم الصفحة": ["Answers from its file with page numbers"],
    "أرفق صورة": ["Attach a photo"],
    "سؤال امتحان أو شكل أو جدول": ["An exam question, figure or table"],
    "من المحاضرة": ["From the lecture"],
    "اشرح الصفحة التي أمامي": ["Explain the page I'm on"],
    "اختبرني من المحاضرة": ["Quiz me on the lecture"],
    "اختر محاضرة أولاً": ["Choose a lecture first"],
    "اصنع 5 أسئلة اختيار من متعدد من هذه المحاضرة.": ["Make 5 multiple-choice questions from this lecture."],
    "بطاقات مراجعة": ["Review cards"],
    "اصنع 8 بطاقات مراجعة من هذه المحاضرة.": ["Make 8 review cards from this lecture."],
    "ورقة مذاكرة": ["Study sheet"],
    "المصطلح والنطق والشرح وحيلة الحفظ": ["Term, pronunciation, explanation and memory trick"],
    "اكتب لي ورقة مذاكرة لهذه المحاضرة.": ["Write me a study sheet for this lecture."],
    "لغة الشرح": ["Explanation language"],
    "مذاكرتي": ["My study"],
    "راجع أخطائي": ["Review my mistakes"],
    "الأسئلة التي أخطأت فيها": ["Questions you missed"],
    "خطة مذاكرة للمادة": ["Study plan for the course"],
    "تغطي كل المحاضرات حتى الامتحان": ["Covers every lecture until the exam"],
    "ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان.": ["Build me a study plan covering every lecture of my courses until the exam."],
    "أسئلة الأساتذة السابقة": ["Professors' past questions"],
    "ماذا يُسأل عادة": ["What is usually asked"],
    "؟": ["?", "؟"],
    "ماذا يسأل الأساتذة عادة في موادي؟": ["What do professors usually ask in my courses?"],
    "ماذا أراجع اليوم؟": ["What should I review today?"],
    "جارٍ التحميل…": ["Loading…"],
    "سجّل الدخول لتستخدم المساعد الذكي": ["Sign in to use the AI assistant"],
    "حدث خطأ، حاول مرة أخرى.": ["Something went wrong. Please try again."],
    "لا توجد أخطاء محفوظة. كل سؤال تخطئ فيه في الاختبارات يُحفظ هنا لتراجعه، ويختفي بعد أن تجيبه صحيحاً مرتين.": ["No saved mistakes yet. Every quiz question you get wrong is kept here to review, and it leaves once you answer it right twice."],
    "تعذر الاتصال، تحقق من الإنترنت.": ["Could not connect. Check your internet."],
    "اشرح لي الصفحة": ["Explain page"],
    "لخّص لي هذه المحاضرة": ["Summarize this lecture"],
    "اختبرني بخمسة أسئلة": ["Quiz me with five questions"],
    "ما أهم ما في هذه المحاضرة للامتحان؟": ["What matters most in this lecture for the exam?"],
    "متى امتحاني القادم؟": ["When is my next exam?"],
    "اشرح لي أهم ما في مادة": ["Explain the key points of"],
    "خطة مذاكرة قبل": ["Study plan before"],
    "ابنِ لي خطة مذاكرة حتى امتحان": ["Build me a study plan until the exam"],
    "بتاريخ": ["on"],
    "ابنِ لي خطة مذاكرة": ["Build me a study plan"],
    "ابحث عن محاضرة": ["Find a lecture"],
    "إغلاق": ["Close"],
    "بلا محاضرة: سؤال عام أو عن المنصة": ["No lecture: a general or platform question"],
    "بلا محاضرة": ["No lecture"],
    "الصورة المرفقة": ["Attached photo"],
    "احذف الصورة": ["Remove photo"],
    "حاول مرة أخرى": ["Try again"],
    "مراجعة أخطائك": ["Your mistakes to review"],
    "بطاقة": ["Card"],
    "سؤال": ["questions"],
    "من": ["from"],
    "أظهر الجواب": ["Show the answer"],
    "نتيجتك:": ["Your score:"],
    "ممتاز! أجبت عن كل الأسئلة صحيحاً.": ["Excellent! You answered every question correctly."],
    "الأسئلة التي أخطأت فيها محفوظة في «راجع أخطائي».": ["Questions you missed are saved in “Review my mistakes”."],
    "صفحة الجواب في الملف:": ["Answer page in the file:"],
    "احفظها في أدوات الدراسة لهذا الملف": ["Save them to this file's study tools"],
    "افتح الملف في القارئ": ["Open the file in the reader"],
    "حُفظت ✓ تجدها في أدوات الدراسة داخل القارئ": ["Saved ✓ find them in the reader's study tools"],
    "تعذّر الحفظ على هذا الجهاز": ["Could not save on this device"],
    "المصادر": ["Sources"],
    "محاضرة": ["Lecture"],
    "ص": ["p."],
    "نسخ": ["Copy"],
    "جواب جيد": ["Good answer"],
    "جواب غير جيد": ["Bad answer"],
    "أعد الجواب": ["Regenerate answer"],
    "تابع المذاكرة": ["Keep studying"],
    "اختبرني عليها": ["Quiz me on it"],
    "لخّصها": ["Summarize it"],
    "عدّل السؤال": ["Edit question"],
    "أرسل": ["Send"],
    "نُسخ ✓": ["Copied ✓"],
    "خطوات البحث": ["Search steps"],
    "أكمل الجواب": ["Continue the answer"],
    "كمل من حيث توقفت": ["Continue from where you stopped"],
    "جارٍ التفكير…": ["Thinking…"],
    "تأخر الجواب كثيراً. حاول مرة أخرى.": ["The answer is taking too long. Please try again."],
    "الجواب طويل ولم يكتمل.": ["The answer is long and isn't finished yet."],
    "انقطع الجواب قبل أن يكتمل.": ["The answer was cut off before it finished."],
    "أوقفتَ الجواب قبل أن يكتمل.": ["You stopped the answer before it finished."],
    "يُرسل بعد انتهاء الجواب": ["Sends when the answer ends"],
    "اشرح لي ما في هذه الصورة.": ["Explain what is in this photo."],
    "أقرأ ملف المحاضرة…": ["Reading the lecture file…"],
    "تعذّرت قراءة الملف؛ سأجيب بلا نصه.": ["Could not read the file; answering without its text."],
    "هذا الملف صور بلا نص قابل للقراءة؛ سأجيب بلا نصه.": ["This file is images without readable text; answering without it."],
    "أوقفتَ الجواب.": ["You stopped the answer."],
    "المساعد الذكي": ["AI assistant"],
    "ابنِ لي خطة مذاكرة تغطي كل محاضرات مادة": ["Build me a study plan covering every lecture of"],
    "حتى الامتحان.": ["until the exam."],
    "ماذا يسأل الأساتذة عادة في مادة": ["What do professors usually ask in"],
    "اختبرني بخمسة أسئلة على": ["Quiz me with five questions on"],
    "لخّص لي": ["Summarize"],
    "اختبرني بخمسة أسئلة مثل أسئلة الأستاذ على": ["Quiz me with five questions in the professor's style on"],
    "ملفاتي الخاصة": ["My private files"],
    "المساعد غير مفعّل بعد على الخادم.": ["The assistant is not enabled on the server yet."],
    "المساعد الذكي غير مفعّل بعد على الخادم.": ["The assistant is not enabled on the server yet."],
    "أكمل قسمك ومرحلتك ليعرف المساعد موادك": ["Set your department and stage so the assistant knows your subjects"],
    "خريطة ذهنية": ["Mind map"],
    "ارسم لي خريطة ذهنية لهذه المحاضرة.": ["Draw a mind map of this lecture."],
    "لغة المحادثة": ["Language of the chat"],
    "العربية": ["Arabic"],
    "English": ["English", "English"],
    "سجل درجاتي": ["My grades record"],
    "تكتبها أنت، ويراها المساعد معك فقط": ["You type them; only you and your assistant see them"],
    "معلومات قسمي": ["My department info"],
    "ملاحظات القسم وفهرس المحاضرات": ["Department notes and the lecture index"],
    "يعمل على طلبك": ["Working on it"],
    "لا نتائج": ["No results"],
    "يبحث في محاضراتك": ["Searching your lectures"],
    "يبحث في أسئلة السنوات السابقة": ["Searching past exam questions"],
    "يقرأ المحاضرة": ["Reading the lecture"],
    "يراجع قائمة محاضراتك": ["Checking your lecture list"],
    "يصنع الأسئلة": ["Writing the questions"],
    "يكتب ورقة المذاكرة": ["Writing the study sheet"],
    "يجمع محاضرات المادة للخطة": ["Collecting the lectures for the plan"],
    "يبحث في ويكيبيديا": ["Searching Wikipedia"],
    "يفتح أخطاءك السابقة": ["Opening your past mistakes"],
    "انتهت حصتك اليومية من الأسئلة. عد غداً.": ["You have used today's questions. Come back tomorrow."],
    "المساعد مزدحم حالياً. حاول لاحقاً.": ["The assistant is busy now. Try again later."],
    "تعذّر الحصول على جواب الآن. حاول بعد قليل.": ["No answer could be obtained now. Try again shortly."],
    "المساعد قيد التجهيز. أعد المحاولة بعد دقيقة.": ["The assistant is being prepared. Try again in a minute."],
    "الصورة غير صالحة أو كبيرة جداً.": ["The image is invalid or too large."],
    "الرسالة أو الصورة كبيرة جداً.": ["The message or image is too large."],
    "اختر محاضرة أولاً.": ["Choose a lecture first."],
    "يعرف موادك ويذكر المحاضرة والصفحة. قد يخطئ، فراجع الملف.": ["Knows your subjects and cites the lecture and page. It can be wrong, so check the file."],
    "اسأل عن هذا الملف…": ["Ask about this file…"],
    "يقرأ الملف ويجيب مع رقم الصفحة. قد يخطئ، فراجع الملف.": ["Reads the file and answers with the page number. It can be wrong, so check the file."],
    "محاضراتي فقط": ["My lectures only"],
    "المعرفة الطبية": ["Medical knowledge"],
    "المعرفة العامة": ["General knowledge"],
    "محاضراتي + المعرفة الطبية": ["My lectures + medical knowledge"],
    "محاضراتي + المعرفة العامة": ["My lectures + general knowledge"],
    "المصدر: ": ["Source: "],
    "مصدر المعرفة: ": ["Knowledge source: "],
    "، اضغط للتغيير": [", press to change"],
    "ما في محاضراتك أولاً، ثم المعرفة الطبية في قسم منفصل": ["Your lectures first, then medical knowledge in a separate section"],
    "ما في محاضراتك أولاً، ثم المعرفة العامة في قسم منفصل": ["Your lectures first, then general knowledge in a separate section"],
    "يجيب من المحاضرات المرفوعة فقط، ويقول إن لم يجد": ["Answers from the uploaded lectures only, and says when it finds nothing"],
    "المعرفة الطبية العامة، بلا بحث في المحاضرات": ["General medical knowledge, without searching lectures"],
    "معرفة المساعد العامة، بلا بحث في المحاضرات": ["The assistant's general knowledge, without searching lectures"],
    "من أين يجيب؟": ["Where should answers come from?"],
    "المصدر ولغة الشرح": ["Source and explanation language"],
    "رجوع": ["Back"],
    "ثم اختبار أو بطاقات أو ورقة مذاكرة منها": ["Then a quiz, cards or a study sheet from it"],
    "جلسة مذاكرة": ["Study session"],
    "يشرح المحاضرة جزءاً جزءاً، ويختبرك، ويعيد عليك ما أخطأت فيه": ["Explains the lecture part by part, quizzes you, and repeats what you missed"],
    "هذا الملف صور بلا نص قابل للقراءة، فلا أستطيع بناء جلسة منه.": ["This file is images with no readable text, so I can't build a session from it."],
    "تعذّرت قراءة الملف.": ["The file couldn't be read."],
    "الجزء": ["Part"],
    "الصفحات": ["Pages"],
    "إلى": ["to"],
    "الصفحة": ["Page"],
    "الجزء التالي": ["Next part"],
    "أنهِ الجلسة": ["End session"],
    "انتهت جلسة المذاكرة": ["Study session finished"],
    "الأجزاء": ["Parts"],
    "أجبت صحيحاً عن": ["Correct answers:"],
    "هذه الأسئلة التي أخطأت فيها، أجب عنها مرة أخرى:": ["These are the questions you missed. Answer them again:"],
    "لم تخطئ في أي سؤال في هذه الجلسة.": ["You didn't miss any question in this session."],
    "راجع كل أخطائي": ["Review all my mistakes"],
    "تعذّر الاتصال. حاول مرة أخرى.": ["Connection failed. Try again."],
    "أسئلتك اليوم بلا حد شخصي": ["No personal question limit for you today"],
    "أُرسل طلبك لزيادة الحد، وينتظر قرار المشرف.": ["Your request for a higher limit was sent and awaits the admin's decision."],
    "قُبل طلبك: أسئلتك الآن بلا حد شخصي.": ["Request approved: you now have no personal limit."],
    "قُبل طلبك: صار حدك": ["Request approved: your limit is now"],
    "سؤالاً يومياً.": ["questions a day."],
    "لم يُقبل طلب زيادة الحد هذه المرة، ويبقى حدك كما هو.": ["Your request wasn't approved this time; your limit is unchanged."],
    "اطلب زيادة حد الأسئلة": ["Ask for a higher question limit"],
    "يصل طلبك إلى المشرف، وهو يقرر. لا يتغير حدك قبل قراره.": ["Your request goes to the admin, who decides. Your limit doesn't change until then."],
    "أرسل الطلب…": ["Sending the request…"],
    "تعذر إرسال الطلب، حاول مرة أخرى.": ["The request couldn't be sent. Try again."],
    "انتهت حصتك اليومية من الأسئلة. عد غداً، أو اطلب من المشرف زيادة حدك.": ["You've used today's questions. Come back tomorrow, or ask the admin for a higher limit."],
    "انتهت الحصة المجانية للمساعد لهذا اليوم، ويعود حين تتجدد بعد ساعات. الموقع والمحاضرات والملفات تعمل كالعادة.": ["The assistant's free allowance is used up for today and returns in a few hours. The site, lectures and files work as usual."],
    "أدوات المشرف": ["Admin tools"],
    "اقرأ الملفات المصوّرة": ["Read scanned files"],
    "قارن النماذج": ["Compare models"],
    "العقد والاستهلاك": ["Providers and usage"],
    "حدود الأسئلة للطلاب": ["Students' question limits"],
    "من صفحة الحسابات": ["On the accounts page"],
    "طلبات": ["requests"],
    "أخطاء": ["errors"],
    "متوسط": ["average"],
    "الحد اليومي": ["Daily cap"],
    "بلغ حده": ["Cap reached"],
    "لا استهلاك مسجّل اليوم": ["No usage recorded today"],
    "متوقف مؤقتاً": ["Paused"],
    "مقارنة النماذج": ["Model comparison"],
    "أسئلة": ["questions"],
    "أقارن النماذج…": ["Comparing models…"],
    "أُوقف": ["Stopped"],
    "أبطأ من": ["Slower than"],
    "أخطأ أو لم يُجب": ["Wrong or no answer"],
    "ث": ["s"],
    "تستهلك المقارنة من الحصة المجانية لليوم.": ["The comparison uses today's free allowance."],
    "الملفات المصوّرة": ["Scanned files"],
    "قراءات اليوم": ["Reads today"],
    "القراءة غير مفعّلة على الخادم": ["Reading isn't enabled on the server"],
    "قُرئ وينتظر مراجعتك": ["Read, awaiting your review"],
    "محفوظ في الفهرس": ["Saved to the index"],
    "مستبعد": ["Excluded"],
    "بلا نص": ["No text"],
    "صفحات الملف": ["File pages"],
    "قُرئ": ["Read"],
    "ناقصة": ["Missing"],
    "شبه فارغة": ["Nearly empty"],
    "حرفاً": ["characters"],
    "انقطع قبل النهاية": ["Cut off before the end"],
    "انتظر…": ["Please wait…"],
    "القراءة قد تأخذ دقيقة أو دقيقتين": ["Reading can take a minute or two"],
    "تعذر": ["Failed"],
    "تعذر الاتصال": ["Connection failed"],
    "عينة من كل صفحة": ["A sample of each page"],
    "اقرأ": ["Read"],
    "اقرأ من جديد": ["Read again"],
    "احفظ في الفهرس": ["Save to the index"],
    "استبعد": ["Exclude"],
    "أوقف الكل: أخرج كل ما قُرئ بالصور من الفهرس": ["Stop all: remove everything read from images from the index"],
    "اضغط مرة أخرى للتأكيد": ["Press again to confirm"],
    "يُرسل الملف إلى Google Gemini لقراءته. النص لا يصل للطلاب إلا بعد «احفظ».": ["The file is sent to Google Gemini to be read. Students see the text only after you press Save."],
    "لا توجد ملفات مصوّرة.": ["No scanned files."]
  };
  function T(s) { var l = lang(), x = STR[s]; return x && l !== "ar" ? x[0] : s; }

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

  // مصدر المعرفة (يلتزم به الخادم): محاضراتي، أو المعرفة، أو الاثنان. الاسم «طبية» لطلاب الطب المؤكَّدين فقط
  function kmode() { try { var v = JSON.parse(localStorage.getItem("ms.kmode")); return v === "source" || v === "medical" ? v : "both"; } catch (e) { return "both"; } }
  function setKmode(v) { try { localStorage.setItem("ms.kmode", JSON.stringify(v === "source" || v === "medical" ? v : "both")); } catch (e) { /* لا شيء */ } }
  var KMODE_LABEL = { source: ["محاضراتي فقط", "محاضراتي فقط"], medical: ["المعرفة العامة", "المعرفة الطبية"], both: ["محاضراتي + المعرفة العامة", "محاضراتي + المعرفة الطبية"] };
  var KMODE_HINT = { source: ["يجيب من المحاضرات المرفوعة فقط، ويقول إن لم يجد", "يجيب من المحاضرات المرفوعة فقط، ويقول إن لم يجد"], medical: ["معرفة المساعد العامة، بلا بحث في المحاضرات", "المعرفة الطبية العامة، بلا بحث في المحاضرات"], both: ["ما في محاضراتك أولاً، ثم المعرفة العامة في قسم منفصل", "ما في محاضراتك أولاً، ثم المعرفة الطبية في قسم منفصل"] };
  var EXPLAIN_LABEL = { auto: "لغة المحادثة", ar: "العربية", en: "English" };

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

  /* هل في السؤال كلمة من الملف؟ «اعد الشرح» و«كمل» لا: نرسل معها صفحات السؤال السابق */
  function pickHit(pages, question) {
    var total = pages.reduce(function (n, x) { return n + x.t.length; }, 0);
    if (total <= BUDGET) return true;
    var words = String(question || "").toLowerCase().split(/[^a-z0-9؀-ۿ]+/).filter(function (w) { return w.length > 2 && !STOP.test(w); });
    return pages.some(function (x) { var low = x.t.toLowerCase(); return words.some(function (w) { return low.indexOf(w) !== -1; }); });
  }
  /* session-parts: جلسة المذاكرة تمر على الملف أجزاءً متتالية، كل جزء صفحات متجاورة حتى نحو 4500 حرف (أربع صفحات على الأكثر)،
     والصفحات بلا نص تُتخطى. كل جزء طلب واحد. */
  function sessionParts(pages, budget, most) {
    budget = budget || 4500; most = most || 4;
    var parts = [], cur = [], used = 0;
    (pages || []).forEach(function (x) {
      var t = String(x && x.t || "").trim();
      if (t.length < 40) return;
      t = t.slice(0, budget);
      if (cur.length && (used + t.length > budget || cur.length >= most)) { parts.push(cur); cur = []; used = 0; }
      cur.push({ p: x.p, t: t }); used += t.length;
    });
    if (cur.length) parts.push(cur);
    return parts.slice(0, 40);
  }
  /* /session-parts */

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
    var lastPick = null; // صفحات السؤال السابق من الملف نفسه، لـ«اعد الشرح» و«كمل»
    // من /me: المساعد المحسَّن (v14) مغلق للبقية حتى يُقاس، و«طبية» لطلاب الطب المؤكَّدين، وأدوات المشرف لمشرف المنصة (والخادم يتحقق دائماً)
    var v14On = false, medOn = false, adminOn = false;
    // جواب جارٍ ثم «محادثة جديدة» أو فتح محادثة أخرى: نوقفه ولا نترك نتيجته تدخل المحادثة الجديدة
    function dropCurrent() { setQueued(null); if (!busy) return; gen++; if (ctl) ctl.abort(); ctl = null; setBusy(false); }
    var queued = null;
    function setQueued(q) {
      queued = q || null; queuedBox.textContent = "";
      if (queued) {
        queuedBox.appendChild(el("span", "ai-queued-h", T("يُرسل بعد الجواب:")));
        var qt = el("span", "ai-queued-t", queued); qt.dir = "auto"; queuedBox.appendChild(qt);
        var qx = el("button", "ai-queued-x"); qx.type = "button"; qx.setAttribute("aria-label", T("إلغاء السؤال المنتظر")); qx.title = T("إلغاء"); qx.appendChild(ico("close"));
        qx.addEventListener("click", function () { var back = queued; setQueued(null); if (!input.value.trim()) { input.value = back; grow(); } focusInput(); });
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
    var adminBtn = el("button", "ai-admin"); adminBtn.type = "button"; adminBtn.hidden = true; adminBtn.appendChild(ico("gauge")); adminBtn.appendChild(el("span", "", T("أدوات المشرف")));
    adminBtn.addEventListener("click", function (e) { e.stopPropagation(); openSide(false); showMenu(true, e.detail === 0, "admin"); });
    side.appendChild(adminBtn);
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
    // الوضع الحالي ظاهر دائماً (للمشمولين)، والضغط عليه يفتح القائمة لتغييره
    var modeBtn = el("button", "ai-mode"); modeBtn.type = "button"; modeBtn.hidden = true;
    function kLabel(k) { return T(KMODE_LABEL[k][medOn ? 1 : 0]); }
    function showMode() { modeBtn.textContent = T("المصدر: ") + kLabel(kmode()); modeBtn.setAttribute("aria-label", T("مصدر المعرفة: ") + kLabel(kmode()) + T("، اضغط للتغيير")); }
    modeBtn.addEventListener("click", function (e) { e.stopPropagation(); if (menu.hidden || view !== "answer") showMenu(true, e.detail === 0, "answer"); else showMenu(false); });
    dock.appendChild(busyRow); dock.appendChild(ctxRow); dock.appendChild(form); dock.appendChild(modeBtn); dock.appendChild(note);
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
    function setQuota(q) { if (!q) return; if (q.open) { note.textContent = T("أسئلتك اليوم بلا حد شخصي"); note.classList.remove("is-quota"); return; } note.textContent = T("المتبقي اليوم:") + " " + q.remaining + " / " + q.limit; note.classList.toggle("is-quota", q.remaining <= 5); }
    /* طلب زيادة حد الأسئلة: نص حالته، وزر الطلب حين تنفد الأسئلة. المشرف وحده يقرر */
    function reqText(r) {
      if (r.status === "open") return T("أُرسل طلبك لزيادة الحد، وينتظر قرار المشرف.");
      if (r.status === "approved") return r.open ? T("قُبل طلبك: أسئلتك الآن بلا حد شخصي.") : T("قُبل طلبك: صار حدك") + " " + r.granted + " " + T("سؤالاً يومياً.");
      return T("لم يُقبل طلب زيادة الحد هذه المرة، ويبقى حدك كما هو.");
    }
    function limitAsk(m, j) {
      if (!j.request && !j.can_request) return;
      var box = el("div", "ai-limit-req"); box.dir = "auto";
      if (j.request && !j.can_request) { box.appendChild(el("p", "ai-limit-st", reqText(j.request))); m.appendChild(box); return; }
      var b = el("button", "ai-chip ai-limit-btn", T("اطلب زيادة حد الأسئلة")); b.type = "button";
      var st = el("p", "ai-limit-st", T("يصل طلبك إلى المشرف، وهو يقرر. لا يتغير حدك قبل قراره."));
      b.addEventListener("click", function () {
        b.disabled = true; st.textContent = T("أرسل الطلب…");
        fetch("api/assistant/limit-request", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" })
          .then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (r) {
            if (r && r.ok && r.request) { b.remove(); st.textContent = reqText(r.request); }
            else { b.disabled = false; st.textContent = (r && r.message) || T("تعذر إرسال الطلب، حاول مرة أخرى."); }
          }, function () { b.disabled = false; st.textContent = T("تعذر الاتصال، تحقق من الإنترنت."); });
      });
      box.appendChild(b); box.appendChild(st); m.appendChild(box);
    }
    // قرار المشرف في طلب حديث: يظهر سطراً تحت مربع الكتابة مرة واحدة
    function showRequest(r) {
      var key = "ms.aiLimitSeen", seen = ""; try { seen = localStorage.getItem(key) || ""; } catch (e) { /* خاص */ }
      if (r.status === "open" || (r.handled_at && r.handled_at > Date.now() - 3 * 864e5 && seen !== String(r.id))) {
        note.textContent = reqText(r); note.classList.toggle("is-quota", r.status === "refused");
        if (r.status !== "open") try { localStorage.setItem(key, String(r.id)); } catch (e) { /* خاص */ }
      }
    }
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
      conv = null; history = []; lastPick = null; log.textContent = ""; titleEl.textContent = "";
      showHero(true); markOn(); setUrl(); openSide(false);
      focusInput();
    }
    newBtn.addEventListener("click", newChat); newTop.addEventListener("click", newChat);
    function openConv(id, title) {
      dropCurrent(); lastPick = null;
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
      else if (m.quota.open || m.quota.remaining <= 5) setQuota(m.quota);
      v14On = !!m.v14; medOn = !!m.medConfirmed; adminOn = !!m.admin;
      adminBtn.hidden = !adminOn; modeBtn.hidden = !v14On; showMode();
      if (m.request) showRequest(m.request);
      if (!m.stage && opts.picker) { var a = el("a", "", T("أكمل قسمك ومرحلتك ليعرف المساعد موادك")); a.href = "index.html"; sub.textContent = ""; sub.appendChild(a); }
      if (opts.picker) { files = lectureFiles(m); privateFiles().then(function (p) { files = files.concat(p); }); buildSugg(); }
    });
    function signIn(box) { box.textContent = ""; var a = el("a", "ai-signin", T("سجّل الدخول لتستخدم المساعد الذكي")); a.href = "login.html?next=" + encodeURIComponent(opts.back || location.pathname.split("/").pop() + location.search); box.appendChild(a); }
    function menuHead(text) { menu.appendChild(el("div", "ai-menu-h", T(text))); }
    /* القائمة قصيرة: ما يُستعمل الآن فقط، والباقي في صفحتين داخلها («مذاكرتي» والمصدر واللغة).
       لا صفوف معطّلة: أدوات المحاضرة تظهر بعد اختيارها. أدوات المشرف من زرها في القائمة الجانبية وحدها. */
    var view = "";
    function menuItem(icon, label, hint, fn, o) {
      o = o || {};
      var b = el("button", "ai-mi"); b.type = "button"; b.setAttribute("role", o.checked == null ? "menuitem" : "menuitemradio");
      b.appendChild(ico(icon));
      var tx = el("span", "ai-mi-t"); tx.appendChild(el("span", "", T(label))); if (o.sub) tx.appendChild(el("small", "", o.sub)); if (hint) b.title = T(hint);
      b.appendChild(tx);
      if (o.checked != null) { b.setAttribute("aria-checked", o.checked ? "true" : "false"); if (o.checked) { var ck = ico("check"); ck.classList.add("ai-mi-end"); b.appendChild(ck); } }
      if (o.open) { var ar = ico("arrow"); ar.classList.add("ai-mi-end", "ai-mi-go"); b.appendChild(ar); }
      b.addEventListener("click", function (e) {
        if (o.open) { e.stopPropagation(); showMenu(true, e.detail === 0, o.open); return; } // تبقى مفتوحة وتنتقل إلى الصفحة الداخلية
        showMenu(false); fn();
      });
      menu.appendChild(b);
      return b;
    }
    function menuBack(title) {
      var b = el("button", "ai-mi ai-mi-back"); b.type = "button"; b.setAttribute("role", "menuitem"); b.setAttribute("aria-label", T("رجوع"));
      var ar = ico("arrow"); ar.classList.add("ai-mi-prev"); b.appendChild(ar); b.appendChild(el("strong", "", T(title)));
      b.addEventListener("click", function (e) { e.stopPropagation(); showMenu(true, e.detail === 0); });
      menu.appendChild(b);
    }
    function buildMenu() {
      menu.textContent = "";
      if (view === "study") return studyMenu();
      if (view === "answer") return answerMenu();
      if (view === "admin" && adminOn) return adminMenu();
      var lec = hasLecture();
      if (lec) {
        if (opts.page) menuItem("book", "اشرح الصفحة التي أمامي", "", askPage);
        menuItem("quiz", "اختبرني من المحاضرة", "", function () { ask(T("اصنع 5 أسئلة اختيار من متعدد من هذه المحاضرة."), "quiz"); });
        menuItem("cards", "بطاقات مراجعة", "", function () { ask(T("اصنع 8 بطاقات مراجعة من هذه المحاضرة."), "cards"); });
        menuItem("sheet", "ورقة مذاكرة", "المصطلح والنطق والشرح وحيلة الحفظ", function () { ask(T("اكتب لي ورقة مذاكرة لهذه المحاضرة."), "sheet"); });
        menuItem("map", "خريطة ذهنية", "", function () { ask(T("ارسم لي خريطة ذهنية لهذه المحاضرة."), "map"); });
        if (current && v14On) menuItem("plan", "جلسة مذاكرة", "يشرح المحاضرة جزءاً جزءاً، ويختبرك، ويعيد عليك ما أخطأت فيه", startSession);
        menu.appendChild(el("div", "ai-menu-sep"));
      }
      if (files.length) menuItem("book", current ? "غيّر المحاضرة" : "اختر محاضرة", "يجيب من ملفها مع رقم الصفحة", openPicker, { sub: lec ? "" : T("ثم اختبار أو بطاقات أو ورقة مذاكرة منها") });
      menuItem("image", "أرفق صورة", "سؤال امتحان أو شكل أو جدول", function () { fileIn.click(); });
      if (opts.picker) menuItem("plan", "مذاكرتي", "", null, { open: "study" });
      else menuItem("mistakes", "راجع أخطائي", "الأسئلة التي أخطأت فيها", reviewMistakes);
      menuItem("chat", v14On ? "المصدر ولغة الشرح" : "لغة الشرح", "", null, { open: "answer", sub: T(EXPLAIN_LABEL[explainLang()]) });
    }
    function studyMenu() {
      menuBack("مذاكرتي");
      menuItem("today", "ماذا أراجع اليوم؟", "", function () { ask(T("ماذا أراجع اليوم؟"), "ask", { noFile: true }); });
      menuItem("mistakes", "راجع أخطائي", "الأسئلة التي أخطأت فيها", reviewMistakes);
      menuItem("plan", "خطة مذاكرة للمادة", "تغطي كل المحاضرات حتى الامتحان", function () {
        ask(current ? T("ابنِ لي خطة مذاكرة تغطي كل محاضرات مادة") + " " + current.course + " " + T("حتى الامتحان.") : T("ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان."), "ask", { noFile: true });
      });
      menuItem("past", "أسئلة الأساتذة السابقة", "ماذا يُسأل عادة", function () {
        ask(current ? T("ماذا يسأل الأساتذة عادة في مادة") + " " + current.course + T("؟") : T("ماذا يسأل الأساتذة عادة في موادي؟"), "ask", { noFile: true });
      });
      if (window.AIMore) {
        menuItem("gauge", "سجل درجاتي", "تكتبها أنت، ويراها المساعد معك فقط", function () { AIMore.grades(root); });
        menuItem("sheet", "معلومات قسمي", "ملاحظات القسم وفهرس المحاضرات", function () { AIMore.dept(root); });
      }
    }
    function answerMenu() {
      menuBack(v14On ? "المصدر ولغة الشرح" : "لغة الشرح");
      if (v14On) {
        menuHead("من أين يجيب؟");
        ["both", "source", "medical"].forEach(function (k) {
          menuItem("book", KMODE_LABEL[k][medOn ? 1 : 0], KMODE_HINT[k][medOn ? 1 : 0], function () { setKmode(k); showMode(); }, { checked: kmode() === k });
        });
        menuHead("لغة الشرح");
      }
      var ex = explainLang();
      ["auto", "ar", "en"].forEach(function (k) { menuItem("chat", EXPLAIN_LABEL[k], "", function () { setExplain(k); }, { checked: ex === k }); });
    }
    /* أدوات المشرف: تُفتح من زرها في القائمة الجانبية، ولا تظهر بين صفوف الطالب. الخادم يرفضها لغير مشرف المنصة */
    function adminMenu() {
      menu.appendChild(el("div", "ai-menu-h", T("أدوات المشرف")));
      menuItem("book", "اقرأ الملفات المصوّرة", "", runOcr);
      menuItem("gauge", "قارن النماذج", "", runCompare);
      menuItem("search", "العقد والاستهلاك", "", runNodes);
      menuItem("mistakes", "حدود الأسئلة للطلاب", "", function () { location.href = "admin.html?view=accounts"; }, { sub: T("من صفحة الحسابات") });
    }
    function adminCall(u, method) {
      return fetch(u, { method: method || "GET", credentials: "same-origin" }).then(function (r) {
        return r.text().then(function (t) { try { return JSON.parse(t); } catch (e) { return { ok: false, error: "HTTP " + r.status + " · " + String(t).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160) }; } });
      });
    }
    function chipBtn(text, fn) { var c = el("button", "ai-chip", T(text)); c.type = "button"; c.addEventListener("click", fn); return c; }
    function actRow() { var row = el("div", "ai-acts"); row.style.flexWrap = "wrap"; row.style.gap = "6px"; row.style.marginInlineStart = "0"; return row; }
    function sec(ms) { return ms == null ? "—" : Math.round(ms / 100) / 10 + " " + T("ث"); }
    function errText(r) { return String((r && (r.message || r.error)) || "error"); }
    function runNodes() {
      if (busy) return;
      showHero(false);
      var b = add("ai-bot", T("جارٍ التحميل…"));
      adminCall("api/assistant/nodes").then(function (j) {
        b.textContent = "";
        if (!j || !j.ok) { fail(b, T("حدث خطأ، حاول مرة أخرى.")); return; }
        b.appendChild(el("p", "ai-sheet-h", T("العقد والاستهلاك") + " · " + j.day));
        var ul = el("ul", "ai-eval"); ul.dir = "ltr"; b.appendChild(ul);
        j.nodes.forEach(function (n) {
          var li = el("li", n.over ? "is-fail" : "is-pass");
          li.appendChild(el("p", "ai-eval-q", n.provider + " · " + n.models.join(", ")));
          li.appendChild(el("small", "", n.over ? T("بلغ حده") + " · " + n.over : T("الحد اليومي") + " " + (n.cap && typeof n.cap === "object" ? Object.keys(n.cap).map(function (k) { return n.cap[k] + " " + k; }).join(" ") : n.cap)));
          ul.appendChild(li);
        });
        if (!j.usage.length) b.appendChild(el("p", "ai-p", T("لا استهلاك مسجّل اليوم")));
        var ul2 = el("ul", "ai-eval"); ul2.dir = "ltr"; b.appendChild(ul2);
        j.usage.forEach(function (u) { ul2.appendChild(el("li", "", u.provider + " · " + u.model + " · " + u.requests + " " + T("طلبات") + " · " + u.errors + " " + T("أخطاء") + " · " + T("متوسط") + " " + sec(u.avg_ms))); });
        (j.cooldown || []).forEach(function (c) { ul2.appendChild(el("li", "is-fail", T("متوقف مؤقتاً") + " · " + c.k + " · " + String(c.until).slice(11, 16) + " UTC")); });
        toEnd();
      }, function () { fail(b, T("تعذر الاتصال، تحقق من الإنترنت.")); });
    }
    /* مقارنة النماذج: كل نموذج وحده، سؤال معروف الإجابة لكل طلب. النموذج الأبطأ من الحد يُوقف.
       ?cmp=نموذج1,نموذج2 في رابط الصفحة يقصرها على هذه، و&cmpn=4 على أول أربعة أسئلة */
    function runCompare() {
      if (busy) return;
      showHero(false); setBusy(true);
      var b = add("ai-bot", T("أقارن النماذج…"));
      var qs = new URLSearchParams(location.search), only = (qs.get("cmp") || "").split(",").filter(Boolean), cmpn = Number(qs.get("cmpn")) || 0;
      adminCall("api/assistant/eval").then(function (j) {
        if (!j || !j.ok) { fail(b, T("حدث خطأ، حاول مرة أخرى.")); return; }
        var targets = j.targets.filter(function (t) { return !only.length || only.indexOf(t.id) !== -1; }), lim = Math.min(j.list.length, cmpn || j.list.length), slow = j.slow_ms || 30000, i = 0;
        b.textContent = "";
        b.appendChild(el("p", "ai-sheet-h", T("مقارنة النماذج") + " · " + lim + " " + T("أسئلة")));
        b.appendChild(el("small", "", T("تستهلك المقارنة من الحصة المجانية لليوم.")));
        var ul = el("ul", "ai-eval"); b.appendChild(ul);
        function nextTarget() {
          if (i >= targets.length) return Promise.resolve();
          var tg = targets[i++], k = 0, items = [], stop = "";
          var li = el("li", "", tg.id + " …"); li.dir = "ltr"; ul.appendChild(li); toEnd();
          function draw(done) {
            li.textContent = "";
            var ok = items.filter(function (x) { return x.correct; }).length, own = items.filter(function (x) { return !x.error; });
            var avg = own.length ? Math.round(own.reduce(function (n, x) { return n + x.ms; }, 0) / own.length) : null;
            li.className = done ? (ok >= Math.ceil(lim * 0.75) && !stop ? "is-pass" : "is-fail") : "";
            li.appendChild(el("p", "ai-eval-q", tg.id + " · " + ok + "/" + items.length + (done ? "" : " …") + " · " + sec(avg)));
            if (stop) li.appendChild(el("small", "", T("أُوقف") + ": " + stop));
            var wrong = items.filter(function (x) { return !x.correct; });
            if (done && wrong.length) { var d = el("small", "", T("أخطأ أو لم يُجب") + ": " + wrong.map(function (x) { return x.id + (x.error ? " (" + x.error + ")" : x.wrong ? " (" + x.wrong.join(", ") + ")" : x.letter ? " (" + x.letter + ")" : ""); }).join(", ")); d.dir = "auto"; li.appendChild(d); }
          }
          function nextQ() {
            if (k >= lim || stop) { draw(true); return nextTarget(); }
            var q = j.list[k++].id;
            return adminCall("api/assistant/eval?target=" + encodeURIComponent(tg.id) + "&qid=" + encodeURIComponent(q), "POST").then(function (r) {
              if (!r || !r.ok) { stop = errText(r).slice(0, 200); return nextQ(); }
              if (r.skipped) { stop = r.skipped; return nextQ(); }
              items.push(r.item); if (r.item.ms > slow) stop = T("أبطأ من") + " " + sec(slow);
              draw(false); toEnd();
              return nextQ();
            }, function () { stop = T("تعذر الاتصال"); return nextQ(); });
          }
          return nextQ();
        }
        return nextTarget();
      }).catch(function () { fail(b, T("تعذر الاتصال، تحقق من الإنترنت.")); })
        .then(function () { setBusy(false); toEnd(); });
    }
    /* قراءة الملفات المصوّرة: كل قراءة طلب واحد ينتظره المشرف. النص لا يصل للطلاب إلا بعد «احفظ».
       «استبعد» يخرج الملف من الفهرس، و«أوقف الكل» يخرج كل ما قُرئ بالصور. */
    function ocrState(d) {
      if (d.staged) return T("قُرئ وينتظر مراجعتك");
      if (d.error === "ocr_excluded") return T("مستبعد");
      if (d.status !== "empty") return T("محفوظ في الفهرس") + " · " + d.pages + " " + T("صفحات الملف");
      return T("بلا نص");
    }
    function ocrReportText(r) {
      var rp = r.report || {};
      return [T("صفحات الملف") + " " + (rp.filePages != null ? rp.filePages : "—"), T("قُرئ") + " " + rp.pagesRead, rp.missing && rp.missing.length ? T("ناقصة") + ": " + rp.missing.join(", ") : "", rp.thin && rp.thin.length ? T("شبه فارغة") + ": " + rp.thin.join(", ") : "", rp.chars + " " + T("حرفاً"), rp.truncated ? T("انقطع قبل النهاية") : "", r.ms != null ? sec(r.ms) : ""].filter(Boolean).join(" · ");
    }
    function runOcr() {
      if (busy) return;
      showHero(false);
      var b = add("ai-bot", T("جارٍ التحميل…"));
      function draw() {
        return adminCall("api/assistant/kb/ocr").then(function (j) {
          b.textContent = "";
          if (!j || !j.ok) { fail(b, T("حدث خطأ، حاول مرة أخرى.")); return; }
          b.appendChild(el("p", "ai-sheet-h", T("الملفات المصوّرة") + " · " + T("قراءات اليوم") + " " + j.readsToday + "/" + j.cap));
          b.appendChild(el("small", "", j.ready ? T("يُرسل الملف إلى Google Gemini لقراءته. النص لا يصل للطلاب إلا بعد «احفظ».") : T("القراءة غير مفعّلة على الخادم")));
          var ul = el("ul", "ai-eval"); b.appendChild(ul);
          if (!j.docs.length) ul.appendChild(el("li", "", T("لا توجد ملفات مصوّرة.")));
          j.docs.forEach(function (d) {
            var li = el("li", d.error === "ocr_excluded" ? "is-fail" : d.status !== "empty" && !d.staged ? "is-pass" : "");
            var h = el("p", "ai-eval-q", [d.department, d.subject, d.number, d.title].filter(Boolean).join(" · ")); h.dir = "auto"; li.appendChild(h);
            var st = el("small", "", ocrState(d)); li.appendChild(st);
            var out = el("div"); li.appendChild(out);
            var row = actRow(); li.appendChild(row);
            function act(what, label) {
              return chipBtn(label, function () {
                if (busy) return;
                setBusy(true); st.textContent = T("انتظر…") + (what === "read" ? " " + T("القراءة قد تأخذ دقيقة أو دقيقتين") : "");
                adminCall("api/assistant/kb/ocr?id=" + encodeURIComponent(d.id) + "&do=" + what, "POST").then(function (r) {
                  setBusy(false);
                  if (!r || !r.ok) { st.textContent = T("تعذر") + ": " + errText(r); return; }
                  if (what !== "read") { draw(); return; }
                  d.staged = { at: Date.now() };
                  st.textContent = ocrReportText(r);
                  var det = el("details"); det.appendChild(el("summary", "", T("عينة من كل صفحة")));
                  ((r.report && r.report.samples) || []).forEach(function (x) { var pp = el("p", "", (x.p ? T("ص") + " " + x.p + " (" + x.n + "): " : "") + x.head); pp.dir = "auto"; det.appendChild(pp); });
                  out.textContent = ""; out.appendChild(det); buttons();
                }, function () { setBusy(false); st.textContent = T("تعذر الاتصال"); });
              });
            }
            function buttons() {
              row.textContent = "";
              if (d.staged) { row.appendChild(act("save", "احفظ في الفهرس")); row.appendChild(act("exclude", "استبعد")); if (j.ready) row.appendChild(act("read", "اقرأ من جديد")); }
              else if (d.status !== "empty") row.appendChild(act("exclude", "استبعد"));
              else if (j.ready) row.appendChild(act("read", "اقرأ"));
            }
            buttons(); ul.appendChild(li);
          });
          var off = chipBtn("أوقف الكل: أخرج كل ما قُرئ بالصور من الفهرس", function () {
            if (off.dataset.sure !== "1") { off.dataset.sure = "1"; off.textContent = T("اضغط مرة أخرى للتأكيد"); return; }
            adminCall("api/assistant/kb/ocr?do=off", "POST").then(function () { draw(); });
          });
          var pr = el("p"); pr.appendChild(off); b.appendChild(pr); toEnd();
        }, function () { fail(b, T("تعذر الاتصال، تحقق من الإنترنت.")); });
      }
      draw();
    }
    /* جلسة مذاكرة يقودها المساعد (للمشمولين بالمساعد المحسَّن): يشرح جزءاً من الملف، ثم أسئلة عنه، ثم الجزء التالي.
       الأخطاء تُحفظ في «راجع أخطائي» كالاختبار العادي، وفي النهاية تُعاد بلا طلب جديد. */
    function startSession() {
      if (busy || !current) return;
      showMenu(false); showHero(false);
      var file = current;
      var ub = add("ai-user"); ub.dir = "auto"; ub.appendChild(document.createTextNode(T("جلسة مذاكرة") + ": " + (file.title || "")));
      var wait = add("ai-bot ai-pending", T("أقرأ ملف المحاضرة…"));
      var mine = ++gen;
      setBusy(true); toEnd(true);
      pdfText(file.url).then(function (pg) {
        if (mine !== gen) return;
        setBusy(false);
        var parts = sessionParts(pg || []);
        if (!parts.length) { fail(wait, T("هذا الملف صور بلا نص قابل للقراءة، فلا أستطيع بناء جلسة منه.")); return; }
        wait.remove();
        sessionStep({ file: file, parts: parts, k: 0, missed: [], wrong: [], right: 0, total: 0 });
      }, function () { if (mine !== gen) return; setBusy(false); fail(wait, T("تعذّرت قراءة الملف.")); });
    }
    function sessionStep(ss) {
      if (busy) return;
      var n = ss.k + 1, of = ss.parts.length, pages = ss.parts[ss.k];
      var head = T("الجزء") + " " + n + " " + T("من") + " " + of + " · " + (pages.length > 1 ? T("الصفحات") + " " + pages[0].p + " " + T("إلى") + " " + pages[pages.length - 1].p : T("الصفحة") + " " + pages[0].p); // «1–3» تنقلب في سطر عربي
      var wait = add("ai-bot ai-pending", head + "…");
      var mine = ++gen;
      setBusy(true); toEnd(true);
      ctl = window.AbortController ? new AbortController() : null;
      function retry(msg) { wait._retry = function () { if (wait.parentNode) wait.remove(); sessionStep(ss); }; fail(wait, msg); }
      fetch("api/assistant/ask", {
        method: "POST", credentials: "same-origin", signal: ctl ? ctl.signal : undefined, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "session", question: "", lang: lang(), explain: explainLang(), courseName: ss.file.course, lectureTitle: ss.file.title, pages: pages, part: { n: n, of: of }, missed: ss.missed.slice(-4) })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: false, j: {} }; }); })
        .then(function (res) {
          if (mine !== gen) return;
          ctl = null; setBusy(false);
          wait.classList.remove("ai-pending");
          if (res.j && res.j.quota) setQuota(res.j.quota);
          if (!res.ok || !res.j.explain) {
            if (res.j && res.j.error === "quota") { fail(wait, T(res.j.message)); limitAsk(wait, res.j); return; }
            retry(T((res.j && res.j.message) || "حدث خطأ، حاول مرة أخرى."));
            return;
          }
          wait.textContent = "";
          wait.appendChild(el("p", "ai-sheet-h", head));
          if (res.j.title) { var tt = el("p", "ai-sheet-h", String(res.j.title)); tt.dir = "auto"; wait.appendChild(tt); } // العنوان الإنجليزي في سطر وحده
          var body = el("div", "ai-body"); wait.appendChild(body); render(body, String(res.j.explain));
          var qb = add("ai-bot");
          showItems(qb, "quiz", res.j.items, ss.file.url, { course: ss.file.courseId, noSave: true, onAnswer: function (it, right) {
            ss.total++; if (right) ss.right++; else { ss.missed.push(it.q); ss.wrong.push(it); }
          } });
          var row = el("div", "ai-save");
          if (n < of) {
            var go = el("button", "btn btn-primary btn-sm", T("الجزء التالي") + " (" + (n + 1) + " " + T("من") + " " + of + ")"); go.type = "button";
            go.addEventListener("click", function () { if (busy) return; row.remove(); ss.k++; sessionStep(ss); });
            row.appendChild(go);
          }
          var end = el("button", n < of ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm", T("أنهِ الجلسة")); end.type = "button";
          end.addEventListener("click", function () { if (busy) return; row.remove(); sessionEnd(ss); });
          row.appendChild(end);
          qb.appendChild(row);
          toEnd();
        }).catch(function () { if (mine !== gen) return; ctl = null; setBusy(false); wait.classList.remove("ai-pending"); retry(T("تعذّر الاتصال. حاول مرة أخرى.")); });
    }
    function sessionEnd(ss) {
      var b = add("ai-bot");
      b.appendChild(el("p", "ai-sheet-h", T("انتهت جلسة المذاكرة")));
      b.appendChild(el("p", "ai-p", T("الأجزاء") + ": " + (ss.k + 1) + " " + T("من") + " " + ss.parts.length + " · " + T("أجبت صحيحاً عن") + " " + ss.right + " " + T("من") + " " + ss.total));
      if (ss.wrong.length) {
        b.appendChild(el("p", "ai-p", T("هذه الأسئلة التي أخطأت فيها، أجب عنها مرة أخرى:")));
        showItems(add("ai-bot"), "quiz", ss.wrong.slice(), ss.file.url, { review: true, course: ss.file.courseId, noSave: true });
      } else if (ss.total) b.appendChild(el("p", "ai-p", T("لم تخطئ في أي سؤال في هذه الجلسة.")));
      var row = el("div", "ai-save"), mb = el("button", "btn btn-secondary btn-sm", T("راجع كل أخطائي")); mb.type = "button";
      mb.addEventListener("click", reviewMistakes); row.appendChild(mb);
      add("ai-bot").appendChild(row);
      toEnd();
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
    function showMenu(on, byKey, page) {
      view = (on && page) || "";
      if (on) {
        buildMenu(); menu.scrollTop = 0;
        app.style.setProperty("--ai-menu-b", Math.max(8, main.clientHeight - form.offsetTop + 8) + "px"); // فوق صندوق الكتابة مباشرة
      }
      menu.hidden = !on; toolsBtn.setAttribute("aria-expanded", on ? "true" : "false");
      if (on && byKey) { var f = menu.querySelector(".ai-mi"); if (f) f.focus(); } // بلوحة المفاتيح فقط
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
        var focus = (info && info.focus) || {}, exam = focus.exam;
        if (opts.picker && focus.subject) suggestion(T("اشرح لي أهم ما في مادة") + " " + focus.subject, function () { ask(T("اشرح لي أهم ما في مادة") + " " + focus.subject, "ask", { noFile: true }); }, "book", 5);
        if (opts.picker && exam) suggestion(T("خطة مذاكرة قبل") + " " + exam.title, function () { ask(T("ابنِ لي خطة مذاكرة حتى امتحان") + " «" + exam.title + "» " + T("بتاريخ") + " " + exam.date, "ask", { noFile: true }); }, "sheet", 4);
        else if (opts.picker) suggestion("ابنِ لي خطة مذاكرة", function () { ask(T("ابنِ لي خطة مذاكرة تغطي كل محاضرات موادي حتى الامتحان."), "ask", { noFile: true }); }, "sheet", 4);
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
    function pickClose() { pickSheet.hidden = true; focusInput(); }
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
        chip.hidden = false; focusInput();
      }, function () { clearPic(); });
    });

    /* صفحة المساعد المثبتة (pinned) على iPhone وiPad: لمس مربع السؤال الفارغ يفتح لوحة المفاتيح دون أن يزيح iOS الصفحة ليُظهره؛
       الصفحة نفسها تصغر فوق لوحة المفاتيح. مع نص مكتوب يبقى اللمس كما هو ليضع الطالب المؤشر حيث يريد. */
    function focusInput() { if (opts.pinned) input.focus({ preventScroll: true }); else input.focus(); }
    if (opts.pinned && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))) {
      var tap = null;
      input.addEventListener("touchstart", function (e) { var t = e.touches[0]; tap = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null; }, { passive: true });
      input.addEventListener("touchend", function (e) {
        var t = e.changedTouches[0], a = tap; tap = null;
        if (!a || !e.cancelable || input.value || document.activeElement === input || Date.now() - a.at > 450 || Math.abs(t.clientX - a.x) > 10 || Math.abs(t.clientY - a.y) > 10) return;
        e.preventDefault(); if (!menu.hidden) showMenu(false); focusInput();
      });
    }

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
              if (extra.onAnswer) extra.onAnswer(it, i === it.correct);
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
      if (fileNow && fileNow.url && !extra.noSave) {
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
      } else if (res.j && res.j.error === "quota") { wait._retry = null; fail(wait, T(res.j.message)); limitAsk(wait, res.j); } // إعادة المحاولة لا تفيد قبل الغد أو قرار المشرف
      else fail(wait, T(res.j.message || "حدث خطأ، حاول مرة أخرى."));
      if (res.j && res.j.quota) setQuota(res.j.quota);
    }

    /* لا محاضرة لهذا السؤال: الطالب وحده يقرر إرساله إلى ممثل قسمه */
    function missingOffer(m, q) {
      var row = el("div", "ai-cut"); row.setAttribute("role", "status");
      var text = el("span", "ai-cut-t", T("لم أجد ملفاً لهذا في محاضرات مرحلتك.")), go = el("button", "ai-cut-go", T("أرسله إلى ممثل القسم (بلا اسمك)")); go.type = "button";
      go.addEventListener("click", function () {
        go.disabled = true;
        fetch("api/assistant/kb/missing", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j.ok) { text.textContent = T("وصل إلى ممثل القسم."); go.remove(); } else { text.textContent = T(j.message || "حدث خطأ، حاول مرة أخرى."); go.disabled = false; } })
          .catch(function () { text.textContent = T("حدث خطأ، حاول مرة أخرى."); go.disabled = false; });
      });
      row.appendChild(text); row.appendChild(go); m.appendChild(row);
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
            if (end.missing && !hadPic) missingOffer(wait, q);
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
      if (opts.page && file && !pageNamed(q) && /(?:هذه الصفحة|الصفحة (?:التي )?(?:أمامي|امامي|الحالية)|(?:this|current) page)/i.test(q)) q += " (" + T("ص") + " " + opts.page() + ")";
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
      // «اعد الشرح» و«كمل» بلا رقم صفحة ولا كلمة من الملف: نرسل صفحات السؤال السابق نفسها
      var pagesP = file ? pdfText(file.url).then(function (pg) {
        var got = pickPages(pg, q, mode !== "ask");
        if (mode === "ask" && lastPick && lastPick.url === file.url && !pageNamed(q) && !pickHit(pg, q)) got = lastPick.pages;
        if (mode === "ask") lastPick = { url: file.url, pages: got };
        return got;
      }, function () { return null; }) : Promise.resolve(null);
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
            question: q, mode: mode, explain: explainLang(), kmode: v14On ? kmode() : undefined, stream: streamIt, conversation: mode === "ask" ? conv : null, replaceLast: replaceLast || undefined,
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

  window.AIChat = { mount: mount, me: me, popup: popup, _pickPages: pickPages, _sessionParts: sessionParts, _saveToStudy: saveToStudy, _pdfText: pdfText };
})();
