// Screenshots of the ALSO Engineers website at tablet (both ways), phone and computer sizes.
// Usage: node tests/website-screenshots.mjs <base-url> <out-dir>   (needs the "playwright" package)
import { chromium } from "playwright";
const [base, outDir] = process.argv.slice(2);
const paths = ["/", "/about", "/services", "/portfolio", "/contact", "/project-assistant", "/no-such-page"];
const sizes = { "tablet-sideways": [1280, 800], "tablet-upright": [800, 1280], phone: [390, 844], computer: [1440, 900] };
const problems = [];
const browser = await chromium.launch();
for (const [name, [w, h]] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: name !== "computer", isMobile: name === "phone" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${name} ${page.url()}: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`${name} request failed: ${r.url()}`));
  for (const p of paths) {
    await page.goto(base.replace(/\/$/, "") + p, { waitUntil: "networkidle" });
    const slug = p === "/" ? "home" : p.slice(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) problems.push(`${name} ${p}: page wider than the screen by ${overflow}px`);
    await page.screenshot({ path: `${outDir}/${name}_${slug}.png` });
    await page.screenshot({ path: `${outDir}/${name}_${slug}_full.png`, fullPage: true });
  }
  if (name === "phone") {
    await page.goto(base.replace(/\/$/, "") + "/", { waitUntil: "networkidle" });
    await page.click("button.menu");
    if (!(await page.locator("#mobile-links").isVisible())) problems.push("phone: menu did not open");
    await page.screenshot({ path: `${outDir}/phone_home_menu-open.png` });
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "No page errors, failed requests or sideways overflow.");
process.exit(problems.length ? 1 : 0);
