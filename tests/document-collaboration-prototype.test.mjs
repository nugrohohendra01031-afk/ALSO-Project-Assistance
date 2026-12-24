// Regression contract for ALSO Document Collaboration Stage A.
// Confirms the page-rendered review workspace. Stage B shares the register entry and markups (not the file).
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
  "if(preview)openDocumentReview(r,false)",
  "createObjectStore('reviews',{keyPath:'documentId'})",
  "reviewFlush(ed)",
  "openRegisteredDocument",
  "T('Open','Buka')+'</button>",
  "reviewMarkups",
  "pageIndex:reviewEditor.page-1",
  "geometry:g",
  "reviewMentionSuggest",
  "reviewInsertMention",
  "mentions:mentions",
  "reviewSetStatus",
  "Saved on this device",
  "not yet shared with other project members",
  "window.alsoProjectMembers=members()",
  // Stage B: shared register and markups (metadata only; the file is matched by its SHA-256 fingerprint)
  "window.alsoDocs={",
  "D.listDocuments(projectId,myRole(),user.uid)",
  "function ocdaAttachCopy(",
  "if(d.sha256&&sha!==d.sha256)",
  "function reviewSyncRemote(",
  "if(!r.blob){ocdaAttachCopy(r.id,open);return}"
]) assert.ok(page.includes(text), "workspace must include: " + text);

assert.match(page, /pdfjs-dist@6\.5\.438\/legacy\/build\/pdf\.min\.mjs/, "PDF.js uses a pinned release (legacy build, works on older tablet browsers)");
assert.match(page, /pdfjs-dist@6\.5\.438\/legacy\/build\/pdf\.worker\.min\.mjs/, "PDF.js worker is pinned to the same release");
assert.match(page, /bytesP=ocdaBytes\(r\.blob\)/, "PDF bytes are read from the local record");
assert.match(page, /getDocument\(\{data:new Uint8Array\(await bytesP\),worker:reviewPdfWorker\(lib\)\|\|undefined,/, "PDF bytes go to one shared PDF.js engine worker");
assert.match(page, /pdfjs-dist@6\.5\.438\/legacy\/build\/pdf\.renderer\.min\.mjs/, "pages are drawn in PDF.js's renderer worker (same pinned release)");
assert.match(page, /indexedDB\.open\(REVIEW_CACHE_DB,1\)/, "page pictures are kept in their own browser database, apart from the documents");
assert.ok(page.includes("p.render({canvas:c,viewport:v,transform:[k,0,0,k,0,0]})"), "PDF page is rendered to a canvas (canvas transforms take six numbers; k = device pixels per page pixel, capped for memory)");
assert.ok(page.includes("ed.renderTask.cancel()"), "a new zoom or page cancels the render still drawing on the same canvas");
assert.match(page, /localOnly:true/, "new records are marked as local-only");
assert.match(page, /Original file is not modified/i, "source-file preservation is communicated");
assert.match(architecture, /Do not describe Stage A as real-time or multi-user collaboration/i, "architecture declares Stage A local-only");
assert.match(architecture, /structured mention recipient UIDs/i, "shared mentions must use structured identities");

console.log("ALSO Document Collaboration Stage A contract passed.");
