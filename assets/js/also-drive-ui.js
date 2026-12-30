/* ALSO Project Assistant: the project folder in Documents (ADR-0002). Classic script for the workspace page; uses the
   page's own helpers (render, openModal, closeModal, toast, badge, reviewT, ocdaDocs, ocdaHash, ocdaPutLocal, ocdaLoad …)
   and window.alsoDrive (assets/js/also-drive-project.js, set up by the page's module script).
   The owner's whole Drive experience: one "Connect Google Drive" tap and Google's Allow screen, once. Everything after
   that (folder, sharing by role, picking only from the folder, uploads into the folder, folder health) runs by itself. */
(function () {
  var T = function (en, id) { return reviewT(en, id) };
  var esc = function (v) { return ocdaEsc(v) };
  var D = function () { return window.alsoDrive };
  var role = function () { return window.alsoDocs ? window.alsoDocs.role() : '' };
  var isOwner = function () { return role() === 'owner' };
  var isMgr = function () { var r = role(); return r === 'owner' || r === 'admin' };
  var errText = function (e) { return (window.alsoDriveText && window.alsoDriveText(e)) || (e && e.message) || String(e) };
  var busy = false;
  function rerender() { if (typeof render === 'function' && (current === 'documents' || current === 'folders') && !document.querySelector('#modal.show')) render() }
  // A browser opens Google's window only straight from a tap. When it blocks it (the step came after a file was chosen,
  // or after a wait), ALSO asks for one more tap on its own button, opens Google's window from that tap, and then
  // carries on with the same step (the chosen file is kept). No browser setting to change.
  var pending = null;
  // Installed app: Google is opened in this same window and ALSO comes back afterwards (drive-return.html). Before
  // leaving, ALSO notes what the tap was for, so the step carries on by itself after the return.
  var RESUME = 'also.drive.resume';
  var pidNow = function () { return (window.alsoCurrentProject && window.alsoCurrentProject.id) || '' };
  function markResume(what) {
    try { if (window.alsoDriveStandalone && window.alsoDriveStandalone() && D() && !D().connected()) localStorage.setItem(RESUME, JSON.stringify({ what: what, pid: pidNow(), at: Date.now() })) } catch (_) {}
  }
  function takeResume() {
    try { var r = JSON.parse(localStorage.getItem(RESUME) || 'null'); localStorage.removeItem(RESUME); return r && r.pid === pidNow() && Date.now() - r.at < 15 * 60 * 1000 ? r.what : '' } catch (_) { return '' }
  }
  function run(label, job) {
    if (busy) return Promise.resolve(); busy = true; if (label) toast(label);
    return Promise.resolve().then(job).catch(function (e) {
      if (e && e.code === 'popup-blocked') { pending = { label: label, job: job }; askForTap(); return }
      if (e && e.code === 'wrong-google-account') { pending = { label: label, job: job }; askSwitch(); return }
      if (e && e.code) console.warn('ALSO Drive:', e.code); else console.error('ALSO Drive:', e); toast(errText(e))
    }).then(function (x) { busy = false; return x });
  }
  // Google Drive must always be connected to the currently signed-in ALSO account — never display or reuse any other account's email.
  function askSwitch() {
    var d = D(), mine = ((window.alsoCurrentUser || {}).email || '').toLowerCase();
    if (d && d.disconnect) { try { d.disconnect(); } catch (_) {} }
    openModal(T('Connect your Google Drive', 'Hubungkan Google Drive Anda'), '<div class="ocda-drive-switch"><p style="line-height:1.6;margin:0 0 10px">' +
      T('Please connect Google Drive using your signed-in ALSO account (<b>' + esc(mine) + '</b>) so your Drive syncs with your projects.', 'Silakan hubungkan Google Drive menggunakan akun yang Anda pakai untuk masuk ke ALSO (<b>' + esc(mine) + '</b>) agar Drive Anda tersinkron dengan proyek Anda.') + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-drive-switch onclick="ocdaDriveSwitch()">' + T('Connect ', 'Hubungkan ') + esc(mine) + '</button><button class="btn" onclick="ocdaDriveCancelTap()">' + T('Cancel', 'Batal') + '</button></div></div>');
  }
  window.ocdaDriveSwitch = function () {
    var p = pending; pending = null; if (!D()) return;
    markResume('tap');
    var c = D().switchAccount(); // straight from this tap
    closeModal();
    return Promise.resolve(c).then(function () { if (p) return run(p.label, p.job) }).catch(function (e) {
      if (e && e.code === 'popup-blocked') { pending = p; askForTap(); return }
      if (e && e.code) console.warn('ALSO Drive:', e.code); else console.error('ALSO Drive:', e); toast(errText(e));
    });
  };
  function askForTap() {
    openModal(T('Google Drive', 'Google Drive'), '<div class="ocda-drive-tap"><p style="line-height:1.6;margin:0 0 14px">' + T('Google needs your OK to continue. Tap Continue to open Google\'s window.', 'Google memerlukan persetujuan Anda untuk melanjutkan. Tekan Lanjutkan untuk membuka jendela Google.') + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-drive-continue onclick="ocdaDriveContinue()">' + T('Continue', 'Lanjutkan') + '</button><button class="btn" onclick="ocdaDriveCancelTap()">' + T('Cancel', 'Batal') + '</button></div></div>');
  }
  window.ocdaDriveContinue = function () {
    var p = pending; pending = null; if (!D()) return;
    markResume('tap');
    var c = D().connect(); // straight from this tap: the browser lets Google's window open
    closeModal();
    return Promise.resolve(c).then(function () { if (p) return run(p.label, p.job) }).catch(function (e) {
      if (e && e.code === 'popup-blocked') { pending = p; askForTap(); return }
      if (e && e.code) console.warn('ALSO Drive:', e.code); else console.error('ALSO Drive:', e); toast(errText(e));
    });
  };
  window.ocdaDriveCancelTap = function () { pending = null; closeModal() };
  function folderName() { var f = D() && D().folder(); return (f && f.folderName) || ('ALSO - ' + ((window.alsoCurrentProject && window.alsoCurrentProject.name) || 'Project')) }
  function sharedSummary(r) {
    if (!r) return '';
    var parts = [];
    if (r.done) parts.push(r.done === 1 ? T('1 person now has access', '1 orang kini memiliki akses') : T(r.done + ' people now have access', r.done + ' orang kini memiliki akses'));
    if (r.failed) parts.push(r.failed === 1 ? T('1 person could not be added (see Folder health)', '1 orang tidak dapat ditambahkan (lihat Kesehatan folder)') : T(r.failed + ' people could not be added (see Folder health)', r.failed + ' orang tidak dapat ditambahkan (lihat Kesehatan folder)'));
    return parts.join('. ');
  }

  window.ocdaDriveOn = function () { return !!(D() && D().configured()) };
  window.ocdaDriveHasFolder = function () { return !!(D() && D().hasFolder()) };

  /* ---------- the folder bar at the top of Documents ---------- */
  window.ocdaDriveBar = function () {
    var d = D(); if (!d) return '';
    if (!d.state.loaded) return '<div class="ocda-folder tiny muted" style="margin:0 0 12px">' + T('Checking the project folder…', 'Memeriksa folder proyek…') + '</div>';
    var f = d.folder(), html = '<div class="ocda-folder ocda-drive" style="border:1px solid var(--line);border-radius:9px;padding:11px 13px;margin:0 0 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="tiny muted">' + T('PROJECT FOLDER', 'FOLDER PROYEK') + '</span>';
    if (!f) {
      if (isOwner()) html += '<span class="tiny" style="flex:1 1 260px;line-height:1.5">' + T('The project folder <b>' + esc(folderName()) + '</b> is created in your Google Drive for approved documents and shared with your team: Admins can edit, everyone else can view.', 'Folder proyek <b>' + esc(folderName()) + '</b> dibuat di Google Drive Anda untuk dokumen yang disetujui dan dibagikan kepada tim: Admin dapat mengedit, anggota lainnya dapat melihat.') + '</span><button class="btn primary" data-drive-setup onclick="ocdaDriveSetup()">' + (d.connected() ? T('Create project folder', 'Buat folder proyek') : T('Connect Google Drive', 'Hubungkan Google Drive')) + '</button>';
      else html += '<span class="tiny muted">' + T('The project owner has not created the project folder yet.', 'Pemilik proyek belum membuat folder proyek.') + '</span>';
      return html + '</div>';
    }
    html += '<b class="tiny">' + esc(f.folderName || folderName()) + '</b>';
    // The review folder (01 UNREVIEWED, 02 REVIEWED): Owner, Admins and Contributors only.
    // The review folder is deliberately outside the shared project-folder browser. Review actions remain in Documents.
    if (isMgr()) html += '<button class="btn" data-drive-health onclick="ocdaDriveHealth()">' + T('Folder health', 'Kesehatan folder') + '</button>';
    if (isMgr()) {
      var hasWf = d.hasWorkingFolders && d.hasWorkingFolders();
      html += '<button class="btn' + (hasWf ? '' : ' primary') + '" data-drive-prepare-folders onclick="ocdaDrivePrepareFolders()">' + (hasWf ? T('Working folders', 'Folder kerja') : T('Prepare working folders', 'Siapkan folder kerja')) + '</button>';
    }
    if (isMgr()) {
      var n = (d.pendingAll ? d.pendingAll() : d.pending()).length, reqs = d.requests().filter(function (r) { return r.state === 'pending' }).length;
      if (n) html += '<span class="tiny" style="color:var(--amber)">' + (n === 1 ? T('1 sharing change is waiting', '1 perubahan berbagi menunggu') : T(n + ' sharing changes are waiting', n + ' perubahan berbagi menunggu')) + '</span>' + (isOwner() ? '<button class="btn primary" data-drive-apply onclick="ocdaDriveApply()">' + T('Apply now', 'Terapkan sekarang') + '</button>' : '<span class="tiny muted">' + T('Waiting for the Project Owner to authorise sharing.', 'Menunggu Pemilik Proyek mengizinkan akses.') + '</span>');
      if (reqs) html += '<button class="btn" style="border-color:var(--amber)" onclick="ocdaDriveHealth()">' + (reqs === 1 ? T('1 access request', '1 permintaan akses') : T(reqs + ' access requests', reqs + ' permintaan akses')) + '</button>';
    }
    if (!isOwner()) {
      var me = d.myAccess(), rq = d.myRequest(), line;
      if (me && me.state === 'shared') line = me.role === 'writer' ? T('You can edit this project folder.', 'Anda dapat mengedit folder proyek ini.') : T('You can view this project folder.', 'Anda dapat melihat folder proyek ini.');
      else if (me && me.state === 'needs-google-account') line = T('Google Drive could not share with your ALSO email because it has no Google account. Ask for access with the Google address you use.', 'Google Drive tidak dapat berbagi ke email ALSO Anda karena tidak memiliki akun Google. Minta akses dengan alamat Google yang Anda gunakan.');
      else line = isMgr() || role() === 'contributor'
        ? T('Your project role is active. The Project Owner must authorise and apply your Google Drive access.', 'Peran proyek Anda aktif. Pemilik Proyek harus mengizinkan dan menerapkan akses Google Drive Anda.')
        : T('Waiting for the project owner to open ALSO; your access is added then.', 'Menunggu pemilik proyek membuka ALSO; akses Anda ditambahkan saat itu.');
      html += '<span class="tiny muted" style="flex:1 1 220px">' + line + (rq && rq.state === 'pending' ? ' ' + T('Your access request is waiting for the owner.', 'Permintaan akses Anda menunggu pemilik.') : '') + '</span>';
      // Owner's rule: the Admin is the Owner's second hand and never asks the Owner for access; Contributors neither.
      // Access follows the role. Members and Viewers may still ask for edit access.
      if (role() !== 'owner' && !(rq && rq.state === 'pending')) html += '<button class="btn" data-request-access onclick="ocdaDriveRequest()">' + T('Request access', 'Minta akses') + '</button>';
    }
    return html + '</div>';
  };


  /* ---------- working folders: Owner/Admin initiation & active target ---------- */
  var selectedWfId = '';
  var wfDraft = [];
  function FT() { return window.alsoFolderTemplates || null; }
  function allWorkingFolders() {
    var d = D(); if (!d || !d.workingFolders) return [];
    return Object.entries(d.workingFolders()).map(function (kv) { return { id: kv[0], path: kv[1].path, code: kv[1].code }; })
      .sort(function (a, b) { return String(a.path || '').localeCompare(String(b.path || '')); });
  }
  function activeWorkingFolder() {
    var d = D(); if (!d || !d.hasWorkingFolders || !d.hasWorkingFolders()) return null;
    for (var i = projectBrowser.stack.length - 1; i >= 0; i--) {
      var hit = d.workingFolderFor && d.workingFolderFor(projectBrowser.stack[i].id);
      if (hit) return hit;
    }
    if (selectedWfId && d.workingFolderFor) {
      var picked = d.workingFolderFor(selectedWfId);
      if (picked) return picked;
    }
    var list = allWorkingFolders();
    return list.length ? list[0] : null;
  }
  window.ocdaSelectWorkingFolder = function (id) { selectedWfId = String(id || ''); rerender(); };
  function drawWfModalList() {
    var box = document.getElementById('ocdaWfDraftList'); if (!box) return;
    if (!wfDraft.length) {
      box.innerHTML = '<p class="tiny muted" style="color:var(--amber);margin:6px 0">' + T('Add at least one working folder (use / for subfolders, e.g. 04. Gambar DED/Struktur).', 'Tambahkan minimal satu folder kerja (gunakan / untuk subfolder, mis. 04. Gambar DED/Struktur).') + '</p>';
      return;
    }
    box.innerHTML = wfDraft.map(function (x, i) {
      return '<div class="wf-row"><input class="wf-path" type="text" value="' + esc(x.path) + '" maxlength="120" oninput="ocdaWfEdit(' + i + ',\'path\',this.value)"><input class="wf-code" type="text" value="' + esc(x.code) + '" maxlength="16" oninput="ocdaWfEdit(' + i + ',\'code\',this.value)" placeholder="CODE"><button type="button" class="btn wf-del" onclick="ocdaWfDel(' + i + ')">✕</button></div>';
    }).join('');
  }
  window.ocdaWfPreset = function (name) {
    var ft = FT(); if (!ft) return;
    wfDraft = ft.presetFolders(name);
    drawWfModalList();
  };
  window.ocdaWfEdit = function (i, k, v) {
    if (!wfDraft[i]) return;
    wfDraft[i][k] = k === 'code' ? String(v || '').toUpperCase() : v;
    if (k === 'path' && !wfDraft[i]._customCode && FT()) wfDraft[i].code = FT().makeFolderCode(v);
    if (k === 'code') wfDraft[i]._customCode = true;
  };
  window.ocdaWfDel = function (i) { wfDraft.splice(i, 1); drawWfModalList(); };
  window.ocdaWfAdd = function () {
    var pEl = document.getElementById('ocdaWfPath'), cEl = document.getElementById('ocdaWfCode'), ft = FT();
    var path = ft ? ft.cleanFolderPath(pEl && pEl.value) : String((pEl && pEl.value) || '').trim();
    if (!path) { toast(T('Enter a folder name (e.g. 04. Gambar DED/Struktur).', 'Masukkan nama folder (mis. 04. Gambar DED/Struktur).')); if (pEl) pEl.focus(); return; }
    var code = (ft && ft.normalizeFolderCode(cEl && cEl.value)) || (ft ? ft.makeFolderCode(path) : 'DOC');
    wfDraft.push({ path: path, code: code, _customCode: !!(cEl && cEl.value.trim()) });
    if (pEl) pEl.value = ''; if (cEl) cEl.value = '';
    drawWfModalList();
  };
  window.ocdaDrivePrepareFolders = function () {
    if (!isMgr() || !D() || !D().hasFolder()) return;
    var ft = FT(), cur = allWorkingFolders(), p = window.alsoCurrentProject || {};
    var defaultPreset = (ft && p.template && ft.FOLDER_PRESETS[p.template]) ? p.template : 'Construction — Design & Planning (Perencana)';
    wfDraft = cur.length ? cur.map(function (x) { return { path: x.path, code: x.code, _customCode: true }; })
      : (Array.isArray(p.folderBlueprint) && p.folderBlueprint.length ? p.folderBlueprint.map(function (x) { return { path: x.path, code: x.code, _customCode: true }; })
        : (ft ? ft.presetFolders(defaultPreset) : []));
    var presetOpts = ft ? ft.PRESET_NAMES.map(function (n) { return '<option value="' + esc(n) + '"' + (n === defaultPreset ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') : '';
    openModal(T('Prepare working folders', 'Siapkan folder kerja'),
      '<div class="reportform">' +
      (presetOpts ? '<div class="field full"><label>' + T('LOAD STARTER PRESET (EDITABLE)', 'MUAT TEMPLAT AWAL (DAPAT DIUBAH)') + '</label><select id="ocdaWfPresetSel" onchange="ocdaWfPreset(this.value)">' + presetOpts + '</select></div>' : '') +
      '<div class="field full"><label>' + T('WORKING FOLDERS & CODES', 'FOLDER KERJA & KODE') + '</label><div id="ocdaWfDraftList"></div>' +
      '<div class="wf-row" style="margin-top:8px"><input class="wf-path" id="ocdaWfPath" type="text" maxlength="120" placeholder="' + T('Add folder (e.g. 04. Gambar DED/Struktur)', 'Tambah folder (mis. 04. Gambar DED/Struktur)') + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();ocdaWfAdd()}"><input class="wf-code" id="ocdaWfCode" type="text" maxlength="16" placeholder="' + T('Code', 'Kode') + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();ocdaWfAdd()}"><button type="button" class="btn" onclick="ocdaWfAdd()">＋ ' + T('Add', 'Tambah') + '</button></div></div>' +
      '<div class="field full"><p class="tiny muted" style="margin:0">' + T('Documents registered inside a working folder automatically carry its folder code (e.g. DED-STR) and stay linked to that folder even if it is later renamed.', 'Dokumen yang didaftarkan di folder kerja otomatis membawa kode foldernya (mis. DED-STR) dan tetap terikat ke folder tersebut meski namanya diubah.') + '</p></div>' +
      '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-wf-save onclick="ocdaDriveSaveWorkingFolders()">' + T('Save & create folders', 'Simpan & buat folder') + '</button></div></div>');
    drawWfModalList();
  };
  window.ocdaDriveSaveWorkingFolders = function () {
    var pEl = document.getElementById('ocdaWfPath'); if (pEl && pEl.value.trim()) ocdaWfAdd();
    var ft = FT(), clean = ft ? ft.cleanBlueprint(wfDraft) : wfDraft.filter(function (x) { return x && x.path; });
    if (!clean.length) { toast(T('Define at least one working folder first.', 'Tentukan minimal satu folder kerja terlebih dahulu.')); return; }
    return run(T('Creating working folders in Google Drive…', 'Membuat folder kerja di Google Drive…'), function () {
      return D().prepareWorkingFolders(clean).then(function (wf) {
        closeModal();
        var ids = Object.keys(wf || {});
        if (ids.length && !selectedWfId) selectedWfId = ids[0];
        if (projectBrowser.opened) return browserLoad(browserCurrent() && browserCurrent().id).then(function () { toast(T('Working folders ready.', 'Folder kerja siap digunakan.')); });
        rerender();
        toast(T('Working folders ready.', 'Folder kerja siap digunakan.'));
      });
    });
  };

  /* ---------- lightweight project folder manager (Firestore-merged multi-user CDE + live Drive enrichment) ---------- */
  var projectBrowser = { opened: false, stack: [], items: [], loading: false, error: '', pendingId: '', loadSeq: 0, cache: {} };
  function browserCurrent() { return projectBrowser.stack.length ? projectBrowser.stack[projectBrowser.stack.length - 1] : null; }
  function browserClearCache(folderId) {
    if (folderId) delete projectBrowser.cache[folderId];
    else projectBrowser.cache = {};
  }
  function cdeIsVirtualId(id) { return typeof id === 'string' && id.indexOf('__vpath:') === 0; }
  function cdeDocMime(doc) {
    var name = String((doc && (doc.fileName || doc.title)) || '').toLowerCase();
    if (/\.pdf$/.test(name) || String(doc && doc.type || '').toUpperCase() === 'PDF') return 'application/pdf';
    if (/\.xlsx?$/.test(name)) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (/\.pptx?$/.test(name)) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (/\.docx?$/.test(name)) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return 'application/octet-stream';
  }
  function cdeDocAsItem(doc) {
    var fid = doc.publishedFileId || doc.reviewedFileId || doc.driveFileId || ('doc:' + doc.id);
    return {
      id: fid,
      name: doc.fileName || doc.title || T('Untitled', 'Tanpa judul'),
      mimeType: cdeDocMime(doc),
      size: doc.size || 0,
      modifiedTime: doc.approvedAt || doc.reviewedAt || doc.archivedAt || doc.createdAt || '',
      webViewLink: doc.publishedLink || doc.reviewedLink || doc.fileLink || '',
      __docId: doc.id,
      __fromFirestore: true
    };
  }
  function cdeBuildFirestoreItems(d, targetId) {
    if (!d || !d.hasFolder()) return [];
    var f = d.folder(), rootId = f.folderId, st = f.stages || {};
    var docs = (window.ocdaDocs || []).filter(function (x) { return x && !x.localOnly; });
    if (st.archive && targetId === st.archive) {
      return docs.filter(function (x) { return x.status === 'archived'; })
        .map(cdeDocAsItem)
        .sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    }
    if (st.published && targetId === st.published) {
      return [];
    }
    var wfList = allWorkingFolders();
    var curWf = d.workingFolderFor && d.workingFolderFor(targetId);
    var isRoot = !targetId || targetId === rootId;
    var isVirtual = cdeIsVirtualId(targetId);
    var curPath = isRoot ? '' : (curWf ? String(curWf.path || '') : (isVirtual ? targetId.slice(8) : ''));
    if (!isRoot && !curWf && !isVirtual) return [];
    var curSegs = curPath ? curPath.split('/').filter(Boolean) : [];
    var curDepth = curSegs.length;
    var curPrefixLower = curSegs.map(function (s) { return s.toLowerCase(); }).join('/');
    // Immediate child folders from Firestore workingFolders (deduplicated case-insensitively)
    var childFoldersMap = {};
    wfList.forEach(function (wf) {
      var segs = String(wf.path || '').split('/').filter(Boolean);
      if (segs.length <= curDepth) return;
      if (curDepth > 0) {
        var headLower = segs.slice(0, curDepth).map(function (s) { return s.toLowerCase(); }).join('/');
        if (headLower !== curPrefixLower) return;
      }
      var nextSeg = segs[curDepth];
      var key = nextSeg.toLowerCase();
      var isDirect = segs.length === curDepth + 1;
      var existing = childFoldersMap[key];
      if (isDirect) {
        childFoldersMap[key] = {
          id: wf.id,
          name: nextSeg,
          mimeType: 'application/vnd.google-apps.folder',
          __fromFirestore: true
        };
      } else if (!existing) {
        var fullVirt = segs.slice(0, curDepth + 1).join('/');
        childFoldersMap[key] = {
          id: '__vpath:' + fullVirt,
          name: nextSeg,
          mimeType: 'application/vnd.google-apps.folder',
          __virtual: true,
          __path: fullVirt,
          __fromFirestore: true
        };
      }
    });
    var folders = Object.values(childFoldersMap).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    // Registered documents belonging to this folder (excluding archived/superseded)
    var activeDocs = docs.filter(function (x) {
      if (x.status === 'archived') return false;
      if (isRoot) return !x.sourceFolderId;
      if (curWf) return x.sourceFolderId === targetId || (!x.sourceFolderId && x.sourceFolderPath && String(x.sourceFolderPath).toLowerCase() === curPrefixLower);
      return false;
    }).map(cdeDocAsItem).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    return folders.concat(activeDocs);
  }
  function cdeFindDocForFile(fileId, item) {
    var list = window.ocdaDocs || [];
    if (item && item.__docId) {
      var byId = list.find(function (x) { return x.id === item.__docId; });
      if (byId) return byId;
    }
    if (typeof fileId === 'string' && fileId.indexOf('doc:') === 0) {
      var rawId = fileId.slice(4);
      var hit = list.find(function (x) { return x.id === rawId; });
      if (hit) return hit;
    }
    return list.find(function (x) { return x.driveFileId === fileId || x.publishedFileId === fileId || x.reviewedFileId === fileId; }) || null;
  }
  function mergeCdeItems(driveItems, fsItems) {
    var out = [], seenFolderIds = {}, seenFolderNames = {}, seenFileIds = {}, seenDocIds = {};
    (driveItems || []).forEach(function (it) {
      if (!it || !it.id) return;
      var isF = it.mimeType === 'application/vnd.google-apps.folder';
      if (isF) {
        seenFolderIds[it.id] = true;
        if (it.name) seenFolderNames[String(it.name).trim().toLowerCase()] = true;
      } else {
        seenFileIds[it.id] = true;
        var dHit = cdeFindDocForFile(it.id, it);
        if (dHit) seenDocIds[dHit.id] = true;
      }
      out.push(it);
    });
    (fsItems || []).forEach(function (it) {
      if (!it || !it.id) return;
      var isF = it.mimeType === 'application/vnd.google-apps.folder';
      if (isF) {
        if (seenFolderIds[it.id]) return;
        if (it.name && seenFolderNames[String(it.name).trim().toLowerCase()]) return;
        seenFolderIds[it.id] = true;
        if (it.name) seenFolderNames[String(it.name).trim().toLowerCase()] = true;
        out.push(it);
      } else {
        if (seenFileIds[it.id]) return;
        if (it.__docId && seenDocIds[it.__docId]) return;
        seenFileIds[it.id] = true;
        if (it.__docId) seenDocIds[it.__docId] = true;
        out.push(it);
      }
    });
    return out.sort(function (a, b) {
      var af = a.mimeType === 'application/vnd.google-apps.folder' ? 0 : 1;
      var bf = b.mimeType === 'application/vnd.google-apps.folder' ? 0 : 1;
      return af - bf || String(a.name || '').localeCompare(String(b.name || ''));
    });
  }
  function browserVisibleItems(d, curId) {
    var fsItems = cdeBuildFirestoreItems(d, curId);
    return mergeCdeItems(projectBrowser.items || [], fsItems);
  }
  function browserBuildStack(d, targetId, folderNameNow, rootId) {
    var f = d.folder(), rid = rootId || (f && f.folderId) || '';
    var rootNode = { id: rid, name: (f && f.folderName) || folderName(), rootId: rid };
    if (!targetId || targetId === rid) return [rootNode];
    if (cdeIsVirtualId(targetId)) {
      var vSegs = targetId.slice(8).split('/').filter(Boolean);
      var vAll = allWorkingFolders();
      var vStack = [rootNode];
      vSegs.forEach(function (seg, idx) {
        var prefix = vSegs.slice(0, idx + 1).join('/');
        var hit = vAll.find(function (x) { return String(x.path || '').toLowerCase() === prefix.toLowerCase(); });
        vStack.push({ id: hit ? hit.id : ('__vpath:' + prefix), name: seg, rootId: rid });
      });
      return vStack;
    }
    var wf = d.workingFolderFor && d.workingFolderFor(targetId);
    if (wf && wf.path) {
      var segs = String(wf.path).split('/').filter(Boolean);
      var all = allWorkingFolders();
      var stack = [rootNode];
      segs.forEach(function (seg, idx) {
        var prefix = segs.slice(0, idx + 1).join('/');
        var hit = all.find(function (x) { return String(x.path || '').toLowerCase() === prefix.toLowerCase(); });
        stack.push({ id: hit ? hit.id : ('__vpath:' + prefix), name: seg, rootId: rid });
      });
      if (stack[stack.length - 1].id !== targetId) stack[stack.length - 1] = { id: targetId, name: folderNameNow || segs[segs.length - 1] || T('Folder', 'Folder'), rootId: rid };
      return stack;
    }
    var st = (f && f.stages) || {};
    if (targetId === st.archive) return [rootNode, { id: targetId, name: T('Document Archive', 'Arsip Dokumen'), rootId: rid }];
    if (targetId === st.published) return [rootNode, { id: targetId, name: T('Published (Legacy)', 'Published (Lama)'), rootId: rid }];
    var prev = projectBrowser.stack.length ? projectBrowser.stack.slice() : [rootNode];
    var at = prev.findIndex(function (x) { return x.id === targetId; });
    if (at >= 0) return prev.slice(0, at + 1);
    prev.push({ id: targetId, name: folderNameNow || T('Folder', 'Folder'), rootId: rid });
    return prev;
  }
  function browserLoad(folderId, opts) {
    var d = D(); if (!d || !d.hasFolder()) return Promise.resolve();
    opts = opts || {};
    var f = d.folder(), targetId = folderId || f.folderId;
    var seq = ++projectBrowser.loadSeq;
    var cached = !opts.force ? projectBrowser.cache[targetId] : null;
    var fsItems = cdeBuildFirestoreItems(d, targetId);
    var knownInFirestore = targetId === f.folderId || !!(d.workingFolderFor && d.workingFolderFor(targetId)) || (f.stages && targetId === f.stages.archive) || cdeIsVirtualId(targetId);
    projectBrowser.error = '';
    projectBrowser.pendingId = targetId;
    if (d.workingFolderFor && d.workingFolderFor(targetId)) selectedWfId = targetId;
    // Virtual intermediate folder (only exists as a parent segment in workingFolders paths): instant Firestore view
    if (cdeIsVirtualId(targetId)) {
      projectBrowser.stack = browserBuildStack(d, targetId, '', f.folderId);
      projectBrowser.items = [];
      projectBrowser.loading = false;
      projectBrowser.pendingId = '';
      rerender();
      return Promise.resolve();
    }
    // If Google Drive is not connected yet and this is a passive open (not an explicit interactive refresh), show Firestore folders & documents immediately with no Google popup
    if (!d.connected() && !opts.interactive && knownInFirestore) {
      projectBrowser.stack = browserBuildStack(d, targetId, '', f.folderId);
      projectBrowser.items = [];
      projectBrowser.loading = false;
      projectBrowser.pendingId = '';
      rerender();
      return Promise.resolve();
    }
    if (cached) {
      projectBrowser.stack = browserBuildStack(d, cached.folder.id, cached.folder.name, cached.rootId);
      projectBrowser.items = cached.items || [];
      projectBrowser.loading = false;
      rerender();
    } else {
      projectBrowser.stack = browserBuildStack(d, targetId, '', f.folderId);
      projectBrowser.items = [];
      projectBrowser.loading = true;
      rerender();
    }
    return d.browseProjectFolder(targetId || undefined).then(function (result) {
      projectBrowser.cache[result.folder.id] = { folder: result.folder, rootId: result.rootId, items: result.items || [], at: Date.now() };
      if (seq !== projectBrowser.loadSeq) return;
      projectBrowser.stack = browserBuildStack(d, result.folder.id, result.folder.name, result.rootId);
      if (d.workingFolderFor && d.workingFolderFor(result.folder.id)) selectedWfId = result.folder.id;
      projectBrowser.items = result.items || [];
      projectBrowser.error = '';
    }).catch(function (e) {
      if (seq !== projectBrowser.loadSeq) return;
      // Under drive.file, a second user (Admin/Contributor/Member) may not have per-file Drive visibility to folders created by the Owner.
      // When this folder is a known Firestore CDE folder, fall back silently to Firestore folders & registered documents instead of showing an error.
      if (knownInFirestore && (fsItems.length || (e && (e.code === 'not-found' || e.code === 'no-access' || e.code === 'outside-folder' || e.code === 'auth')))) {
        projectBrowser.items = [];
        projectBrowser.error = '';
        return;
      }
      if (!cached) {
        projectBrowser.error = e && e.code === 'outside-folder'
          ? T('This folder is outside the active project folder.', 'Folder ini berada di luar folder proyek aktif.')
          : errText(e);
        projectBrowser.items = [];
      }
    }).then(function () {
      if (seq !== projectBrowser.loadSeq) return;
      projectBrowser.loading = false;
      projectBrowser.pendingId = '';
      rerender();
    });
  }
  window.ocdaDriveBrowserEnsureOpen = function () {
    if (projectBrowser.opened || !D() || !D().hasFolder()) return;
    projectBrowser.opened = true;
    browserLoad(browserCurrent() && browserCurrent().id);
  };
  window.ocdaDriveBrowserOpen = function () {
    projectBrowser.opened = true;
    return run('', function () {
      return browserLoad(browserCurrent() && browserCurrent().id, { interactive: true });
    });
  };
  window.ocdaDriveBrowserClose = function () { projectBrowser.opened = false; projectBrowser.stack = []; projectBrowser.items = []; projectBrowser.loading = false; projectBrowser.pendingId = ''; rerender(); };
  window.ocdaDriveBrowserFileMenu = function (fileId) {
    var d = D(), f = d && d.folder(), cur = browserCurrent(), curId = (cur && cur.id) || (f && f.folderId) || '';
    var item = browserVisibleItems(d, curId).find(function (x) { return x.id === fileId; });
    var doc = cdeFindDocForFile(fileId, item);
    if (!item && doc) item = cdeDocAsItem(doc);
    if (!item) return;
    var sizeTxt = item.size ? (Number(item.size) / 1048576 < 1 ? Math.max(1, Math.round(Number(item.size) / 1024)) + ' KB' : (Number(item.size) / 1048576).toFixed(1) + ' MB') : '';
    var typeTxt = (item.mimeType || 'File').replace('application/', '').replace('vnd.openxmlformats-officedocument.', '').toUpperCase();
    var meta = [typeTxt, sizeTxt, item.modifiedTime ? when(item.modifiedTime) : '', doc ? T('Registered', 'Terdaftar') + (doc.revCode || doc.revision ? ' · ' + (doc.revCode || doc.revision) : '') : T('Unregistered (added outside ALSO)', 'Belum terdaftar (ditambahkan di luar ALSO)')].filter(Boolean).join(' · ');
    var link = (doc && (doc.publishedLink || doc.reviewedLink || doc.fileLink)) || item.webViewLink || (item.id && item.id.indexOf('doc:') !== 0 ? ('https://drive.google.com/open?id=' + encodeURIComponent(item.id)) : '');
    var q = '\'' + esc(item.id) + '\'';
    var btns = '';
    if (doc) {
      btns += '<button type="button" class="btn primary" data-fa-open style="width:100%" onclick="closeModal();ocdaDriveBrowserOpenFile(' + q + ')">' + T('Open in ALSO (markup & review)', 'Buka di ALSO (markup & review)') + '</button>';
      btns += '<button type="button" class="btn" data-fa-docs style="width:100%" onclick="closeModal();go(\'documents\')">' + T('View in Document Register', 'Lihat di Register Dokumen') + '</button>';
    } else if (ocdaCanAdd()) {
      btns += '<button type="button" class="btn primary" data-fa-register style="width:100%" onclick="closeModal();ocdaDriveRegister(\'shared\',null,' + q + ')">' + T('Register to project', 'Daftarkan ke proyek') + '</button>';
    }
    btns += '<button type="button" class="btn" data-fa-download style="width:100%" onclick="closeModal();ocdaDriveBrowserDownload(' + q + ')">' + T('Download locally', 'Unduh ke perangkat') + '</button>';
    if (link) {
      btns += '<a class="btn" data-fa-drive style="width:100%;text-align:center;box-sizing:border-box" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + T('Open in Google Drive', 'Buka di Google Drive') + ' ↗</a>';
      btns += '<button type="button" class="btn" data-fa-copy style="width:100%" onclick="ocdaDriveCopyLink(\'' + esc(link) + '\')">' + T('Copy link', 'Salin tautan') + '</button>';
    }
    if (!doc && isMgr()) {
      btns += '<button type="button" class="btn" data-fa-move style="width:100%" onclick="closeModal();ocdaCdeMoveFileModal(' + q + ')">' + T('Move to another folder', 'Pindahkan ke folder lain') + '</button>';
      btns += '<button type="button" class="btn danger" data-fa-trash style="width:100%;color:var(--red);border-color:var(--red)" onclick="closeModal();ocdaCdeTrashFile(' + q + ')">' + T('Move to Drive Trash', 'Pindahkan ke Sampah Drive') + '</button>';
    }
    openModal(item.name || T('File options', 'Opsi file'), '<div class="ocda-file-actions" style="display:flex;flex-direction:column;gap:8px"><div class="tiny muted" style="margin-bottom:4px">' + esc(meta) + '</div>' + btns + '</div>');
  };
  window.ocdaDriveBrowserDownload = function (fileId) {
    var doc = cdeFindDocForFile(fileId);
    if (doc) return window.ocdaDocDownload(doc.id);
    var d = D(); if (!d) return;
    return run(T('Downloading file…', 'Mengunduh file…'), function () {
      return d.downloadProjectFile(fileId).then(function (got) {
        if (!got) return;
        var blob = new Blob([got.bytes], { type: (got.file && got.file.mimeType) || 'application/octet-stream' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = (got.file && got.file.name) || 'document';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        toast(T('Downloaded: ', 'Diunduh: ') + ((got.file && got.file.name) || 'document'));
      });
    });
  };
  window.ocdaDriveCopyLink = function (url) {
    if (!url) return;
    var done = function () { closeModal(); toast(T('Link copied.', 'Tautan disalin.')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { closeModal(); toast(url); });
    } else { done(); }
  };

  /* ---------- Documents register clean actions modal (⋯), Lifecycle Record viewer & Move to working folder ---------- */
  window.ocdaDocDownload = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; }); if (!doc) return;
    if (doc.blob && typeof ocdaDownload === 'function') { ocdaDownload(doc.id); return; }
    var d = D(); if (!d) return;
    return run(T('Downloading file…', 'Mengunduh file…'), function () {
      return d.getCopy(doc).then(function (got) {
        if (!got) return;
        var blob = new Blob([got.bytes], { type: (got.file && got.file.mimeType) || 'application/octet-stream' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = (got.file && got.file.name) || doc.fileName || 'document';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        toast(T('Downloaded: ', 'Diunduh: ') + ((got.file && got.file.name) || doc.fileName || 'document'));
      });
    });
  };
  window.ocdaShowLifecycle = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; }); if (!doc || !window.alsoDocs || !window.alsoDocs.getLifecycle) return;
    return run(T('Loading Document Lifecycle Record…', 'Memuat Document Lifecycle Record…'), function () {
      return window.alsoDocs.getLifecycle(id).then(function (rec) {
        if (!rec || !rec.text) { toast(T('No Lifecycle Record stored for this document yet.', 'Belum ada Lifecycle Record tersimpan untuk dokumen ini.')); return; }
        openModal(T('Document Lifecycle Record', 'Document Lifecycle Record') + ' · ' + (doc.title || doc.fileName || ''),
          '<div class="ocda-lifecycle-view"><pre style="white-space:pre-wrap;font-size:12px;line-height:1.55;max-height:55vh;overflow:auto;padding:12px;border:1px solid var(--line);border-radius:8px;margin:0 0 12px">' + esc(rec.text) + '</pre>' +
          '<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" onclick="ocdaDriveCopyLink(document.querySelector(\'.ocda-lifecycle-view pre\').textContent)">' + T('Copy text', 'Salin teks') + '</button><button type="button" class="btn primary" onclick="closeModal()">' + T('Close', 'Tutup') + '</button></div></div>');
      });
    });
  };
  window.ocdaMoveDocumentFolder = function (id) {
    if (!isMgr() || !window.alsoDocs || !window.alsoDocs.updateFolder) return;
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; }); if (!doc) return;
    var list = allWorkingFolders();
    if (!list.length) { toast(T('Prepare working folders first in Folders.', 'Siapkan folder kerja terlebih dahulu di Folder.')); return; }
    var cur = doc.sourceFolderId || '';
    openModal(T('Move to working folder', 'Pindahkan ke folder kerja'),
      '<div class="reportform"><div class="field full"><b>' + esc(doc.title || doc.fileName || '') + '</b></div>' +
      '<div class="field full"><label>' + T('WORKING FOLDER', 'FOLDER KERJA') + '</label><select id="ocdaMoveWfSel">' +
      list.map(function (wf) { return '<option value="' + esc(wf.id) + '"' + (wf.id === cur ? ' selected' : '') + '>' + esc(wf.path) + ' (' + esc(wf.code) + ')</option>'; }).join('') +
      '</select></div>' +
      '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-move-wf-save onclick="ocdaSaveDocumentFolder(\'' + esc(id) + '\')">' + T('Save folder', 'Simpan folder') + '</button></div></div>');
  };
  window.ocdaSaveDocumentFolder = function (id) {
    var sel = document.getElementById('ocdaMoveWfSel'), d = D(); if (!sel || !d) return;
    var wf = d.workingFolderFor && d.workingFolderFor(sel.value); if (!wf) return;
    return run(T('Updating document folder…', 'Memperbarui folder dokumen…'), function () {
      return window.alsoDocs.updateFolder(id, { sourceFolderId: wf.id, sourceFolderPath: wf.path, folderCode: wf.code })
        .then(function () { closeModal(); return ocdaLoad(); })
        .then(function () { rerender(); toast(T('Moved to ', 'Dipindahkan ke ') + wf.path + ' (' + wf.code + ').'); });
    });
  };
  /* ---------- Registry metadata editing & locate-in-folder navigation ---------- */
  window.ocdaEditDocumentRegistry = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; });
    if (!doc) return;
    var mine = !!(window.alsoDocs && doc.ownerUid && doc.ownerUid === window.alsoDocs.uid());
    var allowed = !!doc.localOnly || mine || isMgr();
    if (!allowed) { toast(T('Only the submitter, Owner or Admin can edit this register entry.', 'Hanya pengunggah, Owner, atau Admin yang dapat mengubah entri register ini.')); return; }
    openModal(T('Edit document register', 'Edit register dokumen'),
      '<div class="reportform">' +
        '<div class="field full"><label for="ocdaRegistryTitle">' + T('DOCUMENT TITLE', 'JUDUL DOKUMEN') + '</label>' +
          '<input id="ocdaRegistryTitle" type="text" maxlength="200" required value="' + esc(doc.title || '') + '">' +
          '<p class="tiny muted" style="margin:4px 0 0;line-height:1.5">' +
            T('This edits the register title only. The Drive filename, file content, revision sequence, folder binding and lifecycle history remain unchanged.', 'Perubahan ini hanya mengubah judul register. Nama file Drive, isi file, urutan revisi, keterikatan folder, dan riwayat siklus dokumen tidak berubah.') +
          '</p></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row">' +
          '<button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button>' +
          '<button type="button" class="btn primary" data-registry-save onclick="ocdaSaveDocumentRegistry(\'' + esc(id) + '\')">' + T('Save register', 'Simpan register') + '</button>' +
        '</div></div>');
  };
  window.ocdaSaveDocumentRegistry = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; });
    var input = document.getElementById('ocdaRegistryTitle');
    if (!doc || !input) return;
    var title = String(input.value || '').trim();
    if (!title || title.length > 200) { toast(T('Enter a document title of 1–200 characters.', 'Masukkan judul dokumen 1–200 karakter.')); input.focus(); return; }
    return run(T('Updating document register…', 'Memperbarui register dokumen…'), function () {
      var save = doc.localOnly
        ? ocdaPutLocal(Object.assign({}, doc, { title: title }))
        : (window.alsoDocs && window.alsoDocs.updateRegistry
          ? window.alsoDocs.updateRegistry(id, { title: title })
          : Promise.reject(new Error(T('Document register editing is unavailable.', 'Fitur edit register dokumen tidak tersedia.'))));
      return Promise.resolve(save)
        .then(function () { return ocdaLoad(); })
        .then(function () {
          closeModal();
          rerender();
          toast(T('Document register updated. The Drive file was not renamed.', 'Register dokumen diperbarui. Nama file di Google Drive tidak diubah.'));
        });
    });
  };
  window.ocdaDriveShowInFolder = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; });
    var d = D(), f = d && d.folder();
    if (!doc || !d || !d.hasFolder() || !f) { toast(T('The project Shared Folder is not configured.', 'Folder Bersama proyek belum disiapkan.')); return; }
    var stage = doc.status || 'shared', isArchived = stage === 'archived';
    var archiveId = f.stages && f.stages.archive;
    var assignedWf = doc.sourceFolderId && d.workingFolderFor ? d.workingFolderFor(doc.sourceFolderId) : null;
    var targetId = isArchived && archiveId ? archiveId : (assignedWf ? assignedWf.id : f.folderId);
    var targetName = isArchived && archiveId ? T('Document Archive', 'Arsip Dokumen')
      : (assignedWf && assignedWf.path ? assignedWf.path : (f.folderName || folderName()));
    var missingBinding = !!doc.sourceFolderId && !assignedWf && !isArchived;
    closeModal();
    projectBrowser.opened = true;
    if (typeof go === 'function' && current !== 'folders') go('folders');
    return run(T('Opening document folder…', 'Membuka folder dokumen…'), function () {
      return browserLoad(targetId, { force: true, interactive: true });
    }).then(function () {
      if (projectBrowser.error) { toast(projectBrowser.error); return; }
      if (missingBinding) {
        toast(T('The assigned working folder is no longer registered. Showing the project root instead.', 'Folder kerja tujuan tidak lagi terdaftar. Menampilkan root proyek.'));
      } else if (['shared', 'reviewed', 'returned'].includes(stage)) {
        toast(T('Showing ' + targetName + '. This submission remains in the separate Review folder until the Owner publishes it.', 'Menampilkan ' + targetName + '. File pengajuan tetap berada di folder Review terpisah sampai Owner menerbitkannya.'));
      } else {
        toast(T('Showing folder: ', 'Menampilkan folder: ') + targetName);
      }
    });
  };

  /* ---------- Document Hub (⋯ modal): 2-column Drive Hierarchy Journey carousel + compact Actions ---------- */
  var docJourneyState = { slides: [], index: 0 };
  function docJourneySlides(doc) {
    var rootName = folderName(), revRoot = rootName + ' - REVIEW', arRoot = rootName + ' - ARCHIVE';
    var wfPath = doc.sourceFolderPath || '', wfCode = doc.folderCode || '';
    var wfSegs = wfPath ? wfPath.split('/').filter(Boolean) : [];
    var S = window.alsoSheets, revNow = (S ? S.revOf(doc).revCode : '') || doc.revCode || 'P01';
    var baseFile = doc.fileName || ((doc.title || 'Document') + '.pdf');
    var pName = S ? S.revName(baseFile, { rev: /^P/.test(revNow) ? revNow : 'P01' }) : baseFile;
    var s4Name = S ? S.revName(baseFile, { prefix: 'S4', initials: 'AA', rev: /^P/.test(revNow) ? revNow : 'P01' }) : ('S4_' + baseFile);
    var a1Name = S ? S.revName(baseFile, { prefix: 'A1', rev: /^C/.test(revNow) ? revNow : 'C01', ext: '.pdf' }) : ('A1_' + baseFile);
    var recNameStr = S ? S.recordFileName(baseFile, { prefix: 'A1', rev: /^C/.test(revNow) ? revNow : 'C01' }) : ('A1_' + baseFile + ' - Lifecycle Record.pdf');
    var treeLine = function (depth, icon, label, opts) {
      opts = opts || {};
      var pad = depth * 14;
      return '<div class="ocda-tree-row' + (opts.active ? ' active' : '') + '" style="padding-left:' + pad + 'px"><span class="ocda-tree-ico" aria-hidden="true">' + icon + '</span><span class="ocda-tree-lbl">' + esc(label) + '</span>' + (opts.tag ? ' ' + badge(opts.tag, opts.tagCol || 'blue') : '') + '</div>';
    };
    var homeTree = function (fileUnderHome, activeHome) {
      var out = treeLine(0, '📁', 'My Drive › ALSO › ALSO PROJECT ASSISTANT');
      out += treeLine(1, '📁', rootName, !wfSegs.length ? { active: !!activeHome } : {});
      if (wfSegs.length) {
        wfSegs.forEach(function (seg, i) {
          var isLeaf = i === wfSegs.length - 1;
          out += treeLine(2 + i, '📁', seg, isLeaf ? { active: !!activeHome, tag: wfCode || T('Home', 'Utama'), tagCol: 'blue' } : {});
        });
        if (fileUnderHome) out += treeLine(2 + wfSegs.length, '📕', fileUnderHome, { active: true });
      } else {
        if (fileUnderHome) out += treeLine(2, '📕', fileUnderHome, { active: true });
      }
      return out;
    };
    var st = doc.status || 'shared';
    var curIdx = st === 'reviewed' ? 1 : (st === 'returned' || (st === 'archived' && !doc.publishedFileId)) ? 2 : (st === 'published' || st === 'partial' || (st === 'archived' && doc.publishedFileId)) ? 3 : 0;
    return {
      current: curIdx,
      slides: [
        {
          step: T('Step 1 of 4 · Submitted (WIP → Shared)', 'Tahap 1 dari 4 · Diajukan (WIP → Shared)'),
          title: T('Awaiting Admin review', 'Menunggu pemeriksaan Admin'),
          tree: treeLine(0, '📁', 'My Drive › ALSO › ALSO PROJECT ASSISTANT') +
            treeLine(1, '📁', revRoot) +
            treeLine(2, '📁', '01 UNREVIEWED', { active: true }) +
            treeLine(3, '📄', pName, { active: true, tag: /^P/.test(revNow) ? revNow : 'P01' }) +
            (wfPath ? treeLine(1, '🔒', T('Home folder: ', 'Folder utama: ') + wfPath, { tag: wfCode || '', tagCol: 'blue' }) : ''),
          note: T('Submitted files go into the Owner\'s 01 UNREVIEWED with their folder code signature. Visible to Owner, Admin, and Contributors only—Members and Viewers cannot see unreviewed work.', 'File yang diajukan masuk ke 01 UNREVIEWED milik Owner dengan kode foldernya. Hanya terlihat oleh Owner, Admin, dan Contributor—Member dan Viewer tidak melihat dokumen yang belum disetujui.')
        },
        {
          step: T('Step 2 of 4 · Reviewed (S4)', 'Tahap 2 dari 4 · Diperiksa (S4)'),
          title: T('Checked by Admin, awaiting Owner', 'Diperiksa Admin, menunggu Owner'),
          tree: treeLine(0, '📁', 'My Drive › ALSO › ALSO PROJECT ASSISTANT') +
            treeLine(1, '📁', revRoot) +
            treeLine(2, '📁', '02 REVIEWED', { active: true }) +
            treeLine(3, '📄', s4Name, { active: true, tag: 'S4', tagCol: 'amber' }),
          note: T('Once every sheet is stamped REVIEWED, ALSO renames the file with S4-<initials> and moves it to 02 REVIEWED for the Owner\'s final decision.', 'Setelah semua lembar distempel REVIEWED, ALSO memberi nama S4-<inisial> dan memindahkannya ke 02 REVIEWED untuk keputusan akhir Owner.')
        },
        {
          step: T('Step 3 of 4 · Returned & New revision', 'Tahap 3 dari 4 · Dikembalikan & Revisi baru'),
          title: T('Rejected copy moves to Document Archive', 'Salinan ditolak pindah ke Arsip Dokumen'),
          tree: treeLine(0, '📁', 'My Drive › ALSO › ALSO PROJECT ASSISTANT') +
            treeLine(1, '📁', revRoot) +
            treeLine(2, '📁', '01 UNREVIEWED') +
            treeLine(3, '📄', S ? S.revName(baseFile, { rev: 'P02' }) : baseFile, { active: true, tag: T('New rev', 'Rev baru'), tagCol: 'blue' }) +
            treeLine(1, '🗄️', arRoot) +
            treeLine(2, '📄', pName, { tag: 'SUPERSEDED', tagCol: 'red' }),
          note: T('Every new revision stays locked to its parent folder and code. Submitting the replacement automatically stamps the rejected copy SUPERSEDED and moves it to the separate Document Archive (- ARCHIVE) folder.', 'Setiap revisi baru tetap terikat ke folder dan kode asalnya. Mengajukan revisi pengganti otomatis memberi stempel SUPERSEDED pada salinan ditolak dan memindahkannya ke folder Arsip Dokumen terpisah (- ARCHIVE).')
        },
        {
          step: T('Step 4 of 4 · Published (A1 Official)', 'Tahap 4 dari 4 · Terbit Resmi (A1)'),
          title: T('Clean A1 returns to its home folder', 'A1 bersih kembali ke folder kerjanya'),
          tree: homeTree(a1Name, true) +
            treeLine(1, '🗄️', arRoot) +
            treeLine(2, '🧾', recNameStr, { tag: T('Audit record', 'Catatan audit') }),
          note: T('All review markups and Admin stamps are wiped from A1—keeping only the Owner\'s APPROVED stamp (visible on screen, hidden when printed). Full review comments live safely in the Lifecycle Record inside the separate Document Archive (- ARCHIVE) folder.', 'Semua markup review dan stempel Admin dibersihkan dari A1—hanya menyisakan stempel APPROVED milik Owner (tampil di layar, tersembunyi saat dicetak). Semua komentar review tersimpan rapi di Lifecycle Record dalam folder Arsip Dokumen terpisah (- ARCHIVE).')
        }
      ]
    };
  }
  function renderDocJourneySlide() {
    var box = document.getElementById('ocdaDocJourney'); if (!box || !docJourneyState.slides.length) return;
    var i = docJourneyState.index, s = docJourneyState.slides[i], isCur = i === docJourneyState.current;
    box.innerHTML =
      '<div class="ocda-journey-top">' +
        '<span class="tiny muted">' + esc(s.step) + '</span>' +
        (isCur ? ' ' + badge(T('Current stage', 'Tahap saat ini'), 'blue') : '') +
      '</div>' +
      '<div class="ocda-journey-title">' + esc(s.title) + '</div>' +
      '<div class="ocda-journey-stage">' +
        '<button type="button" class="ocda-journey-nav" data-journey-prev aria-label="' + T('Previous stage', 'Tahap sebelumnya') + '" onclick="ocdaDocJourneyStep(-1)">‹</button>' +
        '<div class="ocda-journey-body">' +
          '<div class="ocda-tree" role="region" aria-label="' + T('Google Drive folder hierarchy', 'Hierarki folder Google Drive') + '">' + s.tree + '</div>' +
          '<p class="ocda-journey-note">' + esc(s.note) + '</p>' +
        '</div>' +
        '<button type="button" class="ocda-journey-nav" data-journey-next aria-label="' + T('Next stage', 'Tahap berikutnya') + '" onclick="ocdaDocJourneyStep(1)">›</button>' +
      '</div>' +
      '<div class="ocda-journey-dots">' +
        docJourneyState.slides.map(function (_, idx) {
          return '<button type="button" class="ocda-journey-dot' + (idx === i ? ' active' : '') + (idx === docJourneyState.current ? ' current' : '') + '" data-journey-dot="' + idx + '" aria-label="' + T('Stage ', 'Tahap ') + (idx + 1) + '" onclick="ocdaDocJourneyGo(' + idx + ')"></button>';
        }).join('') +
      '</div>';
  }
  window.ocdaDocJourneyGo = function (idx) {
    var n = docJourneyState.slides.length; if (!n) return;
    docJourneyState.index = ((idx % n) + n) % n;
    renderDocJourneySlide();
  };
  window.ocdaDocJourneyStep = function (delta) { window.ocdaDocJourneyGo(docJourneyState.index + delta); };

  window.ocdaDocActions = function (id) {
    var doc = (window.ocdaDocs || []).find(function (x) { return x.id === id; }); if (!doc) return;
    var q = '\'' + esc(doc.id) + '\'', shared = !!window.alsoDocs, canAdd = typeof ocdaCanAdd === 'function' && ocdaCanAdd(), mgr = isMgr(), mine = typeof ocdaMine === 'function' && ocdaMine(doc);
    var edit = shared && (doc.localOnly ? true : (mine || mgr));
    var list = (window.ocdaDocs || []), hasNewer = list.some(function (x) { return x.supersedes === doc.id && !x.localOnly; });
    var link = doc.publishedLink || doc.reviewedLink || doc.fileLink || '';
    var meta = [doc.fileName, doc.revCode || ('Rev. ' + (doc.revision || '00')), doc.sourceFolderPath ? '📁 ' + doc.sourceFolderPath + (doc.folderCode ? ' (' + doc.folderCode + ')' : '') : ''].filter(Boolean).join(' · ');
    var btns = '';
    btns += '<button type="button" class="btn primary" data-da-open onclick="closeModal();' + (doc.blob ? 'openRegisteredDocument(' + q + ')' : 'ocdaDriveCopy(' + q + ',function(x){return openDocumentReview(x,false)})') + '">' + T('Open in ALSO', 'Buka di ALSO') + '</button>';
    if (D() && D().hasFolder() && !doc.localOnly) {
      btns += '<button type="button" class="btn" data-da-show-folder onclick="closeModal();ocdaDriveShowInFolder(' + q + ')">' + T('Show in folder', 'Tampilkan di folder') + '</button>';
    }
    if (edit) {
      btns += '<button type="button" class="btn" data-da-edit-registry onclick="closeModal();ocdaEditDocumentRegistry(' + q + ')">' + T('Edit registry', 'Edit register') + '</button>';
    }
    if (shared && canAdd && !doc.localOnly && !hasNewer && !(doc.driveFileId && (doc.status === 'shared' || doc.status === 'reviewed'))) {
      btns += '<button type="button" class="btn' + (doc.status === 'returned' ? ' primary' : '') + '" data-da-revision onclick="closeModal();ocdaNewRevision(' + q + ')">' + (doc.status === 'returned' ? T('Submit revision', 'Ajukan revisi') : T('New revision', 'Revisi baru')) + '</button>';
    }
    btns += '<button type="button" class="btn" data-da-download onclick="closeModal();ocdaDocDownload(' + q + ')">' + T('Download locally', 'Unduh ke perangkat') + '</button>';
    if (link) btns += '<a class="btn" data-da-drive href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + T('Open in Drive', 'Buka di Drive') + ' ↗</a>';
    if (shared && window.alsoDocs.getLifecycle && (doc.status === 'published' || doc.status === 'partial' || doc.status === 'archived')) {
      btns += '<button type="button" class="btn" data-da-lifecycle onclick="closeModal();ocdaShowLifecycle(' + q + ')">' + T('Lifecycle Record', 'Lifecycle Record') + '</button>';
    }
    if (mgr && D() && D().hasWorkingFolders && D().hasWorkingFolders() && window.alsoDocs && window.alsoDocs.updateFolder) {
      btns += '<button type="button" class="btn" data-da-move onclick="closeModal();ocdaMoveDocumentFolder(' + q + ')">' + T('Move to folder', 'Pindah folder') + '</button>';
    }
    if (edit) {
      btns += '<button type="button" class="btn" data-da-sharing onclick="closeModal();ocdaSharing(' + q + ')">' + (doc.localOnly ? T('Share with project', 'Bagikan ke proyek') : T('Sharing', 'Berbagi')) + '</button>';
    }
    if (doc.localOnly || !shared || mine || mgr) {
      btns += '<button type="button" class="btn danger" data-da-remove onclick="closeModal();ocdaRemove(' + q + ')">' + T('Remove', 'Hapus') + '</button>';
    }
    var j = docJourneySlides(doc);
    docJourneyState = { slides: j.slides, index: j.current, current: j.current };
    openModal(doc.title || doc.fileName || T('Document actions', 'Aksi dokumen'),
      '<div class="tiny muted" style="margin:-4px 0 10px;overflow-wrap:anywhere">' + esc(meta) + '</div>' +
      '<div class="ocda-doc-hub">' +
        '<div id="ocdaDocJourney" class="ocda-journey-card"></div>' +
        '<div class="ocda-doc-actions-col">' + btns + '</div>' +
      '</div>');
    renderDocJourneySlide();
  };
  window.ocdaDriveBrowserOpenFile = function (fileId) {
    var doc = cdeFindDocForFile(fileId);
    if (!doc) { toast(T('Register this file before opening it in ALSO.', 'Daftarkan file ini sebelum membukanya di ALSO.')); return; }
    if (doc.blob) return openDocumentReview(doc, false);
    return window.ocdaDriveCopy(doc.id, function (copy) { return openDocumentReview(copy, false); });
  };
  window.ocdaDriveBrowserEnter = function (id) {
    var d = D();
    if (d && d.workingFolderFor && d.workingFolderFor(id)) selectedWfId = id;
    return run('', function () { return browserLoad(id); });
  };
  window.ocdaDriveBrowserUp = function (index) {
    var target = projectBrowser.stack[index]; if (!target) return;
    return run('', function () { return browserLoad(target.id); });
  };
  window.ocdaDriveBrowserBack = function () {
    if (projectBrowser.stack.length <= 1) return;
    return window.ocdaDriveBrowserUp(projectBrowser.stack.length - 2);
  };

  /* ---------- Interactive CDE File Explorer (full-width browser + frosted gear busy screen + context menus + Drive folder import) ---------- */
  var CDE_GEAR_SVG =
    '<svg class="ocda-cde-gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="3"/>' +
      '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' +
    '</svg>';
  function ocdaCdeShowBusy(title, subtitle) {
    var el = document.getElementById('ocdaCdeBusyScreen');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ocdaCdeBusyScreen';
      el.className = 'ocda-cde-busy-screen';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML =
        '<div class="ocda-cde-busy-card">' +
          CDE_GEAR_SVG +
          '<div class="ocda-cde-busy-title" data-busy-title></div>' +
          '<div class="ocda-cde-busy-sub" data-busy-sub></div>' +
        '</div>';
      document.body.appendChild(el);
    }
    var tEl = el.querySelector('[data-busy-title]');
    var sEl = el.querySelector('[data-busy-sub]');
    if (tEl) tEl.textContent = title || T('Processing in Google Drive…', 'Memproses di Google Drive…');
    if (sEl) sEl.textContent = subtitle || T('Please wait while ALSO syncs with Google Drive.', 'Mohon tunggu sementara ALSO menyinkronkan dengan Google Drive.');
  }
  function ocdaCdeHideBusy() {
    var el = document.getElementById('ocdaCdeBusyScreen');
    if (el) el.remove();
  }
  window.ocdaCdeRefresh = function () {
    var cur = browserCurrent();
    browserClearCache(cur && cur.id);
    return run('', function () { return browserLoad(cur && cur.id, { force: true, interactive: true }); });
  };

  /* ---------- Direct In-Folder Document Registration Modal (replaces bottom dropdown & stacked cards) ---------- */
  window.ocdaCdeRegisterModal = function (explicitFolderId) {
    var d = D(); if (!d || !d.hasFolder() || !ocdaCanAdd()) return;
    if ((!d.hasWorkingFolders || !d.hasWorkingFolders()) && role() === 'contributor') {
      toast(T('Waiting for the Project Owner or Admin to prepare working folders before documents can be registered.', 'Menunggu Owner atau Admin menyiapkan folder kerja sebelum dokumen dapat didaftarkan.'));
      return;
    }
    var cur = browserCurrent();
    var targetId = explicitFolderId || (cur && cur.id) || '';
    var lockedWf = targetId && d.workingFolderFor ? d.workingFolderFor(targetId) : null;
    if (lockedWf) selectedWfId = lockedWf.id;
    var wfList = allWorkingFolders();
    var activeWf = lockedWf || activeWorkingFolder();
    var folderBox = '';
    if (lockedWf) {
      folderBox = '<div class="field full"><div class="ocda-target-wf" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:var(--s2)">' +
        '<span class="tiny muted">' + T('TARGET WORKING FOLDER', 'FOLDER KERJA TUJUAN') + '</span>' +
        '<b class="tiny" style="flex:1 1 160px;min-width:0;overflow-wrap:anywhere">📁 ' + esc(lockedWf.path) + '</b>' +
        badge(lockedWf.code, 'blue') +
      '</div></div>';
    } else if (wfList.length) {
      if (activeWf) selectedWfId = activeWf.id;
      folderBox = '<div class="field full"><label>' + T('TARGET WORKING FOLDER', 'FOLDER KERJA TUJUAN') + '</label>' +
        '<div style="display:flex;gap:8px;align-items:center">' +
          '<select id="ocdaTargetFolder" aria-label="' + T('Target working folder', 'Folder kerja tujuan') + '" onchange="ocdaSelectWorkingFolder(this.value)" style="flex:1 1 auto;min-width:0;height:36px">' +
            wfList.map(function (wf) { return '<option value="' + esc(wf.id) + '"' + (activeWf && wf.id === activeWf.id ? ' selected' : '') + '>' + esc(wf.path) + ' (' + esc(wf.code) + ')</option>'; }).join('') +
          '</select>' +
        '</div>' +
        '<span class="tiny muted">' + T('Tip: open a folder first to register documents straight into it without selecting here.', 'Tips: buka folder terlebih dahulu untuk langsung mendaftarkan dokumen ke dalamnya tanpa memilih di sini.') + '</span>' +
      '</div>';
    }
    var destNote = d.reviewReady && d.reviewReady()
      ? T('Submitted files go to the Owner\'s Google Drive (' + esc(folderName()) + ' - REVIEW › 01 UNREVIEWED) with automatic folder signature, revision code (P01), and role-based access.', 'File yang diajukan masuk ke Google Drive Owner (' + esc(folderName()) + ' - REVIEW › 01 UNREVIEWED) dengan kode folder, kode revisi (P01), dan akses sesuai peran secara otomatis.')
      : T('Submitted files go to your Google Drive (' + esc(folderName()) + ' - SUBMISSIONS › 02 SHARED) with automatic revision codes and role-based access.', 'File yang diajukan masuk ke Google Drive Anda (' + esc(folderName()) + ' - SUBMISSIONS › 02 SHARED) dengan kode revisi dan akses sesuai peran secara otomatis.');
    openModal(T('Register document', 'Daftarkan dokumen'),
      '<div class="reportform ocda-reg-modal ocda-drive-form">' +
        folderBox +
        '<div class="field full" style="display:flex;flex-direction:column;gap:8px">' +
          '<label class="btn primary" style="cursor:pointer;width:100%;text-align:center;box-sizing:border-box">📤 ' + T('Upload from this device (single or batch)', 'Unggah dari perangkat ini (tunggal atau massal)') + '<input id="ocdaDriveFile" type="file" multiple accept=".pdf,image/*,.dwg,.dxf,.xlsx,.xls,.docx,.doc" style="display:none" onchange="ocdaDriveRegister(\'upload\')"></label>' +
          '<button type="button" class="btn primary" data-drive-personal style="width:100%" onclick="ocdaDriveRegister(\'personal\')">☁ ' + T('Select from My Google Drive (single or batch)', 'Pilih dari Google Drive Saya (tunggal atau massal)') + '</button>' +
          '<button type="button" class="btn" data-drive-pick style="width:100%" onclick="ocdaDriveFiles(false)">🕘 ' + T('Previously submitted', 'Pernah diajukan') + '</button>' +
        '</div>' +
        '<div class="field full"><div id="ocdaFileList" class="ocda-file-list">' + listHtml + '</div></div>' +
        '<div class="field full"><p class="tiny muted" style="margin:0;line-height:1.5">' + destNote + '</p></div>' +
      '</div>');
  };

  window.ocdaCdeImportDriveFolders = function (parentId) {
    if (!isMgr() || !D() || !D().hasFolder() || !D().importDriveFolders) return;
    var d = D(), f = d.folder(), cur = browserCurrent();
    var targetId = parentId || (cur && cur.id) || f.folderId;
    return run('', function () {
      var doneCleanup = function (err) { ocdaCdeHideBusy(); if (err) throw err; };
      return d.importDriveFolders({
        parentId: targetId,
        onPicked: function (count) {
          ocdaCdeShowBusy(
            T('Importing ' + count + ' folder(s) from Google Drive…', 'Mengimpor ' + count + ' folder dari Google Drive…'),
            T('Registering selected folders in CDE. Please keep this page open.', 'Mendaftarkan folder terpilih ke CDE. Mohon tunggu sebentar.')
          );
        },
        onProgress: function (done, total, name) {
          ocdaCdeShowBusy(
            T('Importing Drive folders (' + done + '/' + total + ')…', 'Mengimpor folder Drive (' + done + '/' + total + ')…'),
            name ? ('📁 ' + name) : T('Registering selected folders in CDE…', 'Mendaftarkan folder terpilih ke CDE…')
          );
        }
      }).then(function (res) {
        if (!res) { ocdaCdeHideBusy(); return; }
        var n = (res.imported || []).length, skipped = (res.skippedOutside || []).length;
        if (!n && !skipped) { ocdaCdeHideBusy(); return; }
        ocdaCdeShowBusy(
          T('Refreshing folder list…', 'Memperbarui daftar folder…'),
          T('Almost done.', 'Hampir selesai.')
        );
        browserClearCache();
        return browserLoad((browserCurrent() && browserCurrent().id) || targetId, { force: true }).then(function () {
          ocdaCdeHideBusy();
          if (n) toast(T('Registered ' + n + ' Drive folder(s) into CDE.', n + ' folder Drive berhasil didaftarkan ke CDE.') + (skipped ? ' ' + T(skipped + ' outside this project skipped.', skipped + ' di luar proyek ini dilewati.') : ''));
          else if (skipped) toast(T('Selected folder(s) are outside the active project folder.', 'Folder yang dipilih berada di luar folder proyek aktif.'));
        });
      }).catch(function (e) { doneCleanup(e); });
    });
  };

  window.ocdaCdeCopyStructureModal = function (sourceFolderId) {
    if (!isMgr() || !D() || !D().hasFolder()) return;
    var d = D(), f = d.folder();
    var srcWf = d.workingFolderFor && d.workingFolderFor(sourceFolderId);
    var srcItem = projectBrowser.items.find(function (x) { return x.id === sourceFolderId; });
    var srcName = (srcWf && srcWf.path) || (srcItem && srcItem.name) || (sourceFolderId === f.folderId ? (f.folderName || folderName()) : T('Folder', 'Folder'));
    var wfList = allWorkingFolders().filter(function (x) { return x.id !== sourceFolderId && (!srcWf || x.path.indexOf(srcWf.path + '/') !== 0); });
    var opts = (sourceFolderId !== f.folderId ? '<option value="' + esc(f.folderId) + '">' + esc(f.folderName || folderName()) + ' (' + T('Project Root', 'Root Proyek') + ')</option>' : '') +
      wfList.map(function (wf) { return '<option value="' + esc(wf.id) + '">' + esc(wf.path) + ' (' + esc(wf.code) + ')</option>'; }).join('');
    if (!opts) { toast(T('Create another folder first to copy this structure into.', 'Buat folder lain terlebih dahulu sebagai tujuan penyalinan struktur.')); return; }
    openModal(T('Copy subfolder structure', 'Salin struktur subfolder'),
      '<div class="reportform">' +
        '<div class="field full"><span class="tiny muted">' + T('Source folder:', 'Folder sumber:') + ' <b>' + esc(srcName) + '</b></span></div>' +
        '<div class="field full"><label>' + T('DESTINATION FOLDER', 'FOLDER TUJUAN') + '</label><select id="ocdaCdeCopyDest">' + opts + '</select>' +
        '<span class="tiny muted">' + T('Creates all nested subfolders inside the destination (skipping any that already exist) and registers every folder in CDE automatically.', 'Membuat semua subfolder di dalam tujuan (melewati yang sudah ada) dan mendaftarkan semua folder ke CDE secara otomatis.') + '</span></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-copy-save onclick="ocdaCdeCopyStructureSave(\'' + esc(sourceFolderId) + '\')">' + T('Copy structure', 'Salin struktur') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeCopyStructureSave = function (sourceFolderId) {
    var destId = String((document.getElementById('ocdaCdeCopyDest') || {}).value || '');
    if (!destId || !D() || !D().copyWorkingFolderStructure) return;
    closeModal();
    ocdaCdeShowBusy(
      T('Copying subfolder structure…', 'Menyalin struktur subfolder…'),
      T('Creating and registering folders in Google Drive.', 'Membuat dan mendaftarkan folder di Google Drive.')
    );
    return run('', function () {
      return D().copyWorkingFolderStructure(sourceFolderId, destId, {
        onProgress: function (done, total, rel) {
          ocdaCdeShowBusy(
            T('Copying subfolder structure (' + done + '/' + total + ')…', 'Menyalin struktur subfolder (' + done + '/' + total + ')…'),
            rel ? ('📁 ' + rel) : T('Syncing folders in Google Drive…', 'Menyinkronkan folder di Google Drive…')
          );
        }
      }).then(function (res) {
        browserClearCache();
        return browserLoad(destId, { force: true }).then(function () {
          ocdaCdeHideBusy();
          if (!res || !res.total) { toast(T('This folder has no subfolders to copy.', 'Folder ini belum memiliki subfolder untuk disalin.')); return; }
          toast(T('Copied folder structure: ' + res.createdCount + ' created, ' + res.reusedCount + ' already existed.', 'Struktur folder disalin: ' + res.createdCount + ' dibuat, ' + res.reusedCount + ' sudah ada.'));
        });
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  /* ---------- Right-click Context Menu (Folders in Tree/List + Files in List) ---------- */
  var cdeCtxCleanup = null;
  window.ocdaCdeCloseContext = function () {
    var el = document.getElementById('ocdaCdeCtxMenu');
    if (el) el.remove();
    if (cdeCtxCleanup) { cdeCtxCleanup(); cdeCtxCleanup = null; }
  };
  function ocdaCdeShowContext(ev, items) {
    window.ocdaCdeCloseContext();
    var valid = (items || []).filter(Boolean);
    // Strip leading, trailing, and consecutive separators
    var cleaned = [];
    valid.forEach(function (it) {
      if (it.sep) {
        if (cleaned.length && !cleaned[cleaned.length - 1].sep) cleaned.push(it);
      } else {
        cleaned.push(it);
      }
    });
    while (cleaned.length && cleaned[cleaned.length - 1].sep) cleaned.pop();
    if (!cleaned.length) return;
    var menu = document.createElement('div');
    menu.id = 'ocdaCdeCtxMenu';
    menu.className = 'ocda-cde-ctx';
    menu.setAttribute('role', 'menu');
    cleaned.forEach(function (it) {
      if (it.sep) {
        var sep = document.createElement('div');
        sep.className = 'ocda-cde-ctx-sep';
        sep.setAttribute('role', 'separator');
        menu.appendChild(sep);
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ocda-cde-ctx-item' + (it.danger ? ' danger' : '');
      btn.setAttribute('role', 'menuitem');
      if (it.id) btn.setAttribute('data-ctx-action', it.id);
      btn.innerHTML = '<span class="ocda-cde-ctx-ico" aria-hidden="true">' + esc(it.icon || '') + '</span><span>' + esc(it.label) + '</span>';
      btn.addEventListener('click', function (ce) {
        ce.stopPropagation();
        window.ocdaCdeCloseContext();
        if (typeof it.run === 'function') it.run();
      });
      menu.appendChild(btn);
    });
    document.body.appendChild(menu);
    var x = (ev && typeof ev.clientX === 'number') ? ev.clientX : 80;
    var y = (ev && typeof ev.clientY === 'number') ? ev.clientY : 80;
    var rect = menu.getBoundingClientRect ? menu.getBoundingClientRect() : { width: 224, height: 240 };
    var vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    var left = Math.max(8, Math.min(x, vw - (rect.width || 224) - 8));
    var top = Math.max(8, Math.min(y, vh - (rect.height || 240) - 8));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    var onDocClick = function (e) { if (!menu.contains(e.target)) window.ocdaCdeCloseContext(); };
    var onKey = function (e) { if (e.key === 'Escape') window.ocdaCdeCloseContext(); };
    var onScroll = function () { window.ocdaCdeCloseContext(); };
    setTimeout(function () {
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKey);
      window.addEventListener('scroll', onScroll, true);
    }, 0);
    cdeCtxCleanup = function () {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }
  function copyTextSilent(text, msg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(msg); }).catch(function () { toast(text); });
    } else {
      toast(msg);
    }
  }
  window.ocdaCdeFolderContext = function (ev, folderId) {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var d = D(); if (!d || !d.hasFolder()) return;
    var f = d.folder(), st = f.stages || {};
    var isRoot = folderId === f.folderId;
    var isSys = !!(d.isSystemFolder && !isRoot && d.isSystemFolder(folderId));
    var wf = d.workingFolderFor && d.workingFolderFor(folderId);
    var item = projectBrowser.items.find(function (x) { return x.id === folderId; });
    var name = isRoot ? (f.folderName || folderName())
      : (folderId === st.archive ? T('Document Archive', 'Arsip Dokumen')
        : (folderId === st.published ? T('Published (Legacy)', 'Published (Lama)')
          : ((item && item.name) || (wf && wf.path ? wf.path.split('/').pop() : T('Folder', 'Folder')))));
    var pathTxt = isRoot ? (f.folderName || folderName()) : ((wf && wf.path) || name);
    var driveUrl = folderId ? ('https://drive.google.com/drive/folders/' + encodeURIComponent(folderId)) : '';
    var items = [];
    if (folderId) {
      items.push({ id: 'open', icon: '📂', label: T('Open folder', 'Buka folder'), run: function () { ocdaDriveBrowserEnter(folderId); } });
    }
    if (wf && typeof ocdaCanAdd === 'function' && ocdaCanAdd() && !isSys && !cdeIsVirtualId(folderId)) {
      items.push({ id: 'register-here', icon: '📄', label: T('Register document here…', 'Daftarkan dokumen di sini…'), run: function () { ocdaCdeRegisterModal(folderId); } });
    }
    if (isMgr() && !isSys && folderId && !cdeIsVirtualId(folderId)) {
      items.push({ sep: true });
      items.push({ id: 'new-sub', icon: '＋', label: T('New subfolder here', 'Tambah subfolder di sini'), run: function () { ocdaCdeNewFolderModal(folderId); } });
      if (d.importDriveFolders) {
        items.push({ id: 'import-drive', icon: '⬇', label: T('Import Drive folders here…', 'Impor folder Drive di sini…'), run: function () { ocdaCdeImportDriveFolders(folderId); } });
      }
      if (d.copyWorkingFolderStructure) {
        items.push({ id: 'copy-structure', icon: '⧉', label: T('Copy subfolder structure to…', 'Salin struktur subfolder ke…'), run: function () { ocdaCdeCopyStructureModal(folderId); } });
      }
      if (!isRoot) {
        if (wf) {
          items.push({ id: 'rename', icon: '✎', label: T('Rename / Edit CDE code', 'Ubah nama / kode CDE'), run: function () { ocdaCdeRenameModal(folderId); } });
        } else {
          items.push({ id: 'rename', icon: '✎', label: T('Rename folder', 'Ubah nama folder'), run: function () { ocdaCdeRenameModal(folderId); } });
          items.push({ id: 'adopt', icon: '✓', label: T('Adopt as CDE folder', 'Jadikan folder CDE'), run: function () { ocdaCdeAdoptModal(folderId, name); } });
        }
        items.push({ id: 'move', icon: '⇄', label: T('Move folder…', 'Pindahkan folder…'), run: function () { ocdaCdeMoveFolderModal(folderId); } });
      }
    }
    items.push({ sep: true });
    if (pathTxt) items.push({ id: 'copy-path', icon: '📋', label: T('Copy folder path', 'Salin jalur folder'), run: function () { copyTextSilent(pathTxt, T('Folder path copied.', 'Jalur folder disalin.')); } });
    if (driveUrl && !cdeIsVirtualId(folderId)) {
      items.push({ id: 'open-drive', icon: '📂', label: T('Show in Google Drive', 'Tampilkan di Google Drive'), run: function () { window.open(driveUrl, '_blank', 'noopener,noreferrer'); } });
      items.push({ id: 'copy-link', icon: '🔗', label: T('Copy Google Drive link', 'Salin tautan Google Drive'), run: function () { copyTextSilent(driveUrl, T('Drive link copied.', 'Tautan Drive disalin.')); } });
    }
    if (isMgr() && !isRoot && !isSys && folderId) {
      items.push({ sep: true });
      items.push({ id: 'delete', icon: '🗑', label: T('Delete folder (empty only)', 'Hapus folder (khusus kosong)'), danger: true, run: function () { ocdaCdeDeleteFolder(folderId, name); } });
    }
    ocdaCdeShowContext(ev, items);
  };
  window.ocdaCdeFileContext = function (ev, fileId) {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var d = D(), f = d && d.folder(), cur = browserCurrent(), curId = (cur && cur.id) || (f && f.folderId) || '';
    var item = browserVisibleItems(d, curId).find(function (x) { return x.id === fileId; });
    var doc = cdeFindDocForFile(fileId, item);
    if (!item && doc) item = cdeDocAsItem(doc);
    if (!item) return;
    var link = (doc && (doc.publishedLink || doc.reviewedLink || doc.fileLink)) || item.webViewLink || (item.id && item.id.indexOf('doc:') !== 0 ? ('https://drive.google.com/open?id=' + encodeURIComponent(item.id)) : '');
    var items = [];
    if (doc) {
      items.push({ id: 'open-also', icon: '📄', label: T('Open in ALSO (markup & review)', 'Buka di ALSO (markup & review)'), run: function () { ocdaDriveBrowserOpenFile(fileId); } });
      items.push({ id: 'view-reg', icon: '📋', label: T('View in Document Register', 'Lihat di Register Dokumen'), run: function () { if (typeof go === 'function') go('documents'); } });
    } else if (typeof ocdaCanAdd === 'function' && ocdaCanAdd()) {
      items.push({ id: 'register', icon: '✓', label: T('Register to project', 'Daftarkan ke proyek'), run: function () { ocdaDriveRegister('shared', null, fileId); } });
    }
    items.push({ id: 'download', icon: '⬇', label: T('Download locally', 'Unduh ke perangkat'), run: function () { ocdaDriveBrowserDownload(fileId); } });
    items.push({ sep: true });
    if (link) {
      items.push({ id: 'copy-link', icon: '🔗', label: T('Copy Google Drive link', 'Salin tautan Google Drive'), run: function () { copyTextSilent(link, T('Drive link copied.', 'Tautan Drive disalin.')); } });
      items.push({ id: 'open-drive', icon: '↗', label: T('Open in Google Drive', 'Buka di Google Drive'), run: function () { window.open(link, '_blank', 'noopener,noreferrer'); } });
    }
    if (!doc && isMgr()) {
      items.push({ sep: true });
      items.push({ id: 'move-file', icon: '⇄', label: T('Move to another folder…', 'Pindahkan ke folder lain…'), run: function () { ocdaCdeMoveFileModal(fileId); } });
      items.push({ id: 'trash-file', icon: '🗑', label: T('Move to Drive Trash', 'Pindahkan ke Sampah Drive'), danger: true, run: function () { ocdaCdeTrashFile(fileId); } });
    }
    ocdaCdeShowContext(ev, items);
  };

  function cdeAutoCode(name, parentId) {
    var d = D(), ft = FT(), pWf = parentId && d && d.workingFolderFor ? d.workingFolderFor(parentId) : null;
    var path = (pWf && pWf.path ? pWf.path + '/' : '') + String(name || '').trim();
    return ft ? ft.makeFolderCode(path) : 'DOC';
  }
  window.ocdaCdeNewFolderModal = function (targetParentId) {
    if (!isMgr() || !D() || !D().hasFolder()) return;
    var d = D(), f = d.folder(), cur = browserCurrent();
    var pid = targetParentId || (cur && cur.id) || f.folderId;
    var pWf = d.workingFolderFor && d.workingFolderFor(pid);
    var parentLabel = pid === f.folderId ? (f.folderName || folderName()) : ((pWf && pWf.path) || (cur && cur.name) || T('Current folder', 'Folder saat ini'));
    openModal(T('Add new folder', 'Tambah folder baru'),
      '<div class="reportform">' +
        '<div class="field full"><span class="tiny muted">' + T('Inside:', 'Di dalam:') + ' <b>' + esc(parentLabel) + '</b></span></div>' +
        '<div class="field full"><label>' + T('FOLDER NAME', 'NAMA FOLDER') + '</label><input id="ocdaCdeNfName" type="text" maxlength="80" placeholder="' + T('e.g. Geoteknik or 06. Dokumen Tender', 'mis. Geoteknik atau 06. Dokumen Tender') + '" oninput="ocdaCdeNfAuto(\'' + esc(pid) + '\')"></div>' +
        '<div class="field full"><label>' + T('FOLDER SIGNATURE CODE', 'KODE TANDA FOLDER') + '</label><input id="ocdaCdeNfCode" type="text" maxlength="16" placeholder="DED-GEO" style="text-transform:uppercase;font-family:monospace" oninput="this.dataset.custom=\'1\'">' +
        '<span class="tiny muted">' + T('Documents registered inside this folder automatically carry its folder code and stay permanently bound to it.', 'Dokumen yang didaftarkan di folder ini otomatis membawa kode foldernya dan tetap terikat permanen.') + '</span></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-nf-save onclick="ocdaCdeCreateFolder(\'' + esc(pid) + '\')">' + T('Create folder', 'Buat folder') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeNfAuto = function (pid) {
    var nEl = document.getElementById('ocdaCdeNfName'), cEl = document.getElementById('ocdaCdeNfCode');
    if (!nEl || !cEl || cEl.dataset.custom === '1') return;
    cEl.value = nEl.value.trim() ? cdeAutoCode(nEl.value, pid) : '';
  };
  window.ocdaCdeCreateFolder = function (pid) {
    var nEl = document.getElementById('ocdaCdeNfName'), cEl = document.getElementById('ocdaCdeNfCode');
    var name = String((nEl && nEl.value) || '').trim(), code = String((cEl && cEl.value) || '').trim();
    if (!name) { toast(T('Enter a folder name.', 'Masukkan nama folder.')); if (nEl) nEl.focus(); return; }
    closeModal();
    ocdaCdeShowBusy(T('Creating folder in Google Drive…', 'Membuat folder di Google Drive…'), '📁 ' + name);
    return run('', function () {
      return D().createWorkingFolder(name, { parentId: pid, code: code }).then(function (res) {
        selectedWfId = res.id;
        browserClearCache();
        return browserLoad(browserCurrent() && browserCurrent().id, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('Folder created: ', 'Folder dibuat: ') + res.path + ' [' + res.code + ']');
        });
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  window.ocdaCdeAdoptModal = function (folderId, name) {
    if (!isMgr() || !D()) return;
    var ft = FT(), defCode = ft ? ft.makeFolderCode(name || 'Folder') : 'DOC';
    openModal(T('Adopt as CDE working folder', 'Jadikan folder kerja CDE'),
      '<div class="reportform">' +
        '<div class="field full"><p class="tiny muted" style="margin:0">' + T('Register "<b>' + esc(name || 'Folder') + '</b>" as an official CDE working folder so Contributors can submit documents into it with a folder code.', 'Daftarkan "<b>' + esc(name || 'Folder') + '</b>" sebagai folder kerja CDE resmi agar Contributor dapat mengajukan dokumen ke dalamnya dengan kode folder.') + '</p></div>' +
        '<div class="field full"><label>' + T('FOLDER SIGNATURE CODE', 'KODE TANDA FOLDER') + '</label><input id="ocdaCdeAdoptCode" type="text" maxlength="16" value="' + esc(defCode) + '" style="text-transform:uppercase;font-family:monospace"></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-adopt-save onclick="ocdaCdeAdoptSave(\'' + esc(folderId) + '\')">' + T('Adopt folder', 'Jadikan folder CDE') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeAdoptSave = function (folderId) {
    var code = String((document.getElementById('ocdaCdeAdoptCode') || {}).value || '').trim();
    closeModal();
    ocdaCdeShowBusy(T('Registering CDE folder…', 'Mendaftarkan folder CDE…'));
    return run('', function () {
      return D().adoptWorkingFolder(folderId, { code: code }).then(function (res) {
        ocdaCdeHideBusy();
        selectedWfId = res.id;
        rerender();
        toast(T('Adopted as CDE folder: ', 'Dijadikan folder CDE: ') + res.path + ' [' + res.code + ']');
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  window.ocdaCdeRenameModal = function (folderId) {
    if (!isMgr() || !D()) return;
    var item = projectBrowser.items.find(function (x) { return x.id === folderId; });
    var wf = D().workingFolderFor && D().workingFolderFor(folderId);
    var curName = (item && item.name) || (wf && wf.path ? wf.path.split('/').pop() : '');
    var curCode = (wf && wf.code) || '';
    var bound = (window.ocdaDocs || []).filter(function (x) { return x.sourceFolderId === folderId; }).length;
    openModal(T('Rename folder / Edit code', 'Ubah nama / kode folder'),
      '<div class="reportform">' +
        '<div class="field full"><label>' + T('FOLDER NAME', 'NAMA FOLDER') + '</label><input id="ocdaCdeRnName" type="text" maxlength="80" value="' + esc(curName) + '"></div>' +
        '<div class="field full"><label>' + T('FOLDER SIGNATURE CODE', 'KODE TANDA FOLDER') + '</label><input id="ocdaCdeRnCode" type="text" maxlength="16" value="' + esc(curCode) + '" style="text-transform:uppercase;font-family:monospace"></div>' +
        (bound ? '<div class="field full"><p class="tiny muted" style="margin:0">🔒 ' + T(bound + ' registered document(s) stay permanently bound to this folder via its immutable Drive ID.', bound + ' dokumen terdaftar tetap terikat permanen ke folder ini melalui ID Drive-nya.') + '</p></div>' : '') +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-rn-save onclick="ocdaCdeRenameSave(\'' + esc(folderId) + '\')">' + T('Save changes', 'Simpan') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeRenameSave = function (folderId) {
    var name = String((document.getElementById('ocdaCdeRnName') || {}).value || '').trim();
    var code = String((document.getElementById('ocdaCdeRnCode') || {}).value || '').trim();
    if (!name) { toast(T('Enter a folder name.', 'Masukkan nama folder.')); return; }
    closeModal();
    ocdaCdeShowBusy(T('Updating folder…', 'Memperbarui folder…'), '📁 ' + name);
    return run('', function () {
      return D().renameWorkingFolder(folderId, { name: name, code: code }).then(function (res) {
        browserClearCache();
        return browserLoad(browserCurrent() && browserCurrent().id, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('Updated folder: ', 'Folder diperbarui: ') + res.path + (res.code ? ' [' + res.code + ']' : ''));
        });
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  window.ocdaCdeMoveFolderModal = function (folderId) {
    if (!isMgr() || !D() || !D().hasFolder()) return;
    var f = D().folder(), wfList = allWorkingFolders().filter(function (x) { return x.id !== folderId; });
    var opts = '<option value="' + esc(f.folderId) + '">' + esc(f.folderName || folderName()) + ' (' + T('Project Root', 'Root Proyek') + ')</option>' +
      wfList.map(function (wf) { return '<option value="' + esc(wf.id) + '">' + esc(wf.path) + ' (' + esc(wf.code) + ')</option>'; }).join('');
    openModal(T('Move folder', 'Pindahkan folder'),
      '<div class="reportform">' +
        '<div class="field full"><label>' + T('DESTINATION PARENT FOLDER', 'FOLDER TUJUAN') + '</label><select id="ocdaCdeMvDest">' + opts + '</select></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-mv-save onclick="ocdaCdeMoveFolderSave(\'' + esc(folderId) + '\')">' + T('Move here', 'Pindahkan') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeMoveFolderSave = function (folderId) {
    var destId = String((document.getElementById('ocdaCdeMvDest') || {}).value || '');
    if (!destId) return;
    closeModal();
    ocdaCdeShowBusy(T('Moving folder…', 'Memindahkan folder…'));
    return run('', function () {
      return D().moveWorkingFolder(folderId, destId).then(function (res) {
        browserClearCache();
        return browserLoad(browserCurrent() && browserCurrent().id, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('Folder moved to: ', 'Folder dipindahkan ke: ') + res.path);
        });
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  window.ocdaCdeDeleteFolder = function (folderId, name) {
    if (!isMgr() || !D()) return;
    if (!window.confirm(T('Move empty folder "' + (name || 'Folder') + '" to Google Drive Trash?', 'Pindahkan folder kosong "' + (name || 'Folder') + '" ke Sampah Google Drive?'))) return;
    ocdaCdeShowBusy(T('Deleting empty folder…', 'Menghapus folder kosong…'), '📁 ' + (name || 'Folder'));
    return run('', function () {
      return D().deleteWorkingFolder(folderId, { registeredDocs: window.ocdaDocs || [] }).then(function () {
        if (selectedWfId === folderId) selectedWfId = '';
        browserClearCache();
        var cur = browserCurrent();
        var reloadId = (cur && cur.id === folderId) ? D().folder().folderId : (cur && cur.id);
        return browserLoad(reloadId, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('Moved folder to Google Drive Trash: ', 'Folder dipindahkan ke Sampah Drive: ') + (name || 'Folder'));
        });
      }).catch(function (e) {
        ocdaCdeHideBusy();
        if (e && (e.code === 'no-access' || e.code === 'not-found')) {
          openModal(T('Remove in Google Drive', 'Hapus di Google Drive'),
            '<p class="tiny" style="line-height:1.55;margin:0 0 12px">' + T('Google Drive only lets ALSO trash folders that ALSO created. Open this folder in Google Drive to remove it directly.', 'Google Drive hanya mengizinkan ALSO menghapus folder yang dibuat oleh ALSO. Buka folder ini di Google Drive untuk menghapusnya langsung.') + '</p>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" onclick="closeModal()">' + T('Close', 'Tutup') + '</button><a class="btn primary" href="https://drive.google.com/drive/folders/' + encodeURIComponent(folderId) + '" target="_blank" rel="noopener noreferrer">' + T('Open in Google Drive', 'Buka di Google Drive') + ' ↗</a></div>');
          return;
        }
        throw e;
      });
    });
  };

  window.ocdaCdeFolderMenu = function (folderId) {
    if (!D() || !folderId || cdeIsVirtualId(folderId)) return;
    var d = D();
    var item = projectBrowser.items.find(function (x) { return x.id === folderId; });
    var wf = d.workingFolderFor && d.workingFolderFor(folderId);
    var isSys = !!(d.isSystemFolder && d.isSystemFolder(folderId));
    var name = (item && item.name) || (wf && wf.path ? wf.path.split('/').pop() : T('Folder', 'Folder'));
    var q = '\'' + esc(folderId) + '\'', qn = '\'' + esc(name) + '\'';
    var driveUrl = 'https://drive.google.com/drive/folders/' + encodeURIComponent(folderId);
    // Everyone (Owner, Admin, Contributor, Member, Viewer) can show any project folder in Google Drive; Google opens it with
    // that person's own Drive access (edit for Owner/Admin, view for the rest), so nobody gets more than their role allows.
    var showDrive = '<a class="btn" data-fm-show-drive style="width:100%;text-align:center;box-sizing:border-box" href="' + esc(driveUrl) + '" target="_blank" rel="noopener noreferrer" onclick="closeModal()">📂 ' + T('Show in Google Drive', 'Tampilkan di Google Drive') + ' ↗</a>' +
      '<button type="button" class="btn" data-fm-copy-drive style="width:100%" onclick="ocdaDriveCopyLink(\'' + esc(driveUrl) + '\')">🔗 ' + T('Copy Google Drive link', 'Salin tautan Google Drive') + '</button>';
    var accessNote = '<div class="tiny muted" style="margin-top:2px;line-height:1.5">' + (isMgr() ? T('Opens in Google Drive with your edit access.', 'Dibuka di Google Drive dengan akses edit Anda.') : T('Opens in Google Drive with your view access, as per your project role.', 'Dibuka di Google Drive dengan akses lihat sesuai peran Anda di proyek.')) + '</div>';
    if (!isMgr() || isSys) {
      var lim = '';
      if (wf && !isSys && typeof ocdaCanAdd === 'function' && ocdaCanAdd()) lim += '<button type="button" class="btn primary" data-fm-register style="width:100%" onclick="closeModal();ocdaCdeRegisterModal(' + q + ')">📄 ' + T('Register document here', 'Daftarkan dokumen di sini') + '</button>';
      lim += '<button type="button" class="btn" data-fm-open style="width:100%" onclick="closeModal();ocdaDriveBrowserEnter(' + q + ')">📁 ' + T('Open folder', 'Buka folder') + '</button>';
      lim += showDrive;
      openModal(name, '<div class="ocda-folder-actions" style="display:flex;flex-direction:column;gap:8px"><div class="tiny muted" style="margin-bottom:4px">' + (wf ? '📁 ' + esc(wf.path) + ' · <b>' + esc(wf.code) + '</b>' : esc(name)) + '</div>' + lim + accessNote + '</div>');
      return;
    }
    var btns = '';
    if (wf) {
      if (typeof ocdaCanAdd === 'function' && ocdaCanAdd()) btns += '<button type="button" class="btn primary" data-fm-register style="width:100%" onclick="closeModal();ocdaCdeRegisterModal(' + q + ')">📄 ' + T('Register document here', 'Daftarkan dokumen di sini') + '</button>';
      btns += '<button type="button" class="btn" data-fm-sub style="width:100%" onclick="closeModal();ocdaCdeNewFolderModal(' + q + ')">＋ ' + T('Add subfolder here', 'Tambah subfolder di sini') + '</button>';
      if (d.importDriveFolders) btns += '<button type="button" class="btn" data-fm-import style="width:100%" onclick="closeModal();ocdaCdeImportDriveFolders(' + q + ')">⬇ ' + T('Import Drive folders here', 'Impor folder Drive di sini') + '</button>';
      if (d.copyWorkingFolderStructure) btns += '<button type="button" class="btn" data-fm-copy-struct style="width:100%" onclick="closeModal();ocdaCdeCopyStructureModal(' + q + ')">⧉ ' + T('Copy subfolder structure to…', 'Salin struktur subfolder ke…') + '</button>';
      btns += '<button type="button" class="btn" data-fm-rename style="width:100%" onclick="closeModal();ocdaCdeRenameModal(' + q + ')">✎ ' + T('Rename / Edit code', 'Ubah nama / kode') + '</button>';
    } else {
      btns += '<button type="button" class="btn primary" data-fm-adopt style="width:100%" onclick="closeModal();ocdaCdeAdoptModal(' + q + ',' + qn + ')">✓ ' + T('Adopt as CDE working folder', 'Jadikan folder kerja CDE') + '</button>';
      btns += '<button type="button" class="btn" data-fm-rename style="width:100%" onclick="closeModal();ocdaCdeRenameModal(' + q + ')">✎ ' + T('Rename folder', 'Ubah nama folder') + '</button>';
      btns += '<button type="button" class="btn" data-fm-sub style="width:100%" onclick="closeModal();ocdaCdeNewFolderModal(' + q + ')">＋ ' + T('Add subfolder here', 'Tambah subfolder di sini') + '</button>';
      if (d.importDriveFolders) btns += '<button type="button" class="btn" data-fm-import style="width:100%" onclick="closeModal();ocdaCdeImportDriveFolders(' + q + ')">⬇ ' + T('Import Drive folders here', 'Impor folder Drive di sini') + '</button>';
      if (d.copyWorkingFolderStructure) btns += '<button type="button" class="btn" data-fm-copy-struct style="width:100%" onclick="closeModal();ocdaCdeCopyStructureModal(' + q + ')">⧉ ' + T('Copy subfolder structure to…', 'Salin struktur subfolder ke…') + '</button>';
    }
    btns += '<button type="button" class="btn" data-fm-move style="width:100%" onclick="closeModal();ocdaCdeMoveFolderModal(' + q + ')">⇄ ' + T('Move folder', 'Pindahkan folder') + '</button>';
    btns += showDrive;
    btns += '<button type="button" class="btn danger" data-fm-delete style="width:100%;color:var(--red);border-color:var(--red)" onclick="closeModal();ocdaCdeDeleteFolder(' + q + ',' + qn + ')">🗑 ' + T('Delete folder (empty only)', 'Hapus folder (khusus kosong)') + '</button>';
    openModal(name, '<div class="ocda-folder-actions" style="display:flex;flex-direction:column;gap:8px"><div class="tiny muted" style="margin-bottom:4px">' + (wf ? '📁 ' + esc(wf.path) + ' · <b>' + esc(wf.code) + '</b>' : T('Untracked folder in Google Drive (not yet in CDE working folders)', 'Folder belum terdaftar di folder kerja CDE')) + '</div>' + btns + '</div>');
  };

  window.ocdaCdeMoveFileModal = function (fileId) {
    if (!isMgr() || !D() || !D().hasFolder()) return;
    var f = D().folder(), wfList = allWorkingFolders();
    var opts = '<option value="' + esc(f.folderId) + '">' + esc(f.folderName || folderName()) + ' (' + T('Project Root', 'Root Proyek') + ')</option>' +
      wfList.map(function (wf) { return '<option value="' + esc(wf.id) + '">' + esc(wf.path) + ' (' + esc(wf.code) + ')</option>'; }).join('');
    openModal(T('Move file to another folder', 'Pindahkan file ke folder lain'),
      '<div class="reportform">' +
        '<div class="field full"><label>' + T('DESTINATION FOLDER', 'FOLDER TUJUAN') + '</label><select id="ocdaCdeMvFileDest">' + opts + '</select></div>' +
        '<div class="field full" style="display:flex;justify-content:flex-end;gap:8px;flex-direction:row"><button type="button" class="btn" onclick="closeModal()">' + T('Cancel', 'Batal') + '</button><button type="button" class="btn primary" data-cde-mvfile-save onclick="ocdaCdeMoveFileSave(\'' + esc(fileId) + '\')">' + T('Move file', 'Pindahkan file') + '</button></div>' +
      '</div>');
  };
  window.ocdaCdeMoveFileSave = function (fileId) {
    var destId = String((document.getElementById('ocdaCdeMvFileDest') || {}).value || '');
    if (!destId) return;
    closeModal();
    ocdaCdeShowBusy(T('Moving file…', 'Memindahkan file…'));
    return run('', function () {
      return D().moveProjectFile(fileId, destId).then(function () {
        browserClearCache();
        return browserLoad(browserCurrent() && browserCurrent().id, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('File moved.', 'File dipindahkan.'));
        });
      }).catch(function (e) { ocdaCdeHideBusy(); throw e; });
    });
  };

  window.ocdaCdeTrashFile = function (fileId) {
    if (!isMgr() || !D()) return;
    var item = projectBrowser.items.find(function (x) { return x.id === fileId; });
    var name = (item && item.name) || T('this file', 'file ini');
    if (!window.confirm(T('Move unregistered file "' + name + '" to Google Drive Trash?\n\nYou can restore it from Google Drive Trash within 30 days.', 'Pindahkan file belum terdaftar "' + name + '" ke Sampah Google Drive?\n\nAnda dapat memulihkannya dari Sampah Drive dalam 30 hari.'))) return;
    ocdaCdeShowBusy(T('Moving file to Drive Trash…', 'Memindahkan file ke Sampah Drive…'), name);
    return run('', function () {
      return D().trashUnregisteredFile(fileId, { registeredDocs: window.ocdaDocs || [] }).then(function () {
        browserClearCache();
        return browserLoad(browserCurrent() && browserCurrent().id, { force: true }).then(function () {
          ocdaCdeHideBusy();
          toast(T('Moved to Google Drive Trash: ', 'Dipindahkan ke Sampah Drive: ') + name);
        });
      }).catch(function (e) {
        ocdaCdeHideBusy();
        if (e && (e.code === 'no-access' || e.code === 'not-found')) {
          openModal(T('Remove in Google Drive', 'Hapus di Google Drive'),
            '<p class="tiny" style="line-height:1.55;margin:0 0 12px">' + T('Google Drive only lets ALSO trash files that ALSO created. Open this file in Google Drive to remove it directly.', 'Google Drive hanya mengizinkan ALSO menghapus file yang dibuat oleh ALSO. Buka file ini di Google Drive untuk menghapusnya langsung.') + '</p>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" onclick="closeModal()">' + T('Close', 'Tutup') + '</button><a class="btn primary" href="https://drive.google.com/open?id=' + encodeURIComponent(fileId) + '" target="_blank" rel="noopener noreferrer">' + T('Open in Google Drive', 'Buka di Google Drive') + ' ↗</a></div>');
          return;
        }
        throw e;
      });
    });
  };

  window.ocdaDriveBrowser = function () {
    var d = D(); if (!d || !d.hasFolder()) return '';
    var f = d.folder(), st = f.stages || {}, cur = browserCurrent(), curId = projectBrowser.pendingId || (cur && cur.id) || f.folderId;
    var curWf = d.workingFolderFor && d.workingFolderFor(curId);
    var curIsSysChild = !!(d.isSystemFolder && curId !== f.folderId && d.isSystemFolder(curId));
    var curIsVirtual = cdeIsVirtualId(curId);
    var canSeeArchive = isMgr() || role() === 'contributor';
    var canRegHere = typeof ocdaCanAdd === 'function' && ocdaCanAdd() && !curIsSysChild && (role() !== 'contributor' || (d.hasWorkingFolders && d.hasWorkingFolders()));
    var visibleItems = browserVisibleItems(d, curId);
    var html = '<section class="ocda-project-browser" style="border:1px solid var(--line);border-radius:10px;padding:13px;margin:0 0 14px">';
    html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>' + T('Shared Folder', 'Folder Bersama') + '</b><div class="tiny muted" style="margin-top:3px">' + T('Browse project folders and registered documents. Open any folder to register documents directly into it.', 'Jelajahi folder proyek dan dokumen terdaftar. Buka folder mana pun untuk langsung mendaftarkan dokumen ke dalamnya.') + '</div></div>';
    if (!projectBrowser.opened) {
      html += '<button class="btn" onclick="ocdaDriveBrowserOpen()">' + T('Browse folders', 'Jelajahi folder') + '</button></div></section>';
      return html;
    }
    html += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
      (canRegHere ? '<button type="button" class="btn primary" data-cde-register-here onclick="ocdaCdeRegisterModal()">＋ ' + T('Register document', 'Daftarkan dokumen') + '</button>' : '') +
      (isMgr() && !curIsSysChild && !curIsVirtual ? '<button type="button" class="btn" data-cde-new-folder onclick="ocdaCdeNewFolderModal()">＋ ' + T('New folder', 'Folder baru') + '</button>' : '') +
      (isMgr() && !curIsSysChild && !curIsVirtual && d.importDriveFolders ? '<button type="button" class="btn" data-cde-import-folders title="' + T('Select folders created or copied in Google Drive to make them visible and register them in CDE', 'Pilih folder yang dibuat atau disalin di Google Drive agar terlihat dan terdaftar di CDE') + '" onclick="ocdaCdeImportDriveFolders()">⬇ ' + T('Import from Drive', 'Impor dari Drive') + '</button>' : '') +
      '<button type="button" class="btn" data-cde-refresh title="' + T('Refresh', 'Muat ulang') + '" onclick="ocdaCdeRefresh()">↻</button>' +
      '<button type="button" class="btn" onclick="ocdaDriveBrowserClose()">' + T('Close', 'Tutup') + '</button></div></div>';
    {
      var crumbs = projectBrowser.stack.length ? projectBrowser.stack : [{ id: f.folderId, name: f.folderName || folderName() }];
      var canBack = crumbs.length > 1;
      html += '<div class="ocda-cde-toolbar">' +
        '<button type="button" class="btn ocda-cde-back-btn" data-cde-back' + (canBack ? '' : ' disabled') + ' onclick="ocdaDriveBrowserBack()">← ' + T('Back', 'Kembali') + '</button>' +
        '<div class="tiny muted ocda-cde-crumbs">' +
          crumbs.map(function (x, i) { return (i ? '<span>›</span>' : '') + '<button class="link" style="border:0;background:none;padding:0;cursor:pointer" onclick="ocdaDriveBrowserUp(' + i + ')">' + esc(x.name) + '</button>'; }).join('') +
          (curWf && curWf.code ? ' ' + badge(curWf.code, 'blue') : '') +
        '</div>' +
        '<div class="ocda-cde-toolbar-right">' +
          (curId && !cdeIsVirtualId(curId) ? '<a class="btn ocda-cde-archive-btn" data-cde-show-drive href="https://drive.google.com/drive/folders/' + encodeURIComponent(curId) + '" target="_blank" rel="noopener noreferrer" title="' + T('Show this folder in Google Drive (opens with your own Drive access)', 'Tampilkan folder ini di Google Drive (dibuka dengan akses Drive Anda)') + '">📂 ' + T('Show in Google Drive', 'Tampilkan di Google Drive') + ' ↗</a>' : '') +
          (st.archive && canSeeArchive ? '<button type="button" class="btn ocda-cde-archive-btn' + (curId === st.archive ? ' active' : '') + '" data-cde-archive-link onclick="ocdaDriveBrowserEnter(\'' + esc(curId === st.archive ? f.folderId : st.archive) + '\')">🗄️ ' + T('Document Archive', 'Arsip Dokumen') + '</button>' : '') +
          (st.published ? '<button type="button" class="btn ocda-cde-archive-btn' + (curId === st.published ? ' active' : '') + '" onclick="ocdaDriveBrowserEnter(\'' + esc(curId === st.published ? f.folderId : st.published) + '\')">📦 ' + T('Published (Legacy)', 'Published (Lama)') + '</button>' : '') +
        '</div>' +
      '</div>';
      html += '<div class="ocda-cde-frame">';
      html += '<div class="ocda-cde-pane' + (projectBrowser.loading ? ' is-loading' : '') + '">';
      if (projectBrowser.error) {
        html += '<div class="tiny" style="color:var(--amber);padding:24px 10px;text-align:center">' + esc(projectBrowser.error) + '</div>';
      } else if (!visibleItems.length && !projectBrowser.loading) {
        html += '<div class="tiny muted" style="padding:28px 10px;text-align:center">' + T('No documents or subfolders in this folder yet.', 'Belum ada dokumen atau subfolder di folder ini.') +
          '<div style="margin-top:10px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
            (canRegHere ? '<button type="button" class="btn primary" onclick="ocdaCdeRegisterModal()">＋ ' + T('Register document here', 'Daftarkan dokumen di sini') + '</button>' : '') +
            (isMgr() && !curIsSysChild && !curIsVirtual ? '<button type="button" class="btn" onclick="ocdaCdeNewFolderModal()">＋ ' + T('Add subfolder here', 'Tambah subfolder di sini') + '</button>' : '') +
            (isMgr() && !curIsSysChild && !curIsVirtual && d.importDriveFolders ? '<button type="button" class="btn" onclick="ocdaCdeImportDriveFolders()">⬇ ' + T('Import Drive folders', 'Impor folder Drive') + '</button>' : '') +
          '</div></div>';
      } else {
        visibleItems.forEach(function (item) {
          var folder = item.mimeType === 'application/vnd.google-apps.folder';
          var sysFolder = folder && d.isSystemFolder && d.isSystemFolder(item.id);
          var isVirt = folder && !!item.__virtual;
          var icon = folder ? (item.id === st.archive ? '🗄️' : item.id === st.published ? '📦' : '📁') : item.mimeType === 'application/pdf' ? '📕' : item.mimeType && item.mimeType.indexOf('spreadsheet') >= 0 ? '📊' : item.mimeType && item.mimeType.indexOf('presentation') >= 0 ? '📽️' : '📄';
          var regDoc = !folder ? cdeFindDocForFile(item.id, item) : null;
          var wfHit = folder && !isVirt && d.workingFolderFor ? d.workingFolderFor(item.id) : null;
          var regStage = regDoc && STAGE[regDoc.status] ? STAGE[regDoc.status] : null;
          var chip = regDoc
            ? '<span class="badge ' + (regStage ? regStage[2] : 'blue') + '" style="flex:none">' + (regStage ? T(regStage[0], regStage[1]) : T('Registered', 'Terdaftar')) + (regDoc.revCode || regDoc.revision ? ' · ' + esc(regDoc.revCode || regDoc.revision) : '') + '</span>'
            : (!folder ? '<span class="badge amber" style="flex:none">' + T('Unregistered', 'Belum terdaftar') + '</span>'
              : (wfHit && wfHit.code ? '<span class="badge blue" style="flex:none">' + esc(wfHit.code) + '</span>'
                : (!sysFolder && !isVirt ? '<span class="badge amber" style="flex:none">' + T('Untracked', 'Belum di CDE') + '</span>' : '')));
          var subLabel = folder
            ? (sysFolder ? (item.id === st.archive ? T('Separate document archive', 'Arsip dokumen terpisah') : T('Legacy published folder', 'Folder published lama')) : (wfHit || isVirt ? T('CDE working folder', 'Folder kerja CDE') : T('Google Drive folder (untracked)', 'Folder Google Drive (belum di CDE)')))
            : esc((item.mimeType || 'File').replace('application/', '').replace('vnd.openxmlformats-officedocument.', '').toUpperCase()) + (item.size ? ' · ' + (Number(item.size) / 1048576 < 1 ? Math.max(1, Math.round(Number(item.size) / 1024)) + ' KB' : (Number(item.size) / 1048576).toFixed(1) + ' MB') : '') + (item.modifiedTime ? ' · ' + esc(when(item.modifiedTime)) : '');
          if (folder) {
            html += '<div class="ocda-cde-row" oncontextmenu="ocdaCdeFolderContext(event,\'' + esc(item.id) + '\')">' +
              '<button type="button" class="ocda-browser-row ocda-cde-row-main" data-browser-folder="' + esc(item.id) + '" onclick="ocdaDriveBrowserEnter(\'' + esc(item.id) + '\')"><span aria-hidden="true" style="font-size:18px;flex:none">' + icon + '</span><span style="min-width:0;flex:1"><span style="display:block;font-size:13px;font-weight:600;overflow-wrap:anywhere">' + esc(item.name || T('Untitled', 'Tanpa judul')) + '</span><span class="tiny muted" style="display:block">' + subLabel + '</span></span>' + chip + '</button>' +
              (!isVirt ? '<button type="button" class="btn ocda-cde-row-more" data-cde-folder-menu="' + esc(item.id) + '" aria-label="' + T('Folder actions', 'Aksi folder') + '" onclick="ocdaCdeFolderMenu(\'' + esc(item.id) + '\')">⋯</button>' : '<span class="tiny muted" aria-hidden="true" style="padding:0 8px;font-size:15px">›</span>') +
            '</div>';
          } else {
            html += '<div class="ocda-cde-row" oncontextmenu="ocdaCdeFileContext(event,\'' + esc(item.id) + '\')">' +
              '<button type="button" class="ocda-browser-row ocda-cde-row-main" data-browser-file="' + esc(item.id) + '" onclick="ocdaDriveBrowserFileMenu(\'' + esc(item.id) + '\')"><span aria-hidden="true" style="font-size:18px;flex:none">' + icon + '</span><span style="min-width:0;flex:1"><span style="display:block;font-size:13px;font-weight:600;overflow-wrap:anywhere">' + esc(item.name || T('Untitled', 'Tanpa judul')) + '</span><span class="tiny muted" style="display:block">' + subLabel + '</span></span>' + chip + '<span class="tiny muted" aria-hidden="true" style="flex:none;font-size:15px">⋯</span></button>' +
            '</div>';
          }
        });
      }
      if (projectBrowser.loading) {
        html += '<div class="ocda-cde-loading-overlay" role="status" aria-live="polite" aria-label="' + T('Loading folder contents', 'Memuat isi folder') + '">' +
          CDE_GEAR_SVG +
          '<span class="ocda-cde-loading-txt">' + T('Loading folder…', 'Memuat folder…') + '</span>' +
        '</div>';
      }
      html += '</div></div>';
    }
    html += '</section>';
    return html;
  };

  /* ---------- ISO 19650 document life cycle (ADR-0002 §12) ---------- */
  window.ocdaIsoNote = function () {
    return '<details class="ocda-iso" open style="border-left:2px solid var(--b);padding:8px 12px;margin:0 0 12px;line-height:1.55">' +
      '<summary class="tiny" style="cursor:pointer;font-weight:700;user-select:none">' + T('ISO 19650 DOCUMENT LIFE CYCLE', 'SIKLUS HIDUP DOKUMEN ISO 19650') + ' <span class="muted" style="font-weight:400">(' + T('click to collapse/expand', 'klik untuk tutup/buka') + ')</span></summary>' +
      '<div class="tiny" style="margin-top:6px">' +
      T('Every project document follows ISO 19650: <b>WIP</b> (the author\'s own work) → <b>Shared</b> (submitted by a Contributor for checking) → <b>Reviewed</b> (checked by an Admin) → <b>Published</b> (approved by the Owner; only the Owner\'s approval makes a revision official) → <b>Archived</b> (superseded). Documents that are not Published are not for construction.',
        'Setiap dokumen proyek mengikuti ISO 19650: <b>WIP</b> (pekerjaan penyusun) → <b>Shared</b> (diajukan Contributor untuk diperiksa) → <b>Reviewed</b> (diperiksa Admin) → <b>Published</b> (disetujui Owner; hanya persetujuan Owner yang membuat revisi resmi) → <b>Archived</b> (digantikan). Dokumen yang belum Published bukan untuk pelaksanaan.') + '</div>' +
      '<div class="tiny ocda-codes" style="margin-top:6px"><b>' + T('ISO 19650 status codes (UK National Annex)', 'ISO 19650 status codes (UK National Annex)') + '</b> ' + T('in the file name, decided sheet by sheet:', 'di nama file, diputuskan per lembar:') + ' ' + T('a submission keeps its name with its revision code in <b>01 UNREVIEWED</b>, e.g. "Foundation plan_P01.pdf"', 'pengajuan memakai namanya dengan kode revisi di <b>01 UNREVIEWED</b>, misalnya "Foundation plan_P01.pdf"') + ' · <b>S4-HN</b> = ' + T('every sheet REVIEWED by the Admin with those initials, awaiting the Owner (02 REVIEWED)', 'semua lembar REVIEWED oleh Admin dengan inisial itu, menunggu Owner (02 REVIEWED)') + ' · <b>A1</b> = ' + T('every sheet approved by the Owner, final (published straight to its home working folder)', 'semua lembar disetujui Owner, final (terbit langsung ke folder kerja utamanya)') + ' · <b>B1</b> = ' + T('partial sign-off: some sheets approved and none rejected; only the approved sheets may be used', 'partial sign-off: sebagian lembar disetujui dan tidak ada yang ditolak; hanya lembar yang disetujui yang boleh dipakai') + ' · <b>P01, P02</b> = ' + T('each submission', 'setiap pengajuan') + ', <b>C01, C02</b> = ' + T('each approved revision, never reset', 'setiap revisi yang disetujui, tidak pernah diulang') + '. ' + T('Review markups, superseded revisions, and "&lt;name&gt; - Lifecycle Record.pdf" stay safely in the separate Document Archive (- ARCHIVE) folder.', 'Markup review, revisi yang digantikan, dan "&lt;nama&gt; - Lifecycle Record.pdf" tersimpan aman di folder Arsip Dokumen terpisah (- ARCHIVE).') + '</div></details>';
  };
  var STAGE = { shared: ['Shared · awaiting review', 'Shared · menunggu pemeriksaan', 'amber'], reviewed: ['Reviewed · awaiting Owner approval', 'Reviewed · menunggu persetujuan Owner', 'amber'], returned: ['Returned for changes', 'Dikembalikan untuk diperbaiki', 'red'], partial: ['Partly approved (B1)', 'Disetujui sebagian (B1)', 'blue'], published: ['Published · approved by Owner', 'Published · disetujui Owner', 'blue'], archived: ['Archived', 'Archived', ''] };
  // Per-sheet review: the revision code ALSO gave the entry and, once a review has closed, "12 of 14 sheets approved".
  window.ocdaStageBadge = function (d) {
    if (!d || d.localOnly || !d.status || !STAGE[d.status]) return ''; var x = STAGE[d.status], S = window.alsoSheets, out = ' ' + badge(T(x[0], x[1]), x[2]);
    if (d.folderCode) out += ' ' + badge(d.folderCode, 'blue');
    if (S && d.revCode) out += ' ' + badge(d.revCode, '');
    if (S && Array.isArray(d.sheets) && d.sheets.length > 1) {
      var sm = S.sheetSummary(d);
      if (sm.approved && d.status !== 'published' && d.status !== 'archived') out += ' ' + badge(sm.approved + T(' of ', ' dari ') + sm.total + T(' sheets approved', ' lembar disetujui'), 'blue');
      else if (sm.returned && d.status === 'returned') out += ' ' + badge(sm.returned + T(' of ', ' dari ') + sm.total + T(' sheets to change', ' lembar perlu diperbaiki'), 'red');
      if (d.status === 'shared' && sm.carried) out += ' ' + badge(sm.carried + T(' unchanged sheets carried', ' lembar tidak berubah dibawa'), '');
    }
    return out + ((d.status === 'published' || d.status === 'partial') && d.reviewSkipped ? ' ' + badge(T('Admin review skipped by Owner', 'Pemeriksaan Admin dilewati Owner'), 'amber') : '');
  };

  /* ---------- review and approval: Contributors submit, Admins review, the Owner approves (ADR-0002 §12) ---------- */
  var nameOf = function (uid) { var m = (window.alsoProjectMembers || []).find(function (x) { return x.uid === uid }); return m ? (m.name || m.email) : '' };
  var when = function (at) { if (!at) return ''; try { return new Date(at).toLocaleString(window.workspaceLanguage === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) } catch (_) { return '' } };
  // The trail from submission to approval, on the register row.
  window.ocdaHistory = function (d) {
    if (!d || d.localOnly || !d.status) return '';
    var parts = [T('Submitted by ', 'Diajukan oleh ') + esc(d.ownerName || nameOf(d.ownerUid) || '—') + (d.createdAt ? ' · ' + esc(when(d.createdAt)) : '')];
    if (d.reviewedBy) parts.push(T('Reviewed by ', 'Diperiksa oleh ') + esc(nameOf(d.reviewedBy) || T('an Admin', 'Admin')) + (d.reviewedAt ? ' · ' + esc(when(d.reviewedAt)) : ''));
    if (d.approvedBy) parts.push(T('Approved by ', 'Disetujui oleh ') + esc(nameOf(d.approvedBy) || 'Owner') + (d.approvedAt ? ' · ' + esc(when(d.approvedAt)) : '') + (d.reviewSkipped ? T(' (Admin review skipped)', ' (pemeriksaan Admin dilewati)') : ''));
    if (d.archivedBy) parts.push(T('Archived by ', 'Diarsipkan oleh ') + esc(nameOf(d.archivedBy) || '—') + (d.archivedAt ? ' · ' + esc(when(d.archivedAt)) : ''));
    var folderLine = d.sourceFolderPath ? '<div class="tiny muted ocda-doc-folder" style="margin-top:2px">📁 ' + esc(d.sourceFolderPath) + (d.folderCode ? ' · <b>' + esc(d.folderCode) + '</b>' : '') + '</div>' : '';
    return folderLine + '<div class="tiny muted ocda-history" style="margin-top:3px;line-height:1.5">' + parts.join(' → ') + '</div>';
  };
  window.ocdaStageActions = function (d) {
    if (!d || d.localOnly || !d.driveFileId || !d.status) return '';
    var q = "'" + d.id + "'", r = role(), html = '';
    // PDF and pictures are stamped in the review workspace (the stamp is drawn on the document); other files (DWG, Excel …)
    // can't show a stamp, so they keep the plain buttons.
    var stampable = typeof reviewCanPreview === 'function' && reviewCanPreview(d);
    var mayStamp = (r === 'admin' && d.status === 'shared') || (r === 'owner' && (d.status === 'shared' || d.status === 'reviewed'));
    // Per-sheet review: each sheet is stamped in the review workspace, then Close review there renames and moves the file.
    // Approval only happens by placing an approval stamp inside the review editor (never an "Open to approve" register button).
    if (mayStamp && stampable) return '<button class="btn primary" data-doc-stamp onclick="ocdaOpenToStamp(' + q + ')">' + T('Open to review', 'Buka untuk memeriksa') + '</button> ';
    if (r === 'admin' && d.status === 'shared') html += '<button class="btn primary" data-doc-review onclick="ocdaDriveReview(' + q + ')">' + T('Reviewed: pass to Owner', 'Sudah diperiksa: teruskan ke Owner') + '</button> ';
    if (r === 'owner' && (d.status === 'shared' || d.status === 'reviewed')) html += '<button class="btn primary" data-doc-approve onclick="ocdaDriveApprove(' + q + ')">' + T('Approve', 'Setujui') + '</button> ';
    return html;
  };
  function docLink(d) { return typeof ocdaDocLink === 'function' ? ocdaDocLink(d) : '' }
  function notify(d, text, opts) { try { if (window.alsoInbox) window.alsoInbox.notifyDocument(d, text, docLink(d), [], opts) } catch (e) {} }
  function notifyEvent(d, ev, extra) {
    try {
      if (typeof window.ocdaNotifyDocEvent === 'function') { window.ocdaNotifyDocEvent(d, ev, extra); return }
      notify(d, (extra && extra.fallbackText) || (d.title || 'Document'));
    } catch (e) {}
  }
  // Opens the document in the review workspace, where the Reviewed or Approved stamp is put on it. A document whose file
  // is not on this device yet is fetched from Google Drive first.
  window.ocdaOpenToStamp = function (id) {
    var d = ocdaDocs.find(function (x) { return x.id === id }); if (!d) return;
    if (d.blob) return openDocumentReview(d, false);
    return window.ocdaDriveCopy(id, function (doc) { return openDocumentReview(doc, false) });
  };
  // opts.after: runs once the register says "reviewed" (the review workspace draws the Reviewed stamp then).
  window.ocdaDriveReview = function (id, opts) {
    opts = opts || {};
    var d = ocdaDocs.find(function (x) { return x.id === id }); if (!d) return;
    return run(T('Moving the file to 02 REVIEWED…', 'Memindahkan file ke 02 REVIEWED…'), function () {
      // The file goes to the Owner's 02 REVIEWED as S4-<your initials>_<name> (ISO 19650 status code), then the register.
      // Per-sheet review: S4-<initials>_<name>_P01 (opts.rev, the entry's revision code) and the sheets the review closed with.
      var S = window.alsoSheets, rev = opts.rev || (S ? S.revOf(d).revCode : '');
      return D().review(d, { rev: rev }).then(function (got) {
        if (!got) return;
        return window.alsoDocs.setStatus(id, 'reviewed', { reviewedFileId: got.file.id, reviewedLink: got.file.webViewLink || '', sheets: opts.sheets }).then(function () { return opts.after ? Promise.resolve(opts.after(got)).catch(function (e) { console.error('ALSO stamp:', e); toast(T('Reviewed, but the stamp could not be saved: ', 'Sudah diperiksa, tetapi stempel tidak dapat disimpan: ') + errText(e)) }) : null })
          .then(function () { notifyEvent(d, 'reviewed', { rev: rev || 'Rev. ' + (d.revision || '00') }); return ocdaLoad() })
          .then(function () { if (typeof render === 'function') render(); toast(T('Passed to the Owner for approval. The file is in 02 REVIEWED as ', 'Diteruskan ke Owner untuk disetujui. File ada di 02 REVIEWED sebagai ') + (got.file.name || '')) });
      });
    });
  };
  // opts.build: the Approved stamp's final PDF and Document Lifecycle Record ({pdf, record}); opts.after(got): runs when
  // everything is done; opts.asked: the person already confirmed (the review workspace asks its own question).
  window.ocdaDriveApprove = function (id, opts) {
    opts = opts || {};
    var d = ocdaDocs.find(function (x) { return x.id === id }); if (!d) return;
    var skip = d.status === 'shared', S = window.alsoSheets;
    // Per-sheet review: A1 with the next C code (every sheet approved), or B1 with the submission's P code (partial sign-off).
    var prefix = opts.prefix === 'B1' ? 'B1' : 'A1', status = prefix === 'B1' ? 'partial' : 'published', ap = S ? S.approvalRevision(d) : null;
    var rev = opts.rev || (S ? (prefix === 'A1' ? ap.revCode : S.revOf(d).revCode) : ''), cNo = prefix === 'A1' ? (typeof opts.cNo === 'number' ? opts.cNo : ap ? ap.cNo : null) : null;
    if (skip && !opts.asked && !window.confirm(T('An Admin has not reviewed this document yet. Approve it anyway? The document history will show "Admin review skipped" with your name and the time.', 'Admin belum memeriksa dokumen ini. Tetap setujui? Riwayat dokumen akan menampilkan "pemeriksaan Admin dilewati" dengan nama Anda dan waktunya.'))) return;
    var built = null;
    return run(opts.build ? T('Writing the approved copy and the Document Lifecycle Record…', 'Menulis salinan resmi dan Document Lifecycle Record…') : T('Copying the approved document into your project folder…', 'Menyalin dokumen yang disetujui ke folder proyek Anda…'), function () {
      // Google's window (if Drive is not connected yet) opens first, straight from the tap.
      return Promise.resolve(opts.build && !D().connected() ? D().connect() : null).then(function () {
        return built || (opts.build ? Promise.resolve(opts.build()).then(function (b) { built = b; return b }) : null);
      }).then(function (b) { return D().approve(d, Object.assign(b ? { pdf: b.pdf, recordPdf: b.recordPdf } : {}, { prefix: prefix, rev: rev })) }).then(function (got) {
        if (!got) return;
        // The record is kept in ALSO before the review's markups and comments are removed.
        return Promise.resolve(built ? window.alsoDocs.saveLifecycle(id, built.record) : null).then(function () {
          return window.alsoDocs.setStatus(id, status, Object.assign({ from: got.from, publishedFileId: got.copy.id, publishedLink: got.copy.webViewLink || '', sheets: opts.sheets }, prefix === 'A1' && rev ? { revCode: rev, cNo: cNo } : {}));
        }).then(function () {
          if (built) return window.alsoDocs.clearReview(id).catch(function (e) { console.error('ALSO clear review:', e); toast(T('Approved, but some comments could not be removed from the review: ', 'Disetujui, tetapi beberapa komentar tidak dapat dihapus dari pemeriksaan: ') + errText(e)) });
        }).then(function () {
          // Older published copies move to 04 ARCHIVE with a grey SUPERSEDED stamp: after an A1, every older A1 or B1 of this
          // document; after a B1, only older B1s (an approved C01 stays the valid version for the sheets not approved again).
          var chain = [], seen = {}, cur = d;
          while (cur && cur.supersedes && !seen[cur.supersedes]) { seen[cur.supersedes] = 1; cur = ocdaDocs.find(function (x) { return x.id === cur.supersedes }); if (cur) chain.push(cur) }
          var olds = chain.filter(function (o) { return prefix === 'A1' ? (o.status === 'published' || o.status === 'partial') : o.status === 'partial' });
          var when = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
          var stamp = window.alsoLifecyclePdf && window.alsoLifecyclePdf.buildSupersededPdf && typeof reviewEnsurePdfLib === 'function' ? function (bytes) { return reviewEnsurePdfLib().then(function (lib) { return window.alsoLifecyclePdf.buildSupersededPdf(lib, bytes, { lines: ['SUPERSEDED', 'by ' + (rev || d.title), when, 'ISO 19650 · ALSO Project Assistant'] }) }) } : null;
          return olds.reduce(function (p, old) {
            return p.then(function () { return D().archiveCopy(old, { stamp: stamp }).catch(function (e) { console.warn('ALSO archive copy:', e && e.code || e) }).then(function () { return window.alsoDocs.setStatus(old.id, 'archived') }).catch(function (e) { console.warn('ALSO archive:', e && e.code || e) }) });
          }, Promise.resolve());
        }).then(function () {
          var destLabelForNote = (got.toHomeFolder && d.sourceFolderPath) ? d.sourceFolderPath : T('the project folder', 'folder proyek');
          notifyEvent(d, prefix === 'B1' ? 'partial' : 'published', { rev: rev || 'Rev. ' + (d.revision || '00'), destLabel: destLabelForNote });
          return ocdaLoad();
        })
          .then(function () {
            if (opts.after) opts.after(got);
            if (typeof render === 'function') render();
            var destLabel = (got.toHomeFolder && d.sourceFolderPath) ? d.sourceFolderPath : '03 PUBLISHED';
            var recLoc = got.toHomeFolder ? T('in 04 ARCHIVE', 'di 04 ARCHIVE') : T('next to it as its own file', 'di sampingnya sebagai file tersendiri');
            var a1Clean = prefix === 'A1'
              ? T(' (clean drawing, approval stamp visible on screen & hidden on print), and the Document Lifecycle Record is ', ' (gambar bersih, stempel persetujuan tampil di layar & tersembunyi saat dicetak), dan Document Lifecycle Record disimpan ') + recLoc + '.'
              : T(' with every mark flattened in, and the Document Lifecycle Record is next to it as its own file.', ' dengan semua markup diratakan, dan Document Lifecycle Record ada di sampingnya sebagai file tersendiri.');
            toast(built ? (prefix === 'B1' ? T('Partly approved. ', 'Disetujui sebagian. ') : T('Approved. ', 'Disetujui. ')) + (got.copy.name || '') + T(' is in ', ' ada di ') + destLabel + T(' in your Google Drive', ' di Google Drive Anda') + a1Clean + (built.truncated ? T(' The record was very long; the rest is kept in ALSO.', ' Catatannya sangat panjang; sisanya tersimpan di ALSO.') : '') : T('Approved. The official copy is in ', 'Disetujui. Salinan resmi ada di ') + destLabel + T(' in your Google Drive.', ' di Google Drive Anda.'));
          });
      });
    });
  };

  // Per-sheet review: a review closed with a sheet to revise or rejected goes back to the Contributor. The file keeps its
  // name and stays where it is; the register keeps each sheet's decision. opts.after runs once the register says so.
  window.ocdaDriveReturn = function (id, opts) {
    opts = opts || {};
    var d = ocdaDocs.find(function (x) { return x.id === id }); if (!d) return;
    return run(T('Returning the document to the Contributor…', 'Mengembalikan dokumen ke Contributor…'), function () {
      return window.alsoDocs.setStatus(id, 'returned', { sheets: opts.sheets }).then(function () { return opts.after ? Promise.resolve(opts.after()).catch(function (e) { console.error('ALSO flatten:', e) }) : null }).then(function () {
        var S = window.alsoSheets, n = S && opts.sheets ? S.sheetSummary({ sheets: opts.sheets }).returned : 0;
        notifyEvent(d, 'returned', { rev: (S && S.revOf(d).revCode) || 'Rev. ' + (d.revision || '00'), returnedCount: n });
        return ocdaLoad();
      }).then(function () { if (typeof render === 'function') render(); toast(T('Returned to the Contributor. They submit a new revision with the sheets to change.', 'Dikembalikan ke Contributor. Mereka mengajukan revisi baru dengan lembar yang perlu diperbaiki.')) });
    });
  };
  // An Admin reopens the review an Admin closed (S4 or returned) while the Owner has placed nothing: the S4 file goes back
  // to 01 UNREVIEWED under its submitted name.
  window.ocdaDriveReopen = function (id, opts) {
    opts = opts || {};
    var d = ocdaDocs.find(function (x) { return x.id === id }); if (!d) return;
    return run(T('Reopening the review…', 'Membuka lagi review…'), function () {
      return Promise.resolve(d.status === 'reviewed' ? D().reopen(d) : true).then(function () { return window.alsoDocs.setStatus(id, 'shared') })
        .then(function () { return opts.after ? Promise.resolve(opts.after()).catch(function (e) { console.error('ALSO unlock:', e) }) : null })
        .then(function () { var S = window.alsoSheets; notifyEvent(d, 'reopened', { rev: (S && S.revOf(d).revCode) || 'Rev. ' + (d.revision || '00') }); return ocdaLoad() })
        .then(function () { if (typeof render === 'function') render(); toast(T('The review is open again. The file is back in 01 UNREVIEWED as ', 'Review terbuka lagi. File kembali di 01 UNREVIEWED sebagai ') + (d.fileName || '')) });
    });
  };

  /* ---------- working-folder preparation notice/gate (document registration now happens directly inside Shared Folder via "+ Register document") ---------- */
  window.ocdaDrivePersonalPanel = function () {
    var d = D(); if (!d || !d.hasFolder() || !ocdaCanAdd()) return '';
    if (!d.hasWorkingFolders || !d.hasWorkingFolders()) {
      if (role() === 'contributor') {
        return '<div class="ocda-wf-gate" role="status" style="border:1px solid var(--amber);border-radius:10px;padding:13px;margin:0 0 14px"><b>' + T('Working folders not prepared yet', 'Folder kerja belum disiapkan') + '</b><div class="tiny muted" style="margin-top:4px">' + T('Waiting for the Project Owner or Admin to prepare the project working folders before documents can be registered.', 'Menunggu Owner atau Admin proyek menyiapkan folder kerja proyek sebelum dokumen dapat didaftarkan.') + '</div></div>';
      }
      return '<div class="ocda-wf-notice" style="border:1px solid var(--line);border-radius:10px;padding:11px 13px;margin:0 0 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="tiny muted">' + T('Prepare working folders so every registered document carries a folder code and stays linked to its folder.', 'Siapkan folder kerja agar setiap dokumen terdaftar membawa kode folder dan tetap terikat ke foldernya.') + '</span><button type="button" class="btn primary" onclick="ocdaDrivePrepareFolders()">' + T('Prepare working folders', 'Siapkan folder kerja') + '</button></div>';
    }
    return '';
  };

  window.ocdaDriveLocalPanel = function () { return ''; };

  /* ---------- register note on Documents (file sources live in Folders) ---------- */
  window.ocdaDriveForm = function () {
    var d = D(); if (!d) return '';
    if (!ocdaCanAdd()) return '<p class="tiny muted">' + T('Contributors submit documents, Admins review them and the Owner approves them. Ask the project owner if you need to add one.', 'Contributor mengajukan dokumen, Admin memeriksanya, dan Owner menyetujuinya. Minta pemilik proyek jika Anda perlu menambahkannya.') + '</p>';
    if (!d.hasFolder()) return '<p class="tiny muted">' + (isOwner() ? T('Create the project folder first in Folders. Documents are kept in it.', 'Buat folder proyek terlebih dahulu di Folder. Dokumen disimpan di sana.') : T('The project owner creates the project folder first. Documents are kept in it.', 'Pemilik proyek membuat folder proyek terlebih dahulu. Dokumen disimpan di sana.')) + '</p>';
    return '';
  };

  function readForm(over) {
    if (over) return { title: over.title, revision: (document.getElementById('ocdaRevNo') || {}).value || '01', visibleTo: over.visibleTo, supersedes: over.id };
    var title = ((document.getElementById('ocdaTitle') || {}).value || '').trim(), rev = ((document.getElementById('ocdaRevision') || {}).value || '').trim() || '00';
    var vis = document.getElementById('ocdaVisible') ? ocdaReadVis('ocdaVisible') : ['member'];
    return { title: title, revision: rev, visibleTo: vis, supersedes: '' };
  }
  function parentOf(file) { var f = D().folder() || {}, sub = D().state.mySubmit || {}, rv = f.review || {}, ok = [rv.unreviewedId, rv.reviewedId, f.folderId, sub.sharedId, sub.wipId, sub.folderId].filter(Boolean).concat(Object.keys(f.subfolders || {})); return (file.parents || []).find(function (p) { return ok.indexOf(p) >= 0 }) || (file.parents || [])[0] || f.folderId }

  /* ---------- ALSO's own list of the files in this person's submissions folder (Google's picker only as a fallback) ---------- */
  var listHtml = ''; // the open list survives the page redrawing itself (e.g. when the register finishes loading)
  var KB = function (n) { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB' };
  window.ocdaDriveFiles = function (over) {
    var box = document.getElementById('ocdaFileList'), d = D(); if (!box || !d) return;
    if (!over) markResume('files');
    var ov = over ? 'window.ocdaDriveOver' : 'null';
    var fallback = '<div class="ocda-file-foot"><span class="tiny muted">' + T('Don\'t see your file? Files you put in the folder through Google Drive appear after you find them once.', 'File tidak terlihat? File yang Anda taruh lewat Google Drive muncul setelah Anda menemukannya sekali.') + '</span> <button class="btn" data-drive-google onclick="ocdaDriveRegister(\'pick\',' + ov + ')">' + T('Find it in Google Drive', 'Cari di Google Drive') + '</button></div>';
    box.innerHTML = '<p class="tiny muted" style="margin:8px 0">' + T('Loading your files…', 'Memuat file Anda…') + '</p>';
    return run('', function () {
      return d.mySubmissionFiles().then(function (files) {
        var used = {}; (window.ocdaDocs || []).forEach(function (x) { if (x.driveFileId) used[x.driveFileId] = x });
        var rows = files.map(function (f) {
          var reg = used[f.id], when = f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString(window.workspaceLanguage === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short' }) : '';
          return '<div class="ocda-file-row"><div class="ocda-file-main"><b>' + esc(f.name) + '</b><span class="tiny muted">' + esc(f.stageLabel) + (when ? ' · ' + esc(when) : '') + (f.size ? ' · ' + KB(f.size) : '') + (reg ? ' · ' + T('submitted as ', 'diajukan sebagai ') + esc(reg.title) + ' Rev. ' + esc(reg.revision || '00') : '') + '</span></div>' +
            '<button class="btn' + (reg ? '' : ' primary') + '" data-drive-use="' + esc(f.id) + '" onclick="ocdaDriveRegister(\'file\',' + ov + ',\'' + esc(f.id) + '\')">' + T('Submit', 'Ajukan') + '</button></div>';
        }).join('');
        var html = (rows || '<p class="tiny muted" style="margin:8px 0">' + T('No files in your submissions folder yet. Use Upload from this device.', 'Belum ada file di folder pengajuan Anda. Gunakan Unggah dari perangkat ini.') + '</p>') + fallback;
        if (!over) listHtml = html;
        box = document.getElementById('ocdaFileList') || box; box.innerHTML = html;
      });
    }).then(function () { if (box.innerHTML.indexOf('Loading') >= 0 || box.innerHTML.indexOf('Memuat') >= 0) box.innerHTML = fallback });
  };

  // Batch registration helper: registers multiple files sequentially into targetWf with a live progress & summary modal.
  function renderBatchModal(done, total, currentName, okList, failList, targetWf, finished) {
    var pct = total ? Math.round((done / total) * 100) : 0;
    var wfNote = targetWf && targetWf.path ? ('📁 ' + esc(targetWf.path) + (targetWf.code ? ' ' + badge(targetWf.code, 'blue') : '')) : '';
    var listHtmlBatch = okList.map(function (x) {
      return '<div class="tiny" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--line)"><span style="overflow-wrap:anywhere">✓ ' + esc(x.title) + '</span><span class="muted" style="flex:none">' + esc(x.revCode || 'P01') + '</span></div>';
    }).concat(failList.map(function (x) {
      return '<div class="tiny" style="color:var(--red);padding:4px 0;border-bottom:1px solid var(--line)">✕ ' + esc(x.name) + ': ' + esc(x.error) + '</div>';
    })).join('');
    openModal(finished ? T('Batch registration complete', 'Pendaftaran massal selesai') : T('Batch document registration', 'Pendaftaran dokumen massal'),
      '<div class="ocda-batch-modal" style="display:flex;flex-direction:column;gap:10px">' +
        (wfNote ? '<div class="tiny muted">' + wfNote + '</div>' : '') +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="tiny">' + (finished
          ? T(okList.length + ' of ' + total + ' document' + (total === 1 ? '' : 's') + ' registered' + (failList.length ? ' (' + failList.length + ' skipped)' : '') + '.', okList.length + ' dari ' + total + ' dokumen terdaftar' + (failList.length ? ' (' + failList.length + ' dilewati)' : '') + '.')
          : T('Registering ' + (done + 1) + ' of ' + total + ': ', 'Mendaftarkan ' + (done + 1) + ' dari ' + total + ': ') + '<b>' + esc(currentName) + '</b>') + '</div>' +
        (listHtmlBatch ? '<div style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px">' + listHtmlBatch + '</div>' : '') +
        (finished ? '<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" onclick="closeModal()">' + T('Close', 'Tutup') + '</button><button type="button" class="btn primary" data-batch-open-reg onclick="closeModal();go(\'documents\')">' + T('View in Document Register →', 'Lihat di Register Dokumen →') + '</button></div>' : '') +
      '</div>');
  }
  function registerOneItem(got, originalName, form, targetWf, nx, prep) {
    var ft = FT(), file = got.file, blob = new Blob([got.bytes], { type: file.mimeType || '' });
    try { Object.defineProperty(blob, 'name', { value: file.name }) } catch (_) {}
    return ocdaHash(blob).then(function (sha) {
      var me = window.alsoCurrentUser || {}, p = window.alsoCurrentProject || {};
      var rawBase = String(originalName || file.name || 'Document').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/_[PC][0-9]{2,3}$/, '');
      var autoTitle = (targetWf && targetWf.code && ft && ft.stripFolderSignature) ? ft.stripFolderSignature(rawBase, targetWf.code) : rawBase;
      var rec = { id: 'D-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), projectId: p.id || '', projectName: p.name || '', title: autoTitle,
        fileName: file.name, type: ocdaType(file.name || ''), size: Number(file.size) || blob.size || 0, revision: (nx && nx.revCode) || form.revision || 'P01', owner: me.name || '', ownerName: me.name || '', ownerUid: me.uid || '',
        createdAt: new Date().toISOString(), blob: blob, sha256: sha, fileLink: file.webViewLink || '', visibleTo: form.visibleTo, driveFileId: file.id, driveParentId: parentOf(file),
        driveOwnerEmail: (file.owners && file.owners[0] && file.owners[0].emailAddress) || '', driveStatus: 'ok' };
      if (targetWf && targetWf.id) { rec.sourceFolderId = targetWf.id; rec.sourceFolderPath = targetWf.path || ''; rec.folderCode = targetWf.code || ''; }
      if (nx) { rec.revCode = nx.revCode; rec.pNo = nx.pNo; rec.cNo = nx.cNo }
      if (prep && prep.sheets) { rec.sheets = prep.sheets; rec.removed = prep.removed || [] }
      var regPayload = { id: rec.id, title: rec.title, fileName: rec.fileName, type: rec.type, size: rec.size, revision: rec.revision, sha256: sha, fileLink: rec.fileLink, visibleTo: rec.visibleTo,
        supersedes: '', driveFileId: rec.driveFileId, driveParentId: rec.driveParentId, driveOwnerEmail: rec.driveOwnerEmail,
        revCode: rec.revCode || '', pNo: rec.pNo, cNo: rec.cNo, sheets: rec.sheets || [], removed: rec.removed || [] };
      if (rec.sourceFolderId) { regPayload.sourceFolderId = rec.sourceFolderId; regPayload.sourceFolderPath = rec.sourceFolderPath; regPayload.folderCode = rec.folderCode; }
      return window.alsoDocs.register(regPayload)
        .then(function () { rec.shared = true; rec.localOnly = false; if (typeof ocdaNotifyRegistered === 'function') ocdaNotifyRegistered(rec); return ocdaPutLocal(rec); })
        .then(function () { return rec; });
    });
  }
  function runBatchLocal(localFiles, form, targetWf) {
    var d = D(), S = window.alsoSheets, ft = FT(), nx = S ? S.nextSubmission(null) : { revCode: 'P01', pNo: 1, cNo: 0 };
    var okList = [], failList = [], total = localFiles.length;
    var job = function () {
      return localFiles.reduce(function (chain, lf, idx) {
        return chain.then(function () {
          renderBatchModal(idx, total, lf.name, okList, failList, targetWf, false);
          var uploadName = S ? S.revName(lf.name, { rev: nx.revCode }) : lf.name;
          if (targetWf && targetWf.code && ft && ft.applyFolderSignature) uploadName = ft.applyFolderSignature(uploadName, targetWf.code);
          return Promise.resolve(typeof ocdaPrepareSheets === 'function' ? ocdaPrepareSheets(lf, null).catch(function () { return null }) : null)
            .then(function (prep) {
              return d.uploadForRegister(lf, { name: uploadName }).then(function (got) {
                return registerOneItem(got, lf.name, form, targetWf, nx, prep);
              });
            })
            .then(function (rec) { okList.push(rec); })
            .catch(function (e) {
              if (e && (e.code === 'auth' || e.code === 'popup-blocked' || e.code === 'wrong-google-account')) throw e;
              failList.push({ name: lf.name, error: errText(e) });
            });
        });
      }, Promise.resolve()).then(function () {
        listHtml = '';
        return ocdaLoad();
      }).then(function () {
        renderBatchModal(total, total, '', okList, failList, targetWf, true);
        if (typeof render === 'function' && current === 'documents') render();
        toast(T('Batch registered ' + okList.length + ' of ' + total + ' documents.', 'Pendaftaran massal: ' + okList.length + ' dari ' + total + ' dokumen terdaftar.'));
      });
    };
    if (!d.connected()) { pending = { label: T('Uploading batch…', 'Mengunggah massal…'), job: job }; askForTap(); return; }
    return run('', job);
  }
  function runBatchDrive(items, form, targetWf) {
    var S = window.alsoSheets, nx = S ? S.nextSubmission(null) : { revCode: 'P01', pNo: 1, cNo: 0 };
    var okList = [], failList = [], total = items.length;
    return items.reduce(function (chain, it, idx) {
      return chain.then(function () {
        if (!it.ok) { failList.push({ name: it.name || 'File', error: it.error || 'Skipped' }); renderBatchModal(idx + 1, total, it.name || '', okList, failList, targetWf, false); return; }
        renderBatchModal(idx, total, (it.file && it.file.name) || it.originalName || 'Document', okList, failList, targetWf, false);
        var blob = new Blob([it.bytes], { type: (it.file && it.file.mimeType) || '' });
        try { Object.defineProperty(blob, 'name', { value: it.file.name }) } catch (_) {}
        return Promise.resolve(typeof ocdaPrepareSheets === 'function' ? ocdaPrepareSheets(blob, null).catch(function () { return null }) : null)
          .then(function (prep) { return registerOneItem(it, it.originalName || it.file.name, form, targetWf, nx, prep); })
          .then(function (rec) { okList.push(rec); })
          .catch(function (e) { failList.push({ name: (it.file && it.file.name) || 'File', error: errText(e) }); });
      });
    }, Promise.resolve()).then(function () {
      listHtml = '';
      return ocdaLoad();
    }).then(function () {
      renderBatchModal(total, total, '', okList, failList, targetWf, true);
      toast(T('Batch registered ' + okList.length + ' of ' + total + ' documents.', 'Pendaftaran massal: ' + okList.length + ' dari ' + total + ' dokumen terdaftar.'));
    });
  }

  // mode: 'upload' (single or batch from this device), 'file' (from ALSO's own list), 'shared' (Shared Folder), 'personal' (single or batch from My Google Drive), or 'pick' (Google's picker).
  window.ocdaDriveRegister = function (mode, over, fileId) {
    var d = D(); if (!d) return;
    var form = readForm(over), input = document.getElementById(over ? 'ocdaRevDriveFile' : 'ocdaDriveFile');
    var localList = (mode === 'upload' && input && input.files) ? Array.prototype.slice.call(input.files) : [];
    var local = localList[0] || null;
    if (mode === 'upload' && !local) return;
    // Per-sheet review (owner's plan, 2026-12-25): ALSO gives the revision code (P01 at the first submission, the next P
    // number after that) and reads the sheets (page fingerprints, labels, matching to the previous revision) here, before
    // anything is uploaded. The submitter does not type the code.
    var S = window.alsoSheets, ft = FT(), prev = over ? ocdaDocs.find(function (x) { return x.id === over.id }) || null : null, nx = S ? S.nextSubmission(prev) : null, prep, prepDone = false;
    if (nx) form.revision = nx.revCode;
    // Folder ownership & signature: a new revision inherits its parent's home working folder; a new submission uses the active working folder.
    var targetWf = prev && prev.sourceFolderId
      ? { id: prev.sourceFolderId, path: prev.sourceFolderPath || ((d.workingFolderFor && d.workingFolderFor(prev.sourceFolderId) || {}).path) || '', code: prev.folderCode || ((d.workingFolderFor && d.workingFolderFor(prev.sourceFolderId) || {}).code) || '' }
      : activeWorkingFolder();
    if (!over && role() === 'contributor' && (!d.hasWorkingFolders || !d.hasWorkingFolders())) {
      if (input) input.value = '';
      toast(T('Waiting for the Project Owner or Admin to prepare working folders before documents can be registered.', 'Menunggu Owner atau Admin menyiapkan folder kerja sebelum dokumen dapat didaftarkan.'));
      return;
    }
    // Batch local files (2+ files selected in My Local Files)
    if (!over && mode === 'upload' && localList.length > 1) {
      if (input) input.value = '';
      return runBatchLocal(localList, form, targetWf);
    }
    var sheetsFor = function (f) { if (prepDone || typeof ocdaPrepareSheets !== 'function') return Promise.resolve(prep); return ocdaPrepareSheets(f, prev).then(function (x) { prep = x; prepDone = true; return x }) };
    var label = mode === 'upload' ? T('Uploading to your submissions folder…', 'Mengunggah ke folder pengajuan Anda…') : '';
    var job = function () {
      return Promise.resolve(mode === 'upload' ? sheetsFor(local) : null).then(function (pre) {
        if (pre === false) { if (input) input.value = ''; toast(T('Not submitted.', 'Tidak diajukan.')); return null }
        var uploadName = local ? (nx ? S.revName(local.name, { rev: nx.revCode }) : local.name) : '';
        if (uploadName && targetWf && targetWf.code && ft && ft.applyFolderSignature) uploadName = ft.applyFolderSignature(uploadName, targetWf.code);
        var signOpts = { rev: nx ? nx.revCode : '', code: (targetWf && targetWf.code) || '' };
        if (!over && mode === 'personal' && d.pickPersonalDriveFilesForRegister) {
          return d.pickPersonalDriveFilesForRegister(signOpts).then(function (pickedList) {
            if (!pickedList || !pickedList.length) return null;
            if (pickedList.length === 1) {
              if (!pickedList[0].ok) {
                var e = new Error(pickedList[0].error || T('This file could not be registered.', 'File ini tidak dapat didaftarkan.'));
                e.code = pickedList[0].code || 'google-native';
                throw e;
              }
              return pickedList[0];
            }
            return { __batchDrive: pickedList };
          });
        }
        return mode === 'upload' ? d.uploadForRegister(local, { name: uploadName }) : mode === 'file' ? d.useFile(fileId) : mode === 'shared' ? d.registerProjectFile(fileId, signOpts) : mode === 'personal' ? d.pickPersonalDriveFileForRegister(signOpts) : d.pickForRegister();
      }).then(function (got) {
        if (input) input.value = '';
        if (!got) return;
        if (got.__batchDrive) return runBatchDrive(got.__batchDrive, form, targetWf);
        var file = got.file, blob = new Blob([got.bytes], { type: file.mimeType || (local && local.type) || '' });
        try { Object.defineProperty(blob, 'name', { value: file.name }) } catch (_) {}
        return sheetsFor(blob).then(function (sh) {
          if (sh === false) { toast(T('Not submitted. The file stays in 01 UNREVIEWED; submit it again when you are ready.', 'Tidak diajukan. File tetap di 01 UNREVIEWED; ajukan lagi saat Anda siap.')); return null }
          return ocdaHash(blob);
        }).then(function (sha) {
          if (!sha) return;
          if (over && over.sha256 === sha) throw new Error(T('This is the same file as the current revision. Pick the updated file.', 'Ini file yang sama dengan revisi saat ini. Pilih file yang diperbarui.'));
          var me = window.alsoCurrentUser || {}, p = window.alsoCurrentProject || {};
          var rawBase = String((local && local.name) || file.name || 'Document').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/_[PC][0-9]{2,3}$/, '');
          var autoTitle = (targetWf && targetWf.code && ft && ft.stripFolderSignature) ? ft.stripFolderSignature(rawBase, targetWf.code) : rawBase;
          var rec = { id: 'D-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), projectId: p.id || '', projectName: p.name || '', title: form.title || autoTitle,
            fileName: file.name, type: ocdaType(file.name || ''), size: Number(file.size) || blob.size || 0, revision: form.revision, owner: me.name || '', ownerName: me.name || '', ownerUid: me.uid || '',
            createdAt: new Date().toISOString(), blob: blob, sha256: sha, fileLink: file.webViewLink || '', visibleTo: form.visibleTo, driveFileId: file.id, driveParentId: parentOf(file),
            driveOwnerEmail: (file.owners && file.owners[0] && file.owners[0].emailAddress) || '', driveStatus: 'ok' };
          if (form.supersedes) rec.supersedes = form.supersedes;
          if (targetWf && targetWf.id) { rec.sourceFolderId = targetWf.id; rec.sourceFolderPath = targetWf.path || ''; rec.folderCode = targetWf.code || ''; }
          if (nx) { rec.revCode = nx.revCode; rec.pNo = nx.pNo; rec.cNo = nx.cNo }
          if (prep && prep.sheets) { rec.sheets = prep.sheets; rec.removed = prep.removed || [] }
          var regPayload = { id: rec.id, title: rec.title, fileName: rec.fileName, type: rec.type, size: rec.size, revision: rec.revision, sha256: sha, fileLink: rec.fileLink, visibleTo: rec.visibleTo,
            supersedes: rec.supersedes || '', driveFileId: rec.driveFileId, driveParentId: rec.driveParentId, driveOwnerEmail: rec.driveOwnerEmail,
            revCode: rec.revCode || '', pNo: rec.pNo, cNo: rec.cNo, sheets: rec.sheets || [], removed: rec.removed || [] };
          if (rec.sourceFolderId) { regPayload.sourceFolderId = rec.sourceFolderId; regPayload.sourceFolderPath = rec.sourceFolderPath; regPayload.folderCode = rec.folderCode; }
          var replacedRejected = !!(prev && prev.status === 'returned');
          return window.alsoDocs.register(regPayload)
            .then(function () {
              // Replacing a rejected/returned revision: stamp SUPERSEDED and move the rejected file to 04 ARCHIVE (SUPERSEDED), then archive its register entry.
              if (!replacedRejected) return null;
              var whenTxt = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
              var stamp = window.alsoLifecyclePdf && window.alsoLifecyclePdf.buildSupersededPdf && typeof reviewEnsurePdfLib === 'function'
                ? function (bytes) { return reviewEnsurePdfLib().then(function (lib) { return window.alsoLifecyclePdf.buildSupersededPdf(lib, bytes, { lines: ['SUPERSEDED', 'by ' + (rec.revCode || rec.revision), whenTxt, 'ISO 19650 · ALSO Project Assistant'] }) }) }
                : null;
              return Promise.resolve(d.supersedeSubmission ? d.supersedeSubmission(prev, { stamp: stamp }).catch(function (e) { console.warn('ALSO supersede rejected:', e && e.code || e) }) : null)
                .then(function () { return window.alsoDocs.setStatus(prev.id, 'archived', { supersededBy: rec.id }).catch(function (e) { console.warn('ALSO archive rejected:', e && e.code || e) }) });
            })
            .then(function () { listHtml = ''; rec.shared = true; rec.localOnly = false; if (typeof ocdaNotifyRegistered === 'function') ocdaNotifyRegistered(rec); return ocdaPutLocal(rec) })
            .then(function () { if (over || document.querySelector('.ocda-reg-modal')) closeModal(); return ocdaLoad() })
            .then(function () {
              var r = ocdaDocs.find(function (x) { return x.id === rec.id }) || rec; r.blob = blob; r.localCopy = true;
              if (typeof render === 'function') render();
              var cs = prep && prep.sheets ? prep.sheets.filter(function (x) { return x.cls === 'unchanged' }).length : 0;
              toast(T('Submitted: ', 'Diajukan: ') + rec.title + (rec.folderCode ? ' [' + rec.folderCode + ']' : '') + ' · ' + (rec.revCode || 'Rev. ' + rec.revision) + (cs ? ' · ' + cs + T(' unchanged sheets keep their decision', ' lembar tidak berubah tetap dengan keputusannya') : '') + (replacedRejected ? T('. Rejected previous revision moved to Document Archive (- ARCHIVE).', '. Revisi ditolak sebelumnya dipindahkan ke Arsip Dokumen (- ARCHIVE).') : T('. Waiting for an Admin\'s review.', '. Menunggu pemeriksaan Admin.')));
              if (reviewCanPreview(r)) openDocumentReview(r, false);
            });
        });
      });
    };
    // Choosing a file is not a tap Google accepts for opening its window, so without a Drive connection ALSO asks for
    // the one tap first (the chosen file is kept) instead of letting the browser block Google's window.
    if (mode === 'upload' && !d.connected()) { if (input) input.value = ''; pending = { label: label, job: job }; askForTap(); return }
    return run(label, job);
  };

  window.ocdaDriveRevision = function (id) {
    var doc = ocdaDocs.find(function (x) { return x.id === id }); if (!doc) return;
    var S = window.alsoSheets, next = S ? S.nextSubmission(doc).revCode : String(doc.revision || '00').replace(/\d+$/, function (n) { return String(Number(n) + 1).padStart(n.length, '0') });
    window.ocdaDriveOver = { id: doc.id, title: doc.title, sha256: doc.sha256 || '', visibleTo: Array.isArray(doc.visibleTo) && doc.visibleTo.length ? doc.visibleTo : ['member'] };
    var homeBanner = doc.sourceFolderPath
      ? '<div class="field full"><div class="ocda-rev-home" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--s2)"><span class="tiny muted">🔒 ' + T('Locked to parent folder:', 'Terkunci ke folder utama:') + '</span><b class="tiny">' + esc(doc.sourceFolderPath) + '</b>' + (doc.folderCode ? ' ' + badge(doc.folderCode, 'blue') : '') + '</div></div>'
      : '';
    var rejNote = doc.status === 'returned'
      ? T('Submitting ' + next + ' automatically stamps the rejected previous copy SUPERSEDED, moves it to the separate Document Archive (- ARCHIVE), and keeps this revision linked to the same parent folder.', 'Mengajukan ' + next + ' otomatis memberi stempel SUPERSEDED pada salinan ditolak sebelumnya, memindahkannya ke folder Arsip Dokumen terpisah (- ARCHIVE), dan menjaga revisi ini tetap terikat ke folder utamanya.')
      : T('ALSO compares each sheet with the current revision: unchanged sheets keep their decision, and the reviewers check only the changed and new sheets. When it is approved, the older published revision moves to the separate Document Archive (- ARCHIVE).', 'ALSO membandingkan setiap lembar dengan revisi saat ini: lembar yang tidak berubah tetap dengan keputusannya, dan pemeriksa hanya memeriksa lembar yang berubah dan baru. Setelah disetujui, revisi terbit sebelumnya pindah ke folder Arsip Dokumen terpisah (- ARCHIVE).');
    openModal(T('New revision', 'Revisi baru'), '<div class="reportform"><div class="field full"><b>' + esc(doc.title) + '</b> <span class="tiny muted">' + T('current', 'saat ini') + ': ' + esc(S ? S.revOf(doc).revCode : 'Rev. ' + (doc.revision || '00')) + '</span></div>' +
      homeBanner +
      '<div class="field"><label>' + T('NEW REVISION', 'REVISI BARU') + '</label><input id="ocdaRevNo" maxlength="12" value="' + esc(next) + '" readonly title="' + T('ALSO gives the revision code', 'ALSO memberi kode revisi') + '"></div>' +
      '<div class="field full" style="display:flex;gap:8px;flex-direction:row;flex-wrap:wrap"><label class="btn primary" style="cursor:pointer">' + T('Upload from this device', 'Unggah dari perangkat ini') + '<input id="ocdaRevDriveFile" type="file" style="display:none" onchange="ocdaDriveRegister(\'upload\',window.ocdaDriveOver)"></label>' +
      '<button type="button" class="btn" data-rev-personal onclick="ocdaDriveRegister(\'personal\',window.ocdaDriveOver)">' + T('Select from My Google Drive', 'Pilih dari Google Drive Saya') + '</button>' +
      '<button type="button" class="btn" onclick="ocdaDriveFiles(true)">' + T('Previously submitted', 'Pernah diajukan') + '</button></div>' +
      '<div class="field full"><div id="ocdaFileList" class="ocda-file-list"></div></div>' +
      '<div class="field full"><p class="tiny muted" style="margin:0">' + rejNote + '</p></div></div>');
  };

  /* ---------- a member's own copy of a registered file ---------- */
  window.ocdaDriveCopy = function (id, then) {
    var doc = ocdaDocs.find(function (x) { return x.id === id }); if (!doc || !D()) return;
    return run(T('Opening document in ALSO…', 'Membuka dokumen di ALSO…'), function () {
      return D().getCopy(doc).then(function (got) {
        if (!got) return;
        var blob = new Blob([got.bytes], { type: got.file.mimeType || '' });
        return ocdaHash(blob).then(function (sha) {
          // The published copy of a stamped document carries the stamps and the record, so it is not the submitted file.
          if (doc.sha256 && sha !== doc.sha256 && !doc.publishedFileId) { toast(T('The file in Drive has changed since it was registered. Ask the owner to register it as a new revision.', 'File di Drive berubah sejak didaftarkan. Minta pemilik mendaftarkannya sebagai revisi baru.')); return }
          var rec = { id: doc.id, projectId: doc.projectId || '', title: doc.title, fileName: doc.fileName, type: doc.type, size: doc.size, revision: doc.revision, owner: doc.ownerName || '', ownerName: doc.ownerName || '', ownerUid: doc.ownerUid || '',
            createdAt: doc.createdAt || new Date().toISOString(), sha256: sha, shared: true, visibleTo: doc.visibleTo || [], fileLink: doc.fileLink || '', driveFileId: doc.driveFileId, blob: blob };
          return ocdaPutLocal(rec).then(function () { doc.blob = blob; doc.localCopy = true; rerender(); toast(T('Got your copy. Opening the document.', 'Salinan didapat. Membuka dokumen.')); if (then) return then(doc) });
        });
      });
    });
  };

  /* ---------- owner: one tap ---------- */
  window.ocdaDriveSetup = function () {
    markResume('setup');
    return run(T('Connecting Google Drive…', 'Menghubungkan Google Drive…'), function () {
      return D().setupFolder().then(function (r) { closeModal(); rerender(); toast(T('Project folder ready in your Google Drive. ', 'Folder proyek siap di Google Drive Anda. ') + sharedSummary(r)) });
    }).then(rerender);
  };
  window.ocdaDriveApply = function () {
    return run('', function () { return D().applyPending({ interactive: true }).then(function (r) { rerender(); toast(sharedSummary(r) || T('Sharing is up to date.', 'Pengaturan berbagi sudah terbaru.')); if (document.querySelector('.ocda-health')) ocdaDriveHealth() }) });
  };
  window.ocdaDriveSetupModal = function () {
    openModal(T('Project folder', 'Folder proyek'), '<div class="ocda-drive-setup"><p style="line-height:1.6;margin:0 0 12px">' + T('Approved project documents are kept in a dedicated folder in your Google Drive, <b>' + esc(folderName()) + '</b>, and shared with your team: Admins can edit, everyone else can view.', 'Dokumen proyek yang disetujui disimpan dalam folder khusus di Google Drive Anda, <b>' + esc(folderName()) + '</b>, dan dibagikan kepada tim: Admin dapat mengedit, anggota lainnya dapat melihat.') + '</p>' +
      '<p class="tiny muted" style="line-height:1.6;margin:0 0 14px">' + T('Google asks you once to allow ALSO. ALSO only sees the files it creates and the files you pick, nothing else in your Drive.', 'Google meminta izin Anda sekali. ALSO hanya melihat file yang dibuatnya dan file yang Anda pilih, tidak ada yang lain di Drive Anda.') + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-drive-setup onclick="ocdaDriveSetup()">' + T('Connect Google Drive', 'Hubungkan Google Drive') + '</button><button class="btn" onclick="ocdaDriveSkip()">' + T('Later', 'Nanti') + '</button></div></div>');
  };
  window.ocdaDriveSkip = function () { try { sessionStorage.setItem('also.folderSkip.' + ((window.alsoCurrentProject && window.alsoCurrentProject.id) || ''), '1') } catch (_) {} closeModal(); toast(T('You can create the project folder later from Documents.', 'Folder proyek dapat dibuat nanti dari Dokumen.')) };

  // After the project's Drive records load: a project that was just created gets its folder by itself when Drive was
  // connected while creating it; otherwise the owner sees the one-tap card. Waiting sharing changes are applied when
  // this tab is already connected to Drive (no Google window opens by itself).
  window.ocdaDriveAfterLoad = function () {
    var d = D(); if (!d || !d.configured()) return;
    var q = new URLSearchParams(location.search), pid = (window.alsoCurrentProject && window.alsoCurrentProject.id) || '';
    // Back from Google in the installed app: carry on with the step the tap was for.
    var back = ''; try { back = sessionStorage.getItem('also.drive.returned') || ''; sessionStorage.removeItem('also.drive.returned') } catch (_) {}
    if (back) {
      var what = takeResume();
      if (back !== 'ok' || !d.connected()) {
        if (back === 'wrong-account') { askSwitch(); rerender(); return }
        toast(back === 'not-granted' ? T('ALSO needs permission to use its own files in your Google Drive. Try again and tick the Drive box before you press Continue.', 'ALSO memerlukan izin untuk file miliknya di Google Drive Anda. Coba lagi dan centang kotak Drive sebelum menekan Lanjutkan.') : T('Google Drive didn\'t connect. Tap the button again.', 'Google Drive tidak terhubung. Tekan tombolnya sekali lagi.'));
        rerender();
        return;
      }
      if (what === 'setup' && isOwner() && !d.hasFolder()) { ocdaDriveSetup(); return }
      if (what === 'files') { if (typeof go === 'function') go('folders'); else rerender(); setTimeout(function () { if (typeof ocdaCdeRegisterModal === 'function') ocdaCdeRegisterModal(); ocdaDriveFiles(false) }, 0); return }
      if (what === 'health' && isMgr()) { rerender(); setTimeout(ocdaDriveHealth, 0); return }
      toast(T('Google Drive is connected. Tap the button again to continue.', 'Google Drive terhubung. Tekan tombolnya sekali lagi untuk melanjutkan.'));
    }
    if (isOwner() && !d.hasFolder()) {
      var fresh = q.get('setup') === 'folder';
      if (fresh) { var u = new URL(location.href); u.searchParams.delete('setup'); try { history.replaceState(null, '', u.toString()) } catch (_) {} }
      if (fresh && d.connected()) { run(T('Creating the project folder in your Google Drive…', 'Membuat folder proyek di Google Drive Anda…'), function () { return d.setupFolder().then(function (r) { rerender(); toast(T('Project folder ready in your Google Drive. ', 'Folder proyek siap di Google Drive Anda. ') + sharedSummary(r)) }) }); return }
      var k = 'also.folderSkip.' + pid; try { if (!fresh && sessionStorage.getItem(k)) { rerender(); return } sessionStorage.setItem(k, '1') } catch (_) {}
      if (!document.querySelector('#modal.show')) ocdaDriveSetupModal();
      return;
    }
    if (d.connected() && d.syncSubmissionSharing) d.syncSubmissionSharing().catch(function (e) { console.warn('ALSO Drive sharing:', e && e.code || e) });
    if (d.connected() && d.tidyFolders) d.tidyFolders().then(function (r) {
      if (r && (r.moved || r.migratedArchive || r.removedEmptyPublished || r.renamedProject)) {
        browserClearCache();
        rerender();
        if (r.renamedProject) toast(T('Project Google Drive folders renamed to match project name.', 'Folder Google Drive proyek otomatis diubah mengikuti nama proyek.'));
        else if (r.migratedArchive) toast(T('Moved Document Archive outside your project deliverables folder (- ARCHIVE).', 'Folder Arsip Dokumen dipindahkan ke luar folder proyek utama (- ARCHIVE).'));
        else if (r.moved) toast(T('Your ALSO folders are now in My Drive › ALSO › ALSO PROJECT ASSISTANT.', 'Folder ALSO Anda kini ada di My Drive › ALSO › ALSO PROJECT ASSISTANT.'));
      }
    }).catch(function (e) { console.warn('ALSO Drive tidy:', e && e.code || e) });
    if (isOwner() && d.connected() && (d.pendingAll ? d.pendingAll() : d.pending()).length) { d.applyPending().then(function (r) { if (r && r.done) toast(sharedSummary(r)); rerender() }).catch(function (e) { console.warn('ALSO Drive sharing:', e && e.code || e); rerender() }); return }
    rerender();
  };

  /* ---------- request access ---------- */
  window.ocdaDriveRequest = function () {
    var r = role(), can = r === 'admin' ? 'edit' : 'view';
    openModal(T('Request access to the project folder', 'Minta akses ke folder proyek'), '<div class="reportform"><div class="field full"><p class="tiny" style="line-height:1.6;margin:0">' + T('The project owner decides. You get a Google Drive email when access is given.', 'Pemilik proyek yang memutuskan. Anda menerima email Google Drive saat akses diberikan.') + '</p></div>' +
      '<div class="field full"><label>' + T('ACCESS', 'AKSES') + '</label><select id="ocdaReqWant"><option value="view"' + (can === 'view' ? ' selected' : '') + '>' + T('View the files', 'Melihat file') + '</option><option value="edit"' + (can === 'edit' ? ' selected' : '') + '>' + T('Edit (add and update files)', 'Mengedit (menambah dan memperbarui file)') + '</option></select></div>' +
      '<div class="field full"><label>' + T('NOTE FOR THE OWNER (OPTIONAL)', 'CATATAN UNTUK PEMILIK (OPSIONAL)') + '</label><input id="ocdaReqNote" maxlength="300" placeholder="' + T('e.g. Please share with my Google address name@gmail.com', 'contoh: Mohon bagikan ke alamat Google saya nama@gmail.com') + '"></div>' +
      '<div class="field full"><button class="btn primary" id="ocdaReqSend">' + T('Send request', 'Kirim permintaan') + '</button></div></div>');
    document.getElementById('ocdaReqSend').addEventListener('click', function () {
      var want = document.getElementById('ocdaReqWant').value, note = document.getElementById('ocdaReqNote').value.trim();
      run('', function () { return D().requestAccess(want, note).then(function () { closeModal(); rerender(); toast(T('Request sent. The project owner is told in their bell.', 'Permintaan terkirim. Pemilik proyek diberi tahu di loncengnya.')) }) });
    });
  };
  window.ocdaDriveDecide = function (uid, approve) {
    return run('', function () { return D().decide(uid, approve).then(function (r) { toast(approve ? (sharedSummary(r) || T('Approved.', 'Disetujui.')) : T('Declined.', 'Ditolak.')); ocdaDriveHealth() }) });
  };
  window.ocdaDriveDropEdit = function (uid) { return run('', function () { return D().removeEditOverride(uid).then(function () { toast(T('Edit access taken back.', 'Akses edit dicabut.')); ocdaDriveHealth() }) }) };

  /* ---------- folder health (Owner; Admins read) ---------- */
  var health = { folder: '', permissions: [], files: null };
  var STATUS = function (s) { return ({ ok: [T('OK', 'OK'), 'blue'], trashed: [T('In the Drive trash', 'Di tempat sampah Drive'), 'red'], deleted: [T('Deleted in Drive', 'Terhapus di Drive'), 'red'], moved: [T('Moved out of the folder', 'Dipindah keluar folder'), 'amber'], unknown: [T('Not checked yet', 'Belum diperiksa'), ''] })[s] || [T('Not checked yet', 'Belum diperiksa'), ''] };
  window.ocdaDriveStatusBadge = function (d) { if (!d || !d.driveFileId || !d.driveStatus || d.driveStatus === 'ok' || d.driveStatus === 'unknown') return ''; var s = STATUS(d.driveStatus); return ' ' + badge(s[0], s[1]) };
  function healthHTML() {
    var d = D(), f = d.folder() || {}, people = (window.alsoProjectMembers || []), acc = (d.state.access && d.state.access.people) || {}, pend = d.pending(), owner = isOwner(), me = (window.alsoCurrentUser || {}).email || '';
    var roleName = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' };
    var drv = { owner: T('Owner', 'Pemilik'), writer: T('Editor', 'Editor'), reader: T('Viewer', 'Viewer') };
    var html = '<div class="ocda-health">';
    var fs = health.folder;
    html += '<div style="margin:0 0 12px"><b>' + esc(f.folderName || '') + '</b> <span class="tiny muted">' + T('in the Google Drive of ', 'di Google Drive milik ') + esc(f.ownerEmail || '') + '</span> ' +
      (fs === 'ok' ? badge(T('Folder OK', 'Folder OK'), 'blue') : fs === 'trashed' ? badge(T('Folder is in the Drive trash', 'Folder di tempat sampah Drive'), 'red') : fs === 'missing' ? badge(T('Folder deleted', 'Folder terhapus'), 'red') : badge(T('Not checked', 'Belum diperiksa'), '')) + '</div>';
    if (fs === 'trashed') html += '<p class="tiny" style="color:var(--red)">' + T('Restore it from the Google Drive trash: open Google Drive, Trash, right-click the folder, Restore.', 'Pulihkan dari tempat sampah Google Drive: buka Google Drive, Sampah, klik kanan folder, Pulihkan.') + ' <a href="https://drive.google.com/drive/trash" target="_blank" rel="noopener noreferrer">' + T('Open the Drive trash', 'Buka sampah Drive') + ' ↗</a></p>';
    if (fs === 'missing' && owner) html += '<p class="tiny" style="color:var(--red)">' + T('The folder is no longer available in Google Drive. You can create a replacement and share it with the project team.', 'Folder tidak lagi tersedia di Google Drive. Anda dapat membuat folder pengganti dan membagikannya kepada tim proyek.') + ' <button class="btn primary" onclick="ocdaDriveRecreate()">' + T('Make a new project folder', 'Buat folder proyek baru') + '</button></p>';
    if (fs === 'unchecked' || !fs) html += '<p class="tiny muted">' + T('Connect Google Drive in this browser to check the folder.', 'Hubungkan Google Drive di browser ini untuk memeriksa folder.') + ' <button class="btn" onclick="ocdaDriveHealthConnect()">' + T('Connect Google Drive', 'Hubungkan Google Drive') + '</button></p>';
    if (isMgr() && pend.length) html += '<p class="tiny" style="color:var(--amber)">' + (pend.length === 1 ? T('1 sharing change is waiting.', '1 perubahan berbagi menunggu.') : T(pend.length + ' sharing changes are waiting.', pend.length + ' perubahan berbagi menunggu.')) + ' <button class="btn primary" onclick="ocdaDriveApply()">' + T('Apply now', 'Terapkan sekarang') + '</button></p>';
    // People
    html += '<h3 style="font-size:13px;margin:14px 0 6px">' + T('People', 'Orang') + '</h3><div style="overflow-x:auto"><table><thead><tr><th>' + T('PERSON', 'ORANG') + '</th><th>' + T('ALSO ROLE', 'PERAN ALSO') + '</th><th>' + T('GOOGLE DRIVE', 'GOOGLE DRIVE') + '</th><th></th></tr></thead><tbody>';
    var inProject = {};
    people.forEach(function (m) {
      var a = acc[m.uid] || {}, em = String(m.email || '').toLowerCase(); inProject[em] = 1;
      var drive = m.role === 'owner' ? badge(drv.owner, 'blue') : a.state === 'shared' ? badge(drv[a.role] || a.role, 'blue') + (a.override ? ' <span class="tiny muted">' + T('(edit approved)', '(edit disetujui)') + '</span>' : '') : a.state === 'needs-google-account' ? badge(T('No Google account for this email', 'Email ini tidak memiliki akun Google'), 'red') : a.state === 'failed' ? badge(T('Could not share; tries again', 'Gagal berbagi; dicoba lagi'), 'amber') : badge(T('Waiting', 'Menunggu'), 'amber');
      html += '<tr><td><b>' + esc(m.name || m.email) + '</b><div class="tiny muted">' + esc(m.email || '') + '</div></td><td>' + esc(roleName[m.role] || m.role) + '</td><td>' + drive + '</td><td>' + (owner && a.override ? '<button class="btn" onclick="ocdaDriveDropEdit(\'' + esc(m.uid) + '\')">' + T('Take back edit', 'Cabut edit') + '</button>' : '') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    var extra = (health.permissions || []).filter(function (p) { return p.type === 'user' && p.role !== 'owner' && p.emailAddress && !inProject[String(p.emailAddress).toLowerCase()] });
    if (extra.length) html += '<p class="tiny" style="color:var(--amber);margin:8px 0 0">' + T('Also has access in Google Drive but is not in this project: ', 'Juga memiliki akses di Google Drive tetapi tidak di proyek ini: ') + extra.map(function (p) { return esc(p.emailAddress) + ' (' + (drv[p.role] || p.role) + ')' }).join(', ') + '. ' + T('Remove them in Google Drive if they should not have it.', 'Hapus di Google Drive jika seharusnya tidak memiliki akses.') + '</p>';
    // Requests
    var reqs = d.requests();
    if (reqs.length) {
      html += '<h3 style="font-size:13px;margin:16px 0 6px">' + T('Access requests', 'Permintaan akses') + '</h3>';
      reqs.forEach(function (r) {
        html += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line)"><span style="flex:1 1 240px"><b>' + esc(r.name || r.email) + '</b> <span class="tiny muted">' + esc(r.email || '') + '</span><div class="tiny">' + (r.want === 'edit' ? T('Asks to edit', 'Meminta mengedit') : T('Asks to view', 'Meminta melihat')) + (r.note ? ': ' + esc(r.note) : '') + '</div></span>' +
          (r.state === 'pending' ? (owner ? '<button class="btn primary" onclick="ocdaDriveDecide(\'' + esc(r.uid) + '\',true)">' + T('Approve', 'Setujui') + '</button>' : '') : badge(r.state === 'approved' ? T('Approved', 'Disetujui') : T('Declined', 'Ditolak'), r.state === 'approved' ? 'blue' : '')) + '</div>';
      });
    }
    // Files
    var docs = (ocdaDocs || []).filter(function (x) { return x.driveFileId && !x.localOnly });
    html += '<h3 style="font-size:13px;margin:16px 0 6px">' + T('Registered files', 'File terdaftar') + '</h3>';
    if (!docs.length) html += '<p class="tiny muted">' + T('No files registered from the project folder yet.', 'Belum ada file terdaftar dari folder proyek.') + '</p>';
    else {
      html += '<div style="overflow-x:auto"><table><thead><tr><th>' + T('FILE', 'FILE') + '</th><th>REV.</th><th>' + T('IN DRIVE', 'DI DRIVE') + '</th><th>' + T('OWNED BY', 'DIMILIKI OLEH') + '</th></tr></thead><tbody>' + docs.map(function (x) {
        var s = STATUS(x.driveStatus || 'unknown'), notMine = x.publishedFileId && x.driveOwnerEmail && f.ownerEmail && x.driveOwnerEmail !== f.ownerEmail;
        return '<tr><td><b>' + esc(x.title) + '</b><div class="tiny muted">' + esc(x.fileName || '') + '</div></td><td>' + esc(x.revision || '00') + '</td><td>' + badge(s[0], s[1]) + '</td><td>' + esc(x.driveOwnerEmail || '—') + (notMine ? '<div class="tiny" style="color:var(--amber)">' + T('Uses this person\'s Drive storage. They can transfer ownership to you in Google Drive (Share, then Transfer ownership).', 'Memakai penyimpanan Drive orang ini. Mereka dapat mentransfer kepemilikan ke Anda di Google Drive (Bagikan, lalu Transfer kepemilikan).') + '</div>' : '') + '</td></tr>' }).join('') + '</tbody></table></div>' +
        '<p class="tiny muted" style="margin:8px 0 0">' + T('ALSO can only check files you registered or picked. Check all files selects everything in the folder once, so ALSO can check them all.', 'ALSO hanya dapat memeriksa file yang Anda daftarkan atau pilih. Periksa semua file memilih semua isi folder sekali, agar ALSO dapat memeriksa semuanya.') + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn" onclick="ocdaDriveCheck(false)">' + T('Check files again', 'Periksa file lagi') + '</button><button class="btn" data-drive-checkall onclick="ocdaDriveCheck(true)">' + T('Check all files', 'Periksa semua file') + '</button></div>';
    }
    return html + '</div>';
  }
  window.ocdaDriveHealth = function () {
    var d = D(); if (!d) return;
    openModal(T('Folder health', 'Kesehatan folder'), '<p class="tiny muted">' + T('Checking the project folder…', 'Memeriksa folder proyek…') + '</p>');
    var docs = (ocdaDocs || []).filter(function (x) { return x.driveFileId && !x.localOnly });
    return d.load().then(function () { return d.folderHealth() }).then(function (h) { health.folder = h.folder; health.permissions = h.permissions; return d.checkFiles(docs) })
      .then(function (res) { (res || []).forEach(function (r) { var x = ocdaDocs.find(function (y) { return y.id === r.id }); if (x && r.status !== 'unknown') { x.driveStatus = r.status; x.driveOwnerEmail = r.ownerEmail } }) })
      .catch(function (e) { console.error('ALSO folder health:', e); toast(errText(e)) })
      .then(function () { if (document.getElementById('modal').classList.contains('show')) openModal(T('Folder health', 'Kesehatan folder'), healthHTML()) });
  };
  window.ocdaDriveHealthConnect = function () { markResume('health'); return run('', function () { return D().connect().then(function () { return ocdaDriveHealth() }) }) };
  window.ocdaDriveCheck = function (all) {
    var docs = (ocdaDocs || []).filter(function (x) { return x.driveFileId && !x.localOnly });
    return run('', function () { return (all ? D().checkAll(docs) : (D().connected() ? D().checkFiles(docs) : D().connect().then(function () { return D().checkFiles(docs) }))).then(function () { return ocdaLoad() }).then(function () { ocdaDriveHealth() }) });
  };
  window.ocdaDriveRecreate = function () {
    if (!window.confirm(T('Make a new project folder in your Google Drive and share it with everyone again? Registered files keep their old links until they are added again.', 'Buat folder proyek baru di Google Drive Anda dan bagikan lagi ke semua orang? File terdaftar tetap dengan tautan lama sampai ditambahkan lagi.'))) return;
    return run('', function () { return D().recreateFolder().then(function (r) { toast(T('New project folder ready. ', 'Folder proyek baru siap. ') + sharedSummary(r)); ocdaDriveHealth() }) });
  };

  // Persistent project-wide Drive access alert. Restore it whenever navigation replaces #view.
  function syncWorkspaceAccessAlert() {
    var view = document.getElementById('view'), d = D();
    if (!view || !d || !d.state || !d.state.loaded || !d.accessSummary) return;
    var r = role(), summary = d.accessSummary(), existing = document.getElementById('ocdaWorkspaceAccessAlert');
    var html = '', id = (window.workspaceLanguage || 'en') === 'id';
    if (r === 'owner' || r === 'admin') {
      if (!summary.total) { if (existing) existing.remove(); return; }
      var title = id ? 'Akses Google Drive belum selesai' : 'Google Drive access needs attention';
      var detail = !summary.configured
        ? (id ? summary.total + ' anggota proyek belum memiliki akses folder Drive. Siapkan folder proyek untuk memulai.' : summary.total + ' project member(s) are not yet verified for the project Drive folder. Set up the project folder to begin.')
        : (id ? summary.total + ' anggota belum memiliki akses Drive terverifikasi.' : summary.total + ' project member(s) still do not have verified Drive access.');
      if (summary.blocked) detail += id ? ' ' + summary.blocked + ' perlu alamat Google yang valid.' : ' ' + summary.blocked + ' need a valid Google account address.';
      if (summary.revocations) detail += id ? ' Akses ' + summary.revocations + ' anggota yang dikeluarkan masih perlu dicabut.' : ' Drive access for ' + summary.revocations + ' removed member(s) still needs revocation.';
      html = '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
        '<div style="min-width:0;flex:1"><b style="display:block;margin-bottom:3px">' + title + '</b><span>' + detail + '</span>' +
        '<div style="font-size:11px;opacity:.82;margin-top:4px">' + (id ? 'Peringatan ini tetap tampil sampai izin Drive berhasil diverifikasi.' : 'This warning remains until the Drive permission is successfully verified.') + '</div></div>' +
        (r === 'owner' ? '<button type="button" class="btn primary" onclick="' + (!summary.configured ? 'ocdaDriveSetup()' : (summary.pending ? 'ocdaDriveApply()' : 'ocdaDriveHealth()')) + '">' + (!summary.configured ? (id ? 'Siapkan Drive' : 'Set up Drive') : (summary.pending ? (id ? 'Terapkan akses' : 'Apply access') : (id ? 'Periksa akses' : 'Check access'))) + '</button>' : '<span class="tiny muted">' + (id ? 'Menunggu tindakan Owner.' : 'Waiting for the Project Owner.') + '</span>') +
        '</div>';
    } else if (!d.myAccessVerified || !d.myAccessVerified()) {
      html = '<div><b style="display:block;margin-bottom:3px">' + (id ? 'Akses Google Drive belum terverifikasi' : 'Google Drive access is not yet verified') + '</b>' +
        (id ? 'Keanggotaan proyek Anda aktif, tetapi akses folder Drive masih menunggu tindakan atau verifikasi Owner.' : 'Your project membership is active, but access to the project Drive folder is still waiting for the Owner to authorise and verify it.') + '</div>';
    } else { if (existing) existing.remove(); return; }
    if (!existing) {
      existing = document.createElement('section');
      existing.id = 'ocdaWorkspaceAccessAlert';
      existing.setAttribute('role', 'status');
      existing.style.cssText = 'margin:0 0 12px;padding:12px 14px;border:1px solid #b98238;border-left:4px solid #e5aa55;border-radius:9px;background:#302516;color:#f8e6c8;font-size:12px;line-height:1.5';
      view.insertBefore(existing, view.firstChild);
    }
    if (existing.innerHTML !== html) existing.innerHTML = html;
  }
  window.addEventListener('also-drive-state', syncWorkspaceAccessAlert);
  var accessAlertView = document.getElementById('view');
  if (accessAlertView && window.MutationObserver) {
    var accessAlertSyncing = false;
    new MutationObserver(function () {
      if (accessAlertSyncing) return;
      accessAlertSyncing = true;
      Promise.resolve().then(function () { syncWorkspaceAccessAlert(); accessAlertSyncing = false; });
    }).observe(accessAlertView, { childList: true });
    syncWorkspaceAccessAlert();
  }
})();
