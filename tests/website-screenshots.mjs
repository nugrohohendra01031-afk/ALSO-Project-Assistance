// Screenshots of the ALSO Engineers website at tablet (both ways), phone and computer sizes.
// Usage: node tests/website-screenshots.mjs <base-url> <out-dir>   (needs the "playwright" package)
import { chromium } from "playwright";
const [base, outDir] = process.argv.slice(2);
const paths = ["/", "/about", "/services", "/portfolio", "/contact", "/project-assistant", "/no-such-page"];
const sizes = { "tablet-sideways": [1280, 800], "tablet-upright": [800, 1280], phone: [390, 844], computer: [1440, 900] };
const problems = [];
const browser = await chromium.launch();
for (const scheme of ["light", "dark"]) for (const [size, [w, h]] of Object.entries(sizes)) {
  const name = scheme === "dark" ? `dark_${size}` : size;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: size !== "computer", isMobile: size === "phone", colorScheme: scheme });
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
  if (size === "phone" && scheme === "light") {
    await page.goto(base.replace(/\/$/, "") + "/", { waitUntil: "networkidle" });
    await page.click("button.menu");
    if (!(await page.locator("#mobile-links").isVisible())) problems.push("phone: menu did not open");
    await page.screenshot({ path: `${outDir}/phone_home_menu-open.png` });
  }
  await ctx.close();
}
// Theme button: switches, remembers the choice after a reload, and keeps its accessible name.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await ctx.newPage();
  const url = base.replace(/\/$/, "") + "/about";
  await page.goto(url, { waitUntil: "networkidle" });
  const btn = page.locator("[data-site-theme-toggle]");
  if (!(await btn.count())) problems.push("theme button missing");
  else {
    const theme = () => page.evaluate(() => document.documentElement.getAttribute("data-site-theme"));
    if ((await theme()) !== "light") problems.push("theme does not start light for a light-mode device");
    await btn.click();
    if ((await theme()) !== "dark") problems.push("theme button did not switch to dark");
    await page.reload({ waitUntil: "networkidle" });
    if ((await theme()) !== "dark") problems.push("dark choice not remembered after reload");
    if (!(await btn.getAttribute("aria-label"))) problems.push("theme button has no accessible name");
    await page.screenshot({ path: `${outDir}/computer_about_after-toggle.png` });
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "No page errors, failed requests or sideways overflow.");
process.exit(problems.length ? 1 : 0);
