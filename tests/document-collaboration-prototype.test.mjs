// Regression contract for ALSO Document Collaboration Stage A.
// Confirms a page-rendered local prototype; it intentionally does not claim shared collaboration.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("project-workspace-prototype.html", "utf8");
const architecture = readFileSync("docs/architecture/ALSO_DOCUMENT_COLLABORATION_PRODUCT_FOUNDATION.md", "utf8");

const start = page.indexOf("/* ALSO Document Collaboration — Stage A");
assert.ok(start >= 0, "Stage A review module is present");
const end = page.indexOf("</script>", start);
assert.ok(end > start, "Stage A script block is closed");
const source = page.slice(start, end);
assert.doesNotThrow(() => new Function(source), "Stage A client code parses");

for (const text of [
  "if(preview)openDocumentReview(rec,false)",
  "createObjectStore('reviews',{keyPath:'documentId'})",
  "reviewFlush(ed)",
  "openRegisteredDocument",
  ">Open</button>",
  "reviewMarkups",
  "pageIndex:reviewEditor.page-1",
  "geometry:g",
  "reviewMentionSuggest",
  "reviewInsertMention",
  "mentions:mentions",
  "reviewSetStatus",
  "Saved on this device",
  "not yet shared with other project members",
  "window.alsoProjectMembers=members()"
]) assert.ok(page.includes(text), "workspace must include: " + text);

assert.match(page, /pdfjs-dist@6\.5\.438\/legacy\/build\/pdf\.min\.mjs/, "PDF.js uses a pinned release (legacy build, works on older tablet browsers)");
assert.match(page, /pdfjs-dist@6\.5\.438\/legacy\/build\/pdf\.worker\.min\.mjs/, "PDF.js worker is pinned to the same release");
assert.match(page, /getDocument\(\{data:new Uint8Array\(await r\.blob\.arrayBuffer\(\)\),/, "PDF bytes are rendered from the local record");
assert.ok(page.includes("p.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:v,transform:[dpr,0,0,dpr,0,0]})"), "PDF page is rendered to a canvas (canvas transforms take six numbers)");
assert.ok(page.includes("ed.renderTask.cancel()"), "a new zoom or page cancels the render still drawing on the same canvas");
assert.match(page, /localOnly:true/, "new records are marked as local-only");
assert.match(page, /Original file is not modified/i, "source-file preservation is communicated");
assert.match(architecture, /Do not describe Stage A as real-time or multi-user collaboration/i, "architecture declares Stage A local-only");
assert.match(architecture, /structured mention recipient UIDs/i, "shared mentions must use structured identities");

console.log("ALSO Document Collaboration Stage A contract passed.");
