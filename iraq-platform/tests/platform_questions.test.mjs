// أسئلة المنصة باللهجة العراقية يجب أن تأخذ معلومات المنصة، وأسئلة الدراسة لا.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_RE, TOOL_INTENT } from '../functions/_lib/assistant_prompts.js';

test('platform questions in Iraqi dialect are recognised', () => {
  for (const q of ['ماكدر افوت على حسابي', 'اكو ملف غلط شلون ابلغ عنه', 'شلون اضيف مادة للمفضلة', 'وين الكه الملازم', 'وين المحاضرات', 'شلون ارفع ملف', 'منو يرفع المحاضرات', 'شلون احذف حسابي', 'شلون ادخل دردشة الكروب', 'شلون اراسل الممثل', 'وين بنك الاسئلة', 'التطبيق ما يشتغل بلا نت'])
    assert.match(q, PLATFORM_RE);
});

test('study questions are not treated as platform questions', () => {
  for (const q of ['اشرحلي قانون نيوتن', 'شنو الفرق بين الخلية الحيوانية والنباتية', 'حل هالمعادلة', 'شلون تشتغل المضخة', 'شنو معنى الاجهاد', 'رفع الضغط يزيد الحرارة؟', 'شلون ينقسم الدم'])
    assert.doesNotMatch(q, PLATFORM_RE);
});

test('study-tool requests in Iraqi dialect are recognised, plain explanations are not', () => {
  for (const q of ['سويلي اسئلة على المحاضرة', 'اسألني بالمادة', 'اختصرلي الملزمة', 'رتبلي وقتي للدراسة', 'سويلي جدول دراسة', 'اسئلة السنوات الفاتت', 'شنو اسئلة السنة الفاتت', 'وين غلطت', 'طلعلي المهم بالمحاضرة', 'سويلي فلاش كارد'])
    assert.match(q, TOOL_INTENT);
  for (const q of ['اشرحلي قانون نيوتن', 'شنو معنى الاجهاد', 'ليش المعادلة هيج', 'عندي سؤال عن الدم', 'شنو المهم بالموضوع هذا؟', 'رتب الخطوات مال الانقسام'])
    assert.doesNotMatch(q, TOOL_INTENT);
});
