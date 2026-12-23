import test from "node:test";
import assert from "node:assert/strict";
import P from "../site/js/grades-parse.js";

test("قراءة لصق Excel وCSV وتخمين الأعمدة", () => {
  const t = P.table("اسم الطالب\tالرقم الجامعي\tالمادة\tالدرجة\nأحمد علي\t1001\tفيزياء\t70\n\n");
  assert.deepEqual(P.guess(t[0]), { identifier: 1, course: 2, grade: 3, name: 0 });
  const c = P.table('Student name;Number;Subject;Mark\n"A; ""B""";7001;Law;80');
  assert.deepEqual(c[1], ['A; "B"', "7001", "Law", "80"]);
  assert.deepEqual(P.guess(c[0]), { identifier: 1, course: 2, grade: 3, name: 0 });
});
test("الصفوف: الرمز، والتجاهل، والنواقص بأرقام أسطرها", () => {
  const r = P.rows([["Number", "Subject", "Grade"], ["D12", "", ""], ["d12", "x", "9"], ["", "x", "9"]], { identifier: 0, course: 1, grade: 2, name: -1 }, true);
  assert.equal(r.rows.length, 2); assert.equal(r.rows[0].code, "D12"); assert.deepEqual(r.issues, [4]); assert.deepEqual(r.lines, [3, 4]);
});
test("إخفاء الرقم وتحييد صيغ Excel في التنزيل", () => {
  assert.equal(P.mask("20231001"), "•••001"); assert.equal(P.mask("12"), "•••");
  assert.ok(P.csv(["a"], [["=HYPERLINK(1)"], ["x,y"]]).includes("'=HYPERLINK(1)\r\n\"x,y\""));
});
