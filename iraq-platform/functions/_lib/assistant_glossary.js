// functions/_lib/assistant_glossary.js — أسماء عربية معتمدة لمصطلحات طبية (على نهج المعجم الطبي الموحد). منقول من ميدكسا. لطلاب كلية الطب المؤكَّدين فقط.
// لماذا: النماذج المجانية تخترع أحياناً اسماً عربياً خاطئاً (مثل «المهاد» للـ hypothalamus، و«النخاع الخلفي» للـ posterior pituitary)،
// فيحفظ الطالب الخطأ. القاعدة: يُكتب الاسم العربي فقط حين يكون هنا، وإلا يبقى المصطلح الإنجليزي ويُشرح بكلمات عربية.
// تُضاف المصطلحات التي تظهر في السؤال أو المقتطفات فقط (لا كلها) حتى يبقى السياق قصيراً.
export const AR_TERMS = [
  // الغدد الصم والهرمونات
  ["hypothalamus", "الوِطاء (تحت المهاد)"],
  ["hypothalamic", "الوطائي (تحت المهادي)"],
  ["thalamus", "المهاد"],
  ["pituitary", "النخامية"],
  ["pituitary gland", "الغدة النخامية"],
  ["anterior pituitary", "الفص الأمامي للغدة النخامية"],
  ["posterior pituitary", "الفص الخلفي للغدة النخامية"],
  ["supraoptic nucleus", "النواة فوق البصرية"],
  ["paraventricular nucleus", "النواة جانب البطين"],
  ["hypophyseal portal system", "الجهاز البابي الوطائي النخامي"],
  ["antidiuretic hormone", "الهرمون المضاد لإدرار البول"],
  ["growth hormone", "هرمون النمو"],
  ["thyroid-stimulating hormone", "الهرمون المنبّه للدرقية"],
  ["adrenocorticotropic hormone", "الهرمون الموجّه لقشر الكظر"],
  ["follicle-stimulating hormone", "الهرمون المنبّه للجريب"],
  ["luteinizing hormone", "الهرمون الملوتن"],
  ["thyroid gland", "الغدة الدرقية"],
  ["parathyroid glands", "الغدد جارات الدرقية"],
  ["adrenal gland", "الغدة الكظرية"],
  ["adrenal cortex", "قشرة الكظر"],
  ["adrenal medulla", "لبّ الكظر"],
  ["islets of langerhans", "جزر لانغرهانس"],
  ["pineal gland", "الغدة الصنوبرية"],
  ["thymus", "الغدة الزعترية (التوتة)"],
  ["negative feedback", "التلقيم الراجع السلبي"],
  ["second messenger", "المرسال الثاني"],
  ["receptor", "المستقبِل"],
  // التنفس
  ["alveolus", "السنخ الرئوي (الحويصلة الهوائية)"],
  ["alveoli", "الأسناخ الرئوية (الحويصلات الهوائية)"],
  ["surfactant", "الفاعل بالسطح (مادة تخفض التوتر السطحي)"],
  ["surface tension", "التوتر السطحي"],
  ["type i pneumocyte", "الخلية الرئوية من النمط الأول"],
  ["type ii pneumocyte", "الخلية الرئوية من النمط الثاني"],
  ["bronchiole", "القُصَيبة"],
  ["terminal bronchiole", "القصيبة الانتهائية"],
  ["respiratory bronchiole", "القصيبة التنفسية"],
  ["clara cells", "خلايا كلارا"],
  ["trachea", "الرُّغامى"],
  ["bronchus", "القصبة"],
  ["pleura", "الجَنْبة"],
  ["diaphragm", "الحجاب الحاجز"],
  ["compliance", "المطاوعة"],
  // الكلية
  ["nephron", "النفرون (الكُلْيون)"],
  ["glomerulus", "الكُبيبة"],
  ["bowman's capsule", "محفظة بومان"],
  ["proximal convoluted tubule", "النُّبيب الملتف القريب"],
  ["distal convoluted tubule", "النُّبيب الملتف البعيد"],
  ["loop of henle", "عروة هنلي"],
  ["collecting duct", "القناة الجامعة"],
  ["macula densa", "البقعة الكثيفة"],
  ["juxtaglomerular apparatus", "الجهاز المجاور للكبيبة"],
  ["juxtaglomerular cells", "الخلايا المجاورة للكبيبة"],
  ["afferent arteriole", "الشُّرَين الوارد"],
  ["efferent arteriole", "الشرين الصادر"],
  ["glomerular filtration rate", "معدل الترشيح الكبيبي"],
  ["tubuloglomerular feedback", "التلقيم الراجع النبيبي الكبيبي"],
  ["podocyte", "الخلية القدمية"],
  ["ureter", "الحالب"],
  ["urethra", "الإحليل"],
  ["urinary bladder", "المثانة"],
  // التناسل
  ["testis", "الخصية"],
  ["seminiferous tubules", "النُّبيبات المنوية"],
  ["sertoli cells", "خلايا سرتولي"],
  ["leydig cells", "خلايا لايديغ (الخلايا الخلالية)"],
  ["spermatogenesis", "تكوين النِّطاف"],
  ["epididymis", "البربخ"],
  ["ductus deferens", "الأسهر"],
  ["prostate", "البروستاتة (الموثة)"],
  ["ovary", "المبيض"],
  ["uterine tube", "البوق الرحمي (قناة فالوب)"],
  ["uterus", "الرحم"],
  ["broad ligament", "الرباط العريض"],
  ["tunica albuginea", "الغلالة البيضاء"],
  // التغذية
  ["night blindness", "العشى الليلي"],
  ["rickets", "الكُساح"],
  ["osteomalacia", "تلين العظام"]
];
// صيغ عربية يكتبها الطلاب في أسئلتهم لمصطلحات القائمة (للبحث فقط: تتحول إلى المصطلح الإنجليزي الذي تكتبه المحاضرات)
export const AR_ALIASES = {
  "sertoli cells": ["سرتولي", "سيرتولي"],
  "leydig cells": ["لايديغ", "لايدج", "ليديغ", "الخلايا الخلالية"],
  "type ii pneumocyte": ["رئويه من النوع الثاني", "رئويه من النمط الثاني", "سنخيه من النوع الثاني", "الحويصليه من النوع الثاني", "النوع الثاني في الرئه"],
  "type i pneumocyte": ["رئويه من النوع الاول", "رئويه من النمط الاول", "سنخيه من النوع الاول"],
  "surfactant": ["سورفاكتانت", "سرفاكتانت", "الفاعل بالسطح", "الفاعله بالسطح"],
  "macula densa": ["ماكيولا دنسا", "ماكولا دنسا", "البقعه الكثيفه"],
  "hypothalamus": ["الوطاء", "تحت المهاد", "هايبوثلامس", "الهيبوثالاموس"],
  "clara cells": ["كلارا"],
  "glomerulus": ["الكبيبه"],
  "nephron": ["النفرون", "الكليون"],
  "broad ligament": ["الرباط العريض"]
};
// توحيد الكتابة العربية للمطابقة: بلا تشكيل، والهمزات ألف، والتاء المربوطة هاء، والألف المقصورة ياء
export const arNorm = (t) => String(t || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
// المصطلحات الإنجليزية لما ذكره سؤال عربي بالاسم العربي أو بصيغة شائعة
export function enTermsFromArabic(text) {
  const t = arNorm(text), out = [];
  for (const [en, ar] of AR_TERMS) {
    const forms = [ar.split(" (")[0], ...((ar.match(/\(([^)]+)\)/) || [])[1] ? [ar.match(/\(([^)]+)\)/)[1]] : []), ...(AR_ALIASES[en] || [])].map(arNorm).filter((f) => f.length >= 4);
    if (forms.some((f) => t.includes(f)) && !out.includes(en)) out.push(en);
  }
  return out.slice(0, 6).map((en) => SEARCH_EN[en] || en);
}
// كيف تكتب المحاضرات بعض المصطلحات (جمع، أو اسم آخر)، حتى يطابقها البحث بالكلمات
const SEARCH_EN = {
  "type ii pneumocyte": "type II pneumocytes alveolar cells",
  "type i pneumocyte": "type I pneumocytes alveolar cells",
  "pituitary": "pituitary gland"
};
// أخطاء معروفة رأيناها في أجوبة حقيقية: [المصطلح، ترجمة خاطئة]. يستعملها الفحص ويذكرها التنبيه للنموذج.
export const AR_WRONG = [
  ["hypothalamus", /(?<!تحت\s)(?<![\u0600-\u06FF])المهاد(?![\u0600-\u06FF])/],
  ["posterior pituitary", /النخاع الخلفي/],
  ["paraventricular nucleus", /النوى الجانبية/]
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KEYS = AR_TERMS.map(([en, ar]) => ({ en, ar, re: new RegExp("\\b" + esc(en).replace(/\s+/g, "[\\s-]+") + "s?\\b", "i"), arRe: new RegExp(esc(ar.split(" (")[0])) }));
// المصطلحات التي تظهر في النص (إنجليزية أو بالاسم العربي نفسه)، بلا تكرار، 30 على الأكثر
export function termsIn(text, max = 30) {
  const t = String(text || "");
  const out = [];
  for (const k of KEYS) if (k.re.test(t) || k.arRe.test(t)) { out.push(k); if (out.length >= max) break; }
  return out;
}
export function glossaryBlock(text) {
  const hit = termsIn(text);
  const lines = hit.map((k) => "- " + k.en + " = " + k.ar);
  return "Arabic medical names (Arabic answers only): name a medical term in Arabic only with the name listed here. For any term not listed, keep the English term and explain it in plain Arabic words without inventing a one-word Arabic name. The hypothalamus is never «المهاد» (that is the thalamus), and the posterior pituitary is never «النخاع»." + (lines.length ? "\n" + lines.join("\n") : "");
}
// فحص جواب: هل فيه ترجمة خاطئة معروفة؟
export function wrongArabic(text) {
  const t = String(text || "");
  return AR_WRONG.filter(([, re]) => re.test(t)).map(([en]) => en);
}

// تصحيح آلي لخطأين رأيناهما في جلسة مذاكرة حقيقية (23 ديسمبر)، ولا يمس غيرهما:
// «المهاد» للـ hypothalamus حين يذكر المصدر hypothalamus ولا يذكر thalamus وحده، و«الهيبرثلاموس» (hyper بدل hypo)
const HYPER_RE = /(?<![\u0600-\u06FF])(?:ال)?(?:هيبر|هايبر)\s?-?ثا?لا?موس(?![\u0600-\u06FF])/g;
export function fixArabic(text, source) {
  let t = String(text || "");
  const src = String(source || "");
  t = t.replace(HYPER_RE, "الوطاء");
  if (/hypothalam/i.test(src) && !/(?<!hypo)thalamus/i.test(src)) t = t.replace(new RegExp(AR_WRONG[0][1].source, "g"), "الوطاء");
  return t;
}
// سطور عربية فيها كلمة إنجليزية (يريد الطالب المصطلح الإنجليزي في سطر وحده). للقياس والاختبار.
export function mixedLines(text) {
  return String(text || "").split("\n").filter((l) => /[\u0600-\u06FF]/.test(l) && /[A-Za-z]{2,}/.test(l.replace(/\((?:ص|p\.?)\s*\d+\)/g, ""))).length;
}
