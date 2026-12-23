// ALSO Engineers public website: route and link checks.
// Usage: BASE=http://127.0.0.1:5055 node tests/website-routes.test.mjs
// Works against the local Hosting emulator or a deployed preview/live address.
const BASE = (process.env.BASE || "").replace(/\/$/, "");
const APP = "https://also-project-assistance.web.app";
if (!BASE) { console.error("Set BASE to the site address."); process.exit(2); }

let pass = 0, fail = 0;
const ok = (cond, label, extra = "") => {
  if (cond) { pass++; console.log("PASS", label); }
  else { fail++; console.log("FAIL", label, extra); }
};
const get = (path) => fetch(BASE + path, { redirect: "manual" });

const pages = {
  "/": "ALSO Engineers",
  "/about": "Engineering thinking, connected to construction.",
  "/services": "Engineering services for the project lifecycle.",
  "/portfolio": "Selected work.",
  "/contact": "Let's understand your project.",
  "/project-assistant": "A clearer workspace for project teams.",
};

const serviceRoutes = [
  ["/services/structural-engineering", "Structural Engineering | ALSO Engineers"],
  ["/services/bim-digital-coordination", "BIM & Digital Coordination | ALSO Engineers"],
  ["/services/estimation-project-planning", "Estimation & Project Planning | ALSO Engineers"],
  ["/services/construction-support", "Construction Support | ALSO Engineers"],
];
for (const [path, title] of serviceRoutes) {
  const r = await get(path);
  const body = await r.text();
  ok(r.status === 200, `${path} returns 200`, `got ${r.status}`);
  ok(body.includes(`<title>${title}</title>`), `${path} has its dedicated title`);
  ok(body.includes('class="service-detail-layout"'), `${path} renders its service detail layout`);
  ok(body.includes('href="/contact?service='), `${path} has a service-specific enquiry link`);
}
const serviceIndex = await (await get("/services")).text();
for (const [path] of serviceRoutes) ok(serviceIndex.includes(`href="${path}"`), `services page links to ${path}`);

const internal = new Set();
for (const [path, title] of Object.entries(pages)) {
  const r = await get(path);
  const body = await r.text();
  ok(r.status === 200, `${path} returns 200`, `got ${r.status}`);
  const t = (body.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  ok(t.includes(title), `${path} title "${title}"`, `got "${t}"`);
  ok(body.includes('src="/assets/branding/ALSO_logo.svg"'), `${path} shows the official logo`);
  ok(/<meta property="og:image" content="https:\/\/alsoengineers\.com\/assets\/social\/also-engineers-share\.jpg">/.test(body), `${path} has a link-preview image`);
  ok(/<meta property="og:title" content="[^"]+">/.test(body) && /<meta property="og:description" content="[^"]+">/.test(body), `${path} has a link-preview title and description`);
  ok(!/application itself opens|must be updated|indicative of the product direction/i.test(body), `${path} has no internal drafting notes`);
  for (const m of body.matchAll(/(?:href|src)="(\/[^"#]*)"/g)) internal.add(m[1]);
}

for (const link of internal) {
  const r = await get(link);
  ok([200, 301, 302].includes(r.status), `link ${link} resolves`, `got ${r.status}`);
}

const logo = await get("/assets/branding/ALSO_logo.svg");
ok(logo.status === 200 && (logo.headers.get("content-type") || "").includes("svg"), "logo served as SVG");

const darkLogo = await get("/assets/branding/ALSO_logo_dark.svg");
ok(darkLogo.status === 200 && (darkLogo.headers.get("content-type") || "").includes("svg"), "dark-theme logo served as SVG");
const darkLogoSvg = await darkLogo.text();
ok(darkLogoSvg.includes('fill="#F5F8FC"') && darkLogoSvg.includes('fill="#65B5DC"'), "dark-theme logo uses light wordmark and blue tagline");

const redirects = [
  ["/login", APP + "/"],
  ["/project-management.html", APP + "/project-management.html"],
  ["/project-workspace-prototype.html?project=abc", APP + "/project-workspace-prototype.html?project=abc"],
  ["/about.html", "/about"],
];
for (const [from, to] of redirects) {
  const r = await get(from);
  const loc = (r.headers.get("location") || "").replace(BASE, "");
  ok([301, 302].includes(r.status) && loc === to, `${from} redirects to ${to}`, `got ${r.status} ${loc}`);
}

for (const p of ["/", "/contact"]) {
  const b = await (await get(p)).text();
  ok(b.includes('href="mailto:info@alsoengineers.com'), `${p} links to info@alsoengineers.com`);
  ok(!/being finalised|will be connected/i.test(b), `${p} has no "contact coming soon" text`);
}

// Supporting partners strip: every page loads the partner list and the strip before the language switch,
// and every approved, active partner's logo file exists on the site.
for (const path of Object.keys(pages)) {
  const b = await (await get(path)).text();
  const i = (s) => b.indexOf(`<script src="${s}" defer></script>`);
  ok(i("/partners-data.js") > -1 && i("/partners-data.js") < i("/site-partners.js") && i("/site-partners.js") < i("/site-i18n.js"),
    `${path} loads the partner list and strip before the language switch`);
}
{
  const r = await get("/partners-data.js");
  ok(r.status === 200, "partner list served");
  const sandbox = { window: {} };
  (await import("node:vm")).runInNewContext(await r.text(), sandbox);
  const list = sandbox.window.ALSO_PARTNERS;
  ok(Array.isArray(list), "partner list is a list");
  for (const p of (list || []).filter((x) => x && x.approved === true && x.active === true)) {
    ok(typeof p.name === "string" && p.name.trim() !== "", `active partner has a name (${p.name})`);
    ok(typeof p.logo === "string" && p.logo.startsWith("/assets/partners/"), `${p.name}: logo is under /assets/partners/`);
    const l = await get(p.logo || "/");
    ok(l.status === 200 && /^image\//.test(l.headers.get("content-type") || ""), `${p.name}: logo file ${p.logo} is served as an image`, `got ${l.status}`);
    ok(!p.url || /^https:\/\//.test(p.url), `${p.name}: website link is https or empty`);
  }
}
for (const f of ["/site-partners.js", "/site-partners.css"]) ok((await get(f)).status === 200, `${f} served`);

const share = await get("/assets/social/also-engineers-share.jpg");
ok(share.status === 200 && (share.headers.get("content-type") || "").includes("image/jpeg"), "link-preview image served as JPEG");

const nf = await get("/no-such-page");
ok(nf.status === 404 && (await nf.text()).includes("Page not found"), "unknown address shows the 404 page");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
