import assert from "node:assert/strict";
import { createProjectDrive } from "../assets/js/also-drive-project.js";

const calls = [];
const folder = { id: "folder-1", name: "Shared Project", mimeType: "application/vnd.google-apps.folder", parents: ["root"], webViewLink: "https://drive.google.com/drive/folders/folder-1" };
const file = { id: "file-1", name: "Structural.pdf", mimeType: "application/pdf", parents: ["folder-1"], webViewLink: "https://drive.google.com/file/d/file-1/view" };
const drive = {
  connected: () => true,
  connectedEmail: () => "owner@example.com",
  pick: async options => { calls.push(["pick", options]); return [{ id: options.selectFolder ? folder.id : file.id }]; },
  getFile: async id => { calls.push(["getFile", id]); return id === folder.id ? folder : file; },
  createFolder: async (...args) => { calls.push(["createFolder", ...args]); throw new Error("must not create folders"); },
  moveFile: async (...args) => { calls.push(["moveFile", ...args]); throw new Error("must not move files"); },
  download: async (...args) => { calls.push(["download", ...args]); throw new Error("must not download bytes"); },
  upload: async (...args) => { calls.push(["upload", ...args]); throw new Error("must not upload bytes"); },
  copyFile: async (...args) => { calls.push(["copyFile", ...args]); throw new Error("must not copy bytes"); }
};
const saved = {};
const data = {
  saveConfig: async (id, config) => { saved[id] = config; },
  getConfig: async () => null
};
const api = createProjectDrive({
  drive, data,
  getProject: () => ({ id: "project-1", name: "Project" }),
  getUser: () => ({ uid: "owner-1", email: "owner@example.com" }),
  getRole: () => "owner"
});

const config = await api.selectProjectFolderReference();
assert.equal(config.folderId, folder.id);
assert.equal(saved["project-1"].folderId, folder.id);
assert.equal(calls.some(c => c[0] === "createFolder" || c[0] === "moveFile"), false);

const ref = await api.projectFileReference(file.id);
assert.deepEqual(ref, {
  id: file.id, name: file.name, mimeType: file.mimeType,
  webViewLink: file.webViewLink, parentId: folder.id
});
assert.equal(calls.some(c => ["download", "upload", "copyFile"].includes(c[0])), false);

const personal = await api.pickPersonalDriveReference();
assert.equal(personal.id, file.id);
assert.equal(personal.webViewLink, file.webViewLink);
assert.equal(calls.some(c => ["download", "upload", "copyFile"].includes(c[0])), false);

for (const [name, action] of [
  ["device upload", () => api.uploadForRegister({ name: "local.pdf" })],
  ["content import", () => api.pickPersonalDriveFileForRegister()],
  ["review bytes", () => api.review({ driveFileId: file.id })],
  ["approval bytes", () => api.approve({ driveFileId: file.id })],
  ["download copy", () => api.getCopy({ driveFileId: file.id })],
  ["folder creation", () => api.createProjectSubfolder("New folder")]
]) {
  await assert.rejects(action(), error => error.code === "reference-only", name);
}
assert.equal(calls.some(c => ["download", "upload", "copyFile", "createFolder", "moveFile"].includes(c[0])), false);
console.log("PASS reference-only Drive workflow: references only; content and folder mutations blocked");
