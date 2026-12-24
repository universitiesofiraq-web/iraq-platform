// أصغر PDF سليم بصفحة فارغة: جدول xref بإزاحات صحيحة، فيجتاز pdfcheck.mjs.
export function tinyPdf() {
  let s = "%PDF-1.4\n"; const off = [];
  ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>"].forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += "xref\n0 4\n0000000000 65535 f \n" + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new TextEncoder().encode(s);
}

// مثل tinyPdf لكن على صفحته رسم: صفحة الرفع ترفض في المتصفح ملفاً كل صفحاته فارغة (site/js/convert.js).
export function inkPdf() {
  let s = "%PDF-1.4\n"; const off = [], ink = "0 0 0 rg 40 40 120 120 re f";
  ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>", `<< /Length ${ink.length} >>\nstream\n${ink}\nendstream`].forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += "xref\n0 5\n0000000000 65535 f \n" + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new TextEncoder().encode(s);
}
