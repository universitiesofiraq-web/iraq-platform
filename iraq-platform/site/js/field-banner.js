/* js/field-banner.js — بانر الرئيسية بحسب مجال الكلية: لون ورسم وعبارة لكل مجال.
   البانر الطبي المتحرك ومختبر التشريح ليسا هنا: يحمّلهما js/medical-home.js لطلاب كلية الطب المؤكَّدين فقط،
   وعندها يحل محل هذا البانر. التصنيف من اسم الكلية وهو للمظهر فقط، لا يفتح صلاحية ولا ملفاً. */
(function (root) {
  "use strict";
  // الترتيب مهم: «علوم الحاسوب» قبل «العلوم»، و«العلوم الإسلامية» و«العلوم السياسية» قبلها أيضاً
  var RULES = [
    ["computing", /حاسوب|حاسبات|معلومات|معلوماتيه|برمج|سيبراني|ذكاء/],
    ["health", /(^| )(ال)?طب|صيدل|اسنان|تمريض|صحيه|طبيه|بيطري/],
    ["engineering", /هندس|تقني/],
    ["islamic", /اسلامي|شريعه|فقه/],
    ["law", /قانون|حقوق|سياسي/],
    ["business", /ادار|اقتصاد|محاسب|مصرف|سياح/],
    ["agriculture", /زراع|غابات|اغذيه/],
    ["arts", /فنون|تصميم/],
    ["sport", /بدني|رياضه/],
    ["science", /(^| )(كليه )?(ال)?علوم($| )/],
    ["education", /تربيه|اداب|لغات|السن|اعلام|اثار/]
  ];
  function fieldOf(college) {
    var n = String(college || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(n)) return RULES[i][0];
    return "";
  }
  var TEXT = {
    computing: ["نبني الفكرة سطراً سطراً", "Building ideas, line by line"],
    health: ["علمٌ يخدم صحة الإنسان", "Knowledge in the service of health"],
    engineering: ["من المخطط إلى الواقع", "From blueprint to reality"],
    islamic: ["علمٌ راسخ وفهمٌ عميق", "Rooted knowledge, deep understanding"],
    law: ["العدل أساسه المعرفة", "Justice begins with knowledge"],
    business: ["قرارٌ أدق بأرقامٍ أوضح", "Sharper decisions, clearer numbers"],
    agriculture: ["معرفةٌ تنمو وتُثمر", "Knowledge that grows"],
    arts: ["حيث تصير الفكرة شكلاً", "Where ideas take shape"],
    sport: ["قوةٌ تقودها المعرفة", "Strength guided by knowledge"],
    science: ["نسأل، نجرّب، نفهم", "Ask, test, understand"],
    education: ["الكلمة التي تصنع الأجيال", "Words that shape generations"]
  };
  var ART = {
    computing: '<rect x="62" y="34" width="176" height="112" rx="10"/><path d="M62 58h176"/><circle cx="76" cy="46" r="3"/><circle cx="88" cy="46" r="3"/><path d="m112 82-20 20 20 20m76-40 20 20-20 20M162 76l-24 52"/>',
    health: '<circle cx="150" cy="90" r="66" opacity=".45"/><path d="M38 94h60l12-28 20 60 18-46 10 14h104"/><path d="M140 22h20v18h18v20h-18v18h-20V60h-18V40h18z"/>',
    engineering: '<circle cx="128" cy="94" r="34"/><circle cx="128" cy="94" r="12"/><path d="M128 46v14M128 128v14M80 94h14M162 94h14M94 60l10 10M152 118l10 10M162 60l-10 10M104 118l-10 10"/><path d="M186 140h70L186 46zM200 126h24l-24-32z"/>',
    islamic: '<path d="m150 28 16 38 38-16-16 38 38 16-38 16 16 38-38-16-16 38-16-38-38 16 16-38-38-16 38-16-16-38 38 16z"/><circle cx="150" cy="104" r="24"/><circle cx="150" cy="104" r="72" stroke-dasharray="3 7" opacity=".5"/>',
    law: '<path d="M150 36v108M112 146h76M84 58h132"/><circle cx="150" cy="44" r="7"/><path d="M84 58l-26 46h52zM216 58l-26 46h52z"/><path d="M58 104a26 14 0 0 0 52 0M190 104a26 14 0 0 0 52 0"/>',
    business: '<path d="M56 144h192M76 144V104h24v40M118 144V84h24v60M160 144V96h24v48M202 144V58h24v86"/><path d="m70 88 58-30 42 14 56-42m-22 0h22v22"/>',
    agriculture: '<path d="M150 148V70M150 104c-44 2-58-22-58-44 36 0 56 14 58 44zM150 84c40 2 56-22 56-46-34 0-54 16-56 46z"/><path d="M60 148h180M88 160h124"/><circle cx="232" cy="46" r="15"/>',
    arts: '<path d="M148 30c-50 0-86 30-86 68 0 34 30 54 62 50 18-2 6-24 22-28 24-6 74 12 80-32 4-34-32-58-78-58z"/><circle cx="102" cy="82" r="9"/><circle cx="134" cy="56" r="9"/><circle cx="178" cy="58" r="9"/><circle cx="198" cy="88" r="9"/>',
    sport: '<ellipse cx="150" cy="96" rx="104" ry="56"/><ellipse cx="150" cy="96" rx="80" ry="36"/><ellipse cx="150" cy="96" rx="56" ry="17"/><circle cx="212" cy="40" r="16"/><path d="m34 52 40 12m-50 16 40 6"/>',
    science: '<ellipse cx="150" cy="90" rx="86" ry="30"/><ellipse cx="150" cy="90" rx="86" ry="30" transform="rotate(60 150 90)"/><ellipse cx="150" cy="90" rx="86" ry="30" transform="rotate(120 150 90)"/><circle cx="150" cy="90" r="11"/>',
    education: '<path d="M150 62c-22-18-52-20-84-12v92c32-8 62-6 84 12 22-18 52-20 84-12V50c-32-8-62-6-84 12zM150 62v92"/><path d="M84 74q24-3 46 8M84 96q24-3 46 8M216 74q-24-3-46 8M216 96q-24-3-46 8"/><path d="m150 14 30 12-30 12-30-12z"/>'
  };
  function apply(college) {
    var hero = document.getElementById("home"), field = fieldOf(college);
    if (!hero || !field) return "";
    var en = window.I18N && I18N.lang === "en" ? 1 : 0;
    hero.setAttribute("data-field", field);
    var art = hero.querySelector(".study-art");
    if (art) art.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + ART[field] + "</g>";
    var eyebrow = hero.querySelector(".eyebrow");
    if (eyebrow) { eyebrow.textContent = TEXT[field][en]; eyebrow.classList.add("field-line"); eyebrow.setAttribute("data-i18n-skip", ""); }
    return field;
  }
  var api = { fieldOf: fieldOf, apply: apply, fields: Object.keys(ART) };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }
  root.IqFieldBanner = api;
  if (root.IQ_DEPT && root.SITE) apply(root.SITE.college);
})(typeof window === "object" ? window : globalThis);
