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
  "ALSO PROJECT ASSISTANT","Email:","EN","ID","→",".","©",
  // Owner, 2026-12-23: "Please keep using OUR SUPPORTING PARTNERS on both English and Indonesia".
  "OUR SUPPORTING PARTNERS"]);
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

// Supporting partners logo strip (footer). The real list (partners-data.js) decides what shows; these checks also
// feed clearly labelled SAMPLE logos into the page in the browser only (nothing sample is deployed), to test the strip.
{
  const root = base.replace(/\/$/, "");
  // 1. Real data: the strip shows only when partners-data.js has an approved, active partner with a logo.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  for (const p of paths) {
    await page.goto(root + p, { waitUntil: "networkidle" });
    const r = await page.evaluate(() => ({ want: (window.ALSO_PARTNERS || []).filter((x) => x && x.approved === true && x.active === true && x.logo).length,
      shown: document.querySelectorAll("footer .partners").length, broken: [...document.querySelectorAll(".partners img")].filter((i) => i.complete && !i.naturalWidth).length }));
    if ((r.want > 0) !== (r.shown === 1)) problems.push(`partners ${p}: ${r.want} active partner(s) but ${r.shown} strip(s) shown`);
    if (r.shown > 1) problems.push(`partners ${p}: strip shown twice`);
  }
  await ctx.close();
  // Footer pictures with the real partner logos (when any is active), every size, both themes.
  for (const scheme of ["light", "dark"]) for (const [size, [w, h]] of Object.entries(sizes)) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: size !== "computer", isMobile: size === "phone", colorScheme: scheme });
    const pg = await c.newPage();
    await pg.goto(root + "/", { waitUntil: "networkidle" });
    if (await pg.locator("footer .partners").count()) {
      await pg.locator("footer").scrollIntoViewIfNeeded();
      await pg.waitForSelector(".partners-track li", { timeout: 10000 }).catch(() => problems.push(`partners ${scheme}_${size}: real logos did not appear`));
      await pg.waitForTimeout(800);
      const broken = await pg.evaluate(() => [...document.querySelectorAll(".partners img")].filter((i) => i.complete && !i.naturalWidth).length);
      if (broken) problems.push(`partners ${scheme}_${size}: ${broken} logo(s) failed to load`);
      // Logos wider than 1.6:1 get the same visual area (divided by any manual scale squared), so none looks bigger than another.
      const areas = await pg.evaluate(() => [...document.querySelectorAll(".partners li:not([aria-hidden]) img")]
        .filter((i) => i.naturalWidth / i.naturalHeight >= 1.6).map((i) => { const b = i.getBoundingClientRect();
          const p = (window.ALSO_PARTNERS || []).find((x) => x && x.name.trim() === i.alt); const s = Math.min(1.6, Math.max(0.6, Number(p && p.scale) || 1));
          return (b.width * b.height) / (s * s); }));
      if (areas.length > 1 && Math.max(...areas) / Math.min(...areas) > 1.12) problems.push(`partners ${scheme}_${size}: logo sizes uneven (areas ${areas.map(Math.round).join(", ")})`);
      const box = await pg.locator("footer").boundingBox();
      await pg.screenshot({ path: `${outDir}/partners-REAL_${scheme}_${size}_footer.png`, clip: { x: 0, y: box.y, width: w, height: Math.min(box.height, h) } });
    }
    await c.close();
  }
}
{
  const root = base.replace(/\/$/, "");
  const svg = (w, h, c, t) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="6" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="6 4"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-weight="700" font-size="${Math.round(h / 4)}" fill="${c}">${t}</text></svg>`;
  const logos = { "sample-a.svg": svg(320, 80, "#176B9A", "SAMPLE LOGO A"), "sample-b.svg": svg(120, 120, "#172B3A", "SAMPLE B"),
    "sample-c.svg": svg(240, 100, "#8A5A00", "SAMPLE LOGO C"), "sample-d.svg": svg(280, 70, "#FFFFFF", "SAMPLE LOGO D") };
  const data = `window.ALSO_PARTNERS=[
    {name:"Sample Partner A",logo:"/assets/partners/sample-a.svg",url:"https://example.com",order:1,approved:true,active:true},
    {name:"Sample Partner B",logo:"/assets/partners/sample-b.svg",url:"",order:2,approved:true,active:true},
    {name:"Sample Partner C",logo:"/assets/partners/sample-c.svg",url:"",order:3,approved:true,active:true},
    {name:"Sample Partner D",logo:"/assets/partners/sample-d.svg",url:"",order:4,approved:true,active:true,background:"none"},
    {name:"Inactive",logo:"/assets/partners/sample-a.svg",order:0,approved:true,active:false},
    {name:"Not approved",logo:"/assets/partners/sample-a.svg",order:0,approved:false,active:true}];`;
  const withSamples = async (ctx) => {
    await ctx.route("**/partners-data.js", (r) => r.fulfill({ contentType: "text/javascript", body: data }));
    await ctx.route("**/assets/partners/sample-*.svg", (r) => r.fulfill({ contentType: "image/svg+xml", body: logos[r.request().url().split("/").pop()] }));
  };
  const trackX = (page) => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".partners-track")).transform).m41);
  for (const scheme of ["light", "dark"]) for (const [size, [w, h]] of Object.entries(sizes)) {
    const name = `${scheme}_${size}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: size !== "computer", isMobile: size === "phone", colorScheme: scheme });
    await withSamples(ctx);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`partners ${name} ${page.url()}: ${e.message}`));
    for (const p of paths) {
      await page.goto(root + p, { waitUntil: "networkidle" });
      if ((await page.locator("footer .partners").count()) !== 1) problems.push(`partners ${name} ${p}: strip missing with sample data`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) problems.push(`partners ${name} ${p}: page wider than the screen by ${overflow}px`);
    }
    await page.goto(root + "/", { waitUntil: "networkidle" });
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForSelector(".partners-track li", { timeout: 10000 });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const t = document.querySelector(".partners-track"), v = document.querySelector(".partners-viewport"), items = [...t.children], half = items.length / 2;
      let a = 0, b = 0; items.forEach((li, i) => { const w = li.getBoundingClientRect().width; if (i < half) a += w; else b += w; });
      return { a, b, view: v.clientWidth, alts: [...t.querySelectorAll("li:not([aria-hidden]) img")].map((i) => i.alt),
        tab: t.querySelectorAll('a:not([tabindex="-1"])').length,
        distorted: [...t.querySelectorAll("img")].filter((i) => { const r = i.getBoundingClientRect(); return i.naturalWidth && getComputedStyle(i).objectFit !== "contain" && Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) > 0.02; }).length,
        title: document.getElementById("partners-title").textContent };
    });
    if (Math.abs(m.a - m.b) > 0.5) problems.push(`partners ${name}: the two halves of the loop differ (${m.a} vs ${m.b}), the loop would jump`);
    if (m.a < m.view) problems.push(`partners ${name}: loop shorter than the screen, a gap would show`);
    if (m.alts.join("|") !== "Sample Partner A|Sample Partner B|Sample Partner C|Sample Partner D") problems.push(`partners ${name}: wrong partners or order: ${m.alts.join("|")}`);
    if (m.tab !== 1) problems.push(`partners ${name}: expected 1 keyboard-reachable logo link, found ${m.tab}`);
    if (m.distorted) problems.push(`partners ${name}: ${m.distorted} logo(s) distorted`);
    if (m.title !== "OUR SUPPORTING PARTNERS") problems.push(`partners ${name}: heading "${m.title}"`);
    const where = await page.evaluate(() => { const r = document.querySelector("footer .partners");
      return { inRow: !!r.closest(".footer-row,.footerrow"), band: r.parentNode.tagName === "FOOTER" && r.parentNode.firstElementChild === r }; });
    if (size === "phone" ? !where.inRow : !where.band) problems.push(`partners ${name}: strip in the wrong place (${size === "phone" ? "should sit in the footer row" : "should be the band at the top of the footer"})`);
    const x1 = await trackX(page); await page.waitForTimeout(700); const x2 = await trackX(page);
    if (!(x2 < x1)) problems.push(`partners ${name}: logos not moving right to left`);
    if (size === "computer") {
      await page.hover(".partners-viewport"); await page.waitForTimeout(300);
      const y1 = await trackX(page); await page.waitForTimeout(500); const y2 = await trackX(page);
      if (Math.abs(y2 - y1) > 0.5) problems.push(`partners ${name}: did not pause on hover`);
      await page.mouse.move(2, 2);
    }
    const box = await page.locator("footer").boundingBox();
    await page.screenshot({ path: `${outDir}/partners-SAMPLE_${name}_footer.png`, clip: { x: 0, y: box.y, width: w, height: Math.min(box.height, h) } });
    await ctx.close();
  }
  // Reduced motion: no movement, each partner shown once. Keyboard focus pauses. Heading follows the language switch.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await withSamples(ctx);
  const page = await ctx.newPage();
  await page.goto(root + "/about", { waitUntil: "networkidle" });
  await page.locator("footer").scrollIntoViewIfNeeded();
  await page.waitForSelector(".partners-track li", { timeout: 10000 });
  const rm = await page.evaluate(() => { const t = document.querySelector(".partners-track");
    return { anim: getComputedStyle(t).animationName, shown: [...t.children].filter((li) => getComputedStyle(li).display !== "none").length }; });
  if (rm.anim !== "none" || rm.shown !== 4) problems.push(`partners reduced motion: animation ${rm.anim}, ${rm.shown} logos shown`);
  const leftGap = await page.evaluate(() => { const v = document.querySelector(".partners-viewport").getBoundingClientRect();
    const first = document.querySelector(".partners-track li img").getBoundingClientRect(); return Math.round(first.left - v.left); });
  if (leftGap > 16) problems.push(`partners reduced motion: logos not left aligned (first logo ${leftGap}px from the left edge)`);
  await page.locator("footer").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${outDir}/partners-SAMPLE_reduced-motion_footer.png`, clip: await page.locator("footer").boundingBox() });
  await page.click('[data-site-lang="id"]');
  const id = await page.textContent("#partners-title");
  await page.click('[data-site-lang="en"]');
  const en = await page.textContent("#partners-title");
  if (id !== "OUR SUPPORTING PARTNERS" || en !== "OUR SUPPORTING PARTNERS") problems.push(`partners heading language switch: "${id}" / "${en}"`);
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await withSamples(ctx2);
  const p2 = await ctx2.newPage();
  await p2.goto(root + "/contact", { waitUntil: "networkidle" });
  await p2.locator("footer").scrollIntoViewIfNeeded();
  await p2.waitForSelector(".partners-track li", { timeout: 10000 });
  await p2.locator(".partners-logo[href]").first().focus();
  if ((await p2.evaluate(() => getComputedStyle(document.querySelector(".partners-track")).animationPlayState)) !== "paused") problems.push("partners: keyboard focus did not pause the strip");
  await ctx2.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "No page errors, failed requests or sideways overflow.");
process.exit(problems.length ? 1 : 0);
