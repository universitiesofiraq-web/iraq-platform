# تجهيز الملفات قبل الرفع (site/js/convert.js)

- PDF: يُفحص في المتصفح (يفتح، كل صفحة تُرسم، لا كلمة مرور). التالف والمحمي والفارغ لا يُرفع.
- الصور: تتحول إلى PDF في المتصفح نفسه، وعدة صور = ملف واحد. لا يخرج شيء من الموقع.
- PowerPoint وWord وExcel: لا تحويل أميناً داخل المتصفح. بلا تفعيل يظهر للرافع كيف يحفظها PDF من جهازه.

فحص الخادم (netlify/lib/core.mjs وpdfcheck.mjs) والمراجعة والصلاحيات والحصص لم تتغير.

## التحويل عبر Google Drive (مطفأ حتى يفعّله صاحب المنصة)

الملف يُرفع مؤقتاً إلى Google Drive **للرافع نفسه** (صلاحية drive.file) ثم يُصدَّر PDF ويُحذف.

1. Google Cloud Console، المشروع الذي فيه عميل OAuth للمنصة: APIs & Services ← فعّل **Google Drive API**.
2. تأكد أن عنوان الموقع في Authorized JavaScript origins.
3. Google Auth Platform ← Audience ← **Publish app** (In production). في وضع Testing تُرفض صلاحية Drive بخطأ 403 إلا لمن أُضيف في Test users.
4. في Cloudflare: `DRIVE_CONVERT=1` (ومعه `GOOGLE_CLIENT_ID` الموجود). للإيقاف احذفه.

أول ملف Office يحتاج ضغطة «حوّل إلى PDF» وموافقة Google، ثم تتحول الملفات وحدها نحو ساعة.
بعد التحويل يُقارن عدد الشرائح ونص الأصل بالناتج، ولا يُرفع قبل أن يراجع الرافع الصفحات.
حد Google: لا يصدّر ملفاً ناتجه أكبر من 10 ميغا. **لم يُجرَّب مع Google الحقيقي** (الفحص بمحاكي).
