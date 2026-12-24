/* js/i18n.js — واجهة بلغتين بلا مكتبات: عربي (RTL) وEnglish (LTR).
   النصوص العربية تبقى في الصفحات كما هي، وتُترجم عند العرض من القاموسين EN وFA أدناه.
   لإضافة ترجمة: أضف سطراً "النص العربي": "الترجمة" في القاموس المناسب.
 */
(function () {
  "use strict";
  var KEY = "ms.lang";
  var LANGS = { ar: "rtl", en: "ltr" };
  var lang = "ar";
  try { var s = JSON.parse(localStorage.getItem(KEY)); if (LANGS[s]) lang = s; } catch (e) {}
  var I18N = (window.I18N = { lang: lang, dir: LANGS[lang], langs: LANGS });

  var EN = {
    "اضغط لاختيار الملفات أو اسحبها إلى هنا": "Tap to choose files or drag them here",
    "PDF أو صور أو PowerPoint أو Word — تصير كلها PDF وتُفحص قبل الرفع (حتى 20 ميغا)": "PDF, images, PowerPoint or Word — all become PDF and are checked before upload (up to 20 MB)",
    "إن اخترت عدة صور معاً فاجعلها ملف PDF واحداً": "Combine images picked together into one PDF",
    "من تفاصيل التشريح إلى التفكير السريري.": "From anatomical detail to clinical reasoning.", "استكشف المواد": "Explore subjects", "مختبر التشريح": "Anatomy Lab", "تدرّب بنماذج ثلاثية الأبعاد": "Practise with 3D models", "إيقاف الحركة": "Pause motion", "تشغيل الحركة": "Play motion", "نموذج فني للدماغ تحيط به بطاقات التشريح ووظائف الأعضاء والملاحظات والتفكير السريري": "Artistic brain model surrounded by anatomy, physiology, notes and clinical reasoning cards",
    "تم نسخ رابط المحاضرة": "Lecture link copied", "صفحات الملف": "File pages", "ملاحظاتي": "My notes", "ملاحظاتي على هذا الملف": "My notes on this file", "اكتب ما تريد تذكّره من هذه المحاضرة": "Write what you want to remember from this lecture", "تعذّر عرض الملف هنا. افتحه في تبويب مستقل.": "Could not show the file here. Open it in a tab.", "معاينة": "Preview", "مشاركة": "Share", "الملف": "File", "المحاضرة": "Lecture", "بطاقات": "cards", "ملاحظات": "notes", "رسومات": "drawings", "أقنعة": "masks", "آخر دراسة": "Last studied", "للمراجعة الآن": "Due now",
    /* الشريط السفلي والقائمة والرئيسية */
    "المساعد الذكي": "AI assistant", "أدوات الدراسة": "Study tools", "جدول المحاضرات": "Timetable", "تقدّمي في القراءة": "My reading progress", "دوري الجامعات": "University league", "دفعتي": "My class", "الإدارة": "Administration", "لوحة الإدارة": "Admin panel", "رفع ملف": "Upload a file", "مركز الرفع": "Upload center", "روابط الدعوة": "Invite links", "طلبات التفعيل": "Activation requests", "الإبلاغ عن مشكلة": "Report a problem", "سجّل الدخول لحفظ تقدّمك": "Sign in to save your progress", "ابحث واسأل": "Search & ask", "دفتري": "My notebook", "الدردشة": "Chat", "دردشة مجموعتي": "My group chat", "الرسائل الخاصة": "Private messages", "كل مواد مرحلتك": "All your stage's subjects", "تدرّب واختبر نفسك": "Practise and test yourself", "أسبوعك الدراسي": "Your study week", "المرشد الذكي": "Smart guide", "اسأل ولخّص": "Ask and summarize", "الامتحانات القادمة": "Upcoming exams", "ما أضافه ممثل قسمك من مواعيد امتحانات.": "Exam dates added by your class representative.", "تعذّر الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى.": "Could not connect. Check your internet and try again.", "تعذّر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.": "Could not sign out. Check your connection and try again.",
    "ميزات قادمة": "Coming soon",
    "التمثيل الطلابي": "Student representatives",
    "عرض المزيد": "Show more", "عرض أقل": "Show less", "تشريح": "Anatomy", "فسيولوجيا": "Physiology", "كيمياء حيوية": "Biochemistry", "مناعة": "Immunology", "تغذية": "Nutrition", "علم الأجنة": "Embryology", "علم الأنسجة": "Histology", "مساحتك للدراسة الجامعية": "Your university study space", "مساحتك لدراسة الطب": "Your space for studying medicine", "معرفة أعمق.": "Deeper knowledge.", "دراسة أذكى.": "Smarter study.", "محاضرات المواد ومصادرها في مكان واحد": "Subject lectures and resources in one place",
    "زائر": "Guest", "تقدّمك محفوظ على هذا الجهاز": "Your progress is saved on this device",
    /* القائمة الجانبية */
    "دراستي": "My study", "الكورسات والمواد": "Semesters and subjects", "متابعة القراءة": "Continue reading", "تنظيم الدراسة": "Study organizer", "طي القائمة": "Collapse menu", "توسيع القائمة": "Expand menu", "إغلاق القائمة": "Close menu", "توسيع الكورسات": "Expand semesters", "طي الكورسات": "Collapse semesters", "المساعدة": "Help", "جولة في المنصة": "Tour of the platform", "القائمة الجانبية": "Sidebar", "مخطط الدراسة": "Study planner", "التقويم والامتحانات": "Calendar and exams", "التدريب": "Practice", "نتائج التدريب": "Practice results", "حسابي": "My account", "درجاتي الجامعية": "My university grades", "الملف الشخصي": "Profile", "الإعدادات": "Settings", "تسجيل الخروج": "Sign out", "تسجيل الدخول": "Sign in",
    "ابحث بالاسم أو الأستاذ أو المحاضرة، أو صفِّ حسب النوع.": "Search by name, professor or lecture, or filter by type.",
    "إدارة المحاضرات والمواد": "Manage lectures and subjects",
    "إدارة الدرجات": "Manage grades",
    "بوت تلغرام": "Telegram bot",
    "الإشعارات": "Notifications",
    "التبليغات": "Announcements", "آخر ما نشره ممثل الدفعة والمشرفون.": "The latest posts from the class representative and admins.",
    "أحدث المحاضرات": "Latest lectures", "آخر ما رُفع إلى الموقع، مرتّباً حسب تاريخ الإضافة.": "The most recent uploads, sorted by date added.",
    "لم تُضف مواد هذا الكورس بعد.": "No subjects have been added to this semester yet.",
    "الكورسات": "Semesters", "الحالي": "Current", "اختر الكورس لتفتح موادّه.": "Choose a semester to open its subjects.", "البحث في المواد": "Search subjects",
    "كل المواد في مكان واحد": "All subjects in one place", "آخر الملفات المرفوعة": "Latest uploaded files", "موادك المحفوظة": "Your saved subjects",
    "تقدّمك في القراءة": "Your reading progress", "المتبقية": "remaining",
    "أدوات الطالب": "Student tools", "مسح البحث": "Clear search", "روابط التذييل": "Footer links",
    "فتح المادة": "Open subject", "مسار التنقل": "Breadcrumb",
    "رحلتك في عالم الطب تبدأ من هنا": "Your journey into medicine starts here",
    "استكشف المواد الدراسية": "Explore the subjects", "ابحث عن محاضرة": "Find a lecture",
    "الوصول السريع": "Quick access", "المواد الدراسية": "Subjects", "تصفح مواد الكورس الثالث": "Browse the third-semester subjects",
    "المحاضرات": "Lectures", "آخر المحاضرات والملفات المضافة": "Latest lectures and files added",
    "بنك الأسئلة": "Question bank", "أسئلة اختيار من متعدد للتدرّب": "Multiple-choice questions for practice",
    "التقويم الأكاديمي": "Academic calendar", "مواعيد المحاضرات والامتحانات": "Lecture and exam dates",
    "الأساتذة": "Professors", "أساتذة مواد الكورس الثالث": "Professors of the third-semester subjects",
    "عرض": "View", "قريباً": "Coming soon",
    "ابدأ من هنا": "Start here", "أساسية": "Basic", "عامة": "General", "مفضلة": "Favorites", "ابدأ": "Start",
    "مواد العلوم الطبية الأساسية ومحاضراتها.": "Basic medical sciences subjects and their lectures.",
    "المواد العامة في الكورس.": "The general subjects in the course.",
    "المواد التي أضفتها إلى المفضلة.": "Subjects you added to favorites.",
    "مواد الطلاب": "Student Materials",
    "كل ملفات المواد في مكان واحد. اختر المادة، ثم المحاضرة، وافتح الملف.": "All files in one place. Pick a subject, then a lecture, then open the file.",
    "ملفات الكورس الثالث في مكان واحد. موقع غير رسمي من إعداد طالب.": "Third-semester files in one place. An unofficial, student-made site.",
    "موقع غير رسمي من إعداد طالب، ولا يمثل الجامعة. سيبقى هذا التنويه حتى تؤكد الجامعة الموقع رسمياً.": "Unofficial site made by a student. It does not represent the university. This notice stays until the university confirms the site.",
    "التنقل الرئيسي": "Main navigation",
    "الرئيسية": "Home", "المواد": "Subjects", "الأساتذة": "Professors", "كيف تبدأ": "How to start",
    "آخر الملفات": "Latest files", "الأسئلة الشائعة": "FAQ", "القائمة": "Menu",
    "بحث": "Search", "اللغة": "Language", "تخطَّ إلى المحتوى": "Skip to content",
    "تصفح المواد": "Browse subjects", "كيف أستخدم الموقع": "How to use the site",
    "اختصارات": "Shortcuts",
    "العلوم الطبية الأساسية": "Basic medical sciences", "المواد العامة": "General subjects",
    "المفضلة": "Favorites", "قائمة المراجعة": "Review list",
    "تابع من حيث توقفت": "Continue where you left off", "عدّاد الامتحان": "Exam countdown",
    "تاريخ الامتحان": "Exam date", "ملخص المحتوى": "Content summary",
    "مادة": "subjects", "أستاذ": "professors", "درجة الكورس كاملاً": "total semester grade", "ملف PDF": "PDF files",
    "ابحث عن مادة أو أستاذ أو محاضرة": "Search subject, professor or lecture",
    "ابحث عن مادة أو أستاذ أو رمز": "Search subject, professor or code",
    "ترتيب المواد": "Sort subjects", "الترتيب": "Sort", "الاسم": "Name", "الرمز": "Code", "تصفية المواد": "Filter subjects",
    "المحاضرات التي علّمتها": "Lectures you marked", "راجعها لاحقاً": "Review later",
    "تُحفظ على هذا الجهاز فقط.": "Saved on this device only.",
    "اضغط على اسم أستاذ لترى المواد التي يدرّسها في هذا الكورس.": "Select a professor to see the subjects they teach this semester.",
    "ثلاث خطوات من فتح الموقع إلى قراءة المحاضرة.": "Three steps from opening the site to reading a lecture.",
    "اختر المادة": "Pick a subject",
    "ابحث بالاسم أو اسم الأستاذ، أو صفِّ القائمة حسب النوع. واضغط على النجمة لتثبيت موادك المفضلة.": "Search by name or professor, or filter by type. Tap the star to pin your favorite subjects.",
    "افتح المحاضرة": "Open the lecture",
    "داخل المادة تجد المحاضرات مرتبة بالرقم. اضغط على الملف ليفتح في نافذة داخل الصفحة.": "Inside a subject, lectures are listed by number. Tap a file to open it in a window on the page.",
    "علّمها كمقروءة": "Mark it as read", "علّم كمقروءة": "Mark as read",
    "بعد القراءة اضغط": "After reading, tap", "، فيزيد شريط تقدمك في المادة وتعرف أين وصلت.": ", and your progress bar for the subject grows so you know where you are.",
    "للزائر: المفضلة والتقدم وتاريخ الامتحان محفوظة على هذا الجهاز فقط. بعد تسجيل الدخول تُزامَن مع حسابك فتجدها على أي جهاز.": "For visitors: favorites, progress and exam date are saved on this device only. After signing in they sync with your account, so you find them on any device.",
    "آخر الملفات المضافة": "Recently added files",
    "أحدث ما رُفع إلى الموقع، ليصلك الجديد دون أن تفتح كل مادة.": "The newest uploads, so you see what is new without opening every subject.",
    "هل هذا موقع رسمي من الجامعة؟": "Is this an official university site?",
    "لا. هو موقع غير رسمي أعدّه طالب لتجميع المواد في مكان واحد، وسيبقى التنويه في أعلى الصفحة حتى تؤكد الجامعة الموقع رسمياً.": "No. It is an unofficial site made by a student to gather materials in one place. The notice stays at the top until the university confirms the site.",
    "من أين تأتي الملفات ومن يرفعها؟": "Where do the files come from, and who uploads them?",
    "تُجمع الملفات من قنوات تلغرام، ويرفعها مُعدّ الموقع ومساعدان من الجامعة.": "Files are collected from Telegram channels and uploaded by the site's maker and two university assistants.",
    "كيف أفتح الملف من الآيباد أو الهاتف؟": "How do I open a file on an iPad or phone?",
    "اضغط على اسم الملف داخل المحاضرة، فيفتح في نافذة داخل الصفحة. ومن أعلى النافذة يمكنك فتحه في تبويب مستقل أو تنزيله.": "Tap the file name inside the lecture and it opens in a window on the page. From the top of that window you can open it in its own tab or download it.",
    "هل أحتاج إلى حساب أو تسجيل دخول؟": "Do I need an account or to sign in?",
    "لا يوجد تسجيل دخول حالياً. قد يتغير هذا لاحقاً إذا تقرر تقييد الوصول.": "There is no sign-in for now. This may change later if access is restricted.",
    "أين تُحفظ مفضلتي وتقدمي؟": "Where are my favorites and progress saved?",
    "للزائر: على هذا الجهاز وفي هذا المتصفح فقط، وتبدأ من جديد إن مسحت بيانات المتصفح. بعد تسجيل الدخول تُزامَن مع حسابك.": "For visitors: on this device and browser only; you start over if you clear browser data. After signing in they sync with your account.",
    "جاهز للمذاكرة؟": "Ready to study?", "اختر أول مادة وافتح محاضرتها.": "Pick your first subject and open its lecture.",
    "روابط سريعة": "Quick links", "مواد الكورس الثالث": "Semester 3 subjects",
    "لم تفتح أي مادة بعد. اختر مادة من القائمة وابدأ.": "You have not opened a subject yet. Pick one from the list to begin.",
    "اذهب إلى المواد": "Go to subjects", "تابع المادة": "Continue subject",
    "يوم واحد": "1 day", "يومان": "2 days", "باقي": "Remaining",
    "حدد التاريخ لتعرف كم يوم بقي.": "Set a date to see how many days are left.",
    "مضى موعد الامتحان.": "The exam date has passed.", "الامتحان اليوم، بالتوفيق.": "The exam is today. Good luck.",
    "مسح": "Clear", "تم مسح تاريخ الامتحان": "Exam date cleared", "تم حفظ تاريخ الامتحان": "Exam date saved",
    "الدرجة": "Grade", "نظري": "theory", "عملي": "practical",
    "إزالة من المفضلة:": "Remove from favorites:", "إضافة إلى المفضلة:": "Add to favorites:",
    "أُضيفت المادة إلى المفضلة": "Subject added to favorites", "أُزيلت المادة من المفضلة": "Subject removed from favorites",
    "قريباً": "Soon", "مقروءة": "read", "المحاضرات المطابقة": "Matching lectures",
    "لم تضف مواد إلى المفضلة بعد": "No favorites yet", "اضغط على النجمة في أي مادة لتظهر هنا.": "Tap the star on any subject to show it here.",
    "لا توجد مادة بهذا الاسم": "No subject with that name", "جرّب اسم المادة بالإنجليزية، أو اسم الأستاذ، أو رمز المادة.": "Try the subject name, the professor's name, or the subject code.",
    "النتائج:": "Results:", "الكل": "All", "المواد التي يدرّسها": "Subjects taught by", "إلغاء": "Cancel",
    /* الاختبارات التفاعلية وأسئلة السنوات السابقة والروابط */
    "الاختبارات وأسئلة السنوات السابقة": "Tests and past-year questions", "اختبارات وأسئلة سابقة": "Tests and past questions",
    "اختبار": "Quiz", "أسئلة": "Exam", "رابط": "Link", "ابدأ الاختبار": "Start the quiz", "فتح الأسئلة": "Open the questions", "فتح الرابط": "Open the link",
    "لم تُرفع ملفات بعد": "No files uploaded yet", "ستظهر هنا أحدث الملفات فور رفعها.": "The newest files will appear here as soon as they are uploaded.",
    "، موقع غير رسمي من إعداد طالب.": ", unofficial site made by a student.",
    "المادة": "Subject", "كل المواد": "All subjects", "فتح في تبويب": "Open in a tab", "تنزيل": "Download", "إغلاق": "Close",
    "عارض الملف": "File viewer", "إن لم يظهر الملف هنا، افتحه في تبويب مستقل.": "If the file does not show here, open it in its own tab.",
    "لم نجد هذه المادة": "Subject not found", "الرابط غير صحيح أو أن المادة غير موجودة": "The link is wrong or the subject does not exist",
    "الرابط غير صحيح أو أن الكورس غير موجود": "The link is wrong or the semester does not exist", "ارجع إلى الرئيسية واختر الكورس.": "Go back home and pick a semester.",
    "ارجع إلى كل المواد واختر المادة من القائمة.": "Go back to all subjects and pick one from the list.",
    "في المفضلة": "In favorites", "أضف إلى المفضلة": "Add to favorites", "شارك رابط المادة": "Share subject link",
    "تم نسخ رابط المادة": "Subject link copied", "انسخ الرابط من شريط العنوان": "Copy the link from the address bar",
    "رمز المادة": "Subject code", "درجة النظري": "Theory grade", "درجة العملي": "Practical grade", "الأستاذ": "Professor",
    "أنهيت كل محاضرات المادة": "You finished every lecture", "تقدمك محفوظ على هذا الجهاز": "Your progress is saved on this device",
    "المحاضرات": "Lectures", "لم تُرفع ملفات هذه المادة بعد": "No files for this subject yet", "ستظهر المحاضرات هنا فور رفعها.": "Lectures will appear here as soon as they are uploaded.",
    "النطق:": "Pronunciation:", "تمت القراءة": "Read", "تم تعليم المحاضرة كمقروءة": "Lecture marked as read", "أُزيل تعليم القراءة": "Read mark removed",
    "في قائمة المراجعة": "In review list", "أُضيفت المحاضرة إلى قائمة المراجعة": "Lecture added to review list", "أُزيلت من قائمة المراجعة": "Removed from review list",
    "فتح الملف": "Open file", "التنقل بين المواد": "Subject navigation", "المادة السابقة": "Previous subject", "المادة التالية": "Next subject",
    "التبديل إلى الوضع النهاري": "Switch to light mode", "التبديل إلى الوضع الليلي": "Switch to dark mode",
    "نظرة عامة على الجهاز المناعي": "Overview of the immune system",
    "المحاضرات التي علّمتها \"راجعها لاحقاً\". تُحفظ على هذا الجهاز فقط.": "Lectures you marked \"Review later\". Saved on this device only.",
    "بعد القراءة اضغط \"علّم كمقروءة\"، فيزيد شريط تقدمك في المادة وتعرف أين وصلت.": "After reading, tap \"Mark as read\" and the subject's progress bar grows, so you know where you are.",
    "جارٍ تحميل الملف…": "Loading file…",
    "الملف غير متاح حالياً": "This file is not available right now",
    "تعذّر تحميل بيانات المواد. حدّث الصفحة، وإن استمر الخطأ فأبلغ مُعدّ الموقع.": "Could not load the subject data. Refresh the page; if it keeps happening, tell the site's maker.",
    "وضع الدراسة": "Study mode",
    "ذاكرها خطوة بخطوة": "Study it step by step",
    "الموضوع": "Topic",
    "السؤال": "Question",
    "المواضيع": "Topics",
    "الكلمات الصعبة ونطقها": "Hard words and how to say them",
    "حيلة الحفظ": "Memory trick",
    "ابدأ الاختبار القصير": "Start the short quiz",
    "السابق": "Previous",
    "السؤال التالي": "Next question",
    "الموضوع التالي": "Next topic",
    "عرض النتيجة": "See the result",
    "إجابة صحيحة": "Correct answer",
    "إجابة خاطئة": "Wrong answer",
    "نتيجتك": "Your result",
    "الحد الأدنى للنجاح": "Minimum to pass",
    "أحسنت! أتممت المحاضرة بنتيجة جيدة.": "Well done! You completed the lecture with a good score.",
    "لم تجب عن كل الأسئلة بعد. أكمل المواضيع المتبقية.": "You have not answered every question yet. Finish the remaining topics.",
    "لم تبلغ نسبة النجاح بعد. راجع المواضيع ثم أعد الأسئلة التي أخطأت فيها.": "You have not reached the pass mark yet. Review the topics, then redo the questions you missed.",
    "الأسئلة التي أخطأت فيها": "Questions you missed",
    "راجع الموضوع": "Review the topic",
    "أعد الأسئلة التي أخطأت فيها": "Redo the questions you missed",
    "ابدأ من جديد": "Start over",
    "بدأت من جديد": "Started over",
    "ارجع إلى المادة": "Back to the subject",
    "ملف المحاضرة": "Lecture files",
    "إعادة الأخطاء": "Redoing missed questions",
    "جارٍ تحميل محتوى الدراسة…": "Loading the study content…",
    "اسأل عن هذه المحاضرة": "Ask about this lecture",
    "الإجابات من نص المحاضرة، وقد تخطئ. راجع الملف للتأكد.": "Answers come from the lecture text and may be wrong. Check the file to be sure.",
    "اكتب سؤالك": "Type your question",
    "إرسال": "Send",
    "جارٍ التفكير…": "Thinking…",
    "وصلت للحد اليومي من الأسئلة، عد غداً.": "You reached today's question limit. Come back tomorrow.",
    "تعذر الاتصال، تحقق من الإنترنت.": "Could not connect. Check your internet.",
    "حدث خطأ، حاول مرة أخرى.": "Something went wrong. Please try again.",
    "تعذّر تحميل محتوى الدراسة. حدّث الصفحة، وإن استمر الخطأ فأبلغ مُعدّ الموقع.": "Could not load the study content. Refresh the page; if it keeps happening, tell the site's maker.",
    "وضع الدراسة غير جاهز": "Study mode is not ready",
    "الرابط غير صحيح أو أن وضع الدراسة غير جاهز لهذه المحاضرة.": "The link is wrong or study mode is not ready for this lecture yet.",
    "تسجيل الدخول": "Log in",
    "إنشاء حساب": "Create account",
    "حسابي": "My account",
    "اسمك": "Your name",
    "البريد الإلكتروني": "Email",
    "كلمة المرور": "Password",
    "رمز الدعوة (إن طُلب)": "Invite code (if required)",
    "دخول": "Log in",
    "خروج": "Log out",
    "العودة إلى الموقع": "Back to the site",
    "نوع العملية": "Action",
    "8 أحرف على الأقل.": "At least 8 characters.",
    "أنت مسجّل الدخول باسم": "You are logged in as",
    "متابعة إلى الموقع": "Continue to the site",
    "إدارة الحسابات": "Manage accounts",
    "حسابك يحفظ مفضلتك وتقدمك وتاريخ الامتحان، فتجدها على أي جهاز.": "Your account saves your favorites, progress and exam date, so you find them on any device.",
    "البريد الإلكتروني أو كلمة المرور غير صحيحة.": "The email or password is incorrect.",
    "محاولات كثيرة. حاول بعد 15 دقيقة.": "Too many attempts. Try again in 15 minutes.",
    "هذا البريد مسجّل من قبل. جرّب تسجيل الدخول.": "This email is already registered. Try logging in.",
    "اكتب بريداً إلكترونياً صحيحاً.": "Enter a valid email address.",
    "اكتب اسمك.": "Enter your name.",
    "كلمة المرور يجب ألا تقل عن 8 أحرف.": "The password must be at least 8 characters.",
    "رمز الدعوة غير صحيح.": "The invite code is incorrect.",
    "تسجيل الدخول غير مفعّل بعد.": "Login is not enabled yet.",
    "هذه الصفحة تحتاج إلى تفعيل JavaScript.": "This page needs JavaScript enabled.",
    "التسجيل اختياري. بحساب تُحفظ مفضلتك وتقدمك وتاريخ الامتحان على الخادم فتجدها على أي جهاز، وبدونه تبقى محفوظة على هذا الجهاز فقط.": "Registration is optional. With an account, your favorites, progress and exam date are saved on the server so you find them on any device; without one they stay on this device only."
  };
  

  var D = lang === "en" ? EN : {};

  // أسماء المواد والأقسام من البيانات نفسها. 
  try {
    COURSES.forEach(function (c) {
      if (!c.nameAr) return;
      if (lang === "en") D[c.nameAr] = c.name;
      ;
    });
    if (lang === "en") {
      CATEGORIES.forEach(function (c) { if (c.nameEn) D[c.name] = c.nameEn; });
      SEMESTERS.forEach(function (s) { if (s.nameEn) D[s.name] = s.nameEn; });
    }
  } catch (e) {}

  var KEYS = Object.keys(D).sort(function (a, b) { return b.length - a.length; });
  var AR = /[\u0600-\u06FF]/;

  function n(x, one, many) { return x + " " + (+x === 1 ? one : many); }
  var W = { subj: ["subject", "subjects"], lec: ["lecture", "lectures"], file: ["file", "files"], day: ["day", "days"],
        of: " of ", read: " read", sep: ", ", grade: "Grade", th: "theory", pr: "practical", results: "Results: ",
        readOf: function (a, b, c) { return "Read " + a + " of " + b + (c ? ", " + c : ""); } };
  var RX = [
    [/^مادة واحدة$/, function () { return n(1, W.subj[0], W.subj[1]); }],
    [/^مادتان$/, function () { return n(2, W.subj[0], W.subj[1]); }],
    [/^(\d+) (?:مواد|مادة)$/, function (m) { return n(m[1], W.subj[0], W.subj[1]); }],
    [/^محاضرة واحدة$/, function () { return n(1, W.lec[0], W.lec[1]); }],
    [/^محاضرت(?:ان|ين)$/, function () { return n(2, W.lec[0], W.lec[1]); }],
    [/^(\d+) (?:محاضرات|محاضرة)$/, function (m) { return n(m[1], W.lec[0], W.lec[1]); }],
    [/^ملف واحد$/, function () { return n(1, W.file[0], W.file[1]); }],
    [/^ملفان$/, function () { return n(2, W.file[0], W.file[1]); }],
    [/^(\d+) (?:ملفات|ملفاً)$/, function (m) { return n(m[1], W.file[0], W.file[1]); }],
    [/^(\d+) (?:أيام|يوماً)$/, function (m) { return n(m[1], W.day[0], W.day[1]); }],
    [/^(\d+) من (\d+) مقروءة$/, function (m) { return m[1] + W.of + m[2] + W.read; }],
    [/^قرأت (\d+) من (.+?)(?:، (.+))?$/, function (m) { return W.readOf(m[1], tr(m[2]), m[3] ? tr(m[3]) : ""); }],
    [/^الدرجة ([\d.]+) \(نظري ([\d.]+)، عملي ([\d.]+)\)$/, function (m) { return W.grade + " " + m[1] + " (" + W.th + " " + m[2] + W.sep + W.pr + " " + m[3] + ")"; }],
    [/^الدرجة ([\d.]+)$/, function (m) { return W.grade + " " + m[1]; }],
    [/^النتائج: (.+)$/, function (m) { return W.results + m[1].split("، ").map(tr).join(W.sep); }],
    [/^النطق: (.+)$/, function (m) { return ("Pronunciation: " + m[1]); }],
    [/^(.+) \| دفعتنا$/, function (m) { return tr(m[1]) + " | دفعتنا"; }]
  ];

  function tr(str) {
    if (lang === "ar" || !str || !AR.test(str)) return str;
    var lead = str.match(/^\s*/)[0], tail = str.match(/\s*$/)[0], core = str.trim();
    var out = D[core];
    if (out === undefined) {
      for (var i = 0; i < RX.length; i++) {
        var m = core.match(RX[i][0]);
        if (m) { out = RX[i][1](m); break; }
      }
    }
    if (out === undefined) {
      out = core;
      KEYS.forEach(function (k) { if (out.indexOf(k) !== -1) out = out.split(k).join(D[k]); });
      out = out.replace(/،/g, ",").replace(/؟/g, "?");
    }
    return lead + out + tail;
  }

  // يُحفظ ما تُرجم حتى لا يُترجم مرة ثانية (مهم للفارسية لأنها بنفس الحروف)
  var done = typeof WeakMap === "function" ? new WeakMap() : null;
  var ATTRS = ["aria-label", "placeholder", "title", "alt"];
  function node(x) {
    if (x.nodeType === 3) {
      var p = x.parentNode;
      if (!p || p.nodeName === "SCRIPT" || p.nodeName === "STYLE" || (p.closest && p.closest("[data-i18n-skip]"))) return;
      if (done && done.get(x) === x.nodeValue) return;
      if (AR.test(x.nodeValue)) { var v = tr(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; }
      if (done) done.set(x, x.nodeValue);
    } else if (x.nodeType === 1) {
      if (x.hasAttribute("data-i18n-skip")) return;
      ATTRS.forEach(function (a) {
        if (!x.hasAttribute(a)) return;
        var v = x.getAttribute(a), key = "i18n" + a;
        if (x[key] === v) return;
        if (AR.test(v)) { v = tr(v); x.setAttribute(a, v); }
        x[key] = v;
      });
      for (var c = x.firstChild; c; c = c.nextSibling) node(c);
    }
  }

  I18N.t = tr;
  I18N.set = function (l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    location.reload();
  };
  I18N.apply = function () {
    var root = document.documentElement;
    root.lang = lang;
    root.dir = LANGS[lang];
    if (lang === "ar") return;
    node(document.body);
    document.title = tr(document.title);
    var md = document.querySelector('meta[name="description"]');
    if (md) md.content = tr(md.content);
    if (window.MutationObserver) {
      new MutationObserver(function (list) {
        list.forEach(function (r) {
          if (r.type === "characterData") node(r.target);
          else r.addedNodes.forEach(node);
        });
        document.title = tr(document.title);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  };
})();
