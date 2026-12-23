// functions/_lib/student.js — مكان الطالب في المنصة (الجامعة والكلية والقسم والمرحلة) من ملفه الشخصي.
// مصدر واحد لكل ميزة تعرض بيانات قسم الطالب ومرحلته فقط. لا تثق أبداً بقسم أو مرحلة يرسلهما المتصفح.
// verified: أكّد الممثل أن الطالب في هذه المرحلة. الطالب يختار مرحلته بنفسه، فما هو حساس يلزمه verified.
export async function studentContext(env, user) {
  if (!env.DB || !user) return null;
  const r = await env.DB.prepare(
    "SELECT p.stage_id AS stage_id, st.number AS stage, d.id AS department_id, d.name_ar AS department, " +
    "c.id AS college_id, c.name_ar AS college, u.id AS university_id, u.name_ar AS university, v.user_id AS verified " +
    "FROM user_profile p JOIN stages st ON st.id=p.stage_id JOIN departments d ON d.id=st.department_id " +
    "JOIN colleges c ON c.id=d.college_id JOIN universities u ON u.id=c.university_id " +
    "LEFT JOIN student_verification v ON v.user_id=p.user_id AND v.stage_id=p.stage_id WHERE p.user_id=?"
  ).bind(user.id).first();
  return r ? { ...r, verified: !!r.verified } : null;
}
