/* js/convert.js — تجهيز ملف المحاضرة قبل نشره: أي صورة تصير PDF في المتصفح، وكل PDF يُفحص (يفتح، عدد صفحاته، الصفحات الفارغة).
   ملفات Office (PowerPoint وWord وExcel) لا يمكن تحويلها بأمانة داخل المتصفح، فتُحوَّل عبر Google Drive فقط إن فعّله صاحب الموقع
   (DRIVE_CONVERT=1 مع GOOGLE_CLIENT_ID)، ثم يُقارن نصها وعدد شرائحها بالناتج ولا تُنشر قبل أن يراجع الرافع صفحاتها. لا يُرسل شيء خارج الموقع دون ضغطة الرافع. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.MSConvert = factory(root);
})(typeof self !== "undefined" ? self : globalThis, function (root) {
  "use strict";
  var MAX = 20 * 1024 * 1024, MAX_SOURCE = 60 * 1024 * 1024;
  var ACCEPT = "application/pdf,.pdf,image/*,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.odp,.odt,.ods,.rtf,.txt";
  var GOOGLE = { ppt: "presentation", pptx: "presentation", odp: "presentation", doc: "document", docx: "document", odt: "document", rtf: "document", txt: "document", xls: "spreadsheet", xlsx: "spreadsheet", ods: "spreadsheet" };

  function L(ar, en) {
    var l = "ar"; try { l = JSON.parse(localStorage.getItem("ms.lang")) || "ar"; } catch (e) { /* العربية */ }
    return l === "en" ? en : ar;
  }
  function ext(name) { var m = /\.([a-z0-9]{1,6})$/i.exec(String(name || "")); return m ? m[1].toLowerCase() : ""; }
  function kind(f) {
    var x = ext(f.name), t = String(f.type || "");
    if (x === "pdf" || t === "application/pdf") return "pdf";
    if (/^image\//.test(t) || /^(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(x)) return "image";
    if (GOOGLE[x]) return "office";
    return "other";
  }
  function pdfName(name) { return String(name || "lecture").replace(/\.[a-z0-9]{1,6}$/i, "") + ".pdf"; }
  function fail(text) { var e = new Error(text); e.text = text; return e; }

  /* ---------- قراءة ملفات Office (zip) لمعرفة ما يجب أن يظهر في الناتج ---------- */
  async function unzip(buf, want) {
    var v = new DataView(buf), u = new Uint8Array(buf), end = -1;
    for (var i = u.length - 22; i >= Math.max(0, u.length - 65600); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return {};
    var n = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true), out = {}, dec = new TextDecoder();
    for (var k = 0; k < n && p + 46 <= u.length; k++) {
      var method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
      var name = dec.decode(u.subarray(p + 46, p + 46 + nl));
      if (want.test(name)) {
        var start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.slice(start, start + size);
        if (method === 0) out[name] = dec.decode(raw);
        else if (method === 8) out[name] = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      }
      p += 46 + nl + el + cl;
    }
    return out;
  }
  function xmlText(xml, tag) {
    var out = [], re = new RegExp("<" + tag + "(?:\\s[^>]*)?>([^<]*)</" + tag + ">", "g"), m;
    var paras = String(xml).split(/<\/(?:a|w):p>/);   // الكلمة الواحدة قد تُقسم على عدة مقاطع داخل الفقرة: تُضم
    paras.forEach(function (p) { var s = ""; re.lastIndex = 0; while ((m = re.exec(p))) s += m[1]; if (s) out.push(s); });
    return out.join(" ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  }
  async function sourceInfo(file) {
    var x = ext(file.name);
    if (x === "pptx") {
      var z = await unzip(await file.arrayBuffer(), /^ppt\/slides\/slide\d+\.xml$/), names = Object.keys(z);
      var shown = names.filter(function (n) { return !/<p:sld\s[^>]*show="0"/.test(z[n]); });   // الشريحة المخفية لا تُطبع
      return { slides: shown.length || names.length, all: names.length, text: shown.map(function (n) { return xmlText(z[n], "a:t"); }).join(" ") };
    }
    if (x === "docx") { var d = await unzip(await file.arrayBuffer(), /^word\/document\.xml$/); return { text: xmlText(d["word/document.xml"] || "", "w:t") }; }
    if (x === "txt") return { text: await file.text() };
    return {};
  }
  /* نسبة كلمات الأصل الموجودة في نص الناتج. العربي في PDF قد يُستخرج بأشكال العرض أو معكوساً، فنقبل الحالتين */
  function fold(s) { return String(s || "").normalize("NFKC").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا"); }
  function coverage(source, output) {
    var words = fold(source).match(/[\p{L}\p{N}]{3,}/gu);
    if (!words || !words.length) return { ratio: 1, total: 0, missing: [] };
    var all = fold(output).replace(/[^\p{L}\p{N}]+/gu, ""), seen = {}, missing = [], total = 0, windows = {};
    /* استخراج PDF يقلب ترتيب الحروف المدمجة (لا ← ال، ين ← ني): الكلمة العربية موجودة إن وُجدت حروفها متجاورة بأي ترتيب */
    function shuffled(w) {
      if (!/^[\u0621-\u064A]+$/.test(w)) return false;
      var n = w.length, set = windows[n];
      if (!set) { set = windows[n] = new Set(); for (var i = 0; i + n <= all.length; i++) set.add(all.slice(i, i + n).split("").sort().join("")); }
      return set.has(w.split("").sort().join(""));
    }
    words.forEach(function (w) {
      if (seen[w]) return; seen[w] = 1; total++;
      if (all.indexOf(w) < 0 && all.indexOf(w.split("").reverse().join("")) < 0 && !shuffled(w)) missing.push(w);
    });
    return { ratio: (total - missing.length) / total, total: total, missing: missing.slice(0, 12) };
  }

  /* ---------- فحص PDF ---------- */
  var libs = {};
  function load(src) {
    return libs[src] || (libs[src] = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = src; s.onload = ok;
      s.onerror = function () { delete libs[src]; s.remove(); no(fail(L("تعذّر تحميل أداة الفحص. تأكد من الاتصال وأعد المحاولة.", "Could not load the checking tool. Check your connection and retry."))); };
      document.head.appendChild(s);
    }));
  }
  function abs(p) { return new URL(p, document.baseURI).href; }
  async function openPdf(file) {
    await load("vendor/pdfjs/pdf.min.js");
    var lib = root.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = abs("vendor/pdfjs/pdf.worker.min.js");
    try { return await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: abs("vendor/pdfjs/cmaps/"), cMapPacked: true, standardFontDataUrl: abs("vendor/pdfjs/standard_fonts/"), isEvalSupported: false }).promise; }
    catch (e) {
      if (e && e.name === "PasswordException") throw fail(L("الملف محمي بكلمة مرور. احفظ نسخة بلا كلمة مرور ثم ارفعها.", "The file is password protected. Save a copy without a password."));
      throw fail(L("الملف تالف ولا يفتح.", "The file is damaged and does not open."));
    }
  }
  async function renderPage(doc, i, width) {
    var page = await doc.getPage(i), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: width / base.width });
    var c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    var g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return c;
  }
  function isBlank(c) {
    var d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (var i = 0; i < d.length; i += 4) if (d[i] < 244 || d[i + 1] < 244 || d[i + 2] < 244) return false;
    return true;
  }
  /* يمرّ على كل صفحة: ترسم كلها (صفحة لا تُرسم = ملف معطوب)، ويجمع نصها، ويعدّ الفارغة */
  async function check(file, onStep) {
    var doc = await openPdf(file), blank = [], text = [];
    for (var i = 1; i <= doc.numPages; i++) {
      if (onStep) onStep(i, doc.numPages);
      var c;
      try { c = await renderPage(doc, i, 90); var t = await (await doc.getPage(i)).getTextContent(); text.push(t.items.map(function (x) { return x.str; }).join("")); }
      catch (e) { doc.destroy(); throw fail(L("الصفحة " + i + " معطوبة ولا تظهر.", "Page " + i + " is damaged.")); }
      if (isBlank(c)) blank.push(i);
      c.width = c.height = 0;
    }
    var pages = doc.numPages; doc.destroy();
    return { pages: pages, blank: blank, text: text.join(" ") };
  }
  async function finish(file, onStep) {
    if (file.size > MAX) throw fail(L("الملف بعد التجهيز أكبر من 20 ميغا. قسّمه أو صغّره.", "The prepared file is over 20 MB. Split or shrink it."));
    var r = await check(file, onStep), warnings = [];
    if (r.blank.length === r.pages) throw fail(L("كل صفحات الملف فارغة.", "Every page is blank."));
    if (r.blank.length) warnings.push(L("صفحات فارغة: ", "Blank pages: ") + r.blank.join("، "));
    return { file: file, pages: r.pages, text: r.text, warnings: warnings, review: false };
  }

  /* ---------- الصور ← PDF ---------- */
  async function decode(file) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) {
      var url = URL.createObjectURL(file);
      try { var img = new Image(); img.src = url; await img.decode(); return img; }
      catch (er) { throw fail(L("هذا المتصفح لا يفتح هذه الصورة: ", "This browser cannot open the image: ") + file.name); }
      finally { URL.revokeObjectURL(url); }
    }
  }
  async function fromImages(files, onStep) {
    await load("vendor/pdf-lib/pdf-lib.min.js");
    var side = files.length > 25 ? 1400 : 2000, quality = files.length > 25 ? 0.72 : 0.85, doc = await root.PDFLib.PDFDocument.create();
    for (var i = 0; i < files.length; i++) {
      var im = await decode(files[i]), w = im.width, h = im.height, k = Math.min(1, side / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      var blob = await new Promise(function (ok) { c.toBlob(ok, "image/jpeg", quality); });
      if (!blob) throw fail(L("تعذّر تحويل الصورة: ", "Could not convert the image: ") + files[i].name);
      var jpg = await doc.embedJpg(await blob.arrayBuffer()), pw = 595, ph = pw * c.height / c.width;
      doc.addPage([pw, ph]).drawImage(jpg, { x: 0, y: 0, width: pw, height: ph });
      c.width = c.height = 0; if (im.close) im.close();
    }
    var out = new File([await doc.save({ useObjectStreams: false })], pdfName(files[0].name), { type: "application/pdf" });
    var r = await finish(out, onStep);
    if (r.pages !== files.length) throw fail(L("لم تتحول كل الصور. أعد المحاولة.", "Not all images were converted."));
    return r;
  }

  async function prepare(file, onStep) {
    var k = kind(file);
    if (!file.size) throw fail(L("الملف فارغ.", "The file is empty."));
    if (file.size > MAX_SOURCE || (k === "pdf" && file.size > MAX)) throw fail(L("الملف أكبر من 20 ميغا.", "The file is over 20 MB."));
    if (k === "pdf") return finish(file, onStep);
    if (k === "image") return fromImages([file], onStep);
    throw fail(L("هذا النوع لا يُحوَّل هنا. المقبول: PDF والصور وملفات PowerPoint وWord وExcel.", "This type cannot be converted. Accepted: PDF, images, PowerPoint, Word, Excel."));
  }

  /* ---------- Office ← Google Drive (مفعّل من الخادم فقط) ---------- */
  var clientId = null;
  async function officeReady() {
    if (clientId !== null) return clientId;
    try { var d = await (await fetch("api/convert/config", { credentials: "same-origin" })).json(); clientId = d.driveConvert || ""; } catch (e) { return ""; }
    if (clientId) load("https://accounts.google.com/gsi/client").catch(function () { /* تظهر رسالة عند الضغط */ });
    return clientId;
  }
  function officeHelp() {
    return L("لا يمكن تحويل هذا الملف هنا بدقة. على iPad: افتحه في «الملفات» أو PowerPoint ← مشاركة ← طباعة ← كبّر المعاينة بإصبعين ← مشاركة ← «حفظ في الملفات»، ثم ارفع ملف PDF الناتج.",
      "This file cannot be converted faithfully here. On iPad: open it in Files or PowerPoint → Share → Print → pinch the preview open → Share → Save to Files, then upload that PDF.");
  }
  var saved = null;   // إذن Google صالح نحو ساعة: ما دام صالحاً يتحول كل ملف وحده بلا ضغطة
  function hasToken() { return !!saved && Date.now() < saved.until; }
  function token() {   // أول مرة من ضغطة المستخدم مباشرة حتى لا يحجب سفاري النافذة
    if (hasToken()) return Promise.resolve(saved.value);
    return new Promise(function (ok, no) {
      var bad = function () { no(fail(L("لم يكتمل الإذن من Google. اضغط «حوّل إلى PDF» ووافق مرة أخرى. إن ظهر «تم حظر إمكانية الوصول» (403) فتطبيق الموقع في Google ما زال في وضع الاختبار، ويحتاج أن ينشره صاحب الموقع. ", "Google permission was not granted. Press Convert and allow it again. If Google showed \"Access blocked\" (403), the site's Google app is still in testing and its owner must publish it. ") + officeHelp())); };
      if (!root.google || !root.google.accounts) return no(fail(L("تعذّر الوصول إلى Google. أعد المحاولة بعد لحظات.", "Google is unreachable. Retry in a moment.")));
      root.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file", callback: function (r) { if (!r || !r.access_token) return bad(); saved = { value: r.access_token, until: Date.now() + (Number(r.expires_in || 3600) - 60) * 1000 }; ok(saved.value); }, error_callback: bad }).requestAccessToken();
    });
  }
  async function viaDrive(file, onStep) {
    var t = await token(), type = GOOGLE[ext(file.name)], auth = { Authorization: "Bearer " + t }, api = "https://www.googleapis.com/";
    var bad = function () { return fail(L("لم ينجح التحويل عبر Google. ", "Google conversion failed. ") + officeHelp()); };
    var meta = new Blob([JSON.stringify({ name: "dufaatna-convert-" + file.name, mimeType: "application/vnd.google-apps." + type })], { type: "application/json" });
    var up = await fetch(api + "upload/drive/v3/files?uploadType=resumable", { method: "POST", headers: Object.assign({ "content-type": "application/json" }, auth), body: meta });
    var loc = up.headers.get("location");
    if (up.status === 401) saved = null;
    if (up.status === 403) {
      var no = await up.text().catch(function () { return ""; });
      if (/storageQuota/i.test(no)) throw fail(L("مساحة Google Drive عندك ممتلئة. أفرغ قليلاً منها ثم أعد المحاولة. ", "Your Google Drive is full. Free some space and retry. ") + officeHelp());
      throw fail(L("خدمة التحويل (Google Drive API) غير مفعّلة بعد في Google Cloud. ", "Google Drive API is not enabled yet in Google Cloud. ") + officeHelp());
    }
    if (!up.ok || !loc) throw bad();
    var put = await fetch(loc, { method: "PUT", body: file }); if (!put.ok) throw bad();
    var id = (await put.json()).id;
    try {
      var ex = await fetch(api + "drive/v3/files/" + id + "/export?mimeType=application%2Fpdf", { headers: auth });
      if (!ex.ok) {
        var why = await ex.text().catch(function () { return ""; });
        if (why.indexOf("exportSizeLimitExceeded") < 0) throw bad();
        ex = await bigExport(api, id, auth);
      }
      var out = new File([await ex.blob()], pdfName(file.name), { type: "application/pdf" }), r = await finish(out, onStep), src = await sourceInfo(file);
      if (src.slides && r.pages < src.slides) throw fail(L("الناتج " + r.pages + " صفحة والأصل " + src.slides + " شريحة: صفحات ناقصة، فلم يُقبل.", "Output has " + r.pages + " pages but the source has " + src.slides + " slides."));
      var cov = coverage(src.text, r.text);
      if (cov.total >= 20 && cov.ratio < 0.6) throw fail(L("ضاع جزء كبير من النص في التحويل، فلم يُقبل. ", "Much of the text was lost, so it was rejected. ") + officeHelp());
      if (cov.ratio < 0.98 && cov.missing.length) r.warnings.push(L("كلمات لم أجدها في الناتج، راجعها: ", "Words not found in the output, check them: ") + cov.missing.join("، "));
      r.review = true;
      return r;
    } finally { fetch(api + "drive/v3/files/" + id, { method: "DELETE", headers: auth }).catch(function () { /* يبقى في Drive الرافع */ }); }
  }

  /* Google لا تصدّر بهذا المسار أكثر من 10 ميغا: نجرّب رابط التصدير المباشر، وإن منعه المتصفح نشرح البديل */
  async function bigExport(api, id, auth) {
    try {
      var links = (await (await fetch(api + "drive/v3/files/" + id + "?fields=exportLinks", { headers: auth })).json()).exportLinks;
      var res = await fetch(links["application/pdf"], { headers: auth });
      if (res.ok) return res;
    } catch (e) { /* رسالة واحدة أدناه */ }
    throw fail(L("ملف PDF الناتج أكبر من 10 ميغا، وهذا حد Google للتحويل. صغّر صور الملف، أو صدّره PDF بنفسك. ", "The PDF is over 10 MB, Google's conversion limit. Shrink the pictures or export the PDF yourself. ") + officeHelp());
  }

  /* ---------- معاينة كل الصفحات قبل القبول ---------- */
  async function preview(result, needConfirm) {
    var doc = await openPdf(result.file), d = document.createElement("dialog"), box = document.createElement("div"), acts = document.createElement("div"), gone = false;
    d.className = "cv-dlg"; box.className = "cv-pages"; acts.className = "cv-acts";
    function btn(text, cls, v) { var b = document.createElement("button"); b.type = "button"; b.className = "btn " + cls; b.textContent = text; b.addEventListener("click", function () { d.close(v); }); acts.appendChild(b); }
    if (needConfirm) { btn(L("الصفحات سليمة", "Pages are correct"), "btn-primary", "yes"); btn(L("ليست سليمة", "Not correct"), "btn-secondary", "no"); }
    else btn(L("إغلاق", "Close"), "btn-secondary", "no");
    (result.warnings || []).forEach(function (w) { var p = document.createElement("p"); p.className = "cv-warn"; p.textContent = w; box.appendChild(p); });
    d.appendChild(box); d.appendChild(acts); document.body.appendChild(d);
    var closed = new Promise(function (ok) { d.addEventListener("close", function () { gone = true; var v = d.returnValue === "yes"; d.remove(); ok(v); }); });
    d.showModal();
    (async function () {
      for (var i = 1; i <= doc.numPages && !gone; i++) { var c = await renderPage(doc, i, 700); c.setAttribute("aria-label", String(i)); box.appendChild(c); }
      doc.destroy();
    })().catch(function () { /* أُغلقت المعاينة */ });
    return closed;
  }

  return { MAX: MAX, ACCEPT: ACCEPT, L: L, ext: ext, kind: kind, pdfName: pdfName, unzip: unzip, xmlText: xmlText, sourceInfo: sourceInfo, coverage: coverage, prepare: prepare, fromImages: fromImages, officeReady: officeReady, officeHelp: officeHelp, hasToken: hasToken, viaDrive: viaDrive, preview: preview };
});
