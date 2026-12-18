// pdf.js 3.11 (site/vendor/pdfjs) has CVE-2024-4367: with eval allowed, a crafted PDF font runs script on the site's origin.
// Every getDocument call must switch eval off, and the study reader opens only files served by the platform itself.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const site = new URL("../site/", import.meta.url);
const files = [...readdirSync(new URL("js/", site)).map((f) => "js/" + f), ...readdirSync(site).filter((f) => f.endsWith(".html"))].filter((f) => /\.(js|html)$/.test(f));

test("every pdf.js getDocument call passes isEvalSupported:false", () => {
  let calls = 0;
  for (const f of files) {
    const src = readFileSync(new URL(f, site), "utf8");
    for (const m of src.matchAll(/getDocument\(\s*\{([^}]*)\}/g)) {
      calls++;
      assert.match(m[1], /isEvalSupported\s*:\s*false/, f + ": getDocument without isEvalSupported:false");
    }
  }
  assert.ok(calls >= 5, "found " + calls + " getDocument calls");
});

test("the study reader and pdf-notes.html refuse files from another origin", () => {
  const reader = readFileSync(new URL("js/studio-reader.js", site), "utf8");
  assert.match(reader, /if \(origin !== location\.origin\) throw Error\('cross_origin'\)/);
  const page = readFileSync(new URL("pdf-notes.html", site), "utf8");
  assert.match(page, /new URL\(f,location\.href\)\.origin===location\.origin/);
  assert.match(page, /if\(o!==location\.origin\)\{error\.textContent=/);
});
