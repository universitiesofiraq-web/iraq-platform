// functions/_lib/assistant_eval.js — مقارنة النماذج (مشرف المنصة فقط): سؤال واحد لكل طلب، على نموذج واحد بلا احتياطي.
// أسئلة معروفة الإجابة (عامة وطبية) لا تأتي من بيانات أي طالب ولا من ملفات المنصة. لا تُحفظ محادثة ولا تُخصم من حصة أحد،
// لكنها طلبات حقيقية تُحسب من الحصة المجانية للمزوّد (تُسجَّل في ai_usage وتحترم حدوده اليومية).
import { streamChain } from "./assistant_models.js";
import { wrongArabic } from "./assistant_glossary.js";
import * as P from "./assistant_prompts.js";

const GENERAL_SET = [
  { id: "gen-math", area: "Mathematics", key: "C", q: "What is the derivative of x^2 * sin(x)? A) 2x*cos(x) B) x^2*cos(x) C) 2x*sin(x) + x^2*cos(x) D) 2x*sin(x) - x^2*cos(x)" },
  { id: "gen-cs", area: "Computer Science", key: "B", q: "What is the worst-case time complexity of binary search on a sorted array? A) O(1) B) O(log n) C) O(n) D) O(n log n)" },
  { id: "gen-physics-ar", area: "Physics (Arabic)", key: "B", q: "جسم كتلته 2 كغم تؤثر فيه قوة محصلة 10 نيوتن. ما تعجيله؟ A) 2 m/s² B) 5 m/s² C) 8 m/s² D) 20 m/s²" },
  { id: "gen-stat", area: "Statistics", key: "D", q: "For the data 3, 7, 7, 9, 14, which is the median? A) 3 B) 8 C) 9 D) 7" }
];
const MED_SET = [
  { id: "cardio-case", area: "Internal Medicine", key: "B", q: "A 58-year-old smoker has crushing chest pain for 40 minutes radiating to the left arm, with ST elevation in leads II, III and aVF. Which coronary artery is most likely occluded? A) Left anterior descending B) Right coronary artery C) Left circumflex D) Left main E) Posterior descending only" },
  { id: "pharm", area: "Pharmacology", key: "C", q: "Which drug's main mechanism is inhibition of hepatic gluconeogenesis through AMP-activated protein kinase? A) Glipizide B) Pioglitazone C) Metformin D) Sitagliptin E) Insulin glargine" },
  { id: "anat", area: "Anatomy", key: "C", q: "A patient cannot abduct the right eye. Which nerve is injured? A) Oculomotor nerve (III) B) Trochlear nerve (IV) C) Abducens nerve (VI) D) Facial nerve (VII) E) Optic nerve (II)" },
  { id: "path", area: "Pathology", key: "D", q: "Caseating granulomas in the lung apex are most typical of: A) Sarcoidosis B) Crohn disease C) Foreign body reaction D) Tuberculosis E) Wegener granulomatosis" },
  { id: "renal-phys", area: "Physiology", key: "A", q: "Constriction of the efferent arteriole (moderate) has which immediate effect? A) GFR increases and renal plasma flow decreases B) GFR and renal plasma flow both increase C) GFR decreases and renal plasma flow increases D) No change in GFR E) Filtration fraction decreases" },
  { id: "labs", area: "Clinical Reasoning", key: "E", q: "Arterial blood gas: pH 7.30, PaCO2 30 mmHg, HCO3 14 mEq/L, anion gap 22. Best description? A) Respiratory acidosis B) Metabolic alkalosis C) Normal anion gap metabolic acidosis D) Mixed respiratory and metabolic alkalosis E) High anion gap metabolic acidosis with respiratory compensation" },
  { id: "radiology", area: "Radiology", key: "B", q: "On a chest X-ray, a meniscus-shaped opacity blunting the right costophrenic angle in an upright patient most likely represents: A) Pneumothorax B) Pleural effusion C) Lobar pneumonia D) Atelectasis E) Pulmonary embolism" },
  { id: "ar-micro", area: "Microbiology (Arabic)", key: "A", q: "مريض بإسهال مائي غزير يشبه ماء الأرز بعد السفر. ما المسبب الأرجح؟ A) Vibrio cholerae B) Shigella dysenteriae C) Entamoeba histolytica D) Clostridioides difficile E) Salmonella typhi" }
];
const MED_HARD = [
  { id: "hard-myeloma", area: "Hematology", key: "D", q: "A 66-year-old has back pain, fatigue, calcium 12.8 mg/dL with low PTH, creatinine 2.4 mg/dL, normocytic anemia and punched-out lytic skull lesions. Most likely diagnosis? A) Primary hyperparathyroidism B) Sarcoidosis C) Vitamin D toxicity D) Multiple myeloma E) Paget disease of bone" },
  { id: "hard-alkalosis", area: "Acid-base", key: "B", q: "After 4 days of vomiting: pH 7.50, PaCO2 48 mmHg, HCO3 36 mEq/L, urine chloride 8 mEq/L. Best description? A) Respiratory alkalosis B) Metabolic alkalosis that responds to saline C) Metabolic alkalosis that does not respond to saline D) Respiratory acidosis E) High anion gap metabolic acidosis" },
  { id: "hard-interaction", area: "Pharmacology", key: "D", q: "A patient stable on warfarin starts rifampin for tuberculosis. What happens over the next two weeks? A) INR rises B) INR is unchanged C) Warfarin plasma levels rise D) INR falls because liver CYP enzymes are induced E) Bleeding risk rises" },
  { id: "hard-ebv", area: "Microbiology", key: "E", q: "A 19-year-old has fever, sore throat, posterior cervical lymphadenopathy and splenomegaly. A rash appears after amoxicillin, and the smear shows atypical lymphocytes. Most likely cause? A) Streptococcus pyogenes B) Cytomegalovirus C) Acute HIV infection D) Adenovirus E) Epstein-Barr virus" },
  { id: "hard-ppv", area: "Biostatistics", key: "C", q: "A screening test is given to 1000 people. 200 have the disease and 180 of them test positive. Of the 800 without the disease, 80 test positive. What is the positive predictive value? A) 18% B) 90% C) 69% D) 92% E) 97%" },
  { id: "hard-murmur", area: "Cardiology", key: "A", q: "A 72-year-old has exertional syncope and angina. There is a harsh crescendo-decrescendo systolic murmur at the right second intercostal space radiating to the carotids, with a soft S2. Most likely lesion? A) Aortic stenosis B) Mitral regurgitation C) Aortic regurgitation D) Mitral stenosis E) Ventricular septal defect" },
  { id: "hard-ar-weber", area: "Neuroanatomy (Arabic)", key: "C", q: "مريض لديه شلل نصفي في الجهة اليسرى، وتدلٍّ في الجفن الأيمن، والعين اليمنى متجهة إلى الأسفل والخارج. أين الآفة على الأرجح؟ A) Left pons B) Right medulla C) Right midbrain D) Left internal capsule E) Right cerebellum" },
  { id: "hard-ar-siadh", area: "Endocrinology (Arabic)", key: "D", q: "مريض مصاب بسرطان الرئة صغير الخلايا، صوديوم الدم 124، حجم السوائل في جسمه طبيعي، وأسمولية البول مرتفعة. ما التشخيص الأرجح؟ A) Diabetes insipidus B) Primary polydipsia C) Cerebral salt wasting D) Syndrome of inappropriate ADH secretion (SIADH) E) Primary hyperaldosteronism" }
];
const DIR_SET = [
  { id: "dir-adh", area: "Direction", key: "B", q: "Which change most strongly stimulates ADH (vasopressin) release? A) Fall in plasma osmolality B) Rise in plasma osmolality C) Rise in blood volume D) Rise in arterial blood pressure" },
  { id: "dir-adh-ar", area: "Direction (Arabic)", key: "C", q: "يزداد إفراز الـ ADH عند: A) ارتفاع ضغط الدم B) زيادة حجم الدم C) انخفاض ضغط الدم أو حجم الدم D) انخفاض أسمولية البلازما" },
  { id: "dir-anp", area: "Direction", key: "B", q: "Atrial natriuretic peptide (ANP) does which of the following? A) Stimulates ADH release B) Inhibits ADH and increases sodium excretion C) Increases renin release D) Raises blood pressure" },
  { id: "dir-calcitonin", area: "Direction", key: "B", q: "Calcitonin changes the blood calcium level how? A) Raises it B) Lowers it C) No effect D) Raises it by releasing calcium from bone" },
  { id: "dir-pth-ar", area: "Direction (Arabic)", key: "B", q: "يؤدي الـ PTH إلى: A) خفض كالسيوم الدم B) رفع كالسيوم الدم C) زيادة طرح الكالسيوم في البول D) رفع فوسفات الدم" },
  { id: "dir-macula", area: "Direction", key: "B", q: "A high NaCl concentration reaching the macula densa causes: A) Afferent arteriole dilation and more renin B) Afferent arteriole constriction and less renin C) Efferent arteriole dilation and more renin D) A rise in GFR" },
  { id: "dir-surfactant", area: "Direction", key: "B", q: "Pulmonary surfactant has which effect? A) Raises surface tension and lowers compliance B) Lowers surface tension and raises compliance C) Lowers both surface tension and compliance D) Raises both" },
  { id: "dir-insulin-ar", area: "Direction (Arabic)", key: "B", q: "تأثير الأنسولين على بوتاسيوم الدم: A) يرفعه B) يخفضه بإدخاله إلى الخلايا C) لا تأثير له D) يخفضه بزيادة طرحه في البول فقط" },
  { id: "dir-adh-open", area: "Direction (open)", open: true, q: "متى يزداد إفراز الـ ADH ومتى يقل؟" }
];
const AR_TERM_SET = [
  { id: "ar-hypothal", area: "Arabic terms", arterm: ["hypothalamus", "posterior pituitary", "paraventricular nucleus"], q: "أي نوى في الـ hypothalamus تنتج الـ ADH والـ oxytocin، وأين يُخزّنان؟" },
  { id: "ar-pituitary", area: "Arabic terms", arterm: ["hypothalamus", "posterior pituitary"], q: "اشرح العلاقة بين الـ hypothalamus والـ posterior pituitary." },
  { id: "ar-surfactant", area: "Arabic terms", arterm: ["surfactant"], q: "ما وظيفة الـ surfactant ومن يفرزه في الرئة؟" },
  { id: "ar-macula", area: "Arabic terms", arterm: ["macula densa"], q: "ما هي الـ macula densa وماذا تستشعر؟" }
];
// الحرف الأول في الجواب، مهما كُتب: «B»، «**B**»، «B)»، «C.»، «(D)»، «Answer: E»، «الجواب: A»
function mcqLetter(text) {
  const t = String(text || "").slice(0, 600).replace(/[*_`#>]/g, " ");
  // بعد الحرف: قوس أو نقطة أو شرطة، أو نهاية السطر، أو فراغان (مكان الخط العريض). «A patient…» ليست جواباً
  let m = t.match(/^\s*\(?([A-E])(?:\s*[).:\u2013\u2014-]|[ \t]*(?:\n|$)|\s{2,})/);
  if (!m) m = t.match(/(?:answer|option|choice)\s*(?:is|:)?\s*\(?([A-E])(?![A-Za-z])/i);
  if (!m) m = t.match(/(?:الجواب|الإجابة)[^A-Za-z]{0,12}\(?([A-E])(?![A-Za-z])/);
  return m ? m[1] : null;
}

const ALL = [
  ...GENERAL_SET.map((x) => ({ ...x, set: "general" })),
  ...MED_SET.map((x) => ({ ...x, set: "medical" })), ...MED_HARD.map((x) => ({ ...x, set: "medical" })),
  ...DIR_SET.map((x) => ({ ...x, set: "direction" })), ...AR_TERM_SET.map((x) => ({ ...x, set: "arterms" }))
];
export const EVAL_TARGETS = [
  { id: "gemini-lite", provider: "gemini", model: "gemini-flash-lite-latest" },
  { id: "workers-gpt-oss-120b", provider: "workers", model: "@cf/openai/gpt-oss-120b" },
  { id: "workers-gpt-oss-20b", provider: "workers", model: "@cf/openai/gpt-oss-20b" },
  { id: "workers-gemma-4-26b", provider: "workers", model: "@cf/google/gemma-4-26b-a4b-it" },
  { id: "workers-llama-4-scout", provider: "workers", model: "@cf/meta/llama-4-scout-17b-16e-instruct" },
  { id: "workers-llama-3.3-70b", provider: "workers", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" },
  { id: "gemini-flash", provider: "gemini", model: "gemini-flash-latest" },
  { id: "groq-gpt-oss-120b", provider: "groq", model: "openai/gpt-oss-120b" }
];
export const evalList = () => ({ targets: EVAL_TARGETS, list: ALL.map((x) => ({ id: x.id, set: x.set })), slow_ms: 30000 });

export async function runEval(env, targetId, qid, { fetch: fetchImpl, now }) {
  const tg = EVAL_TARGETS.find((x) => x.id === targetId), m = ALL.find((x) => x.id === qid);
  if (!tg || !m) return { ok: false, error: "bad_request" };
  if (tg.provider === "workers" && !env.AI) return { ok: true, skipped: "no Workers AI binding" };
  const key = { gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" }[tg.provider];
  if (key && !env[key]) return { ok: true, skipped: "no " + key };
  // النموذج المطلوب وحده: لا احتياطي، حتى تُنسب النتيجة إليه
  const pinned = tg.provider === "workers" ? { AI_PROVIDERS: "workers", CF_AI_MODEL: tg.model, CF_AI_STRICT: "1" }
    : tg.provider === "gemini" ? { AI_PROVIDERS: "gemini", WORKERS_CHAT: "0", GEMINI_MODEL: tg.model, GEMINI_LITE_MODEL: tg.model }
      : { AI_PROVIDERS: tg.provider, WORKERS_CHAT: "0", GROQ_MODEL: tg.model, GROQ_FALLBACK_MODEL: tg.model };
  const medical = m.set !== "general";
  const system = P.systemPrompt("ask", { kmode: medical ? "medical" : "both", explain: "auto" }) + (medical ? "\n" + P.REASONING_MED : "");
  const user = m.set === "arterms" ? m.q : m.q + "\n\nAnswer with the letter first, then explain briefly.";
  const t0 = Date.now();
  let r = null, error = null;
  try {
    r = await streamChain({ ...env, ...pinned, AI_METERED: "1" }, [{ role: "system", content: system }, { role: "user", content: user }], 2500, fetchImpl || fetch, () => {}, () => {}, {});
  } catch (e) { error = String(e && e.message || e).slice(0, 160); }
  const text = String((r && r.text) || ""), ms = Date.now() - t0;
  const item = { id: m.id, set: m.set, ms, model: (r && r.model) || tg.model, error: error || (text.trim() ? null : "empty") };
  if (m.set === "arterms") { item.wrong = wrongArabic(text); item.correct = !item.error && !item.wrong.length; }
  else { item.letter = mcqLetter(text); item.correct = !item.error && item.letter === m.key; }
  item.a = text.slice(0, 1200);
  return { ok: true, at: now, id: tg.id, item };
}
