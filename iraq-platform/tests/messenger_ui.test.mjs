// Run from iraq-platform/: node --test tests/messenger_ui.test.mjs
// واجهة المراسلة: كل نص عربي في الصفحتين والسكربتات له ترجمة، ولا بقايا من المصدر، ولا ألوان مباشرة خارج رموز msgx.css.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => fs.readFileSync(new URL("../site/" + p, import.meta.url), "utf8");
const JS = ["js/msgx.js", "js/group-chat.js", "js/dm.js"], HTML = ["group-chat.html", "dm.html"];
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;}])\/\/[^\n]*/gm, "$1");
const table = () => { const s = read("js/msgx.js"), a = s.indexOf("var T = {") + 8, b = s.indexOf("\n  };", a) + 4; return JSON.parse(s.slice(a, b).replace(/;$/, "")); };

test("every Arabic interface text has English and Persian", () => {
  const T = table(), miss = new Set(), ar = /[\u0600-\u06ff]{2}/;
  for (const f of JS) for (const m of code(read(f)).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) if (ar.test(m[1]) && !T[m[1]] && !Object.values(T).some((v) => v.includes(m[1]))) miss.add(m[1]);
  for (const f of HTML) {
    const h = read(f).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<meta[^>]*>/g, "");
    for (const m of h.matchAll(/>([^<>]+)</g)) for (const x of m[1].trim().split(" | ")) if (ar.test(x) && !T[x]) miss.add(x);
    for (const m of h.matchAll(/(?:aria-label|placeholder|title)="([^"]+)"/g)) if (ar.test(m[1]) && !T[m[1]]) miss.add(m[1]);
  }
  assert.deepEqual([...miss], []);
  for (const [k, v] of Object.entries(T)) { assert.equal(v.length, 2, k); if (k !== "دفعتنا") assert.ok(!/[\u0621-\u064a]/.test(v[0]), k); }
});

test("no source branding, medical motifs or innerHTML in the messaging client", () => {
  for (const f of [...JS, ...HTML, "css/msgx.css", "css/chat.css", "css/dm.css"]) assert.ok(!/medixa|ميدكسا|تلغرام|telegram|الكورس|🩺|💊|🫀|🦴/i.test(read(f)), f);
  for (const f of JS) assert.ok(!/innerHTML|insertAdjacentHTML/.test(read(f)), f);
});

test("page styles use tokens only", () => {
  for (const f of ["css/chat.css", "css/dm.css"]) assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(read(f).replace(/url\("data:[^"]*"\)/g, "").replace(/#[a-z][\w-]*[^{};]*\{/gi, "{")), f);
});

test("the microphone is allowed on the two messaging pages only", () => {
  const rules = {}; let cur = "";
  for (const l of read("_headers").split("\n")) { if (/^\//.test(l)) rules[cur = l.trim()] = []; else if (/^\s+\S/.test(l)) rules[cur].push(l.trim()); }
  const open = Object.keys(rules).filter((k) => rules[k].some((x) => /microphone=\(self\)/.test(x)));
  assert.deepEqual(open.sort(), ["/dm", "/dm.html", "/group-chat", "/group-chat.html"]);
  for (const k of open) assert.ok(rules[k].includes("! Permissions-Policy"), k + " must detach the site-wide rule first");
  assert.ok(rules["/*"].some((x) => /microphone=\(\)/.test(x)));
});
