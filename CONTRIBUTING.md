# طريقة العمل في فريق «دفعتنا»

دليل قصير لكل من يطوّر المنصة. اقرأه مرة واحدة قبل أول طلب دمج.

## القاعدة الأساسية
- **لا أحد يكتب على `main` مباشرة.** كل تغيير في فرع، ثم طلب دمج (Pull Request)، ثم مراجعة المالك، ثم الدمج.
- `main` هو ما يُنشر على الموقع. كل دمج فيه يصل إلى الطلاب خلال دقائق.

## خطوات أي مهمة
1. حدّث نسختك: `git checkout main && git pull`
2. افتح فرعاً باسم واضح:
   - `feat/اسم-الميزة` لميزة جديدة، مثل `feat/chat-notify`
   - `fix/اسم-المشكلة` لإصلاح، مثل `fix/pdf-ipad`
   - `docs/...` للتوثيق
3. اعمل وارفع تغييرات صغيرة: `git push -u origin feat/...`
4. افتح طلب دمج إلى `main` واملأ القائمة التي تظهر فيه.
5. Cloudflare يعطي رابط معاينة للفرع تلقائياً (في تعليق داخل الطلب). جرّب عليه، خصوصاً على الهاتف وiPad.
6. انتظر نجاح الفحوص ✅ وموافقة المالك، ثم يُدمج.

طلب صغير (يوم أو يومان من العمل) أفضل من طلب كبير: مراجعته أسرع وتعارضاته أقل.

## تقسيم العمل
لتقليل التعارض، كل شخص يأخذ منطقة:

| المنطقة | الملفات |
|---|---|
| الواجهة | `iraq-platform/site/` (الصفحات وCSS وJS) |
| الخادم | `iraq-platform/functions/` و`iraq-platform/netlify/lib/` |
| قاعدة البيانات | `iraq-platform/migrations/` (بتنسيق مع المالك فقط) |
| القارئ «اكتب وظلّل» | `site/pdf-notes.html` و`site/js/studio-*.js` |

ملفات يلمسها الجميع، **نسّق قبل تعديلها** في مجموعة الفريق:
`site/sw.js`، `site/js/app.js`، `site/js/i18n.js`، `site/css/dfa.css`، `site/platform.html`.

## الفحوص
هذه الأوامر نفسها التي يشغّلها GitHub على كل طلب دمج (`.github/workflows/ci.yml`). شغّلها قبل فتح الطلب.

وظيفة `unit` (من داخل `iraq-platform/` إلا سطر الممثلين):

```bash
node --test tests/*.test.mjs
node --no-warnings tests/pdfnotes_api_check.mjs
node --no-warnings tests/study_assistant_check.mjs
node scripts/gen-qb-migrations.mjs --check
node scripts/gen-migrations.mjs --check
# من جذر المستودع:
node --test tests/representatives-v2.test.cjs
```

وفيها أيضاً فحص صياغة (`node --check`) لملفات `site/js/*.js` و`site/sw.js` و`functions/_lib/*.js` و`netlify/lib/*.mjs` و`functions/api/**/*.js`؛ نصّه في `ci.yml`.

وظيفة `browser` (من داخل `iraq-platform/`، بعد نجاح `unit`):

```bash
for t in journeys invites_page upload_center upload_simple qb_student qb_admin reader_pro lecture_position mobile_v1_smoke async_boot; do
  python -I "tests/browser/$t.py"
done
```

فحوص المتصفح تحتاج: `pip install playwright==1.63.0` ثم `python -m playwright install chromium`.
الطلب الأحمر ❌ لا يُدمج.

## قواعد لا استثناء فيها
- **لا أسرار في الكود ولا في المحادثات:** مفاتيح VAPID، `GRADES_SECRET`، `UPLOAD_CODES`، معرّفات D1، كلمات المرور. هذه في إعدادات Cloudflare عند المالك فقط.
- **لا بيانات طلاب حقيقية** في المستودع أو في الفحوص (أسماء، أرقام، درجات). استعمل بيانات وهمية.
- **الترحيلات** (`migrations/`): كل جملة `IF NOT EXISTS`، وبعد إضافة ملف شغّل `node scripts/gen-migrations.mjs`. الترحيل يُطبَّق على قاعدة الإنتاج تلقائياً عند النشر، فلا ترحيل يحذف بيانات.
- **الصلاحيات والدخول والدرجات** (`functions/_lib/auth.js` وما يشبهه): أي تغيير فيها يُشرح بوضوح في الطلب.
- **الكاش:** `site/sw.js` يجلب صفحات الموقع وCSS وJS من الشبكة أولاً بـ`cache: "no-cache"` (يتحقق من الخادم في كل طلب)، ولا يستعمل النسخة المحفوظة إلا بلا إنترنت. لذلك نسيان رفع `V` **لا** يُبقي الطلاب المتصلين على CSS/JS قديم. ارفع `?v=` في الصفحة عند تغيير CSS أو JS (يفيد كاش المتصفح العادي حين لا يكون العامل مسيطراً). ارفع `V` فقط حين تريد: مسح نسخ العمل بلا إنترنت القديمة (عند التفعيل يحذف العامل كل `ms-v*` غير الحالي)، أو إعادة تنزيل ملفات `.pdf` الثابتة من الموقع إن وُجدت (لا يوجد منها شيء في `site/` الآن؛ هذه وحدها تُقرأ من الكاش أولاً)، أو تحديث قائمة `SHELL` المحفوظة مسبقاً.
- **النصوص:** كل نص عربي جديد في الواجهة يحتاج ترجمته في `i18n.js`.
- **صفحة تحتاج بيانات القسم** (`COURSES` و`SEMESTERS` و`IQ_DEPT`…): تُحمَّل بطلب غير متزامن. ضع `<script src="data/courses.js">` ثم `<script src="js/boot.js">`، وكل سكربت يلي ذلك (خارجي أو داخلي) اجعل نوعه `type="text/iq-defer"`؛ يُنفَّذ بترتيبه بعد وصول البيانات. السكربت المؤجَّل لا ينتظر `DOMContentLoaded` ولا `load` (قد يكونان وقعا قبله): افحص `document.readyState` أولاً. ما لا يحتاج البيانات (مثل `theme.js` و`api-client.js`) يبقى عادياً قبل `courses.js`. يتحقق منه `tests/browser/async_boot.py`.

## إذا حدث تعارض (Conflict)
```bash
git checkout main && git pull
git checkout فرعك
git merge main        # حلّ التعارض في الملفات، ثم:
git add . && git commit
git push
```
لا تستعمل `git push --force` على فرع يعمل عليه غيرك.

## إعداد المالك (مرة واحدة)
1. **Settings → Collaborators:** أضف كل مطوّر بحسابه، بصلاحية Write.
2. **Settings → Branches → Add rule** على `main`:
   - Require a pull request before merging، مع Require approvals = 1 وRequire review from Code Owners
   - Require status checks to pass: اختر `unit` و`browser`
   - Do not allow bypassing the above settings (اختياري: يطبّق القواعد عليك أيضاً)
3. **Cloudflare Pages → Settings → Builds:** تأكد أن معاينات الفروع مفعّلة (Preview deployments: All non-production branches).
4. الأسرار تبقى في Cloudflare فقط، ولا تُعطى صلاحية حساب Cloudflare إلا لمن يحتاجها فعلاً.
