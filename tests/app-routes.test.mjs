// ALSO Project Assistant: the app's own Hosting routes must stay as they are.
// Usage: BASE=http://127.0.0.1:5056 node tests/app-routes.test.mjs
const BASE = (process.env.BASE || "").replace(/\/$/, "");
if (!BASE) { console.error("Set BASE to the app address."); process.exit(2); }
let pass = 0, fail = 0;
const ok = (c, l, x = "") => { if (c) { pass++; console.log("PASS", l); } else { fail++; console.log("FAIL", l, x); } };
const get = (p) => fetch(BASE + p, { redirect: "manual" });
const title = (b) => (b.match(/<title>([^<]*)<\/title>/) || [])[1] || "";

for (const p of ["/", "/index.html", "/project-management.html", "/project-workspace-prototype.html?project=abc"]) {
  const r = await get(p); const b = await r.text();
  ok(r.status === 200 && title(b).includes("ALSO Project Assistant"), `${p} is the Project Assistant app`, `got ${r.status} "${title(b)}"`);
}
for (const p of ["/assets/js/also-firebase.js", "/assets/js/also-data.js", "/assets/css/also-layout.css"]) {
  const r = await get(p); ok(r.status === 200, `${p} served`, `got ${r.status}`);
}
// The Hosting emulator serves every file; ignored files are only left out of a real deploy.
if (process.env.DEPLOYED === "1") for (const p of ["/website/public/index.html", "/website/firebase.json", "/AGENTS.md", "/firestore.rules", "/firebase.json"]) {
  const r = await get(p); ok(r.status === 404, `${p} is not published on the app site`, `got ${r.status}`);
}
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
