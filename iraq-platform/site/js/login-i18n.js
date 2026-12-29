/* i18n.js — عربي (الأصل) + English. النص العربي في الصفحة هو المفتاح.
   اللغة محفوظة في localStorage بالمفتاح ms.lang (نفس مفتاح الموقع الأصلي، فتنتقل معه عند الدمج). */
(function () {
  "use strict";
  var KEY = "ms.lang", DIR = { ar: "rtl", en: "ltr" }, lang = "ar";
  try { var s = JSON.parse(localStorage.getItem(KEY)); if (DIR[s]) lang = s; } catch (e) {}

  var EN = {
    "آخر تحديث: 23 ديسمبر 2026": "Last updated: December 23, 2026",
    "عند الدخول بحساب Google نحصل على اسمك وبريدك الإلكتروني فقط. ونحفظ ما تفعله داخل الموقع: المواد المفضلة، والمحاضرات التي قرأتها، وتقدمك في وضع الدراسة، وتاريخ امتحانك، ومهامك في مخطط الدراسة وإعدادات مؤقت التركيز.": "When you sign in with Google we receive only your name and email. We also save what you do on the site: favorite subjects, lectures you have read, your study mode progress, your exam date, your study planner tasks and your focus timer settings.",
    "الدخول بكلمة مرور": "Signing in with a password",
    "إن اخترت اسم مستخدم وكلمة مرور نحفظ الاسم أو البريد الذي كتبته، ونحفظ كلمة المرور مشفّرة بطريقة لا يمكن عكسها (تجزئة)، فلا يعرفها أحد حتى المشرف. لا نتحقق من البريد ولا نرسل إليه. إن نسيتها يعطيك المشرف العام كلمة مؤقتة تغيّرها عند أول دخول.": "If you choose a username and password, we save the name or email you typed and only a one-way hash of the password, so nobody can read it, not even an administrator. We do not verify the email or write to it. If you forget the password, the platform administrator gives you a temporary one that you change at your first sign-in.",
    "ملفاتك الخاصة ودفاترك": "Your private files and notebooks",
    "الملفات والدفاتر التي تضيفها في «دفتري» لك وحدك، ولا تظهر لزملائك ولا في مواد القسم. تُحذف حين تحذفها أو تحذف حسابك.": "Files and notebooks you add in “My notebook” are yours alone. They are not shown to classmates or in department subjects. They are erased when you delete them or your account.",
    "البلاغات عن مشكلة": "Problem reports",
    "إن أرسلت بلاغاً عن مشكلة نحفظ نصه ووسيلة التواصل إن كتبتها ونوع المتصفح، ويقرؤه مشرفو المنصة، ويقرأ ممثلك بلاغات المحتوى في نطاقه بلا اسمك ولا وسيلة التواصل.": "If you send a problem report we store its text, the contact detail if you wrote one, and your browser type. Platform admins read it; your representative reads content reports in their scope without your name or contact.",
    "وقت استعمالك": "Your usage time",
    "نحفظ لصاحب الحساب عدد الثواني في اليوم على المنصة وفي الدراسة لتراها في ملفك الشخصي. لا نسجّل الصفحات التي فتحتها.": "For signed-in students we save the number of seconds per day on the platform and studying, so you can see them in your profile. We do not record which pages you opened.",
    "درجاتي الجامعية": "University grades",
    "إن استعملت كليتك هذه الخدمة نحفظ كشف الدرجات الذي يرفعه مسؤول القسم أو الكلية: الاسم والمواد والدرجات. لا نحفظ رقمك الجامعي نفسه، بل بصمة مشفّرة منه لمطابقته، ووقت محاولات إدخاله. ترى أنت درجاتك فقط، ويراها المسؤول الذي يدير الكشف. لا تُعرض أوائل المرحلة إلا إذا فعّل المسؤول ذلك للكشف. عند حذف حسابك يُفك ربطه بالكشف، ويبقى الكشف لدى القسم حتى يحذفه المسؤول.": "If your college uses this service we save the grade sheet uploaded by department or college staff: name, subjects and grades. We do not save your student number itself, only a keyed fingerprint used for matching, and the times you tried to enter it. You see only your own grades, and so does the staff member who manages the sheet. The top students are shown only if staff turn that on for a sheet. Deleting your account unlinks it from the sheet, and the sheet stays with the department until staff delete it.",
    "بوت تلغرام": "Telegram bot",
    "إن رُبطت مجموعة تلغرام بمرحلتك يستقبل البوت ملفات PDF المرسلة فيها، ونحفظ الملف واسمه واسم مرسله في تلغرام ومعرّف المجموعة. لا نحفظ رسائل المجموعة النصية. ومن يربط حسابه من المسؤولين نحفظ معرّفه واسمه في تلغرام، ونمسحهما عند حذف حسابه.": "If a Telegram group is linked to your stage, the bot receives the PDF files sent there and we save the file, its name, the sender’s Telegram name and the group’s ID. We do not save the group’s text messages. For staff who link their account we save their Telegram ID and name, and erase them when the account is deleted.",
    "الإشعارات": "Notifications",
    "إن فعّلت الإشعارات نحفظ عنوان الإرسال الذي يعطيه متصفحك واختياراتك لأنواعها. تمر الإشعارات عبر خدمة شركة المتصفح (مثل Google أو Apple) مشفّرة. يتوقف الإرسال إلى الجهاز عند الخروج.": "If you turn on notifications we save the delivery address your browser provides and the types you chose. They pass encrypted through the browser maker’s service (such as Google or Apple). Sending to a device stops when you sign out.",
    "الإبلاغ عن مشكلة": "Problem reports",
    "إن أبلغت عن مشكلة نحفظ ما كتبته ووسيلة التواصل إن أضفتها، والصفحة ونوع المتصفح ليُعالجها المسؤولون.": "If you report a problem we save what you wrote, any contact you added, the page and your browser type so staff can fix it.",
    "نستخدم ملف تعريف ارتباط (Cookie) واحداً لإبقائك مسجلاً للدخول. لا نستخدم ملفات تتبّع للإعلانات. ولمنع تخمين كلمات المرور نحفظ مؤقتاً رمزاً مجزّأً مشتقاً من عنوان الشبكة وعدد المحاولات.": "We use a single cookie to keep you signed in. We do not use advertising trackers. To stop password guessing we temporarily keep a hashed code derived from the network address and the number of attempts.",
    "نحفظ الجامعة والكلية والقسم والمرحلة التي تختارها، واسم المستخدم والاسم الظاهر والصورة إن وضعتها. ونحفظ نتائجك في بنك الأسئلة وتقدمك في مختبر التشريح إن استخدمتهما.": "We save the university, college, department and stage you choose, and your username, display name and photo if you add them. We also save your question bank results and anatomy lab progress if you use them.",
    "رسائلك الخاصة يراها طرفا المحادثة فقط. لا يقرأ المشرف نص رسالة خاصة إلا إذا أبلغ عنها أحد الطرفين، وعندها تُحفظ نسخة منها للمراجعة. إذا حذفت رسالة يُمسح نصها. والصور والملفات والتسجيلات الصوتية التي ترسلها يراها أعضاء المحادثة فقط.": "Only the two people in a conversation see private messages. An administrator reads a private message only if one of the two reports it, and a copy is then kept for review. Deleting a message erases its text. Photos, files and voice recordings you send are visible only to members of that conversation.",
    "يمكنك حذف حسابك بنفسك من «الملف الشخصي» ثم «الدخول والأمان»، ونطلب كلمة المرور إن كان دخولك بها، أو بمراسلة مشرف المنصة. تُمسح مفضلتك وتقدمك وملاحظاتك وملفاتك الخاصة واسم المستخدم ووقت استعمالك ومحادثات المساعد الذكي وأخطاؤك المحفوظة ونص رسائلك الخاصة ونتائج بنك الأسئلة وتقدم التشريح، وتُخفى رسائلك في الدردشة ويُجهَّل حسابك. قد نحتفظ بنسخة من الرسائل المبلَّغ عنها لأغراض الإشراف.": "You can delete your account yourself from “Profile”, then “Sign-in and security” (we ask for the password if you sign in with one), or by contacting the platform administrator. Your favorites, progress, notes, private files, username, usage time, assistant conversations and saved mistakes, private message text, question bank results and anatomy progress are erased, your chat messages are hidden and your account is anonymized. We may keep a copy of reported messages for moderation.",
    "الجهاز المشترك": "Shared devices",
    "عند الخروج تُخفى بياناتك عن الصفحات في هذا الجهاز، وما لم يصل بعد إلى حسابك يبقى محفوظاً في المتصفح باسم حسابك حتى تعود. على جهاز لا تملكه امسح بيانات المتصفح أيضاً.": "When you sign out, your data no longer appears on this device. Anything not yet sent to your account stays in the browser under your account until you return. On a device you do not own, clear the browser data as well.",
    "الدخول اختياري، بحساب Google أو باسم مستخدم وكلمة مرور. أنت مسؤول عن حسابك وعن حفظ كلمتك، ولا تنتحل اسم غيرك. نحتفظ بحق إيقاف أي حساب يسيء استخدام المنصة.": "Signing in is optional, with Google or with a username and password. You are responsible for your account and for keeping your password safe, and you must not impersonate anyone. We may suspend any account that abuses the platform.",
    "الدخول باسم مستخدم وكلمة مرور": "Sign in with a username and password",
    "دخول أو حساب جديد": "Sign in or new account",
    "لديّ حساب": "I have an account",
    "حساب جديد": "New account",
    "الاسم": "Name",
    "اسم المستخدم أو البريد": "Username or email",
    "كلمة المرور": "Password",
    "إظهار": "Show",
    "إخفاء": "Hide",
    "دخول": "Sign in",
    "إنشاء حساب": "Create account",
    "8 أحرف على الأقل. احفظها جيداً: لا نرسل رسائل استعادة بالبريد.": "At least 8 characters. Keep it safe: we do not send recovery emails.",
    "نسيت كلمة المرور؟": "Forgot your password?",
    "نحفظ اسمك وما تفعله داخل المنصة لتجده على أي جهاز، ولا نبيع بياناتك.": "We save your name and what you do on the platform so you find it on any device. We never sell your data.",
    "اكتب اسم مستخدم من 3 إلى 30 حرفاً إنجليزياً أو رقماً يبدأ بحرف، أو بريداً صحيحاً.": "Enter a username of 3 to 30 English letters or digits starting with a letter, or a valid email.",
    "كلمة المرور قصيرة (8 أحرف على الأقل).": "The password is too short (at least 8 characters).",
    "كلمة المرور سهلة التخمين. اختر غيرها.": "This password is easy to guess. Choose another.",
    "اكتب اسمك.": "Enter your name.",
    "لا يمكن استعمال هذا الاسم أو البريد. اختر غيره، أو ادخل بحساب Google إن كان حسابك عبره.": "This name or email cannot be used. Choose another, or use Google if that is how you signed up.",
    "اسم المستخدم أو كلمة المرور غير صحيحة.": "Wrong username or password.",
    "محاولات كثيرة. حاول بعد ربع ساعة.": "Too many attempts. Try again in 15 minutes.",
    "اكتب اسم المستخدم أو البريد.": "Enter your username or email.",
    "اكتب كلمة المرور.": "Enter your password.",
    "الملف الشخصي": "Profile",
    "سيُحذف حسابك وكل بياناتك (المفضلة، التقدم، ملاحظات PDF، ملفاتك الخاصة، محادثات المرشد) نهائياً ولا يمكن التراجع. متابعة؟": "Your account and all your data (favorites, progress, PDF notes, private files, assistant chats) will be deleted for good. This cannot be undone. Continue?",
    "الرئيسية": "Home", "الجامعات": "Universities", "المميزات": "Features", "المواد الدراسية": "Subjects", "عن المنصة": "About",
    "العودة إلى الموقع ←": "← Back to the site", "العودة إلى تسجيل الدخول ←": "← Back to login",
    "رحلتك الأولى نحو": "Your first step toward", "تعلم أكثر تنظيماً": "more organized learning",
    "المحاضرات": "Lectures", "جميع المواد": "All subjects", "وضع الدراسة": "Study mode", "ذاكر خطوة بخطوة": "Study step by step",
    "المفضلة": "Favorites", "احفظ موادك": "Save your subjects", "تتبع التقدم": "Track progress", "راقب تطورك": "Watch your growth",
    "أهلاً بك في": "Welcome to", "سجّل دخولك لتحفظ تفضيلاتك وتقدمك على أي جهاز، أو تصفح الموقع كزائر.": "Log in to keep your preferences and progress on any device, or browse the site as a guest.",
    "الدخول بحساب Google": "Continue with Google", "أو": "or", "المتابعة كزائر": "Continue as guest",
    "بياناتك آمنة": "Your data is safe", "نحفظ اسمك وبريدك ومفضلتك وتقدمك فقط، ولا نطلب منك أي معلومات حساسة.": "We only keep your name, email, favorites and progress, and never ask for sensitive information.",
    "بالدخول إلى المنصة أنت توافق على": "By entering the platform you agree to the", "سياسة الخصوصية": "Privacy Policy", "و": " and ", "شروط الاستخدام": "Terms of Use",
    "مبنى الجامعة": "University building",
    "سياسة الخصوصية | دفعتنا": "Privacy Policy | دفعتنا", "شروط الاستخدام | دفعتنا": "Terms of Use | دفعتنا", "آخر تحديث: 18 أكتوبر 2026": "Last updated: October 18, 2026",
    "آخر تحديث: 18 ديسمبر 2026": "Last updated: December 18, 2026",
    "ملفك الدراسي": "Your study profile",
    "نحفظ الجامعة والكلية والقسم والمرحلة التي تختارها، والاسم الظاهر والصورة إن وضعتهما. ونحفظ نتائجك في بنك الأسئلة وتقدمك في مختبر التشريح إن استخدمتهما.": "We save the university, college, department and stage you choose, and the display name and photo if you add them. We also save your question bank results and anatomy lab progress if you use them.",
    "المكالمات والفيديو والملفات في الدردشة": "Calls, video and files in chat",
    "المكالمة الصوتية أو المرئية تكون بين طرفي المحادثة الخاصة فقط، ولا تعمل إلا بعد أن يردّ عليك الطرف الآخر. الصوت والصورة ينتقلان بين الجهازين مباشرة ولا نسجلهما، ولذلك قد يعرف كل طرف عنوان الشبكة (IP) للآخر. تساعد خوادم STUN من Cloudflare وGoogle الجهازين على الاتصال. نحفظ من اتصل بمن ووقت الاتصال، ونمسح بيانات الشبكة عند انتهائه. الفيديو والملفات التي ترسلها تُحفظ في تخزين Cloudflare، ويراها من يرى المحادثة، ومن يراجع البلاغ إن أُبلغ عنها، وتُحذف حين تحذف رسالتها أو حسابك.": "A voice or video call is only between the two people in a private chat, and works only after the other person has replied to you. Audio and video travel directly between the two devices and we don't record them, so each side may learn the other's network (IP) address. STUN servers from Cloudflare and Google help the two devices connect. We store who called whom and when, and erase the network data when the call ends. Videos and files you send are kept in Cloudflare storage, are seen by those who can see the chat, and by whoever reviews a report if reported, and are deleted when you delete their message or your account.",
    "الرسائل الخاصة": "Private messages",
    "رسائلك الخاصة يراها طرفا المحادثة فقط. لا يقرأ المشرف نص رسالة خاصة إلا إذا أبلغ عنها أحد الطرفين، وعندها تُحفظ نسخة منها للمراجعة. إذا حذفت رسالة يُمسح نصها.": "Only the two people in a conversation see private messages. An administrator reads a private message only if one of the two reports it, and a copy is then kept for review. Deleting a message erases its text.",
    "تحويل ملفات Office عند الرفع": "Converting Office files on upload",
    "هذه الميزة متوقفة ما لم يفعّلها مشرف المنصة. عندها يستطيع من يرفع المحاضرات (الممثل والمساعدون والمشرفون) أن يحوّل ملف Word أو PowerPoint أو Excel إلى PDF عبر حسابه هو في Google Drive، بعد أن يضغط زر التحويل ويوافق بنفسه. يُرسَل الملف من متصفحه إلى Google مباشرة، ولا يصل الموقع إلا إلى الملف الذي رفعه لهذا التحويل، ثم يطلب حذفه من Drive، ولا يحفظ إذن الوصول. الصور وملفات PDF تُجهَّز وتُفحص داخل المتصفح ولا تُرسَل إلى Google.": "This feature is off unless the platform admin turns it on. Then people who upload lectures (representatives, helpers and admins) can convert a Word, PowerPoint or Excel file to PDF through their own Google Drive, after pressing the convert button and agreeing. The file goes from their browser straight to Google; the site can reach only the file it uploaded for this conversion, then asks Drive to delete it, and does not store the access permission. Images and PDF files are prepared and checked inside the browser and are not sent to Google.",
    "من يرى بياناتك": "Who sees your data",
    "يرى زملاء مرحلتك اسمك ورسائلك في دردشة المرحلة. ويرى ممثلو مرحلتك وقسمك ومشرفو المنصة اسمك وبريدك ليؤكدوا انضمامك ويديروا الدردشة، وآخر يوم استعملت فيه الموقع. لا تظهر بياناتك للزوار.": "Students in your stage see your name and messages in the stage chat. Your stage and department representatives and the platform administrators see your name and email to confirm your membership and manage the chat; they also see the last day you used the site. Visitors do not see your data.",
    "مدة الحفظ": "How long we keep it",
    "تبقى بياناتك ما دام حسابك قائماً. تنتهي جلسة الدخول بعد 30 يوماً. تبقى نسخة من رسائل الدردشة المحذوفة أو المبلَّغ عنها لأغراض الإشراف. وتحتفظ Cloudflare بنسخ احتياطية لقاعدة البيانات مدة أقصاها 30 يوماً.": "Your data stays while your account exists. A sign-in session ends after 30 days. A copy of deleted or reported chat messages is kept for moderation. Cloudflare keeps database backups for up to 30 days.",
    "يمكنك حذف حسابك بنفسك من صفحة الحساب (زر «حذف حسابي وبياناتي») أو بمراسلة مشرف الموقع. تُمسح مفضلتك وتقدمك وملاحظاتك ومحادثات المرشد ونص رسائلك الخاصة ونتائج بنك الأسئلة وتقدم التشريح، وتُخفى رسائلك في الدردشة ويُجهَّل حسابك. قد نحتفظ بنسخة من الرسائل المبلَّغ عنها لأغراض الإشراف.": "You can delete your account yourself from the account page (the “Delete my account and data” button) or by contacting the site administrator. Your favorites, progress, notes, assistant conversations, private message text, question bank results and anatomy progress are erased, your chat messages are hidden and your account is anonymized. We may keep a copy of reported messages for moderation.",
    "ما ترفعه": "What you upload",
    "ارفع فقط ملفات تملك حق نشرها أو لديك إذن بمشاركتها. الملف الذي يرفعه غير الممثل يراجعه ممثل القسم قبل ظهوره للطلاب، ويحق للممثل أو المشرف حذف أي ملف. وإن رأيت ملفاً لا يحق نشره فاستخدم زر «إبلاغ» في صفحة المادة.": "Upload only files you have the right to publish or permission to share. A file uploaded by someone who is not a representative is reviewed by the department representative before students see it, and a representative or administrator may remove any file. If you see a file that should not be published, use the “Report” button on the subject page.",
    "الدردشة والرسائل الخاصة": "Chat and private messages",
    "احترم زملاءك: لا إساءة ولا تحرّش ولا نشر لبيانات غيرك. يمكنك حظر أي شخص أو الإبلاغ عن رسالته. يحق للممثل والمشرف حذف الرسائل المخالفة وإيقاف الحساب المخالف.": "Respect other students: no abuse, harassment, or sharing other people’s data. You can block anyone or report a message. Representatives and administrators may delete violating messages and suspend the account.",
    "المرشد الذكي": "AI study assistant",
    "إجابات المرشد الذكي مولّدة آلياً وقد تخطئ. راجع ملف المحاضرة نفسه قبل الاعتماد عليها.": "The AI assistant’s answers are generated automatically and may be wrong. Check the lecture file itself before relying on them.",
    "ما الذي نحفظه أيضاً": "What else we save",
    "ملاحظاتك على ملفات PDF (حتى 5 ميغابايت للملف و20 ميغابايت للصور)، ومحادثاتك مع المساعد الذكي (تراها وحدك، وتحذفها متى شئت)، وتقييمك لأجوبته، وأسئلة الاختبارات التي أخطأت فيها لتراجعها، ورسائلك في دردشة مجموعة مرحلتك (يراها أعضاء المجموعة والمشرفون). تُفهرَس محاضرات القسم المرفوعة نصياً ليبحث فيها المساعد الذكي لطلاب مرحلتها. ملفاتك الخاصة لا تُفهرَس.": "Your notes on PDF files (up to 5 MB per file and 20 MB for images), your conversations with the AI assistant (only you see them and you can delete them at any time), your ratings of its answers, the quiz questions you got wrong so you can review them, and your messages in your stage group chat (seen by group members and administrators). Uploaded department lectures are indexed as text so the AI assistant can search them for students of that stage. Your private files are not indexed.",
    "مزوّدو الذكاء الاصطناعي": "AI providers",
    "الترجمة في قارئ الملفات": "Translation in the file reader",
    "الترجمة من الإنجليزية إلى العربية تجري على جهازك: يُنزَّل المترجم من الموقع نفسه مرة واحدة بعد أن تضغط زر التنزيل، ويبقى محفوظاً في المتصفح، ولا يُرسَل النص. أما «ترجمة عبر الإنترنت» والترجمة من العربية إلى الإنجليزية فترسلان النص المحدد وحده إلى خادم المنصة (Cloudflare Workers AI) ولا نحفظه. قاموس المصطلحات الطبية لا ينزّله إلا طلاب الطب المؤكَّدون.": "English to Arabic translation runs on your device: the translator is downloaded from this site once, after you press the download button, and stays in the browser; the text is not sent. “Translate online” and Arabic to English send only the selected text to the platform server (Cloudflare Workers AI), which does not keep it. Only confirmed medicine students download the medical terms dictionary.",
    "عند استخدام المساعد الذكي يُرسَل إلى نموذج ذكاء اصطناعي: سؤالك وآخر المحادثة، والمقاطع ذات الصلة من المحاضرة أو من ملفك الخاص إن سألت عنه، والصورة إن أرفقتها (لا نحفظها)، ومعلومات دراستك التي يحتاجها الجواب (قسمك ومرحلتك وموادك وجدولك وامتحاناتك وتقدمك ومخططك والدرجات التي كتبتها بنفسك). المزوّد Cloudflare Workers AI افتراضياً، أو Google Gemini أو Groq أو OpenRouter إن فُعّلت على الخادم. وقد تُرسَل كلمات بحث إلى ويكيبيديا. لا نرسل اسمك أو بريدك مع الطلب.": "When you use the AI assistant, an AI model receives your question and the recent conversation, the relevant parts of the lecture or of your private file if you ask about it, an image if you attach one (we do not keep it), and the study details the answer needs (your department, stage, subjects, timetable, exams, progress, planner and the grades you typed yourself). The provider is Cloudflare Workers AI by default, or Google Gemini, Groq or OpenRouter if enabled on the server. Search words may also be sent to Wikipedia. We do not send your name or email with the request.",
    "حدود المساعد والملفات المصوّرة": "Assistant limits and scanned files",
    "نعدّ طلبات المساعد إلى كل مزوّد يومياً أعداداً مجمّعة بلا أسماء. إن طلبت زيادة حد أسئلتك نحفظ الطلب وقرار المشرف، وإن ضبط لك المشرف حداً خاصاً نحفظه في حسابك. ولمشرف المنصة، إن فُعّلت الخدمة على الخادم، أن يرسل ملف محاضرة مصوّراً من ملفات القسم (لا ملفاتك الخاصة) إلى Google Gemini ليقرأ نصه، ولا يدخل النص بحث المساعد إلا بعد أن يراجعه.": "We count the assistant's requests to each provider per day as totals without names. If you ask for a higher question limit we store the request and the admin's decision, and if an admin sets a personal limit for you we store it with your account. If the service is enabled on the server, a platform admin may send a scanned lecture file from the department's files (never your private files) to Google Gemini to read its text; the text enters the assistant's search only after the admin reviews it.",
    "ما الذي نجمعه": "What we collect", "عند الدخول بحساب Google نحصل على اسمك وبريدك الإلكتروني فقط. ونحفظ ما تفعله داخل الموقع: المواد المفضلة، والمحاضرات التي قرأتها، وتقدمك في وضع الدراسة، وتاريخ امتحانك إن أدخلته.": "When you sign in with Google we receive only your name and email. We also save what you do on the site: favorite subjects, lectures you have read, your study mode progress, and your exam date if you entered it.",
    "ما الذي لا نجمعه": "What we do not collect", "لا نطلب كلمة مرور حسابك في Google، ولا نصل إلى بريدك أو ملفاتك أو جهات اتصالك، ولا نطلب أي معلومات طبية أو مالية.": "We never ask for your Google password, never access your email, files or contacts, and never ask for medical or financial information.",
    "لماذا نحفظها": "Why we keep it", "لتجد مفضلتك وتقدمك على أي جهاز تدخل منه، ولإدارة الحسابات (مثل إيقاف حساب أساء الاستخدام).": "So you find your favorites and progress on any device you sign in from, and to manage accounts (for example, suspending an account that abuses the platform).",
    "أين تُحفظ": "Where it is stored", "على خوادم Cloudflare التي يعمل عليها الموقع. لا نبيع بياناتك ولا نشاركها مع أي جهة إعلانية.": "On the Cloudflare servers that run the site. We do not sell your data or share it with advertisers.",
    "الزائر": "Guests", "إن تابعت كزائر فلا ننشئ لك حساباً، وتبقى مفضلتك وتقدمك على جهازك فقط.": "If you continue as a guest we do not create an account, and your favorites and progress stay on your device only.",
    "الجلسة": "Session", "نستخدم ملف تعريف ارتباط (Cookie) واحداً لإبقائك مسجلاً للدخول. لا نستخدم ملفات تتبّع للإعلانات.": "We use a single cookie to keep you signed in. We do not use advertising trackers.",
    "حذف بياناتك": "Deleting your data", "يمكنك طلب حذف حسابك وبياناتك في أي وقت بالتواصل مع مشرف الموقع.": "You can ask to delete your account and data at any time by contacting the site administrator.",
    "الغرض": "Purpose", "دفعتنا منصة لتنظيم ملفات المواد الدراسية ومساعدة الطلاب على المذاكرة. استخدامها للدراسة الشخصية.": "دفعتنا is a platform for organizing course files and helping students study. It is for personal study use.",
    "الحساب": "Account", "الدخول بحساب Google اختياري، وأنت مسؤول عن حسابك. نحتفظ بحق إيقاف أي حساب يسيء استخدام المنصة.": "Signing in with Google is optional, and you are responsible for your account. We may suspend any account that abuses the platform.",
    "المحتوى": "Content", "ملفات المحاضرات والمواد ملك لأصحابها (الأساتذة والجامعة). نعرضها لتسهيل الدراسة ولا ندّعي ملكيتها. وإن رأيت ملفاً لا ينبغي نشره فأبلغ مشرف الموقع ليُزال.": "Lecture and course files belong to their owners (professors and the university). We show them to make studying easier and do not claim ownership. If you see a file that should not be published, tell the site administrator and it will be removed.",
    "الاستخدام المقبول": "Acceptable use", "لا تحاول اختراق المنصة أو تعطيلها، ولا تستخدمها لنشر محتوى مخالف للقانون أو مسيء.": "Do not try to hack or disrupt the platform, or use it to post unlawful or abusive content.",
    "إخلاء مسؤولية": "Disclaimer", "نبذل جهدنا في دقة المحتوى، لكن الشرح ووضع الدراسة وسيلة مساعدة وليسا بديلاً عن مراجعة ملف المحاضرة نفسه، ولا نضمن خلو المحتوى من الأخطاء.": "We do our best to keep content accurate, but explanations and study mode are aids, not a substitute for reviewing the lecture file itself, and we do not guarantee the content is error-free.",
    "التغييرات": "Changes", "قد نحدّث هذه الشروط وسياسة الخصوصية، ونضع تاريخ آخر تحديث أعلى الصفحة.": "We may update these terms and the privacy policy, and we show the last update date at the top of the page.",
    "تواصل معنا": "Contact us",
    "محاضراتك ودراستك وتقدمك في مكان واحد.": "Your lectures, study and progress in one place.",
    "اضغط على أي وسيلة لتتوجه مباشرة إلى الحساب.": "Tap any option to go straight to the account.",
    "البريد الإلكتروني": "Email",
    "تيليغرام": "Telegram",
    "فيسبوك": "Facebook",
    "إنستغرام": "Instagram",
    "واتساب": "WhatsApp",
    "إغلاق": "Close",
    "أنت مسجّل الدخول باسم": "You are logged in as",
    "المتابعة إلى الموقع": "Continue to the site",
    "خروج": "Log out",
    "إدارة الحسابات": "Manage accounts",
    "رفع الملفات": "Upload files",
    "التبليغات": "Announcements",
    "تسجيل الدخول بحساب Google غير مفعّل بعد.": "Google sign-in is not enabled yet. You can continue as a guest.",
    "تعذّر الاتصال بـ Google. يمكنك المتابعة كزائر.": "Could not reach Google. You can continue as a guest.",
    "تعذّر تسجيل الدخول. حاول مرة أخرى.": "Sign-in failed. Please try again.",
    "هذا الحساب موقوف. تواصل معنا.": "This account is suspended. Contact us.",
    "لا يوجد اتصال بالإنترنت. حاول مرة أخرى.": "No internet connection. Please try again.",
    "جارٍ تسجيل الدخول…": "Signing you in…"
  };
  
  var D = lang === "en" ? EN : null;
  var AR = /[؀-ۿ]/;
  function tr(t) {
    if (!D || !AR.test(t)) return t;
    var core = t.trim(), out = D[core];
    return out === undefined ? t : t.replace(core, out);
  }
  function walk(n) {
    if (n.nodeType === 3) { if (n.parentNode && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) n.nodeValue = tr(n.nodeValue); return; }
    if (n.nodeType !== 1 || n.hasAttribute("data-i18n-skip")) return;
    ["alt", "aria-label", "title"].forEach(function (a) { if (n.hasAttribute(a)) n.setAttribute(a, tr(n.getAttribute(a))); });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  window.LoginI18N = { t: tr, lang: lang };
  var root = document.documentElement;
  root.lang = lang; root.dir = DIR[lang];
  if (D) { walk(document.body); document.title = tr(document.title); }
  var sel = document.getElementById("langSel");
  if (sel) {
    sel.value = lang;
    sel.addEventListener("change", function () {
      try { localStorage.setItem(KEY, JSON.stringify(sel.value)); } catch (e) {}
      location.reload();
    });
  }
})();
