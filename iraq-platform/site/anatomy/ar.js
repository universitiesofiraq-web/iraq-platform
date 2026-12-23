/* ar.js — عربية «مختبر التشريح» (طبقة المنصة، تُحمَّل قبل اللعبة؛).
   T: نصوص الواجهة (تصل من دالة t في اللعبة عبر تعديل في tools/anatomy-lab/patches.json). ما لا يوجد هنا يبقى إنجليزياً: نصوص الدروس وأسماء البنى إنجليزية عمداً.
   N: أسماء المناطق والمواضيع والمستويات والفصول، تعرضها home.js مع الاسم الإنجليزي تحتها. */
(function () {
  "use strict";
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  var lang = ls("ms.lang", "ar"); if (lang !== "en" && lang !== "fa") lang = "ar";
  window.MXL = { lang: lang, ls: ls };

  var T = {
    // الشريط والإعدادات
    "Body": "الجسم", "Play": "تدريب", "Explore": "استكشاف", "Lesson": "الدرس", "Daily": "عظم اليوم", "SOUND ON": "الصوت يعمل", "SOUND OFF": "الصوت متوقف",
    "Progress": "التقدّم", "Settings": "الإعدادات", "Close": "إغلاق", "Levels": "المستويات", "Mode": "الوضع", "Light": "نهاري", "Theme": "السمة", "Original": "الأصلية", "level": "المستوى", "Dark": "ليلي", "Colour": "اللون", "Font": "الخط",
    "Language": "لغة الأسماء", "Sound": "الصوت", "Replay the lesson": "أعد الدرس", "How it works": "كيف يعمل المختبر", "Save your progress": "احفظ تقدّمك", "Your account": "حسابك", "Sign in": "تسجيل الدخول",
    "Body map": "مناطق الجسم", "Zoom in": "تكبير", "Zoom out": "تصغير", "Look": "المظهر", "Accent": "اللون",
    "models: BodyParts3D, Z-Anatomy · CC BY-SA": "النماذج: BodyParts3D, Z-Anatomy · CC BY-SA",
    "Back to the game": "العودة إلى التدريب", "Back to the body map": "العودة إلى المناطق", "Back": "رجوع", "Body regions": "مناطق الجسم",
    // لوحة المفاتيح
    "space": "مسافة", "hint": "تلميح", "check": "تحقّق", "enter": "Enter", "Hint": "تلميح",
    // الدرس
    "Level": "المستوى", "lesson": "الدرس", "start here": "ابدأ من هنا", "the set": "المجموعة", "touch it": "المسها", "spot the odd one": "اكتشف المختلف", "now the names": "الآن الأسماء", "unlocked": "فُتحت", 
    "Next": "التالي", "Find them": "جدها على النموذج", "Show me": "أرني", "Light them all for me": "أظهرها لي", "Got it": "فهمت", "One check first": "سؤال سريع أولاً", "Start round": "ابدأ الجولة", "Continue": "متابعة", "Start": "ابدأ",
    // الجولات
    "Round 1 · type it": "الجولة 1 · اكتب الاسم", "Round 2 · first letter": "الجولة 2 · الحرف الأول", "Warm-up · from memory": "مراجعة · من الذاكرة",
    "Type the name. Wrong keys don't count here.": "اكتب الاسم بالإنجليزية. الأخطاء لا تُحسب هنا.", "Tap check.": "ثم اضغط «تحقّق».", "Enter to check.": "ثم اضغط Enter.",
    "Five bones, from memory. A hint costs a yellow square.": "خمسة عظام من الذاكرة. التلميح يكلّفك مربعاً أصفر.", "done": "اكتملت",
    "Next, the names go away. You get a first letter and a clue.": "الآن تختفي الأسماء: ترى الحرف الأول وتلميحاً فقط.",
    "Everything due came back from memory.": "تذكّرت كل ما حان موعد مراجعته.", "Most of it stuck. The misses come back tomorrow.": "ثبت معظمها. ما أخطأت فيه يعود غداً.",
    // النتائج
    "LEVEL": "المستوى", "today": "اليوم", "tomorrow": "غداً", "warm-up done": "انتهت المراجعة", "first-try recall": "تذكّر من أول محاولة", "next review": "المراجعة القادمة", "wpm": "كلمة/د", "accuracy": "الدقة",
    "Clear the level": "أنهِ المستوى", "Round 3 with no mistakes": "الجولة 3 بلا أخطاء", " (try again: other view, no hints)": " (حاول مجدداً: زاوية أخرى وبلا تلميح)", "Remember them on another day": "تذكّرها في يوم آخر",
    "What you recalled": "ما تذكّرته", "What you solved": "ما حللته", "missed, back tomorrow": "أخطأت، يعود غداً", "missed in round 3, back tomorrow": "أخطأت في الجولة 3، يعود غداً", "missed in round 2, fixed in round 3": "أخطأت في الجولة 2 وصحّحته في 3",
    "mastered": "أتقنته", "first try": "من أول محاولة", "Exam angle": "زاوية الامتحان", "all levels": "كل المستويات", "Play the rounds again": "أعد الجولات", "Redo the lesson": "أعد الدرس", "levels": "المستويات",
    "Pick a level. They're all open.": "اختر مستوى. كلها مفتوحة.", "Each level starts with a two-minute lesson, then three rounds. Stars: clear it · round 3 with no mistakes · remember it on another day.": "كل مستوى درس قصير ثم ثلاث جولات. النجوم: إنهاء المستوى · الجولة 3 بلا أخطاء · تذكّرها في يوم آخر.",
    "cleared": "أُنهي", "NEW": "جديد", "locked": "مقفل", "soon": "قريباً",
    // عظم اليوم
    "Bone of the day": "عظم اليوم", "score": "النتيجة", "streak": "أيام متتالية", "next bone of the day": "عظم اليوم القادم", "Share my result": "شارك نتيجتي", "Today's bones": "عظام اليوم",
    "Copied. Paste it anywhere.": "نُسخت. الصقها أينما تريد.", "Couldn't copy: select the text below.": "تعذّر النسخ: حدّد النص أدناه.",
    "Perfect: all five from memory.": "ممتاز: الخمسة من الذاكرة.", "Strong. Tomorrow's set is a new region.": "أحسنت. مجموعة الغد من منطقة جديدة.", "Some of it stuck. The misses are worth a level.": "ثبت بعضها. راجع ما أخطأت فيه في المستويات.", "Tough one. Play the region's levels and come back tomorrow.": "كانت صعبة. تدرّب على مستويات المنطقة وعد غداً.",
    // المراجعة والتحميل
    "Start warm-up": "ابدأ المراجعة", "Skip to round 1": "تخطَّ إلى الجولة 1", "Loading…": "جارٍ التحميل…",
    "Couldn't load the muscles. Check your connection and try again.": "تعذّر تحميل العضلات. تحقّق من الاتصال وحاول مجدداً.", "Couldn't load that region. Check your connection and try again.": "تعذّر تحميل المنطقة. تحقّق من الاتصال وحاول مجدداً.",
    "Sign in to unlock the muscles": "سجّل الدخول لفتح العضلات", "Sign in to keep going": "سجّل الدخول للمتابعة", "The muscle regions open with a Google sign-in. It's free.": "تفتح مناطق العضلات بعد تسجيل الدخول. مجاناً.", "Continue with Google": "تسجيل الدخول",
    "Your progress and your review schedule are saved to your account and follow you on every device. Reviews and the bone of the day stay open.": "يُحفظ تقدّمك ومواعيد مراجعتك في حسابك وتجدها على كل أجهزتك. المراجعة وعظم اليوم يبقيان مفتوحين.",
    // الاستكشاف
    "‹ Prev": "السابق", "Next ›": "التالي", "List": "القائمة", "Whole skeleton": "الهيكل كاملاً", "Explore it": "استكشفها", "Back view": "من الخلف", "From behind": "من الخلف", "Front view": "من الأمام", "Palm view": "من راحة اليد", "Right side": "من اليمين", "Sole view": "من الأخمص", "Top view": "من الأعلى",
    // الجولة التعريفية
    "Learn the skeleton by typing it": "تعلّم التشريح بكتابة الأسماء", "A bone lights up. You type its name, and it turns to dust. That's the whole game.": "تضيء بنية على النموذج، فتكتب اسمها بالإنجليزية وتختفي. هذه هي الفكرة كلها.",
    "Three rounds, each a little harder": "ثلاث جولات، كل واحدة أصعب قليلاً", "A 2-minute lesson first. Then you copy the name, then you get only its first letter, then you type it from memory.": "درس قصير أولاً، ثم تنسخ الاسم، ثم ترى حرفه الأول فقط، ثم تكتبه من الذاكرة.",
    "copy the name": "انسخ الاسم", "first letter only": "الحرف الأول فقط", "from memory": "من الذاكرة", "Skip": "تخطَّ", "Start playing": "ابدأ التدريب"
  };
  // نصوص فيها أرقام
  function cnt(n, one, two, few, many) { n = +n; return n === 1 ? one : n === 2 ? two : n <= 10 ? n + " " + few : n + " " + many; }
  var P = [
    [/^Round 3 · /, function () { return "الجولة 3 · من الذاكرة"; }], [/^No hints\. Type each/, function () { return "بلا تلميحات. اكتب كل اسم من الذاكرة."; }], [/^No hints[.,]/, function () { return "بلا تلميحات، والنموذج من زاوية أخرى."; }],
    [/^← → next /, function () { return "اسحب للتدوير · قرّب بإصبعين أو بعجلة الفأرة"; }],
    [/^You finished <b>(\d+)<\/b> levels\./, function (m) { return "أنهيت <b>" + m[1] + "</b> مستويات. سجّل الدخول لفتح الباقي مجاناً."; }],
    [/^(\d+) levels?$/, function (m) { return cnt(m[1], "مستوى واحد", "مستويان", "مستويات", "مستوى"); }],
    [/^(\d+) of (\d+) found$/, function (m) { return "وجدت " + m[1] + " من " + m[2]; }],
    [/^All (\S+) are unlocked\./, function () { return "فُتحت كلها. من الآن لا تضيء البنية إلا عندما <b>تكتب اسمها</b>."; }],
    [/^These are the <b>.*<\/b> .* of this run, lit up\./, function () { return "هذه بنى هذا المستوى مضيئة. اسحب لتدوير النموذج وانظر إلى كل واحدة."; }],
    [/^First letter and a clue\. (.*)$/, function (m) { return "الحرف الأول وتلميح. " + m[1]; }],
    [/^All (\d+) dissolved\.$/, function (m) { return "أنهيت كل البنى (" + m[1] + ")."; }],
    [/^level (\d+) cleared$/, function (m) { return "أنهيت المستوى " + m[1]; }],
    [/^(\d+) days?$/, function (m) { return cnt(m[1], "يوم واحد", "يومان", "أيام", "يوماً"); }],
    [/^in (\d+) days$/, function (m) { return "بعد " + cnt(m[1], "يوم", "يومين", "أيام", "يوماً"); }],
    [/^ \(first review (.*)\)$/, function (m) { return " (أول مراجعة " + m[1] + ")"; }],
    [/^Practise level (\d+)$/, function (m) { return "تدرّب على المستوى " + m[1]; }],
    [/^name the /, function () { return "اكتب اسم البنية المضيئة"; }],
    [/^Welcome back\. /, function () { return "أهلاً بعودتك. اكتب من الذاكرة أسماء البنى التي حان موعد مراجعتها اليوم."; }],
    [/^Each (muscle|bone|artery|vein|organ|\w+) comes back right before you would forget it/, function () { return "تعود كل بنية قبل أن تنساها بقليل. إن أصبت، تأخّر موعدها التالي."; }],
    [/^(\d+) h (\d+) min$/, function (m) { return m[1] + " س " + m[2] + " د"; }], [/^(\d+) min$/, function (m) { return m[1] + " د"; }]
  ];
  if (lang === "ar") window.__mxT = function (en) {
    if (typeof en !== "string") return en;
    if (Object.prototype.hasOwnProperty.call(T, en)) return T[en];
    for (var i = 0; i < P.length; i++) { var m = P[i][0].exec(en); if (m) return P[i][1](m); }
    return en;
  };
  MXL.count = cnt;

  MXL.N = {
    // المناطق
    "Head & neck": "الرأس والرقبة", "Brain & spinal cord": "الدماغ والحبل الشوكي", "Back & spine": "الظهر والعمود الفقري", "Thorax": "الصدر", "Upper limb": "الطرف العلوي", "Abdomen": "البطن", "Pelvis & perineum": "الحوض والعجان", "Lower limb": "الطرف السفلي", "Whole body": "الجسم كاملاً",
    // الأجهزة
    "bones": "العظام", "landmarks": "المعالم العظمية", "joints": "المفاصل والأربطة", "muscles": "العضلات", "vessels": "الأوعية", "nerves": "الأعصاب", "organs": "الأعضاء",
    // المواضيع
    "Skull": "الجمجمة", "Skull openings": "ثقوب الجمجمة", "Spine & pelvis joints": "مفاصل العمود والحوض", "Head muscles": "عضلات الرأس", "Eye, tongue & throat muscles": "عضلات العين واللسان والحلق", "Chest & abdomen muscles": "عضلات الصدر والبطن",
    "Head & neck arteries": "شرايين الرأس والرقبة", "Smaller veins & sinuses": "الأوردة الصغيرة والجيوب", "Cranial nerves": "الأعصاب القحفية", "Trigeminal nerve branches": "فروع العصب ثلاثي التوائم",
    "Eye": "العين", "Ear": "الأذن", "Mouth, throat & glands": "الفم والحلق والغدد", "Lymph nodes": "العقد اللمفية", "Brain": "الدماغ", "Inside the brain & spinal cord": "داخل الدماغ والحبل الشوكي", "Gyri of the brain": "تلافيف الدماغ", "Inner and under surface of the brain": "السطح الداخلي والسفلي للدماغ",
    "Brainstem and cerebellum": "جذع الدماغ والمخيخ", "Nuclei of the thalamus": "نوى المهاد", "Basal ganglia and deep nuclei": "العقد القاعدية والنوى العميقة", "Brain tracts and ventricles": "مسارات الدماغ وبطيناته", "Meninges": "السحايا",
    "Spine": "العمود الفقري", "Vertebra & ribs": "الفقرة والأضلاع", "Back muscles": "عضلات الظهر", "Brachial plexus & spinal nerve": "الضفيرة العضدية والعصب الشوكي", "Ribs & sternum": "الأضلاع والقص", "Arteries": "الشرايين", "Veins": "الأوردة", "Chest & arm arteries": "شرايين الصدر والذراع", "Nerves": "الأعصاب", "Nerves of the neck & chest": "أعصاب الرقبة والصدر", "Lungs & airway": "الرئتان والمجرى الهوائي", "Heart": "القلب",
    "Shoulder": "الكتف", "Arm": "الذراع", "Hand": "اليد", "Arm landmarks": "معالم الذراع", "Arm joints": "مفاصل الذراع", "Shoulder & arm muscles": "عضلات الكتف والعضد", "Forearm & hand muscles": "عضلات الساعد واليد",
    "Abdomen & pelvis arteries": "شرايين البطن والحوض", "Organs": "الأعضاء", "Peritoneum": "الصفاق", "Bile ducts & lower gut": "القنوات الصفراوية والأمعاء السفلية", "Pelvis": "الحوض", "Pelvis landmarks": "معالم الحوض", "Male pelvic organs": "أعضاء الحوض عند الذكر", "Female pelvic organs": "أعضاء الحوض عند الأنثى",
    "Leg": "الساق والفخذ", "Foot": "القدم", "Leg landmarks": "معالم الطرف السفلي", "Leg joints": "مفاصل الطرف السفلي", "Hip & thigh muscles": "عضلات الورك والفخذ", "Leg & foot muscles": "عضلات الساق والقدم", "Leg arteries": "شرايين الطرف السفلي", "Skeleton": "الهيكل العظمي", "Whole-body muscles": "عضلات الجسم",
    // الفصول
    "Nose and paranasal sinuses": "الأنف والجيوب جار الأنفية", "Mouth, pharynx and larynx": "الفم والبلعوم والحنجرة", "Glands of the head and neck": "غدد الرأس والرقبة", "The brain at a glance": "الدماغ بنظرة سريعة", "Cerebral hemisphere: outer surface": "نصف الكرة المخية: السطح الخارجي", "Inner and under surface": "السطح الداخلي والسفلي", "Brainstem": "جذع الدماغ", "Cerebellum": "المخيخ", "Diencephalon": "الدماغ البيني", "Basal ganglia and limbic system": "العقد القاعدية والجهاز الحوفي", "White matter and the visual pathway": "المادة البيضاء والمسار البصري", "Ventricles and CSF": "البطينات والسائل الدماغي الشوكي", "Blood supply and venous sinuses": "التروية الدموية والجيوب الوريدية", "Spinal cord": "الحبل الشوكي",
    "Pleura and lungs": "الجنبة والرئتان", "Trachea and bronchi": "الرغامى والقصبات", "Mediastinum: thymus and lymph nodes": "المنصف: التوتة والعقد اللمفية", "Abdominal organs at a glance": "أعضاء البطن بنظرة سريعة", "The gut tube": "الأنبوب الهضمي", "Liver, gallbladder and bile ducts": "الكبد والمرارة والقنوات الصفراوية", "Kidneys, adrenals and solid organs": "الكليتان والكظريتان والأعضاء الصلبة", "Rectum and anal canal": "المستقيم والقناة الشرجية", "Male pelvis": "حوض الذكر", "Female pelvis": "حوض الأنثى",
    // المستويات
    "8 you can touch": "8 عظام تلمسها", "hidden 6": "6 عظام مخفية", "base + hyoid": "القاعدة واللامي", "speed run": "تحدي السرعة", "ear bones": "عظيمات السمع", "holes in the skull floor": "ثقوب أرضية الجمجمة", "skull base": "قاعدة الجمجمة", "points you can feel": "نقاط تتحسّسها", "jaw & ribs": "الفك والأضلاع", "chewing": "المضغ", "eyes & forehead": "العينان والجبهة", "mouth & cheeks": "الفم والخدان", "neck": "الرقبة", "rectus muscles": "العضلات المستقيمة", "obliques + eyelid": "المائلتان والجفن", "tongue + pharynx": "اللسان والبلعوم", "larynx": "الحنجرة", "front of the neck": "مقدمة الرقبة", "external carotid": "السباتي الظاهر", "neck trunks": "جذوع الرقبة", "brain & eye": "الدماغ والعين", "face & neck": "الوجه والرقبة", "sinuses": "الجيوب", "I to VI": "من الأول إلى السادس", "VII to XII": "من السابع إلى الثاني عشر", "three divisions": "الأقسام الثلاثة", "branches of V3": "فروع V3", "eyeball": "كرة العين", "tears": "جهاز الدمع", "outer & middle ear": "الأذن الخارجية والوسطى", "inner ear": "الأذن الداخلية", "sinuses & palate": "الجيوب والحنك", "mouth & pharynx": "الفم والبلعوم", "glands": "الغدد", "head & neck": "الرأس والرقبة",
    "lobes": "الفصوص", "strips & cerebellum": "التلفيفان المركزيان والمخيخ", "brainstem": "جذع الدماغ", "deep brain": "الدماغ العميق", "ventricles & limbic": "البطينات والحوفي", "sulci": "الأتلام", "frontal": "الجبهي", "parietal": "الجداري", "temporal": "الصدغي", "occipital & insula": "القذالي والجزيرة", "inner surface": "السطح الداخلي", "two sulci": "تلمان", "under surface": "السطح السفلي", "midbrain": "الدماغ المتوسط", "pons & medulla": "الجسر والنخاع المستطيل", "cerebellum": "المخيخ", "senses": "الحواس", "motor & limbic": "الحركي والحوفي", "back & middle": "الخلفي والأوسط", "third ventricle": "البطين الثالث", "basal ganglia": "العقد القاعدية", "motor loop & limbic": "الحلقة الحركية والحوفي", "fibre bundles": "الحزم الليفية", "visual pathway": "المسار البصري", "layers": "الطبقات", "dural folds": "طيات الجافية", "ventricles": "البطينات", "spinal cord": "الحبل الشوكي",
    "6 parts": "6 أجزاء", "count down": "العد التنازلي", "vertebra": "الفقرة", "rib": "الضلع", "spine": "العمود الفقري", "erector spinae": "ناصبة الفقار", "ribs and loin": "الأضلاع والقطن", "deep layer": "الطبقة العميقة", "under the skull": "تحت الجمجمة", "spinal nerve": "العصب الشوكي", "trunks & cords": "الجذوع والحبال", "small branches": "الفروع الصغيرة", "the cage": "القفص الصدري", "count": "عدّ الأضلاع", "ribs": "الأضلاع", "aorta": "الأبهر", "trunk": "الجذع", "chest wall": "جدار الصدر", "laryngeal nerves": "أعصاب الحنجرة", "phrenic & vagal trunks": "الحجابي والمبهم", "airway": "المجرى الهوائي", "chambers": "الحجرات", "inside the chambers": "داخل الحجرات", "valves": "الصمامات", "coronary vessels": "الأوعية التاجية", "chest": "الصدر",
    "girdle": "حزام الكتف", "arm": "الذراع", "carpals": "عظام الرسغ", "metacarpals": "عظام المشط", "phalanges": "السلاميات", "scapula": "لوح الكتف", "humerus": "العضد", "forearm": "الساعد", "shoulder girdle": "حزام الكتف", "shoulder joint": "مفصل الكتف", "elbow and forearm": "المرفق والساعد", "wrist and hand": "الرسغ واليد", "the big six": "الستة الكبار", "rotator cuff": "الكفة المدوّرة", "shoulder blade": "لوح الكتف", "surface flexors": "المثنيات السطحية", "finger flexors": "مثنيات الأصابع", "surface extensors": "الباسطات السطحية", "deep extensors": "الباسطات العميقة", "thumb": "الإبهام", "palm": "راحة اليد", "armpit": "الإبط", "arm & hand": "الذراع واليد",
    "belly wall": "جدار البطن", "diaphragm & back wall": "الحجاب والجدار الخلفي", "coeliac": "الجذع البطني", "gut": "الأمعاء", "big organs": "الأعضاء الكبيرة", "omenta & mesos": "الثروب والمساريق", "mesentery & liver": "المساريق والكبد", "digestive tube": "الأنبوب الهضمي", "bile ducts": "القنوات الصفراوية", "urinary & glands": "البولي والغدد", "pelvic ring": "حلقة الحوض", "hip socket": "الحُق", "sciatic notches": "الثلمتان الوركيتان", "pelvis": "الحوض", "wall & pelvis": "الجدار والحوض", "rectum & anus": "المستقيم والشرج", "bladder & glands": "المثانة والغدد", "testis & penis": "الخصية والقضيب", "urethra": "الإحليل", "uterus & ovaries": "الرحم والمبيضان", "vagina & broad lig.": "المهبل والرباط العريض", "ligaments": "الأربطة",
    "leg bones": "عظام الساق والفخذ", "tarsals": "عظام رسغ القدم", "metatarsals": "أمشاط القدم", "femur": "الفخذ", "knee and leg": "الركبة والساق", "ankle and foot": "الكاحل والقدم", "hip": "الورك", "knee": "الركبة", "knee capsule": "محفظة الركبة", "ankle": "الكاحل", "foot": "القدم", "buttock": "الألوية", "quadriceps": "رباعية الرؤوس", "hamstrings": "عضلات خلف الفخذ", "adductors": "المقرّبات", "deep rotators": "المدوّرات العميقة", "pelvic floor": "قاع الحوض", "calf": "الربلة", "front of the leg": "مقدمة الساق", "side and deep back": "الجانب والخلف العميق", "top and sole": "ظهر القدم وأخمصها", "deep sole": "الأخمص العميق", "thigh & knee": "الفخذ والركبة", "leg & foot": "الساق والقدم", "hip & thigh": "الورك والفخذ", "big bones": "العظام الكبيرة", "head to toe": "من الرأس إلى القدم", "marathon": "الماراثون", "head to shoulder": "من الرأس إلى الكتف", "arm, belly, back": "الذراع والبطن والظهر", "hip to heel": "من الورك إلى الكعب", "neck & arm": "الرقبة والذراع", "belly & leg": "البطن والساق", "portal & leg": "البابي والساق", "arm & axilla": "الذراع والإبط", "abdomen & leg": "البطن والساق"
  };
})();
