/* js/msgx.js — مشترك بين دردشة المجموعة (group-chat.js) والرسائل الخاصة (dm.js):
   التحديث الفوري (انتظار طويل على /api/msg/wait)، «يكتب الآن»، «متصل/آخر ظهور»، التفاعلات، الصور، الرسائل الصوتية، إعادة التوجيه، البحث، والرسالة المثبتة.
   كل نص مستخدم يُكتب textContent فقط. */
/* ============ 1. الأساس (MX): اللغة والترجمة وأدوات صغيرة ============
   صفحتا المراسلة لا تحمّلان i18n.js ولا app.js، فالترجمة هنا: العربية هي المفتاح، وكل نص في هذا الملف و group-chat.js و dm.js له سطر في T
   (يفحصه tests/messenger_ui.test.mjs). MX.el يترجم نصوص الواجهة، وMX.raw لنصوص المستخدمين (لا تُترجم أبداً). */
(function () {
  "use strict";
  var T = {
    "يكتبون الآن…": ["are typing…", "در حال نوشتن هستند…"],
    "يكتب الآن…": ["is typing…", "در حال نوشتن…"],
    "متصل الآن": ["online", "آنلاین"],
    "آخر ظهور": ["last seen", "آخرین بازدید"],
    "تفاعل": ["React", "واکنش"],
    "عرض الصورة": ["View photo", "نمایش عکس"],
    "صورة": ["Photo", "عکس"],
    "الصورة غير متاحة.": ["This photo isn't available.", "این عکس در دسترس نیست."],
    "إغلاق": ["Close", "بستن"],
    "وصلت إلى حد الصور اليومي (30 صورة).": ["You've reached the daily limit of 30 photos.", "به سقف روزانهٔ ۳۰ عکس رسیده‌اید."],
    "مساحة الصور ممتلئة حالياً. أخبر إدارة المنصة.": ["Photo storage is full right now. Please tell the platform team.", "فضای عکس‌ها پر است. به مدیریت سامانه اطلاع دهید."],
    "أنت مكتوم مؤقتاً في هذه المجموعة.": ["You're temporarily muted in this group.", "موقتاً در این گروه بی‌صدا شده‌اید."],
    "تعذر قراءة هذه الصورة.": ["Couldn't read this photo.", "خواندن این عکس ممکن نشد."],
    "الصورة كبيرة جداً.": ["This photo is too large.", "این عکس خیلی بزرگ است."],
    "تعذر رفع الصورة، حاول مرة أخرى.": ["Couldn't upload the photo. Try again.", "بارگذاری عکس ممکن نشد. دوباره تلاش کنید."],
    "تعذر الاتصال، تحقق من الإنترنت.": ["Couldn't connect. Check your internet.", "اتصال برقرار نشد. اینترنت را بررسی کنید."],
    "يمكن إرسال 5 صور في المرة الواحدة.": ["You can send 5 photos at a time.", "هر بار می‌توانید ۵ عکس بفرستید."],
    "إرسال صورة": ["Send photo", "ارسال عکس"],
    "إلغاء": ["Cancel", "لغو"],
    "إزالة الصورة": ["Remove photo", "حذف عکس"],
    "أضف تعليقاً…": ["Add a caption…", "توضیح اضافه کنید…"],
    "إرسال": ["Send", "ارسال"],
    "رسالة صوتية": ["Voice message", "پیام صوتی"],
    "أُعيد توجيهها من": ["Forwarded from", "بازارسال از"],
    "رسالة مُعاد توجيهها": ["Forwarded message", "پیام بازارسال‌شده"],
    "إيقاف مؤقت": ["Pause", "مکث"],
    "تشغيل الرسالة الصوتية": ["Play voice message", "پخش پیام صوتی"],
    "تعذر تشغيل التسجيل.": ["Couldn't play it.", "پخش ممکن نشد."],
    "سرعة التشغيل": ["Playback speed", "سرعت پخش"],
    "وصلت إلى حد الرسائل الصوتية اليومي (60).": ["You've reached the daily limit of 60 voice messages.", "به سقف روزانهٔ ۶۰ پیام صوتی رسیده‌اید."],
    "مساحة الرسائل ممتلئة حالياً. أخبر إدارة المنصة.": ["Message storage is full right now. Please tell the platform team.", "فضای پیام‌ها پر است. به مدیریت سامانه اطلاع دهید."],
    "تعذر إرسال هذا التسجيل.": ["Couldn't send this recording.", "ارسال این ضبط ممکن نشد."],
    "التسجيل طويل جداً.": ["The recording is too long.", "ضبط خیلی طولانی است."],
    "التسجيل قصير جداً.": ["The recording is too short.", "ضبط خیلی کوتاه است."],
    "اسمح للموقع باستعمال الميكروفون من إعدادات المتصفح ثم حاول مرة أخرى.": ["Allow this site to use the microphone in your browser settings, then try again.", "در تنظیمات مرورگر به سایت اجازهٔ میکروفون بدهید و دوباره تلاش کنید."],
    "تعذر تشغيل الميكروفون.": ["Couldn't start the microphone.", "میکروفون روشن نشد."],
    "تسجيل رسالة صوتية": ["Record a voice message", "ضبط پیام صوتی"],
    "إلغاء التسجيل": ["Cancel recording", "لغو ضبط"],
    "إرسال التسجيل": ["Send recording", "ارسال ضبط"],
    "تعذر إرسال التسجيل، حاول مرة أخرى.": ["Couldn't send the recording. Try again.", "ارسال ضبط ممکن نشد. دوباره تلاش کنید."],
    "تمهّل قليلاً قبل الرسالة التالية.": ["Slow down a little before the next message.", "پیش از پیام بعدی کمی صبر کنید."],
    "لا يمكنك مراسلة هذا الحساب.": ["You can't message this account.", "نمی‌توانید به این حساب پیام بدهید."],
    "حظرتَ هذا الحساب. ارفع الحظر أولاً.": ["You blocked this account. Unblock it first.", "این حساب را مسدود کرده‌اید. ابتدا رفع مسدودی کنید."],
    "الرسالة الأصلية غير متاحة.": ["The original message isn't available.", "پیام اصلی در دسترس نیست."],
    "مشاركة مع": ["Share with", "اشتراک‌گذاری با"],
    "إعادة توجيه إلى": ["Forward to", "بازارسال به"],
    "ابحث بالاسم": ["Search by name", "جست‌وجو با نام"],
    "دردشة المجموعة": ["Group chat", "گفت‌وگوی گروه"],
    "رسالة خاصة": ["Private message", "پیام خصوصی"],
    "أُرسلت المحاضرة.": ["Lecture sent.", "جلسه ارسال شد."],
    "أُعيد توجيه الرسالة.": ["Message forwarded.", "پیام بازارسال شد."],
    "حدث خطأ، حاول مرة أخرى.": ["Something went wrong. Try again.", "خطایی رخ داد. دوباره تلاش کنید."],
    "لا نتائج.": ["No results.", "نتیجه‌ای نیست."],
    "ابحث عن اسم زميل لإرسالها إليه.": ["Search for a classmate to send it to.", "نام هم‌کلاسی را برای ارسال جست‌وجو کنید."],
    "ابحث عن اسم لإعادة التوجيه إليه.": ["Search for a name to forward to.", "نام گیرنده را جست‌وجو کنید."],
    "جارٍ التحميل…": ["Loading…", "در حال بارگذاری…"],
    "ابحث في المحادثة": ["Search this chat", "جست‌وجو در گفت‌وگو"],
    "إغلاق البحث": ["Close search", "بستن جست‌وجو"],
    "تعذر البحث، حاول مرة أخرى.": ["Search failed. Try again.", "جست‌وجو ناموفق بود. دوباره تلاش کنید."],
    "رسالة مثبتة": ["Pinned message", "پیام سنجاق‌شده"],
    "إلغاء التثبيت": ["Unpin", "برداشتن سنجاق"],
    "أعضاء المجموعة": ["Group members", "اعضای گروه"],
    "انتهى التصويت": ["Poll closed", "نظرسنجی پایان یافت"],
    "تصويت مجهول، يمكنك اختيار أكثر من خيار": ["Anonymous poll, multiple choices allowed", "نظرسنجی ناشناس، چند گزینه مجاز است"],
    "تصويت مجهول": ["Anonymous poll", "نظرسنجی ناشناس"],
    "، ": [", ", "، "],
    "اختيارك": ["your choice", "انتخاب شما"],
    "أرسل صوتي": ["Vote", "ثبت رأی"],
    "عدد المصوّتين": ["Voters", "تعداد رأی‌دهندگان"],
    "لا أصوات بعد": ["No votes yet", "هنوز رأیی نیست"],
    "تصويت جديد": ["New poll", "نظرسنجی جدید"],
    "اكتب سؤالك": ["Write your question", "پرسش خود را بنویسید"],
    "نص الخيار": ["Option", "گزینه"],
    "السماح باختيار أكثر من خيار": ["Allow multiple choices", "اجازهٔ انتخاب چند گزینه"],
    "نشر التصويت": ["Post poll", "انتشار نظرسنجی"],
    "لا يرى أحد من اختار ماذا. يستطيع كل عضو تغيير صوته حتى ينتهي التصويت.": ["Nobody sees who chose what. Members can change their vote until the poll closes.", "هیچ‌کس نمی‌بیند چه کسی چه چیزی را انتخاب کرده است. تا پایان نظرسنجی می‌توان رأی را تغییر داد."],
    "اكتب السؤال.": ["Write the question.", "پرسش را بنویسید."],
    "اكتب خيارين على الأقل.": ["Write at least two options.", "دست‌کم دو گزینه بنویسید."],
    "يوجد خياران متشابهان.": ["Two options are the same.", "دو گزینه یکسان‌اند."],
    "وصلت إلى حد التصويتات اليومي (10).": ["You've reached the daily limit of 10 polls.", "به سقف روزانهٔ ۱۰ نظرسنجی رسیده‌اید."],
    "يرجى تسجيل الدخول بحسابك أولاً.": ["Please sign in first.", "ابتدا وارد حساب خود شوید."],
    "ليس لديك صلاحية لهذه العملية أو لا تنتمي لهذه المجموعة.": ["You don't have permission, or you aren't in this group.", "اجازهٔ این کار را ندارید یا عضو این گروه نیستید."],
    "الرسالة لم تعد متاحة.": ["This message is no longer available.", "این پیام دیگر در دسترس نیست."],
    "رمز الدعوة غير صحيح أو تغيّر.": ["The invite code is wrong or has changed.", "کد دعوت نادرست است یا تغییر کرده است."],
    "تحقق من البيانات المدخلة.": ["Check what you entered.", "اطلاعات واردشده را بررسی کنید."],
    "بلغت الخدمة حد الاستخدام اليومي. حاول لاحقًا.": ["The service reached its daily limit. Try later.", "سرویس به سقف روزانه رسیده است. بعداً تلاش کنید."],
    "خدمة الدردشة غير متاحة مؤقتًا.": ["Chat is temporarily unavailable.", "گفت‌وگو موقتاً در دسترس نیست."],
    "تعذّر تحميل الدردشة حاليًا. أعد المحاولة بعد قليل.": ["Couldn't load the chat. Try again shortly.", "بارگذاری گفت‌وگو ممکن نشد. کمی بعد تلاش کنید."],
    "لم تُفعّل إدارة المنصة الدردشة بعد.": ["Chat hasn't been turned on yet.", "گفت‌وگو هنوز فعال نشده است."],
    "خدمة الدردشة غير مهيأة.": ["Chat isn't set up.", "گفت‌وگو پیکربندی نشده است."],
    "عضو": ["members", "عضو"],
    "رسالة محذوفة": ["Deleted message", "پیام حذف‌شده"],
    "قيد الإرسال": ["Sending", "در حال ارسال"],
    "أُرسلت الرسالة": ["Sent", "ارسال شد"],
    "شاهدها عضو واحد على الأقل": ["Seen by at least one member", "دست‌کم یک عضو دیده است"],
    "رسائل غير مقروءة": ["Unread messages", "پیام‌های خوانده‌نشده"],
    "مُعدَّلة": ["edited", "ویرایش‌شده"],
    "خيارات الرسالة": ["Message options", "گزینه‌های پیام"],
    "تم النسخ.": ["Copied.", "کپی شد."],
    "رد": ["Reply", "پاسخ"],
    "نسخ الرسالة": ["Copy message", "کپی پیام"],
    "سحب صوتي": ["Retract vote", "پس گرفتن رأی"],
    "إنهاء التصويت": ["Close poll", "پایان نظرسنجی"],
    "إعادة توجيه": ["Forward", "بازارسال"],
    "تعديل": ["Edit", "ویرایش"],
    "تثبيت": ["Pin", "سنجاق کردن"],
    "شوهدت بواسطة": ["Seen by", "دیده‌شده توسط"],
    "إبلاغ": ["Report", "گزارش"],
    "اكتب سبب البلاغ": ["Why are you reporting this?", "دلیل گزارش را بنویسید"],
    "أُرسل البلاغ للمراجعة.": ["Report sent for review.", "گزارش برای بررسی ارسال شد."],
    "كتم العضو 10 دقائق": ["Mute member for 10 minutes", "بی‌صدا کردن عضو برای ۱۰ دقیقه"],
    "تم الكتم.": ["Muted.", "بی‌صدا شد."],
    "حذف من عندي": ["Delete for me", "حذف برای من"],
    "حذف للجميع": ["Delete for everyone", "حذف برای همه"],
    "حذف هذه الرسالة من عند الجميع؟": ["Delete this message for everyone?", "این پیام برای همه حذف شود؟"],
    "لا يمكن عرض هذه القائمة.": ["This list can't be shown.", "این فهرست قابل نمایش نیست."],
    "لم يشاهدها أحد بعد.": ["Nobody has seen it yet.", "هنوز کسی ندیده است."],
    "انتقل إلى آخر الرسائل": ["Go to latest messages", "رفتن به آخرین پیام‌ها"],
    "ملف محاضرة": ["Lecture file", "فایل جلسه"],
    "تبليغ": ["Announcement", "اطلاعیه"],
    "حفظ التعديل": ["Save edit", "ذخیرهٔ ویرایش"],
    "تعديل الرسالة": ["Edit message", "ویرایش پیام"],
    "إلغاء التعديل": ["Cancel edit", "لغو ویرایش"],
    "إلغاء الرد": ["Cancel reply", "لغو پاسخ"],
    "إزالة المرفق": ["Remove attachment", "حذف پیوست"],
    "لا يوجد شيء للاختيار.": ["Nothing to choose from.", "چیزی برای انتخاب نیست."],
    "المحاضرة": ["Lecture", "جلسه"],
    "اختر ملفاً": ["Choose a file", "انتخاب فایل"],
    "ابحث عن ملف أو مادة": ["Search files or subjects", "جست‌وجوی فایل یا درس"],
    "لا توجد ملفات لمرحلتك بعد.": ["No files for your stage yet.", "هنوز فایلی برای مرحلهٔ شما نیست."],
    "تعذّر التحميل.": ["Couldn't load.", "بارگذاری نشد."],
    "اختر تبليغاً": ["Choose an announcement", "انتخاب اطلاعیه"],
    "إرفاق": ["Attach", "پیوست"],
    "من جهازك أو الكاميرا، حتى 5 صور": ["From your device or camera, up to 5", "از دستگاه یا دوربین، تا ۵ عکس"],
    "إنشاء تصويت": ["Create poll", "ساخت نظرسنجی"],
    "سؤال وخيارات لأعضاء المجموعة": ["A question with options for the group", "پرسش و گزینه برای اعضای گروه"],
    "ملفات المنصة": ["Platform files", "فایل‌های سامانه"],
    "محاضرات مرحلتك في القسم": ["Lectures for your stage", "جلسه‌های مرحلهٔ شما"],
    "من تبليغات مرحلتك": ["From your stage's announcements", "از اطلاعیه‌های مرحلهٔ شما"],
    "إعادة المحاولة": ["Try again", "تلاش دوباره"],
    "ابدأ المحادثة مع زملائك في مجموعتك.": ["Start the conversation with your group.", "گفت‌وگو را با گروه خود آغاز کنید."],
    "جارٍ تحميل الرسائل الأقدم…": ["Loading older messages…", "در حال بارگذاری پیام‌های قدیمی…"],
    "؟": ["?", "؟"],
    "المرحلة": ["Stage", "مرحله"],
    "جارٍ تحميل المحادثة…": ["Loading chat…", "در حال بارگذاری گفت‌وگو…"],
    "اختر مجموعتك": ["Choose your group", "گروه خود را انتخاب کنید"],
    "ستظهر هنا رسائل مجموعتك الدراسية": ["Your study group's messages appear here", "پیام‌های گروه درسی شما اینجا نمایش داده می‌شود"],
    "اختر مجموعة من القائمة لعرض الرسائل.": ["Choose a group from the list to see messages.", "برای دیدن پیام‌ها گروهی را انتخاب کنید."],
    "ستنضم إلى مجموعة مرحلتك تلقائياً بعد أن يؤكّد ممثل المرحلة عضويتك. يمكنك مراسلته الآن من «الرسائل الخاصة».": ["You'll join your stage's group automatically once your representative confirms you. You can message them now from Private messages.", "پس از تأیید نمایندهٔ مرحله، خودکار به گروه مرحله می‌پیوندید. از «پیام‌های خصوصی» می‌توانید به او پیام بدهید."],
    "لا توجد مجموعة لمرحلتك بعد؛ ستُنشأ تلقائياً عند تأكيد أول طالب فيها.": ["Your stage has no group yet. It's created when its first student is confirmed.", "مرحلهٔ شما هنوز گروهی ندارد؛ با تأیید نخستین دانشجو ساخته می‌شود."],
    "سجّل قسمك ومرحلتك لتنضم إلى مجموعة مرحلتك تلقائياً.": ["Register your department and stage to join your group automatically.", "گروه آموزشی و مرحلهٔ خود را ثبت کنید تا خودکار بپیوندید."],
    "الإشعارات مكتومة": ["Notifications muted", "اعلان‌ها بی‌صدا هستند"],
    "بانتظار الموافقة": ["Awaiting approval", "در انتظار تأیید"],
    "رُفض الطلب": ["Request declined", "درخواست رد شد"],
    "سُحبت العضوية": ["Membership removed", "عضویت لغو شد"],
    "تفعيل إشعارات المجموعة": ["Turn on group notifications", "روشن کردن اعلان‌های گروه"],
    "كتم إشعارات المجموعة": ["Mute group notifications", "بی‌صدا کردن اعلان‌های گروه"],
    "أنت": ["You", "شما"],
    "لن تصلك إشعارات هذه المجموعة.": ["You won't get notifications from this group.", "اعلان‌های این گروه را دریافت نمی‌کنید."],
    "ستصلك إشعارات هذه المجموعة.": ["You'll get notifications from this group.", "اعلان‌های این گروه را دریافت می‌کنید."],
    "أُرسل الطلب إلى ممثل المرحلة للمراجعة.": ["Request sent to your stage representative.", "درخواست برای نمایندهٔ مرحله ارسال شد."],
    "لم تسجّل قسمك ومرحلتك بعد.": ["You haven't registered your department and stage.", "هنوز گروه آموزشی و مرحلهٔ خود را ثبت نکرده‌اید."],
    "مجموعتك تتبع مرحلتك المسجّلة:": ["Your group follows your registered stage:", "گروه شما بر پایهٔ مرحلهٔ ثبت‌شده است:"],
    "(القسم الذي تتصفحه الآن مختلف عن قسمك المسجّل.)": ["(You're browsing a different department.)", "(گروهی که می‌بینید با گروه ثبت‌شدهٔ شما فرق دارد.)"],
    "تغيير مرحلتي المسجّلة": ["Change my registered stage", "تغییر مرحلهٔ ثبت‌شده"],
    "سجّل قسمك ومرحلتك": ["Register your department and stage", "ثبت گروه آموزشی و مرحله"],
    "تسجيل الدخول": ["Sign in", "ورود"],
    "العودة إلى المنصة": ["Back to the platform", "بازگشت به سامانه"],
    "هذه المجموعة تظهر للأعضاء المقبولين.": ["This group is visible to accepted members.", "این گروه برای اعضای پذیرفته‌شده نمایش داده می‌شود."],
    "يمكنك تثبيت 5 محادثات فقط.": ["You can pin up to 5 chats.", "فقط ۵ گفت‌وگو را می‌توانید سنجاق کنید."],
    "الرسائل الخاصة غير مفعّلة حالياً.": ["Private messages are turned off right now.", "پیام‌های خصوصی فعلاً خاموش است."],
    "سجّل الدخول لاستعمال الرسائل الخاصة.": ["Sign in to use private messages.", "برای استفاده از پیام‌های خصوصی وارد شوید."],
    "هذا الحساب غير متاح.": ["This account isn't available.", "این حساب در دسترس نیست."],
    "لا يمكنك مراسلة هذا الحساب (المراسلة مع زملاء قسمك وممثليك).": ["You can't message this account (only classmates in your department and your representatives).", "نمی‌توانید به این حساب پیام بدهید (فقط هم‌گروهی‌ها و نمایندگان شما)."],
    "ممثل": ["Representative", "نماینده"],
    "اليوم": ["Today", "امروز"],
    "أمس": ["Yesterday", "دیروز"],
    "جارٍ الإرسال": ["Sending", "در حال ارسال"],
    "أُرسلت": ["Sent", "ارسال شد"],
    "تمت المشاهدة": ["Seen", "دیده شد"],
    "فشل الإرسال": ["Not sent", "ارسال نشد"],
    "لا محادثات بعد.": ["No chats yet.", "هنوز گفت‌وگویی نیست."],
    "ابدأ محادثة مع ممثلك أو زميل في قسمك.": ["Start a chat with your representative or a classmate.", "با نماینده یا هم‌گروهی خود گفت‌وگو کنید."],
    "مسودة:": ["Draft:", "پیش‌نویس:"],
    "مثبتة": ["Pinned", "سنجاق‌شده"],
    "تعذّر تحميل المحادثات.": ["Couldn't load your chats.", "بارگذاری گفت‌وگوها ممکن نشد."],
    "إلغاء تثبيت المحادثة": ["Unpin chat", "برداشتن سنجاق گفت‌وگو"],
    "تثبيت المحادثة": ["Pin chat", "سنجاق کردن گفت‌وگو"],
    "تفعيل الإشعارات": ["Turn on notifications", "روشن کردن اعلان‌ها"],
    "كتم الإشعارات": ["Mute notifications", "بی‌صدا کردن اعلان‌ها"],
    "رفع الحظر": ["Unblock", "رفع مسدودی"],
    "حظر": ["Block", "مسدود کردن"],
    "طالب": ["Student", "دانشجو"],
    "لا رسائل بعد. اكتب أول رسالة.": ["No messages yet. Write the first one.", "هنوز پیامی نیست. نخستین پیام را بنویسید."],
    "مراجعة بلاغات الرسائل الخاصة": ["Review private message reports", "بررسی گزارش‌های پیام خصوصی"],
    "حذف المحادثة": ["Delete chat", "حذف گفت‌وگو"],
    "لن تصلك إشعارات من هذه المحادثة.": ["You won't get notifications from this chat.", "اعلان‌های این گفت‌وگو را دریافت نمی‌کنید."],
    "ستصلك إشعارات هذه المحادثة.": ["You'll get notifications from this chat.", "اعلان‌های این گفت‌وگو را دریافت می‌کنید."],
    "تُحذف المحادثة من عندك وحدك، وتبقى عند الطرف الآخر. هل تتابع؟": ["This deletes the chat for you only. The other person keeps it. Continue?", "گفت‌وگو فقط برای شما حذف می‌شود و برای طرف مقابل می‌ماند. ادامه می‌دهید؟"],
    "حُذفت المحادثة من عندك.": ["Chat deleted for you.", "گفت‌وگو برای شما حذف شد."],
    "نسخ": ["Copy", "کپی"],
    "حذف": ["Delete", "حذف"],
    "ممثلو مرحلتك": ["Your representatives", "نمایندگان شما"],
    "زميل في قسمك": ["A classmate in your department", "هم‌گروهی شما"],
    "ابحث بالاسم (حرفان فأكثر)": ["Search by name (2+ letters)", "جست‌وجو با نام (دو حرف یا بیشتر)"],
    "لا يوجد ممثل مسجّل لنطاقك بعد.": ["No representative registered for you yet.", "هنوز نماینده‌ای برای شما ثبت نشده است."],
    "لا يوجد زميل بهذا الاسم في قسمك.": ["Nobody in your department has that name.", "هم‌گروهی با این نام پیدا نشد."],
    "دفعتنا": ["دفعتنا", "دفعتنا"],
    "العودة للمنصة": ["Platform", "سامانه"],
    "الرسائل الخاصة": ["Private messages", "پیام‌های خصوصی"],
    "دردشة مجموعتي": ["My group chat", "گفت‌وگوی گروه من"],
    "جارٍ تحميل مجموعاتك…": ["Loading your groups…", "در حال بارگذاری گروه‌ها…"],
    "+ اطلب الانضمام برمز الدعوة": ["+ Ask to join with an invite code", "+ درخواست عضویت با کد دعوت"],
    "رمز المجموعة": ["Group code", "کد گروه"],
    "إرسال الطلب": ["Send request", "ارسال درخواست"],
    "محادثات المجموعات خاصة بأعضائها فقط، وتنضم تلقائياً إلى مجموعة مرحلتك.": ["Group chats are visible to members only. You join your stage's group automatically.", "گفت‌وگوهای گروه فقط برای اعضاست و خودکار به گروه مرحله می‌پیوندید."],
    "اكتب رسالتك": ["Write a message", "پیام بنویسید"],
    "جارٍ التحميل": ["Loading", "در حال بارگذاری"],
    "المجموعات": ["Groups", "گروه‌ها"],
    "غرف الدردشة": ["Chat groups", "گروه‌های گفت‌وگو"],
    "أدخل الرمز المرسل من ممثل المجموعة": ["Enter the code from your representative", "کد دریافتی از نماینده را وارد کنید"],
    "حالة طلبات الانضمام": ["Join request status", "وضعیت درخواست‌های عضویت"],
    "المحادثة": ["Chat", "گفت‌وگو"],
    "البحث في المحادثة": ["Search this chat", "جست‌وجو در گفت‌وگو"],
    "إدارة المجموعة": ["Manage group", "مدیریت گروه"],
    "الرسائل": ["Messages", "پیام‌ها"],
    "إيموجي": ["Emoji", "ایموجی"],
    "رجوع": ["Back", "بازگشت"],
    "محادثة جديدة": ["New chat", "گفت‌وگوی جدید"],
    "الرسائل الخاصة بين الطرفين فقط، ولا تُراجَع إلا إذا أبلغ عنها أحدهما.": ["Private messages stay between the two people, and are reviewed only if one of them reports them.", "پیام‌های خصوصی فقط میان دو طرف است و تنها در صورت گزارش یکی از آن‌ها بررسی می‌شود."],
    "اختر محادثة للبدء": ["Choose a chat to start", "برای شروع گفت‌وگویی انتخاب کنید"],
    "أو ابدأ محادثة جديدة مع زميل أو ممثلك.": ["Or start a new one with a classmate or your representative.", "یا گفت‌وگوی تازه‌ای با هم‌گروهی یا نماینده آغاز کنید."],
    "حظرتَ هذا الحساب. ارفع الحظر لتتراسلا.": ["You blocked this account. Unblock it to message each other.", "این حساب را مسدود کرده‌اید. برای پیام دادن رفع مسدودی کنید."],
    "المحادثات": ["Chats", "گفت‌وگوها"],
    "بحث في المحادثات": ["Search chats", "جست‌وجو در گفت‌وگوها"],
    "المزيد": ["More", "بیشتر"],
    "الانتقال إلى آخر الرسائل": ["Go to latest messages", "رفتن به آخرین پیام‌ها"]
  };
  function saved(k) { var v = ""; try { v = localStorage.getItem(k) || ""; } catch (e) { return ""; } try { return JSON.parse(v); } catch (e) { return v; } }
  var lang = (window.I18N && window.I18N.lang) || saved("ms.lang"); if (lang !== "en" && lang !== "fa") lang = "ar";
  function t(s) { var r = lang === "ar" ? null : T[s]; return r ? r[lang === "en" ? 0 : 1] : s; }
  function raw(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function el(tag, cls, text) { return raw(tag, cls, text == null ? text : t(String(text))); }
  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[يىی]/g, "ي").replace(/[كک]/g, "ك").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/(^|\s)(?:لل|ال)(?=\S{2,})/g, "$1").replace(/\s+/g, " ").trim();
  }
  var NS = "http://www.w3.org/2000/svg";
  var ICO = {
    book: ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z", "M5 17a3 3 0 0 1 3-3h11"], bell: ["M6 10a6 6 0 0 1 12 0v4l2 3H4l2-3z", "M10 20h4"],
    photo: ["M4 5h16v14H4z", "M4 16l5-4 3 2.500 4-4.500 4 4", "M8.500 9.500h.01"], chart: ["M5 20V11M12 20V4M19 20v-6"],
    megaphone: ["M4 10v4h3l8 4V6L7 10z", "M18 9.500a4 4 0 0 1 0 5"], bellOff: ["M4 4l16 16", "M9.500 5.300A6 6 0 0 1 18 11v3l1.500 3", "M6.400 8.600A6 6 0 0 0 6 11v3l-2 3.500h13.500", "M10 20.500h4"],
    settings: ["M4 7h10M18 7h2M4 17h2M10 17h10", "M16 5v4M8 15v4"], mail: ["M4 6h16v12H4z", "M4 7l8 6 8-6"], group: ["M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z", "M3 20c0-3.600 2.700-6 6-6s6 2.400 6 6", "M16 5a3.200 3.200 0 0 1 0 6M18 14.500c2 .8 3 2.700 3 5"]
  };
  function icon(name, size) {
    var w = raw("span", "mx-ico"), s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 22); s.setAttribute("height", size || 22); s.setAttribute("aria-hidden", "true");
    (ICO[name] || ICO.book).forEach(function (d) { var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); });
    w.appendChild(s); return w;
  }
  var toastT = null;
  function toast(s) {
    var b = document.getElementById("mxToast");
    if (!b) { b = raw("div", "mx-toast"); b.id = "mxToast"; b.setAttribute("role", "status"); b.setAttribute("aria-live", "polite"); document.body.appendChild(b); }
    b.textContent = ""; b.appendChild(el("span", "", s)); clearTimeout(toastT); toastT = setTimeout(function () { b.textContent = ""; }, 3000);
  }
  /* عدد غير المقروء {chat, dm}: مرة كل 20 ثانية على الأكثر، ويُعلن بالحدث mx:unread */
  var unreadAt = 0;
  function unread(known) {
    function tell(d) { document.dispatchEvent(new CustomEvent("mx:unread", { detail: d })); }
    if (known) { tell(known); return; }
    if (document.hidden || Date.now() - unreadAt < 20000) return;
    unreadAt = Date.now();
    fetch("/api/msg/unread", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && typeof j.dm === "number") tell(j); }).catch(function () { /* بلا عدّاد */ });
  }
  /* نصوص الصفحة المكتوبة في HTML */
  function apply(root) {
    if (lang === "ar") return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var k = n.nodeValue.trim(); if (k && T[k] && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) n.nodeValue = n.nodeValue.replace(k, t(k)); }
    Array.prototype.forEach.call(root.querySelectorAll("[aria-label], [placeholder], [title]"), function (e) { ["aria-label", "placeholder", "title"].forEach(function (a) { var v = e.getAttribute(a); if (v && T[v]) e.setAttribute(a, t(v)); }); });
  }
  if (document.body && document.body.classList.contains("mx-page")) { // صفحتا المراسلة فقط (الملف يُحمَّل آخر الصفحة)
    document.documentElement.lang = lang; document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.title = document.title.split(" | ").map(t).join(" | "); apply(document.body);
  }
  window.MX = { T: T, t: t, lang: lang, el: el, raw: raw, norm: norm, icon: icon, toast: toast, unread: unread };
})();

/* ============ 2. المراسلة (MsgX) ============ */
(function () {
  "use strict";
  var IMG = "[[img]]", VOICE = "[[voice]]", ID_OK = /^([0-9a-f]{32}|blob:.+)$/;
  var REACTIONS = ["👍", "❤️", "😂", "🔥", "👏", "😮", "😢", "🙏"];
  var t = MX.t, el = MX.el, raw = MX.raw; // el يترجم نص الواجهة، raw لنص المستخدم
  function loc() { return MX.lang === "en" ? "en-GB" : MX.lang === "fa" ? "fa" : "ar"; }
  function post(path, body) {
    return fetch("/api/" + path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); }, function () { return { status: 0, j: {} }; });
  }

  /* ---------- الخمول ----------
     الصفحة المفتوحة بلا لمس لا تستهلك طلبات مثل المستعملة: بعد دقيقتين تتباعد الطلبات، وبعد نصف ساعة تتوقف حتى أول لمسة. */
  var lastTouch = Date.now(), wakers = [];
  function idle() { return Date.now() - lastTouch; }
  function rest() { var m = idle() / 60000; return m < 2 ? 0 : m < 5 ? 10000 : m < 15 ? 30000 : m < 30 ? 60000 : -1; }
  ["pointerdown", "keydown", "wheel", "touchstart", "focus"].forEach(function (n) {
    window.addEventListener(n, function () { var was = rest(); lastTouch = Date.now(); if (was) wakers.forEach(function (f) { f(); }); }, { passive: true, capture: true });
  });

  /* ---------- التحديث الفوري ----------
     o.target() ← "room=3" أو "peer=12" أو "" (القائمة فقط). o.onChange / o.onInbox / o.onTyping(أسماء، أرقام) / o.onPresence({online,lastSeen}) */
  function live(o) {
    var ctl = null, seq = 0, v = null, inbox = null, ty = "", bad = 0, timer = null, on = false;
    function next(ms) { clearTimeout(timer); var r = rest(); if (r >= 0) timer = setTimeout(loop, Math.max(ms, r)); else ctl = null; }
    function loop() {
      if (document.hidden || !on) return;
      var my = ++seq, tgt = o.target(), t0 = Date.now(); clearTimeout(timer);
      ctl = window.AbortController ? new AbortController() : null;
      var qs = (tgt ? tgt + "&" : "") + (v === null ? "" : "v=" + v + "&") + (inbox === null ? "" : "inbox=" + inbox + "&") + "ty=" + ty;
      fetch("/api/msg/wait?" + qs, { credentials: "same-origin", signal: ctl ? ctl.signal : undefined }).then(function (r) {
        if (!r.ok) { var e = new Error("http"); e.status = r.status; throw e; }
        return r.json();
      }).then(function (j) {
        if (my !== seq) return;
        if (j.v === undefined) { var e = new Error("shape"); e.status = 404; throw e; }
        bad = 0; api.ok = true;
        var ch = v !== null && String(j.v) !== String(v), ib = inbox !== null && String(j.inbox) !== String(inbox), first = v === null;
        v = j.v; inbox = j.inbox; ty = (j.typers || []).join(",");
        if (o.onTyping) o.onTyping(j.typing || [], j.typers || []);
        if (o.onPresence && j.lastSeen !== undefined) o.onPresence(j);
        if (ch || first) o.onChange(first);
        if (ib && o.onInbox) o.onInbox();
        next(ch || ib || Date.now() - t0 > 3000 ? 60 : 1500); // رد سريع بلا جديد: لا ندور بسرعة
      }).catch(function (e) {
        if (my !== seq || (e && e.name === "AbortError")) return;
        api.ok = false; bad++;
        if (e && (e.status === 401 || e.status === 403 || e.status === 404)) return; // الاستعلام الدوري يكفي
        next(Math.min(60000, 2000 * Math.pow(2, bad)));
      });
    }
    function stop() { on = false; seq++; clearTimeout(timer); if (ctl) try { ctl.abort(); } catch (e) { /* انتهى */ } }
    function restart() { stop(); on = true; v = null; ty = ""; if (o.onTyping) o.onTyping([], []); loop(); }
    wakers.push(function () { if (on && !document.hidden) { seq++; if (ctl) try { ctl.abort(); } catch (e) { /* انتهى */ } loop(); } });
    document.addEventListener("visibilitychange", function () { if (document.hidden) { var was = on; stop(); on = was; } else if (on) { seq++; loop(); } });
    window.addEventListener("online", function () { if (on) { bad = 0; seq++; loop(); } });
    var api = { ok: false, restart: restart, stop: stop };
    return api;
  }

  /* إشارة الكتابة: مرة كل 4 ثوانٍ على الأكثر، وتبدأ بعد حرفين */
  function typing(input, target) {
    var last = 0, key = "";
    input.addEventListener("input", function () {
      var g = target(), k = JSON.stringify(g), now = Date.now();
      if (!g || input.value.trim().length < 2 || (k === key && now - last < 4000)) return;
      last = now; key = k; post("msg/typing", g);
    });
    return { reset: function () { last = 0; } };
  }
  function typingText(names, group) { return !names.length ? "" : group ? (names.length > 1 ? names.length.toLocaleString(loc()) + " " + t("يكتبون الآن…") : names[0] + " " + t("يكتب الآن…")) : t("يكتب الآن…"); }
  function lastSeenText(p) {
    if (p.online) return t("متصل الآن");
    if (!p.lastSeen) return "";
    var m = Math.max(1, Math.round((Date.now() - p.lastSeen) / 60000)), s;
    try { var f = new Intl.RelativeTimeFormat(loc(), { numeric: "auto" }); s = m < 60 ? f.format(-m, "minute") : m < 1440 ? f.format(-Math.round(m / 60), "hour") : f.format(-Math.round(m / 1440), "day"); }
    catch (e) { s = new Date(p.lastSeen).toLocaleDateString(loc()); }
    return t("آخر ظهور") + " " + s;
  }

  /* ---------- التفاعلات ---------- */
  function react(kind, id, emoji, done) { post("msgx/react", { kind: kind, id: id, emoji: emoji }).then(function (r) { if (r.status === 200) done(r.j.rx); else done(null, r); }); }
  function toggled(rx, e) { // توقّع محلي قبل رد الخادم
    var out = [], had = false;
    (rx || []).forEach(function (x) { var n = x[1], me = x[2]; if (me) { n--; if (x[0] === e) had = true; me = 0; } if (x[0] === e && !had) { n++; me = 1; } if (n > 0) out.push([x[0], n, me]); });
    if (!had && !out.some(function (x) { return x[0] === e; })) out.push([e, 1, 1]);
    return out;
  }
  /* o: {kind, id, rx, set(rx), fail(r)} */
  function pick(o, emoji) {
    var before = o.rx;
    o.set(toggled(before, emoji));
    react(o.kind, o.id, emoji, function (rx, bad) { o.set(rx || before); if (bad && o.fail) o.fail(bad); });
  }
  function rxRow(o) {
    var row = el("div", "mx-rx");
    (o.rx || []).forEach(function (x) {
      var b = el("button", "mx-rx-b" + (x[2] ? " is-me" : "")); b.type = "button"; b.setAttribute("aria-pressed", String(!!x[2])); b.setAttribute("aria-label", x[0] + " " + x[1]);
      b.appendChild(raw("span", "", x[0])); if (x[1] > 1) b.appendChild(raw("small", "", x[1].toLocaleString(loc())));
      b.addEventListener("click", function (e) { e.stopPropagation(); pick(o, x[0]); });
      row.appendChild(b);
    });
    return row;
  }
  /* شريط الإيموجي أعلى قائمة الرسالة */
  function rxBar(o, close) {
    var bar = el("div", "mx-bar"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", t("تفاعل"));
    REACTIONS.forEach(function (e) {
      var mine = (o.rx || []).some(function (x) { return x[0] === e && x[2]; });
      var b = el("button", "mx-bar-b" + (mine ? " is-me" : ""), e); b.type = "button"; b.setAttribute("aria-label", e);
      b.addEventListener("click", function () { close(); pick(o, e); });
      bar.appendChild(b);
    });
    return bar;
  }
  function same(a, b) { return JSON.stringify(a || []) === JSON.stringify(b || []); }

  /* ---------- الصور ---------- */
  function photoUrl(id) { return String(id).indexOf("blob:") === 0 ? id : "/api/msgx/photo/" + id; }
  /* الصور خاصة (no-store) فلا يحفظها المتصفح: نبقيها في ذاكرة الصفحة وحدها حتى لا تُطلب مع كل إعادة رسم */
  var kept = {}, keptIds = [];
  function keep(id, url) { if (kept[id]) return; kept[id] = url; keptIds.push(id); if (keptIds.length > 80) { var o = keptIds.shift(); URL.revokeObjectURL(kept[o]); delete kept[o]; } }
  var asking = {};
  function photoSrc(id) {
    if (String(id).indexOf("blob:") === 0) return Promise.resolve(id);
    if (kept[id]) return Promise.resolve(kept[id]);
    return asking[id] || (asking[id] = fetch(photoUrl(id), { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { delete asking[id]; keep(id, URL.createObjectURL(b)); return kept[id]; }, function (e) { delete asking[id]; throw e; }));
  }
  var seer = "IntersectionObserver" in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { seer.unobserve(e.target); e.target.mxLoad(); } }); }, { rootMargin: "500px" }) : null;
  function photoBox(p) {
    var b = el("button", "mx-photo"); b.type = "button"; b.setAttribute("aria-label", t("عرض الصورة"));
    var w = Math.max(1, Number(p.w) || 4), h = Math.max(1, Number(p.h) || 3), r = Math.min(Math.max(w / h, 0.6), 2.2);
    b.style.setProperty("--ar", String(r));
    var im = el("img"); im.alt = t("صورة"); im.decoding = "async";
    im.addEventListener("load", function () { b.classList.add("is-on"); });
    function bad() { b.classList.add("is-bad"); b.textContent = t("الصورة غير متاحة."); }
    im.addEventListener("error", bad);
    b.mxLoad = function () { photoSrc(p.id).then(function (u) { im.src = u; }, bad); };
    if (kept[p.id] || String(p.id).indexOf("blob:") === 0) im.src = kept[p.id] || p.id; else if (seer) seer.observe(b); else b.mxLoad();
    b.appendChild(im);
    b.addEventListener("click", function (e) { e.stopPropagation(); if (im.src && !b.classList.contains("is-bad")) view(im.src); });
    return b;
  }
  function view(src) {
    var back = document.activeElement, v = el("div", "mx-view"); v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", t("صورة"));
    var im = el("img"); im.src = src; im.alt = t("صورة"); v.appendChild(im);
    var x = el("button", "mx-view-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("إغلاق")); v.appendChild(x);
    function close() { v.remove(); document.removeEventListener("keydown", key, true); if (back && back.focus) back.focus({ preventScroll: true }); }
    function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    v.addEventListener("click", function (e) { if (e.target === im) im.classList.toggle("is-zoom"); else close(); });
    document.addEventListener("keydown", key, true);
    document.body.appendChild(v); x.focus();
  }
  /* تصغير على الجهاز: أطول ضلع 1280 ثم أصغر حتى تصير تحت 400 كيلوبايت (يحذف أيضاً بيانات الموقع من الصورة) */
  function shrink(file) {
    return new Promise(function (ok, bad) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(url); bad(new Error("bad_image")); };
      im.onload = function () {
        var side = 1280, q = 0.82;
        (function step() {
          var k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
          var c = document.createElement("canvas"); c.width = w; c.height = h;
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
          c.toBlob(function (b) {
            c.width = c.height = 0;
            if (!b) { URL.revokeObjectURL(url); bad(new Error("bad_image")); return; }
            if (b.size > 400 * 1024 && side > 500) { side = Math.round(side * 0.8); q = Math.max(0.6, q - 0.06); step(); return; }
            URL.revokeObjectURL(url); ok({ blob: b, w: w, h: h });
          }, "image/jpeg", q);
        })();
      };
      im.src = url;
    });
  }
  var PHOTO_ERR = { photo_limit: "وصلت إلى حد الصور اليومي (30 صورة).", storage_full: "مساحة الصور ممتلئة حالياً. أخبر إدارة المنصة.", silenced: "أنت مكتوم مؤقتاً في هذه المجموعة.", bad_image: "تعذر قراءة هذه الصورة.", too_big: "الصورة كبيرة جداً." };
  function upload(p) {
    return fetch("/api/msgx/photo?w=" + p.w + "&h=" + p.h, { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg" }, body: p.blob })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (r.status !== 201) throw new Error(PHOTO_ERR[j.error] || "تعذر رفع الصورة، حاول مرة أخرى."); return j.id; }); }, function () { throw new Error("تعذر الاتصال، تحقق من الإنترنت."); });
  }
  var MAX_PICK = 5;
  function choose(cb) { // cb(قائمة ملفات)
    var i = el("input"); i.type = "file"; i.accept = "image/*"; i.multiple = true; i.className = "visually-hidden"; i.tabIndex = -1;
    i.addEventListener("change", function () { var fs = Array.prototype.slice.call(i.files || []); i.remove(); if (fs.length) cb(fs); });
    i.addEventListener("cancel", function () { i.remove(); });
    document.body.appendChild(i); i.click();
  }
  function onPaste(input, cb) {
    input.addEventListener("paste", function (e) {
      var fs = Array.prototype.filter.call((e.clipboardData && e.clipboardData.files) || [], function (f) { return /^image\//.test(f.type); });
      if (fs.length) { e.preventDefault(); cb(fs); }
    });
  }
  /* نافذة معاينة قبل الإرسال: حتى 5 صور وتعليق وزر إرسال. send({blob,w,h,url}, caption) لكل صورة بترتيبها، والتعليق مع الأولى */
  function compose(files, caption, send, fail) {
    var over = files.length > MAX_PICK;
    Promise.all(files.slice(0, MAX_PICK).map(function (f) { return shrink(f).catch(function () { return null; }); })).then(function (all) {
      var ps = all.filter(Boolean), now = 0;
      if (ps.length < all.length) fail(PHOTO_ERR.bad_image); else if (over) fail("يمكن إرسال 5 صور في المرة الواحدة.");
      if (!ps.length) return;
      ps.forEach(function (p) { p.url = URL.createObjectURL(p.blob); });
      var s = el("div", "mx-comp"); s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-label", t("إرسال صورة"));
      var box = el("div", "mx-comp-box"), head = el("div", "mx-comp-head"); head.appendChild(el("strong", "", "إرسال صورة"));
      var x = el("button", "mx-comp-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("إلغاء")); head.appendChild(x); box.appendChild(head);
      var im = el("img"); im.alt = t("صورة"); box.appendChild(im);
      var strip = el("div", "mx-comp-strip"); box.appendChild(strip);
      function paint() {
        im.src = ps[now].url; strip.textContent = ""; strip.hidden = ps.length < 2;
        ps.forEach(function (p, k) {
          var w = el("span", "mx-comp-t" + (k === now ? " is-on" : "")), b = el("button", "mx-comp-tb"), ti = el("img"), d = el("button", "mx-comp-td", "✕");
          b.type = d.type = "button"; b.setAttribute("aria-label", t("صورة") + " " + (k + 1)); d.setAttribute("aria-label", t("إزالة الصورة"));
          ti.src = p.url; ti.alt = ""; b.appendChild(ti); w.appendChild(b); w.appendChild(d); strip.appendChild(w);
          b.addEventListener("click", function () { now = k; paint(); });
          d.addEventListener("click", function (e) { e.stopPropagation(); URL.revokeObjectURL(p.url); ps.splice(k, 1); now = Math.min(now > k ? now - 1 : now, ps.length - 1); paint(); });
        });
      }
      paint();
      var f = el("form", "mx-comp-form"), c = el("input", "mx-comp-cap"); c.type = "text"; c.maxLength = 900; c.value = caption || ""; c.placeholder = t("أضف تعليقاً…"); c.setAttribute("aria-label", t("أضف تعليقاً…")); c.setAttribute("dir", "auto");
      var go = el("button", "mx-comp-go", "إرسال"); go.type = "submit"; f.appendChild(c); f.appendChild(go); box.appendChild(f); s.appendChild(box);
      function close(keep) { s.remove(); document.removeEventListener("keydown", key, true); if (!keep) ps.forEach(function (p) { URL.revokeObjectURL(p.url); }); }
      function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
      x.addEventListener("click", function () { close(); });
      s.addEventListener("click", function (e) { if (e.target === s) close(); });
      f.addEventListener("submit", function (e) { e.preventDefault(); if (!s.isConnected) return; close(true); var cap = c.value.trim(); ps.forEach(function (p, k) { send(p, k ? "" : cap); }); });
      document.addEventListener("keydown", key, true);
      document.body.appendChild(s); go.focus({ preventScroll: true });
    });
  }

  /* ---------- أجزاء الرسالة ----------
     سطور يكتبها الخادم في أول النص: [[re]] رد، [[fw]] إعادة توجيه، [[att]] مرفق، [[img]] صورة، [[voice]] صوت، [[poll]] تصويت، [[at]] إشارة. ثم النص. */
  var MARK = /^\[\[(re|fw|att|img|voice|poll|at)\]\]/;
  function parts(body) {
    var tx = String(body || ""), out = {}, m;
    while ((m = MARK.exec(tx))) {
      var nl = tx.indexOf("\n"), line = (nl < 0 ? tx : tx.slice(0, nl)).slice(m[0].length);
      try { var o = JSON.parse(line); if (o && (m[1] !== "img" && m[1] !== "voice" || ID_OK.test(o.id))) out[m[1]] = o; } catch (e) { /* سطر تالف: يُتجاهل */ }
      tx = nl < 0 ? "" : tx.slice(nl + 1);
    }
    if (out.poll && !Array.isArray(out.poll.o)) delete out.poll;
    out.text = tx;
    return out;
  }
  function brief(p) { return String(p.poll ? "📊 " + p.poll.q : p.text ? (p.voice ? "🎤 " : p.img ? "📷 " : "") + p.text : (p.att && p.att.title) || (p.voice ? "🎤 " + t("رسالة صوتية") : p.img ? "📷 " + t("صورة") : "")).replace(/\s+/g, " ").slice(0, 80); }
  function fwBox(f) {
    var b = el("p", "mx-fw"); b.appendChild(el("span", "", f.n ? "أُعيد توجيهها من" : "رسالة مُعاد توجيهها"));
    if (f.n) { b.appendChild(document.createTextNode(" ")); var n = document.createElement("bdi"); n.textContent = f.n; b.appendChild(n); }
    return b;
  }

  /* ---------- الرسالة الصوتية: مشغّل واحد للصفحة ----------
     القوائم تُعاد رسمها أثناء التشغيل، لذلك الحالة هنا لا في الفقاعة، وpaint يحدّث كل فقاعة تحمل رقم التسجيل. */
  var au = null, cur = "", rate = 1, raf = 0;
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function paintVoice(b) {
    var on = b.dataset.vid === cur && au, d = Number(b.dataset.d), at = on ? Math.min(au.currentTime || 0, d) : 0, play = on && !au.paused;
    b.classList.toggle("is-play", !!play); b.classList.toggle("is-on", !!on);
    b.firstChild.setAttribute("aria-label", t(play ? "إيقاف مؤقت" : "تشغيل الرسالة الصوتية"));
    b.querySelector(".mx-v-w").style.setProperty("--p", (d ? at / d * 100 : 0) + "%");
    b.querySelector(".mx-v-t").textContent = mmss(on ? at : d);
    b.querySelector(".mx-v-r").textContent = rate + "×";
  }
  function paintAll() { Array.prototype.forEach.call(document.querySelectorAll(".mx-voice"), paintVoice); }
  function tick() { cancelAnimationFrame(raf); paintAll(); if (au && !au.paused && !document.hidden) raf = requestAnimationFrame(tick); }
  function stopVoice() { if (au) { au.pause(); au = null; } cur = ""; paintAll(); }
  function playVoice(id, box) {
    if (id === cur && au) { if (au.paused) au.play().catch(function () {}); else au.pause(); return; }
    if (au) au.pause();
    var a = au = new Audio(photoUrl(id)); cur = id; a.playbackRate = rate;
    a.addEventListener("play", tick); a.addEventListener("pause", tick);
    a.addEventListener("ended", function () { if (au === a) stopVoice(); });
    a.addEventListener("error", function () { if (au !== a) return; stopVoice(); box.classList.add("is-bad"); box.querySelector(".mx-v-t").textContent = t("تعذر تشغيل التسجيل."); });
    a.play().catch(function () { tick(); });
  }
  function voiceBox(v) {
    var d = Math.max(1, Math.min(300, Number(v.d) || 1)), b = el("div", "mx-voice"); b.dataset.vid = v.id; b.dataset.d = d;
    var pb = el("button", "mx-v-b"); pb.type = "button"; b.appendChild(pb);
    pb.addEventListener("click", function (e) { e.stopPropagation(); playVoice(v.id, b); });
    var w = el("button", "mx-v-w"); w.type = "button"; w.tabIndex = -1; w.setAttribute("aria-hidden", "true"); w.dir = "ltr";
    var pk = String(v.w || "").replace(/[^0-9a-v]/g, "").slice(0, 48) || "4682468246824682468246824682468246824682";
    ["mx-v-l", "mx-v-l is-top"].forEach(function (cls) { var l = el("span", cls); for (var i = 0; i < pk.length; i++) { var bar = el("i"); bar.style.setProperty("--h", Math.max(10, Math.round(parseInt(pk[i], 32) / 31 * 100)) + "%"); l.appendChild(bar); } w.appendChild(l); });
    w.addEventListener("click", function (e) { // الضغط على الموجة ينتقل إلى موضعه
      e.stopPropagation(); if (v.id !== cur || !au) { playVoice(v.id, b); return; }
      var r = w.getBoundingClientRect(); try { au.currentTime = Math.min(d - 0.1, Math.max(0, (e.clientX - r.left) / r.width * d)); } catch (x) { /* لا يدعم الانتقال */ } tick();
    });
    b.appendChild(w); b.appendChild(el("span", "mx-v-t"));
    var rt = el("button", "mx-v-r"); rt.type = "button"; rt.setAttribute("aria-label", t("سرعة التشغيل"));
    rt.addEventListener("click", function (e) { e.stopPropagation(); rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; if (au) au.playbackRate = rate; paintAll(); });
    b.appendChild(rt); paintVoice(b);
    return b;
  }

  /* التسجيل: الضغط على الميكروفون يبدأ، ثم إلغاء أو إرسال. MP4 أولاً لأنه يعمل على كل الأجهزة.
     o: {form, btn, ready() هل يمكن التسجيل الآن، send({blob,d,w,url})، note(نص)} */
  var MAX_SEC = 120, MAX_BYTES = 470 * 1024;
  var VOICE_ERR = { voice_limit: "وصلت إلى حد الرسائل الصوتية اليومي (60).", storage_full: "مساحة الرسائل ممتلئة حالياً. أخبر إدارة المنصة.", silenced: "أنت مكتوم مؤقتاً في هذه المجموعة.", bad_audio: "تعذر إرسال هذا التسجيل.", too_big: "التسجيل طويل جداً." };
  function recorder(o) {
    var R = window.MediaRecorder, md = navigator.mediaDevices, s = null;
    if (!R || !md || !md.getUserMedia) return { cancel: function () {} };
    var type = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].filter(function (x) { return R.isTypeSupported && R.isTypeSupported(x); })[0] || "";
    o.form.classList.add("has-mic");
    function free(x) { clearInterval(x.timer); if (x.stream) x.stream.getTracks().forEach(function (k) { k.stop(); }); if (x.ctx) try { x.ctx.close(); } catch (e) { /* مغلق */ } x.stream = x.ctx = null; }
    function cancel() { if (!s) return; var x = s; s = null; x.off = true; if (x.rec && x.rec.state !== "inactive") x.rec.stop(); free(x); if (x.bar) x.bar.remove(); }
    function wave(pk) { // أعلى مستوى في كل واحد من 40 جزءاً
      var n = Math.min(40, pk.length), top = Math.max.apply(null, pk.concat(0.02)), out = "";
      for (var i = 0; i < n; i++) { var a = Math.floor(i * pk.length / n), z = Math.max(a + 1, Math.floor((i + 1) * pk.length / n)); out += Math.round(Math.max.apply(null, pk.slice(a, z)) / top * 31).toString(32); }
      return out;
    }
    function finish() {
      var x = s; if (!x || !x.rec) return;
      x.want = true; if (x.rec.state !== "inactive") { x.rec.stop(); return; } // يكمل في onstop
      s = null; free(x); x.bar.remove();
      if (x.sec < 0.7 || !x.chunks.length) { o.note("التسجيل قصير جداً."); return; }
      var blob = new Blob(x.chunks, { type: (x.rec.mimeType || type || "audio/mp4").split(";")[0] });
      o.send({ blob: blob, d: Math.max(1, Math.round(x.sec)), w: wave(x.peaks), url: URL.createObjectURL(blob) });
    }
    function start() {
      if (s || !o.ready()) return;
      stopVoice();
      var x = s = { chunks: [], peaks: [], size: 0, sec: 0 };
      md.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (st) {
        if (x.off) { st.getTracks().forEach(function (k) { k.stop(); }); return; }
        x.stream = st;
        var opt = { audioBitsPerSecond: 32000 }; if (type) opt.mimeType = type;
        x.rec = new R(st, opt);
        x.rec.ondataavailable = function (e) { if (e.data && e.data.size) { x.chunks.push(e.data); x.size += e.data.size; if (x.size > MAX_BYTES && x.rec.state !== "inactive") x.rec.stop(); } };
        x.rec.onstop = function () { clearInterval(x.timer); if (x.off) return; free(x); if (x.bar) x.bar.classList.add("is-done"); if (x.want) finish(); };
        var an = null, buf = null;
        try { x.ctx = new (window.AudioContext || window.webkitAudioContext)(); an = x.ctx.createAnalyser(); an.fftSize = 1024; x.ctx.createMediaStreamSource(st).connect(an); buf = new Uint8Array(an.fftSize); } catch (e) { an = null; }
        ui(x);
        x.rec.start(1000);
        var t0 = performance.now(), ms = x.bar.querySelector(".mx-rec-w");
        x.timer = setInterval(function () {
          x.sec = (performance.now() - t0) / 1000;
          var pk = 0.1; if (an) { an.getByteTimeDomainData(buf); pk = 0; for (var i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i] - 128) / 128); }
          x.peaks.push(pk);
          var i2 = el("i"); i2.style.setProperty("--h", Math.max(8, Math.round(Math.min(1, pk * 1.6) * 100)) + "%"); ms.appendChild(i2); if (ms.childNodes.length > 60) ms.firstChild.remove();
          x.bar.querySelector(".mx-rec-t").textContent = mmss(Math.floor(x.sec));
          if (x.sec >= MAX_SEC && x.rec.state !== "inactive") x.rec.stop();
        }, 100);
      }).catch(function (e) {
        if (s === x) cancel();
        o.note(e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "اسمح للموقع باستعمال الميكروفون من إعدادات المتصفح ثم حاول مرة أخرى." : "تعذر تشغيل الميكروفون.");
      });
    }
    function ui(x) {
      var bar = x.bar = el("div", "mx-rec"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", t("تسجيل رسالة صوتية"));
      var no = el("button", "mx-rec-x"); no.type = "button"; no.setAttribute("aria-label", t("إلغاء التسجيل")); no.addEventListener("click", function () { cancel(); o.btn.focus({ preventScroll: true }); });
      var tm = el("span", "mx-rec-t", "0:00");
      var w = el("span", "mx-rec-w"); w.setAttribute("aria-hidden", "true"); w.dir = "ltr";
      var go = el("button", "mx-rec-go"); go.type = "button"; go.setAttribute("aria-label", t("إرسال التسجيل")); go.addEventListener("click", finish);
      [no, el("span", "mx-rec-dot"), tm, w, go].forEach(function (n) { bar.appendChild(n); });
      o.form.appendChild(bar); go.focus({ preventScroll: true });
    }
    o.btn.addEventListener("click", start);
    window.addEventListener("pagehide", cancel);
    return { cancel: cancel };
  }
  function uploadVoice(p) {
    return fetch("/api/msgx/voice?d=" + p.d + "&w=" + p.w, { method: "POST", credentials: "same-origin", headers: { "content-type": p.blob.type || "audio/mp4" }, body: p.blob })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (r.status !== 201) throw new Error(VOICE_ERR[j.error] || "تعذر إرسال التسجيل، حاول مرة أخرى."); return j.id; }); }, function () { throw new Error("تعذر الاتصال، تحقق من الإنترنت."); });
  }

  /* ---------- نافذة عامة صغيرة ---------- */
  function sheet(title) {
    var back = document.activeElement, s = el("div", "mx-sheet"), box = el("div", "mx-sheet-box"), head = el("div", "mx-comp-head");
    s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-label", t(title));
    head.appendChild(el("strong", "", title));
    var x = el("button", "mx-comp-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("إغلاق")); head.appendChild(x); box.appendChild(head); s.appendChild(box);
    function close() { s.remove(); document.removeEventListener("keydown", key, true); if (back && back.focus) back.focus({ preventScroll: true }); }
    function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    x.addEventListener("click", close); s.addEventListener("click", function (e) { if (e.target === s) close(); });
    document.addEventListener("keydown", key, true); document.body.appendChild(s);
    return { box: box, close: close, x: x };
  }
  function get(path) { return fetch("/api/" + path, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }); }

  /* ---------- إعادة التوجيه ---------- src: {kind: room|dm, id}. done(target) بعد النجاح */
  var FW_ERR = { silenced: "أنت مكتوم مؤقتاً في هذه المجموعة.", slow_down: "تمهّل قليلاً قبل الرسالة التالية.", cant_message: "لا يمكنك مراسلة هذا الحساب.", you_blocked: "حظرتَ هذا الحساب. ارفع الحظر أولاً.", photo_limit: PHOTO_ERR.photo_limit, voice_limit: VOICE_ERR.voice_limit, storage_full: VOICE_ERR.storage_full, not_found: "الرسالة الأصلية غير متاحة." };
  function forward(src, done) {
    var sh = sheet(src.share ? "مشاركة مع" : "إعادة توجيه إلى"), q = el("input", "mx-find-in"), msg = el("p", "mx-sheet-note"), list = el("div", "mx-sheet-list"), rooms = [], people = [], found = null, busy = false, seq = 0, tm = null;
    q.type = "search"; q.placeholder = t("ابحث بالاسم"); q.setAttribute("aria-label", t("ابحث بالاسم")); msg.setAttribute("role", "status"); msg.hidden = true;
    [q, msg, list].forEach(function (n) { sh.box.appendChild(n); });
    function say(s) { msg.textContent = s ? t(s) : ""; msg.hidden = !s; }
    function row(o) {
      var b = el("button", "mx-sheet-row"); b.type = "button";
      var av = raw("span", "mx-sheet-av", (String(o.name || "?").trim().charAt(0) || "?").toUpperCase()); av.setAttribute("aria-hidden", "true");
      if (o.av) { var im = el("img"); im.alt = ""; im.src = "/api/avatar/" + o.id + "?v=" + o.av; im.addEventListener("load", function () { av.textContent = ""; av.appendChild(im); }); }
      b.appendChild(av); var tx = el("span", "mx-sheet-tx"), nm = raw("strong", "", o.name); tx.appendChild(nm); tx.appendChild(el("small", "", o.room ? "دردشة المجموعة" : "رسالة خاصة")); b.appendChild(tx);
      b.addEventListener("click", function () {
        if (busy) return; busy = true; b.classList.add("is-busy"); say("");
        var s = src.share, body = !s ? { forward: { kind: src.kind, id: src.id } } : o.room ? { body: "", attach: { type: "file", title: s.title, sub: s.sub, href: s.href } } : { body: "📎 " + s.title + "\n" + new URL(s.href, location.href).href }; body[o.room ? "room_id" : "peer"] = o.id; if (o.room) { body.client_id = uid(); if (body.body === undefined) body.body = ""; }
        post(o.room ? "group-chat/send" : "dm/send", body).then(function (r) {
          busy = false; b.classList.remove("is-busy");
          if (r.status === 201) { sh.close(); MX.toast(src.share ? "أُرسلت المحاضرة." : "أُعيد توجيه الرسالة."); done(o, r.j.item); }
          else say(r.status === 0 ? "تعذر الاتصال، تحقق من الإنترنت." : FW_ERR[r.j.error] || "حدث خطأ، حاول مرة أخرى.");
        });
      });
      return b;
    }
    function paint() {
      var k = q.value.trim().toLowerCase(), have = {}, rows = rooms.concat(people).filter(function (o) { return !k || o.name.toLowerCase().indexOf(k) >= 0; });
      rows.forEach(function (o) { if (!o.room) have[o.id] = 1; });
      (found || []).forEach(function (o) { if (!have[o.id]) rows.push(o); });
      list.textContent = ""; rows.forEach(function (o) { list.appendChild(row(o)); });
      if (!rows.length) list.appendChild(el("p", "mx-sheet-none", k ? "لا نتائج." : src.share ? "ابحث عن اسم زميل لإرسالها إليه." : "ابحث عن اسم لإعادة التوجيه إليه."));
    }
    list.appendChild(el("p", "mx-sheet-none", "جارٍ التحميل…"));
    Promise.all([get("group-chat/rooms"), get("dm/threads")]).then(function (r) {
      rooms = (r[0].items || []).map(function (x) { return { room: true, id: x.id, name: x.name }; });
      people = (r[1].items || []).map(function (x) { return { id: x.peer.id, name: x.peer.name, av: x.peer.av }; }); paint();
    });
    q.addEventListener("input", function () {
      found = null; paint(); clearTimeout(tm); var v = q.value.trim(), my = ++seq; if (v.length < 2) return;
      tm = setTimeout(function () { get("dm/people?q=" + encodeURIComponent(v)).then(function (j) { if (my !== seq) return; found = (j.items || []).map(function (p) { return { id: p.id, name: p.name, av: p.hasAvatar === false ? 0 : p.av }; }); paint(); }); }, 300);
    });
    sh.x.focus({ preventScroll: true });
  }

  /* ---------- البحث داخل المحادثة ---------- o: {btn, box, path(q), who(نتيجة), jump(id)} */
  function finder(o) {
    var seq = 0, tm = null, inp = el("input", "mx-find-in"), res = el("div", "mx-find-res"), row = el("div", "mx-find-row"), x = el("button", "mx-find-x", "✕");
    o.box.hidden = true; inp.type = "search"; inp.enterKeyHint = "search"; inp.placeholder = t("ابحث في المحادثة"); inp.setAttribute("aria-label", t("ابحث في المحادثة")); x.type = "button"; x.setAttribute("aria-label", t("إغلاق البحث")); res.hidden = true; res.setAttribute("aria-live", "polite");
    row.appendChild(inp); row.appendChild(x); o.box.appendChild(row); o.box.appendChild(res);
    function close() { seq++; clearTimeout(tm); o.box.hidden = true; inp.value = ""; res.textContent = ""; res.hidden = true; o.btn.setAttribute("aria-expanded", "false"); }
    function none(s) { res.textContent = ""; res.appendChild(el("p", "mx-sheet-none", s)); res.hidden = false; }
    function run() {
      var v = inp.value.trim(), my = ++seq; if (v.length < 2) { res.hidden = true; return; }
      fetch("/api/" + o.path(encodeURIComponent(v)), { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        if (my !== seq) return;
        if (!j.items.length) { none("لا نتائج."); return; }
        res.textContent = ""; res.hidden = false; res.scrollTop = 0;
        j.items.forEach(function (m) {
          var b = el("button", "mx-find-b"); b.type = "button";
          var top = el("span", "mx-find-top"); top.appendChild(raw("strong", "", o.who(m))); top.appendChild(raw("small", "", new Date(m.at).toLocaleDateString(loc(), { day: "numeric", month: "short" }))); b.appendChild(top);
          var s = raw("span", "mx-find-s", m.t); s.setAttribute("dir", "auto"); b.appendChild(s);
          b.addEventListener("click", function () { res.hidden = true; inp.blur(); o.jump(m.id); }); res.appendChild(b);
        });
      }).catch(function () { if (my === seq) none("تعذر البحث، حاول مرة أخرى."); });
    }
    inp.addEventListener("input", function () { clearTimeout(tm); tm = setTimeout(run, 300); });
    inp.addEventListener("focus", function () { if (res.childNodes.length && inp.value.trim().length > 1) res.hidden = false; });
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); o.btn.focus(); } if (e.key === "Enter") { e.preventDefault(); clearTimeout(tm); run(); } });
    x.addEventListener("click", function () { close(); o.btn.focus(); });
    o.btn.addEventListener("click", function () { if (!o.box.hidden) { close(); return; } o.box.hidden = false; o.btn.setAttribute("aria-expanded", "true"); inp.focus(); });
    return { close: close };
  }

  /* ---------- الرسائل المثبتة: شريط أعلى المحادثة، وكل ضغطة تنتقل إلى المثبتة التالية ---------- */
  function pinBar(box, o) { // o: {pins: [{id, t}] الأحدث أولاً, canUnpin, jump(id), unpin(id)}
    var list = o.pins || [], k = list.length ? JSON.stringify(list) + (o.canUnpin ? 1 : 0) : "";
    if (box.dataset.k === k) return;
    box.dataset.k = k; box.textContent = ""; box.hidden = !list.length;
    if (!list.length) return;
    var i = 0, b = el("button", "mx-pin-b"), h = el("strong"), s = raw("span"); b.type = "button"; s.setAttribute("dir", "auto"); b.appendChild(h); b.appendChild(s);
    function paint() { h.textContent = t("رسالة مثبتة") + (list.length > 1 ? " " + (i + 1) + "/" + list.length : ""); s.textContent = list[i].t; }
    b.addEventListener("click", function () { o.jump(list[i].id); i = (i + 1) % list.length; paint(); }); box.appendChild(b);
    if (o.canUnpin) { var x = el("button", "mx-pin-x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("إلغاء التثبيت")); x.addEventListener("click", function () { o.unpin(list[i].id); }); box.appendChild(x); }
    paint();
  }
  function uid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "m-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + "-" + Math.random().toString(36).slice(2, 12); }

  /* ---------- المسودة ---------- نص لم يُرسل لكل محادثة، على هذا الجهاز ولكل حساب وحده. تُحفظ مع كل حرف فلا يضيعها تحديث الموقع */
  var DRAFT = "iq.msgdraft.v1.0";
  function setMe(id) { DRAFT = "iq.msgdraft.v1." + (Number(id) || 0); }
  function drafts() { try { return JSON.parse(localStorage.getItem(DRAFT)) || {}; } catch (e) { return {}; } }
  function draft(key, text) {
    var d = drafts(); if (text === undefined) return d[key] ? String(d[key].s || "") : "";
    if (!text.trim()) { if (!d[key]) return ""; delete d[key]; } else d[key] = { s: text.slice(0, 1000), t: Date.now() };
    Object.keys(d).sort(function (a, b) { return d[b].t - d[a].t; }).slice(30).forEach(function (k) { delete d[k]; });
    try { localStorage.setItem(DRAFT, JSON.stringify(d)); } catch (e) { /* لا مساحة */ }
    return text;
  }

  /* ---------- الإشارة «@» ---------- قائمة الأعضاء فوق حقل الكتابة. o: {input, form, load() ← وعد [{id,name,av}]} */
  function mentions(o) {
    var box = el("div", "mx-at"), people = null, busy = false, hits = [], at = 0, from = -1;
    box.hidden = true; box.id = "mxAt"; box.setAttribute("role", "listbox"); box.setAttribute("aria-label", t("أعضاء المجموعة")); o.form.appendChild(box);
    function need() { if (people || busy) return; busy = true; o.load().then(function (l) { busy = false; if (l) { people = l; update(); } }); }
    function close() { box.hidden = true; hits = []; from = -1; o.input.removeAttribute("aria-activedescendant"); }
    function mark() { Array.prototype.forEach.call(box.children, function (n, i) { n.setAttribute("aria-selected", String(i === at)); if (i === at) { n.scrollIntoView({ block: "nearest" }); o.input.setAttribute("aria-activedescendant", n.id); } }); }
    function choose1(p) {
      var x = o.input, end = x.selectionStart, ins = "@" + p.name + " ", s = from;
      x.value = x.value.slice(0, s) + ins + x.value.slice(end).replace(/^ /, ""); x.selectionStart = x.selectionEnd = s + ins.length; close(); x.focus(); x.dispatchEvent(new Event("input"));
    }
    function update() {
      var x = o.input, m = /(^|\s)@([^\s@]{0,20}(?: [^\s@]{1,20})?)$/.exec(x.value.slice(0, x.selectionStart));
      if (!m || document.activeElement !== x) { close(); return; }
      need(); if (!people) return;
      var q = MX.norm(m[2]); from = x.selectionStart - m[2].length - 1;
      hits = people.filter(function (p) { var n = MX.norm(p.name); return !q || n.indexOf(q) === 0 || n.indexOf(" " + q) > 0; }).slice(0, 20);
      if (!hits.length) { close(); return; }
      box.textContent = ""; at = 0;
      hits.forEach(function (p, i) {
        var b = el("button", "mx-at-b"); b.type = "button"; b.id = "mxAt" + i; b.tabIndex = -1; b.setAttribute("role", "option");
        var av = raw("span", "mx-sheet-av", (String(p.name).trim().charAt(0) || "?").toUpperCase()); av.setAttribute("aria-hidden", "true");
        if (p.av) { var im = el("img"); im.alt = ""; im.loading = "lazy"; im.src = "/api/avatar/" + p.id + "?v=" + p.av; im.addEventListener("load", function () { av.textContent = ""; av.appendChild(im); }); }
        b.appendChild(av); b.appendChild(raw("span", "", p.name));
        b.addEventListener("mousedown", function (e) { e.preventDefault(); }); // يبقى المؤشر في الحقل
        b.addEventListener("click", function () { choose1(p); });
        box.appendChild(b);
      });
      box.hidden = false; mark();
    }
    o.input.addEventListener("input", update); o.input.addEventListener("click", update); o.input.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== o.input) close(); }, 150); });
    o.input.addEventListener("keydown", function (e) {
      if (box.hidden || e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") at = (at + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length;
      else if (e.key === "Enter" || e.key === "Tab") choose1(hits[at]);
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault(); e.stopImmediatePropagation(); if (!box.hidden) mark();
    });
    return { // من كُتب اسمه فعلاً بعد @ : [[رقم، اسم]]
      reset: function () { people = null; close(); },
      find: function (text) { return text.indexOf("@") < 0 || !people ? [] : people.filter(function (p) { return text.indexOf("@" + p.name) >= 0; }).slice(0, 5).map(function (p) { return [p.id, p.name]; }); },
      ready: function (text) { if (text.indexOf("@") >= 0) need(); }
    };
  }
  /* يكتب النص ويميّز «@الاسم» لمن حدّدهم الخادم. at: {u:[[رقم، اسم]]}، me رقمي */
  function atText(node, text, at, me) {
    var list = ((at && at.u) || []).filter(function (x) { return x && x[1]; }).sort(function (a, b) { return b[1].length - a[1].length; }), i = 0;
    while (list.length && i < text.length) {
      var best = null, pos = -1;
      list.forEach(function (x) { var k = text.indexOf("@" + x[1], i); if (k >= 0 && (pos < 0 || k < pos)) { pos = k; best = x; } });
      if (!best) break;
      if (pos > i) node.appendChild(document.createTextNode(text.slice(i, pos)));
      var s = raw(best[0] === me ? "span" : "a", "mx-at-n" + (best[0] === me ? " is-me" : ""), "@" + best[1]); if (best[0] !== me) s.href = "dm.html?u=" + Number(best[0]);
      node.appendChild(s); i = pos + best[1].length + 1;
    }
    if (i < text.length) node.appendChild(document.createTextNode(text.slice(i)));
  }

  /* ---------- التصويت ---------- st: {t, n?, me, x} من الخادم. النتائج تظهر بعد أن يصوّت الطالب أو ينتهي التصويت.
     o: {st, off (لم تُرسل بعد), vote(اختيارات) ← وعد} */
  function pollBox(p, o) {
    var b = el("div", "mx-poll"), st = o.st || { t: 0, me: [], x: 0 }, show = !!st.n, sel = o.sel || (o.sel = []);
   
    var q = raw("strong", "mx-poll-q", p.q); q.setAttribute("dir", "auto"); b.appendChild(q);
    b.appendChild(el("small", "mx-poll-k", t(st.x ? "انتهى التصويت" : p.m ? "تصويت مجهول، يمكنك اختيار أكثر من خيار" : "تصويت مجهول")));
    var list = el("div", "mx-poll-l"); list.setAttribute("role", show ? "list" : p.m ? "group" : "radiogroup"); list.setAttribute("aria-label", p.q); b.appendChild(list);
    var go = null, top = show ? Math.max.apply(null, st.n) : 0;
    function send(v) { if (b.classList.contains("is-busy")) return; b.classList.add("is-busy"); o.vote(v).then(function () { b.classList.remove("is-busy"); }); }
    p.o.forEach(function (name, i) {
      var r, mine = st.me.indexOf(i) >= 0;
      if (show) {
        var pc = st.t ? Math.round(st.n[i] / st.t * 100) : 0;
        r = el("div", "mx-poll-r" + (mine ? " is-me" : "") + (st.n[i] === top && top ? " is-top" : "")); r.setAttribute("role", "listitem");
        r.appendChild(el("b", "", pc + "%")); r.setAttribute("aria-label", name + " " + pc + "%" + (mine ? "، " + t("اختيارك") : ""));
        var tx = raw("span", "mx-poll-t", name); tx.setAttribute("dir", "auto"); r.appendChild(tx);
        var bar = el("i"); bar.style.setProperty("--p", pc + "%"); r.appendChild(bar);
      } else {
        r = el("button", "mx-poll-o" + (p.m ? " is-multi" : "")); r.type = "button"; r.disabled = !!o.off; r.setAttribute("role", p.m ? "checkbox" : "radio"); r.setAttribute("aria-checked", String(sel.indexOf(i) >= 0));
        r.appendChild(el("i")); var tn = raw("span", "", name); tn.setAttribute("dir", "auto"); r.appendChild(tn);
        r.addEventListener("click", function (e) {
          e.stopPropagation(); if (!p.m) { r.setAttribute("aria-checked", "true"); send([i]); return; }
          var k = sel.indexOf(i); if (k >= 0) sel.splice(k, 1); else sel.push(i);
          r.setAttribute("aria-checked", String(k < 0)); go.disabled = !sel.length;
        });
      }
      list.appendChild(r);
    });
    if (p.m && !show) { go = el("button", "mx-poll-go", t("أرسل صوتي")); go.type = "button"; go.disabled = !sel.length || !!o.off; go.addEventListener("click", function (e) { e.stopPropagation(); send(sel.slice()); }); b.appendChild(go); }
    b.appendChild(el("small", "mx-poll-n", st.t ? t("عدد المصوّتين") + ": " + st.t.toLocaleString(loc()) : t("لا أصوات بعد")));
    return b;
  }
  /* نافذة إنشاء تصويت. send({q,o,m}) ← وعد بنص خطأ أو "" */
  function pollForm(send) {
    var sh = sheet("تصويت جديد"), f = el("form", "mx-pf"), q = el("textarea", "mx-pf-in"), opts = el("div", "mx-pf-o"), msg = el("p", "mx-sheet-note");
    sh.box.classList.add("is-form"); f.noValidate = true;
    q.rows = 2; q.maxLength = 200; q.placeholder = t("اكتب سؤالك"); q.setAttribute("aria-label", t("اكتب سؤالك")); q.setAttribute("dir", "auto"); msg.hidden = true; msg.setAttribute("role", "alert");
    function add() {
      if (opts.children.length >= 10) return;
      var i = el("input", "mx-pf-in"), n = opts.children.length + 1; i.type = "text"; i.maxLength = 80; i.placeholder = t("نص الخيار") + " " + n; i.setAttribute("aria-label", t("نص الخيار") + " " + n); i.setAttribute("dir", "auto");
      i.addEventListener("input", function () { if (i === opts.lastChild && i.value.trim()) add(); }); // يظهر خيار جديد وحده
      i.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (i.nextSibling) i.nextSibling.focus(); } });
      opts.appendChild(i);
    }
    add(); add();
    var lb = el("label", "mx-pf-m"), ck = el("input"); ck.type = "checkbox"; lb.appendChild(ck); lb.appendChild(el("span", "", "السماح باختيار أكثر من خيار"));
    var go = el("button", "mx-comp-go", "نشر التصويت"); go.type = "submit";
    [q, opts, lb, el("p", "mx-pf-h", "لا يرى أحد من اختار ماذا. يستطيع كل عضو تغيير صوته حتى ينتهي التصويت."), msg, go].forEach(function (n) { f.appendChild(n); });
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (go.disabled) return;
      var o = Array.prototype.map.call(opts.children, function (i) { return i.value.replace(/\s+/g, " ").trim(); }).filter(Boolean), qs = q.value.replace(/\s+/g, " ").trim();
      var bad = !qs ? "اكتب السؤال." : o.length < 2 ? "اكتب خيارين على الأقل." : o.some(function (x, i) { return o.indexOf(x) !== i; }) ? "يوجد خياران متشابهان." : "";
      msg.textContent = bad ? t(bad) : ""; msg.hidden = !bad; if (bad) return;
      go.disabled = true;
      send({ q: qs, o: o, m: ck.checked }).then(function (err) { if (!err) { sh.close(); return; } go.disabled = false; msg.textContent = t(err); msg.hidden = false; });
    });
    f.addEventListener("input", function () { msg.hidden = true; });
    sh.box.appendChild(f); q.focus({ preventScroll: true });
  }

  /* ارتفاع الشاشة الظاهر فعلاً: 100dvh أكبر من الظاهر في بعض متصفحات الهاتف (ومع لوحة المفاتيح) فتخرج خانة الكتابة من الأسفل */
  (function () {
    var vv = window.visualViewport, root = document.documentElement, log = document.getElementById("log") || document.getElementById("conversation"), raf = 0;
    if (!log) return;
    function fit() {
      raf = 0; if (vv && vv.scale > 1.02) return; // تكبير بالأصابع: لا نغيّر القياس
      var h = Math.round(Math.min(vv ? vv.height : Infinity, window.innerHeight)), top = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      if (!h) return;
      var end = log && log.scrollHeight - log.scrollTop - log.clientHeight < 90;
      root.style.setProperty("--app-h", h + "px"); root.style.setProperty("--app-top", top + "px");
      if (end) log.scrollTop = log.scrollHeight;
    }
    function ask() { if (!raf) raf = requestAnimationFrame(fit); }
    if (vv) { vv.addEventListener("resize", ask); vv.addEventListener("scroll", ask); }
    ["resize", "orientationchange", "pageshow", "focusin", "focusout"].forEach(function (n) { window.addEventListener(n, ask); });
    document.addEventListener("visibilitychange", ask); fit();
  })();

  window.MsgX = { draft: draft, mentions: mentions, atText: atText, pollBox: pollBox, pollForm: pollForm, IMG: IMG, VOICE: VOICE, live: live, typing: typing, typingText: typingText, lastSeenText: lastSeenText, rxRow: rxRow, rxBar: rxBar, same: same, parts: parts, brief: brief, fwBox: fwBox, voiceBox: voiceBox, recorder: recorder, uploadVoice: uploadVoice, stopVoice: stopVoice, forward: forward, finder: finder, photoBox: photoBox, choose: choose, onPaste: onPaste, compose: compose, upload: upload, pinBar: pinBar, keep: keep, uid: uid, idle: idle, rest: rest, setMe: setMe };
})();
