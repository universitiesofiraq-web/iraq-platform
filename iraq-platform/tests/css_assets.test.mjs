import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const css = new URL("../site/css/", import.meta.url);

test("every local file referenced from the stylesheets exists", () => {
  const missing = [];
  for (const name of readdirSync(css).filter(file => file.endsWith(".css"))) {
    for (const [, url] of readFileSync(new URL(name, css), "utf8").matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      if (/^(data:|https?:|#|%23)/.test(url)) continue;
      const target = url.startsWith("/") ? new URL("../site" + url, new URL("../", css)) : new URL(url, css);
      if (!existsSync(target)) missing.push(name + " → " + url);
    }
  }
  assert.deepEqual(missing, []);
});
