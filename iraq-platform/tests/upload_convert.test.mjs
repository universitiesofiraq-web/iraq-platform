// تجهيز الملفات قبل الرفع: مقارنة النص، نوع الملف، إعداد Google Drive المطفأ افتراضياً، وعناوين الأسماء.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { handleConvertConfig } from "../functions/_lib/convert_config.js";

const require = createRequire(import.meta.url);
const C = require("../site/js/convert.js");
const N = require("../site/js/upload-names.js");
const config = async (env, method = "GET") => handleConvertConfig(new Request("https://x.test/api/convert/config", { method }), env);

test("تحويل Drive مطفأ حتى يُضبط DRIVE_CONVERT=1 ومعه معرّف العميل", async () => {
  for (const env of [{}, { GOOGLE_CLIENT_ID: "cid" }, { GOOGLE_CLIENT_ID: "cid", DRIVE_CONVERT: "0" }, { DRIVE_CONVERT: "1" }]) {
    assert.equal((await (await config(env)).json()).driveConvert, "");
  }
  assert.equal((await (await config({ GOOGLE_CLIENT_ID: "cid", DRIVE_CONVERT: "1" })).json()).driveConvert, "cid");
  assert.equal((await config({}, "POST")).status, 405);
  assert.equal(await handleConvertConfig(new Request("https://x.test/api/other"), {}), null);
});

test("نوع الملف واسم الناتج", () => {
  assert.equal(C.kind({ name: "a.PDF" }), "pdf");
  assert.equal(C.kind({ name: "shot.heic", type: "" }), "image");
  assert.equal(C.kind({ name: "l.pptx" }), "office");
  assert.equal(C.kind({ name: "v.mp4", type: "video/mp4" }), "other");
  assert.equal(C.pdfName("Lecture 2.pptx"), "Lecture 2.pdf");
});

test("العربي المقلوب في PDF لا يُعد ضياعاً، والكلمة المفقودة تُكتشف", () => {
  assert.equal(C.coverage("الانقباض والانبساط البطين الأيسر", "االنقباض واالنبساط البطني األيسر").ratio, 1);
  assert.deepEqual(C.coverage("الانقباض الهرمونات", "االنقباض فقط").missing, ["الهرمونات"]);
});

test("أرقام المحاضرات المتعددة لا تدخل العنوان", () => {
  assert.equal(N.suggest("session 4, 5 and 6 Renal Tubular Reabsorption.docx").title, "Renal Tubular Reabsorption");
  assert.equal(N.suggest("session 4-6 Renal.pdf").title, "Renal");
});
