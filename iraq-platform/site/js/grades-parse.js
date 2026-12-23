/* grades-parse.js — قراءة جدول الدرجات في المتصفح (لصق من Excel بفاصل Tab، أو CSV). يفحصه tests/grades_parse.test.mjs. */
(function (root) {
  "use strict";
  var P = {
    table: function (text) {
      text = String(text || "").replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
      var first = text.split("\n").filter(function (l) { return l.trim(); })[0] || "";
      var count = function (c) { return first.split(c).length - 1; };
      var delim = count("\t") ? "\t" : count(";") > count(",") ? ";" : ",";
      var rows = [], row = [], cell = "", q = false;
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
        else if (ch === '"' && !cell) q = true;
        else if (ch === delim) { row.push(cell.trim()); cell = ""; }
        else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
        else cell += ch;
      }
      if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
      return rows.filter(function (r) { return r.some(function (c) { return c !== ""; }); });
    },
    guess: function (header) {
      var tests = {
        identifier: /الرقم|رقم|رمز|شماره|کد|number|\bid\b|code|\bno\b/i,
        course: /مادة|المادة|مقرر|درس|course|subject|module/i,
        grade: /درجة|الدرجة|الدرجه|نمره|علامة|grade|mark|score|result/i,
        name: /اسم|الطالب|نام|name|student/i
      };
      var out = { identifier: -1, course: -1, grade: -1, name: -1 }, used = {};
      Object.keys(tests).forEach(function (k) {
        for (var i = 0; i < header.length; i++) if (!used[i] && tests[k].test(header[i])) { out[k] = i; used[i] = 1; return; }
      });
      return out;
    },
    rows: function (table, map, hasHeader) {
      var out = [], issues = [], lines = [];
      (hasHeader ? table.slice(1) : table).forEach(function (r, i) {
        var get = function (k) { return map[k] >= 0 ? String(r[map[k]] || "").trim() : ""; };
        var o = { name: get("name"), identifier: get("identifier"), course: get("course"), grade: get("grade") }, line = i + (hasHeader ? 2 : 1);
        if (/^D\d+$/i.test(o.identifier)) { o.code = o.identifier.toUpperCase(); o.identifier = ""; }
        if (!o.course && !o.grade) return; // طالب من القائمة لم تُكتب له درجة
        if (!(o.identifier || o.code) || !o.course || !o.grade) issues.push(line);
        out.push(o); lines.push(line);
      });
      return { rows: out, issues: issues, lines: lines };
    },
    mask: function (p) { p = String(p || ""); return p.length > 3 ? "•••" + p.slice(-3) : "•••"; },
    csv: function (head, rows) {
      // خلية تبدأ بـ = أو + أو - أو @ قد ينفذها Excel كصيغة: تُسبق بفاصلة عليا
      var q = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      return "\ufeff" + [head].concat(rows).map(function (r) { return r.map(q).join(","); }).join("\r\n") + "\r\n";
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = P; else root.GradesParse = P;
})(this);
