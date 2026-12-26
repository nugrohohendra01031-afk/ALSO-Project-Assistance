// ALSO shared light/dark palette contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("assets/css/also-app-theme.css", "utf8");
const js = readFileSync("assets/js/also-app-theme.js", "utf8");
const brand = readFileSync("docs/BRAND_IDENTITY_AND_UI_DESIGN_STANDARD.md", "utf8");

for (const token of [
  "#F7F8F7", "#FFFFFF", "#EAF1F5", "#172B3A", "#61717D", "#DCE3E7",
  "#176B9A", "#0C496F", "#C6A76A",
  "#111820", "#1A242D", "#202E38", "#E7EDF2", "#A8B6C1", "#30434F", "#78AFCB"
]) assert.ok(css.includes(token), "shared theme must contain canonical token " + token);

assert.match(css, /:root\[data-also-theme="light"\]/, "light theme selectors exist");
assert.match(css, /:root\[data-also-theme="dark"\]/, "dark theme selectors exist");
assert.match(css, /:root\[data-also-theme="light"\] #login \.social\{[^}]*background:#FFFFFF/, "light theme maps login social buttons to crisp light surface");
assert.match(css, /:root\[data-also-theme="dark"\] #login \.social\{/, "dark theme maps login social buttons to dark surface");
assert.match(css, /:root\[data-also-theme="light"\] \.notice\{[^}]*background:#EAF1F5/, "light theme maps .notice preview/callout boxes to readable light surface");
assert.match(css, /:root\[data-also-theme="light"\] \.notice\.warn\{[^}]*background:#FDF6EA/, "light theme maps .notice.warn boxes to readable warm light surface");
assert.match(css, /:root\[data-also-theme="light"\] \.pick-list\{[^}]*background:#F7F9FA/, "light theme maps .pick-list to light surface");
assert.match(css, /--also-gold:#C6A76A/, "champagne gold is available as a restrained accent token");
assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, "theme CSS braces balance");

for (const page of ["index.html", "project-management.html", "project-workspace-prototype.html"]) {
  const html = readFileSync(page, "utf8");
  assert.match(html, /assets\/css\/also-app-theme\.css/, page + " loads shared theme CSS");
  assert.match(html, /assets\/js\/also-app-theme\.js/, page + " loads persistent theme controller");
}

assert.match(js, /also\.project-assistant\.theme/, "theme preference key exists");
assert.match(js, /localStorage\.setItem\(KEY,theme\)/, "theme choice persists");
assert.match(js, /saved\(\)\|\|'light'/, "new users receive the light theme by default");
assert.match(brand, /Neutral foundation \| \*\*80%\*\*/, "brand standard defines 80% neutral foundation");
assert.match(brand, /ALSO blue \| \*\*15%\*\*/, "brand standard defines 15% ALSO blue");
assert.match(brand, /Champagne gold \| \*\*Up to 5%\*\*/, "brand standard caps gold at 5%");

console.log("ALSO palette contract: canonical tokens, both themes, all app pages and persistence verified.");
