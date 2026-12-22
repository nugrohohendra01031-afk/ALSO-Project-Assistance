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
// Language switch: EN by default, ID translates every page (technical terms and names may stay English),
// the choice is remembered after a reload, and the header still fits.
const KEEP = new Set(["ALSO Engineers","Project Assistant","Menu","ALSO ENGINEERS","Engineers & Project Assistance","info@alsoengineers.com",
  "Structural Engineering","BIM & Digital Coordination","Estimation & Project Planning","Construction Support","01 / DESIGN","02 / DIGITAL",
  "03 / COST & PLANNING","04 / DELIVERY","STRUCTURAL ENGINEERING · BIM COORDINATION · PROJECT SUPPORT","STRUCTURE · COORDINATION · DELIVERY",
  "ALSO PROJECT ASSISTANT","Email:","EN","ID","→",".","©"]);
for (const [size, [w, h]] of Object.entries({ "tablet-upright": [800, 1280], phone: [390, 844], computer: [1440, 900] })) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: size !== "computer" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`id ${size} ${page.url()}: ${e.message}`));
  await page.goto(base.replace(/\/$/, "") + "/", { waitUntil: "networkidle" });
  if ((await page.evaluate(() => document.documentElement.lang)) !== "en") problems.push(`${size}: site does not start in English`);
  const idBtn = page.locator('[data-site-lang="id"]');
  if (!(await idBtn.isVisible())) { problems.push(`${size}: ID button not visible`); await ctx.close(); continue; }
  await idBtn.click();
  for (const p of paths) {
    await page.goto(base.replace(/\/$/, "") + p, { waitUntil: "networkidle" });
    const left = await page.evaluate((keep) => {
      if (document.documentElement.lang !== "id") return ["(page not in Indonesian)"];
      const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode; const pn = n.parentNode.nodeName; if (pn === "SCRIPT" || pn === "STYLE") continue;
        const t = n.nodeValue.replace(/\s+/g, " ").trim(); if (t && /[A-Za-z]/.test(t) && !keep.includes(t) && n.parentElement.closest("[data-site-theme-toggle]") === null) out.push(t); }
      return out.filter((t) => !/[àáâãäåæçèéêëìíîïñòóôõöùúûüý]/i.test(t));
    }, [...KEEP]);
    const english = [];
    for (const t of left) if (!(await page.evaluate((s) => window.alsoT && window.alsoT(s) !== s, t))) english.push(t);
    // Text that the dictionary translated already shows in Indonesian; anything left that looks English is reported.
    const stillEnglish = english.filter((t) => /\b(the|and|our|your|with|for|of|is|are|we)\b/i.test(t));
    if (stillEnglish.length) problems.push(`id ${size} ${p}: untranslated: ${stillEnglish.slice(0, 3).join(" | ")}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) problems.push(`id ${size} ${p}: page wider than the screen by ${overflow}px`);
    const slug = p === "/" ? "home" : p.slice(1);
    await page.screenshot({ path: `${outDir}/id_${size}_${slug}.png` });
  }
  await page.reload({ waitUntil: "networkidle" });
  if ((await page.evaluate(() => document.documentElement.lang)) !== "id") problems.push(`${size}: Indonesian not remembered after reload`);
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
