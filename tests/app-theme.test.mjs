// ALSO Project Assistant shared theme contract: static regression checks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pages = ["index.html", "project-management.html", "project-workspace-prototype.html"];
for (const path of pages) {
  const html = readFileSync(path, "utf8");
  assert.match(html, /assets\/css\/also-theme\.css/, path + " loads shared theme CSS");
  assert.match(html, /assets\/js\/also-theme\.js/, path + " loads shared theme controller");
  assert.match(html, /data-also-theme/, path + " sets theme before rendering");
}
const css = readFileSync("assets/css/also-theme.css", "utf8");
for (const token of [
  "#F7F8F7", "#FFFFFF", "#EAF1F5", "#172B3A", "#61717D", "#DCE3E7",
  "#176B9A", "#0C496F", "#C6A76A", "#111820", "#1A242D", "#202E38",
  "#E7EDF2", "#A8B6C1", "#30434F", "#78AFCB"
]) assert.ok(css.includes(token), "shared theme includes canonical token " + token);
assert.match(css, /data-also-theme="light"/, "light theme selectors exist");
assert.match(css, /data-also-theme="dark"/, "dark theme selectors exist");
for (const selector of [
  ".portfolio-hero", ".portfolio-category", ".project-control", ".pc-actions button",
  ".priority-metrics>div", ".invite-card", ".pick-list", ".chat-readonly",
  ".schedule-table tr", ".doc-editor .field input", ".channels button.active",
  ".notif-panel", ".notif-row", ".modalbox .sectiontop", ".ws-seg button.active",
  ".portfolio-category-picker>summary", ".portfolio-category-menu", ".priority-metrics>div",
  ".project-unread", ".mention-bubble", ".pc-actions button", "#login .visual",
  ".disclaimer-card", ".project-switch", ".portfolio-list-row"
]) assert.ok(css.includes(selector), "light theme covers legacy surface " + selector);
const js = readFileSync("assets/js/also-theme.js", "utf8");
assert.match(js, /also-project-assistant-theme/, "theme preference has a stable storage key");
assert.match(js, /localStorage\.setItem/, "explicit theme choice is persisted");
assert.match(js, /aria-label/, "theme switch has an accessible name");
assert.match(js, /aria-pressed/, "theme switch exposes its state");
assert.match(js, /querySelector\(\x27#signOutButton\x27\)/, "theme toggle uses the stable sign-out control id");
assert.match(js, /Switch to light theme/);
assert.match(js, /Switch to dark theme/);
console.log("ALSO theme contract: " + pages.length + " pages, canonical light/dark tokens, persistence and accessible switch verified.");
