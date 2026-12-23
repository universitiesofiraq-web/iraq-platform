// بانر المجال: التصنيف من اسم الكلية، ولكل مجال رسم ولون، ولا شيء طبي فيه.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../site/" + p, import.meta.url), "utf8");
const mod = { exports: {} };
new Function("module", read("js/field-banner.js"))(mod);
const { fieldOf, fields } = mod.exports;

test("every college name lands in its own field", () => {
  const cases = {
    "كلية الهندسة": "engineering", "الكلية التقنية الهندسية": "engineering", "كلية علوم الحاسوب وتكنولوجيا المعلومات": "computing",
    "كلية الصيدلة": "health", "كلية طب الأسنان": "health", "كلية التمريض": "health", "كلية الطب البيطري": "health",
    "كلية العلوم": "science", "كلية العلوم الإسلامية": "islamic", "كلية العلوم السياسية": "law", "كلية القانون": "law",
    "كلية الإدارة والاقتصاد": "business", "كلية الزراعة": "agriculture", "كلية الفنون الجميلة": "arts",
    "كلية التربية البدنية وعلوم الرياضة": "sport", "كلية التربية للعلوم الصرفة": "education", "كلية الآداب": "education", "": ""
  };
  for (const [name, want] of Object.entries(cases)) assert.equal(fieldOf(name), want, name);
});

test("every field has its colours, and none of them touches the medical banner", () => {
  const css = read("css/field-banner.css");
  for (const f of fields) assert.ok(css.includes('data-field="' + f + '"'), f);
  assert.ok(!/\[data-field\](?!:not\(\.is-med\))[ .{]/.test(css));
  assert.ok(!/brain|anatomy/i.test(read("js/field-banner.js").replace(/\/\*[\s\S]*?\*\//g, "")));
});
