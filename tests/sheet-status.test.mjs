// Per-sheet review rules (assets/js/also-sheet-status.js): every row of the plan's status tables, revision codes and
// names, sheet matching and carry-over, legacy entries, changed areas. Owner's plan approved 2026-12-25 06:19 Jakarta.
// No installs. Run: node tests/sheet-status.test.mjs
import * as S from '../assets/js/also-sheet-status.js';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n) } else { fail++; console.log('FAIL', n, extra) } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const st = (pageIndex, type, stage, at = '2026-12-26T01:00:00Z', extra = {}) => ({ id: 'm' + pageIndex + type + at, pageIndex, type, stage, uid: stage, by: stage === 'admin' ? 'HT' : 'AR', at, ...extra });
const rows = (n, stamps, more = {}) => S.resolveSheets({ pageCount: n, entry: { status: 'shared', sheets: Array.from({ length: n }, (_, i) => ({ k: 's' + i, p: i, l: 'S-10' + i, fp: '', cls: '' })) }, stamps, ...more });

// ---- stages and who decides ----
t('REVIEWED is the Admin\'s, APPROVED and APPROVED AS NOTED the Owner\'s', S.stageOf('reviewed') === 'admin' && S.stageOf('approved') === 'owner' && S.stageOf('approved_as_noted', 'admin') === 'owner');
t('REVISE AND RESUBMIT and REJECTED belong to the placer\'s role', S.stageOf('rejected', 'admin') === 'admin' && S.stageOf('revise_resubmit', 'owner') === 'owner' && S.stageOf('rejected', 'contributor') === '');
t('Admin decisions: REVIEWED, REVISE AND RESUBMIT, REJECTED', eq(S.decisionsFor('admin'), ['reviewed', 'revise_resubmit', 'rejected']));
t('Owner decisions: APPROVED, APPROVED AS NOTED, REVISE AND RESUBMIT, REJECTED', eq(S.decisionsFor('owner'), ['approved', 'approved_as_noted', 'revise_resubmit', 'rejected']));
t('Contributors, Members and Viewers make no sheet decisions', !S.decisionsFor('contributor').length && !S.decisionsFor('member').length && !S.decisionsFor('viewer').length);
t('DRAFT, FOR REVIEW, UNDER REVIEW, FOR CONSTRUCTION and SUPERSEDED are document marks, not decisions', ['draft', 'for_review', 'under_review', 'for_construction', 'superseded'].every(x => !S.isDecision(x)));

// ---- Admin closes review ----
let r = rows(3, [st(0, 'reviewed', 'admin'), st(1, 'reviewed', 'admin')]);
t('Admin: a sheet without a decision keeps Close review away', S.closeResult('admin', r).result === 'incomplete' && S.closeResult('admin', r).open === 1);
r = rows(3, [0, 1, 2].map(i => st(i, 'reviewed', 'admin')));
t('Admin: all REVIEWED -> passed to the Owner (S4)', S.closeResult('admin', r).result === 'reviewed');
r = rows(3, [st(0, 'reviewed', 'admin'), st(1, 'revise_resubmit', 'admin'), st(2, 'reviewed', 'admin')]);
t('Admin: any REVISE AND RESUBMIT -> returned to the Contributor', S.closeResult('admin', r).result === 'returned' && S.closeResult('admin', r).returned === 1);
r = rows(2, [st(0, 'rejected', 'admin'), st(1, 'reviewed', 'admin')]);
t('Admin: any REJECTED -> returned', S.closeResult('admin', r).result === 'returned');
t('Admin: the REVIEWED sheets keep their decision when it is returned', S.closedSheets(r, [], 'P01')[1].ad === 'reviewed' && S.closedSheets(r, [], 'P01')[0].ad === 'rejected');

// ---- Owner closes review ----
r = rows(3, [0, 1, 2].map(i => st(i, 'reviewed', 'admin')).concat([st(0, 'approved', 'owner', '2026-12-27T01:00:00Z'), st(1, 'approved_as_noted', 'owner', '2026-12-27T01:00:00Z')]));
t('Owner: a sheet with only the Admin\'s REVIEWED still needs the Owner', S.closeResult('owner', r).result === 'incomplete' && S.closeResult('owner', r).open === 1);
r = rows(3, [st(0, 'approved', 'owner'), st(1, 'approved_as_noted', 'owner'), st(2, 'approved', 'owner')]);
t('Owner: all APPROVED or APPROVED AS NOTED -> A1', S.closeResult('owner', r).result === 'published' && S.closeResult('owner', r).approved === 3);
r = rows(3, [st(0, 'approved', 'owner'), st(1, 'revise_resubmit', 'owner'), st(2, 'approved', 'owner')]);
t('Owner: some approved, the rest REVISE AND RESUBMIT, none REJECTED -> B1 (partial sign-off)', S.closeResult('owner', r).result === 'partial' && S.closeResult('owner', r).approved === 2);
r = rows(3, [st(0, 'approved', 'owner'), st(1, 'rejected', 'owner'), st(2, 'revise_resubmit', 'owner')]);
t('Owner: any REJECTED -> returned (no B1, decision 1)', S.closeResult('owner', r).result === 'returned');
r = rows(2, [st(0, 'revise_resubmit', 'owner'), st(1, 'revise_resubmit', 'owner')]);
t('Owner: nothing approved -> returned (a B1 with no approved sheet means nothing)', S.closeResult('owner', r).result === 'returned');
r = rows(2, [st(0, 'approved', 'owner'), st(1, 'approved', 'owner')]);
t('Owner: may approve without the Admin\'s review (the record shows it as skipped)', S.closeResult('owner', r).result === 'published' && !r[0].admin);
t('Owner: approved sheets get the revision they were first approved in', S.closedSheets(r, [], 'C01')[0].rv === 'C01');

// ---- two reviewers on one sheet: the later decision wins, both stay in the record ----
r = rows(1, [st(0, 'revise_resubmit', 'admin', '2026-12-26T01:00:00Z'), st(0, 'reviewed', 'admin', '2026-12-26T02:00:00Z', { id: 'later' })]);
t('the later decision of a stage on the same sheet wins', r[0].admin.d === 'reviewed' && r[0].admin.id === 'later');
// ---- legacy stamps (before this build) apply to the whole document ----
r = rows(3, [st(0, 'rejected', 'admin', '2026-12-26T01:00:00Z', { legacy: true })]);
t('a REJECTED stamp from before this build counts on every sheet', r.every(x => x.admin && x.admin.d === 'rejected'));

// ---- revision codes (decision 3) ----
t('first submission is P01, with no approval yet', eq(S.nextSubmission(null), { pNo: 1, cNo: 0, revCode: 'P01' }));
t('a resubmission takes the next P number', eq(S.nextSubmission({ revCode: 'P01', pNo: 1, cNo: 0 }), { pNo: 2, cNo: 0, revCode: 'P02' }));
t('the first approval is C01, numbers never reset', eq(S.approvalRevision({ revCode: 'P03', pNo: 3, cNo: 0 }), { pNo: 3, cNo: 1, revCode: 'C01' }));
t('a small change after A1 C01 is P04 (next P, Part C step 18), then C02', eq(S.nextSubmission({ revCode: 'C01', pNo: 3, cNo: 1 }), { pNo: 4, cNo: 1, revCode: 'P04' }) && S.approvalRevision({ revCode: 'P04', pNo: 4, cNo: 1 }).revCode === 'C02');
t('old entries: "Rev. 00" counts as P01, "Rev. 02" as P02, the next submission continues from there', S.revOf({ revision: '00' }).revCode === 'P01' && S.nextSubmission({ revision: '02' }).revCode === 'P03');
t('old approved entries count as C01', S.revOf({ revision: '00', status: 'published' }).revCode === 'C01' && S.nextSubmission({ revision: '00', status: 'published' }).revCode === 'P02');
t('three digits after 99', S.pCode(100) === 'P100');

// ---- names (decision 2) ----
t('submission: Denah Pondasi_P01.pdf', S.revName('Denah Pondasi.pdf', { rev: 'P01' }) === 'Denah Pondasi_P01.pdf');
t('Admin passes it on: S4-HT_Denah Pondasi_P01.pdf', S.revName('Denah Pondasi_P01.pdf', { prefix: 'S4', initials: 'HT', rev: 'P01' }) === 'S4-HT_Denah Pondasi_P01.pdf');
t('partial sign-off: B1_Denah Pondasi_P02.pdf', S.revName('Denah Pondasi_P02.pdf', { prefix: 'B1', rev: 'P02', ext: '.pdf' }) === 'B1_Denah Pondasi_P02.pdf');
t('approval: A1_Denah Pondasi_C01.pdf (an S4 name is read back to its plain name)', S.revName('S4-HT_Denah Pondasi_P03.pdf', { prefix: 'A1', rev: 'C01', ext: '.pdf' }) === 'A1_Denah Pondasi_C01.pdf');
t('a code the author typed (_Rev03) is left alone; ALSO adds its own after it', S.revName('Denah_Rev03.pdf', { rev: 'P02' }) === 'Denah_Rev03_P02.pdf');
t('the Lifecycle Record follows the same pattern', S.recordFileName('Denah Pondasi.pdf', { prefix: 'A1', rev: 'C01' }) === 'A1_Denah Pondasi_C01 - Lifecycle Record.pdf');
t('a picture keeps its own extension until it is published as PDF', S.revName('site photo.JPG', { rev: 'P01' }) === 'site photo_P01.JPG' && S.revName('site photo_P01.JPG', { prefix: 'A1', rev: 'C01', ext: '.pdf' }) === 'A1_site photo_C01.pdf');

// ---- matching to the previous revision (decision 4) ----
const fp = c => c.repeat(64).slice(0, 64);
const old = [{ k: 'a', p: 0, l: 'S-101 Key plan', fp: fp('1') }, { k: 'b', p: 1, l: 'S-102 Denah', fp: fp('2') }, { k: 'c', p: 2, l: 'S-103 Detail', fp: fp('3') }];
let m = S.matchSheets([{ fp: fp('2'), label: 'S-102 Denah' }, { fp: fp('1'), label: 'S-101 Key plan' }, { fp: fp('9'), label: 'S-103 Detail' }], old);
t('sheets moved to another page are matched by fingerprint, not page number', m.pages[0].of === 'b' && m.pages[0].cls === 'unchanged' && m.pages[1].of === 'a');
t('a changed sheet is matched by its label', m.pages[2].of === 'c' && m.pages[2].cls === 'changed');
m = S.matchSheets([{ fp: fp('1'), label: 'S-101 Key plan' }, { fp: fp('8'), label: '' }, { fp: fp('7'), label: 'S-104 New' }, { fp: fp('6'), label: 'S-105 New' }], old);
t('no fingerprint or label: matched by page position (changed)', m.pages[1].of === 'b' && m.pages[1].cls === 'changed');
t('a page with no match is New', m.pages[3].cls === 'new' && !m.pages[3].of);
t('page 3 matches the old page 3 by position', m.pages[2].of === 'c');
m = S.matchSheets([{ fp: fp('1'), label: 'S-101 Key plan' }], old);
t('old sheets with no match are listed as removed', eq(m.removed.map(x => x.k), ['b', 'c']));
m = S.matchSheets([{ fp: fp('a'), label: 'x' }, { fp: fp('b'), label: 'y' }, { fp: fp('c'), label: 'z' }], old);
t('a scanned set (every page different) is flagged: carry-over could not be used', m.allChanged && m.pages.every(p => p.cls === 'changed'));
m = S.matchSheets([{ fp: fp('2'), label: 'A' }, { fp: fp('2'), label: 'B' }], [{ k: 'b', p: 0, l: 'A', fp: fp('2') }]);
t('one old sheet is matched once (a split sheet: the second part is New)', m.pages[0].of === 'b' && m.pages[1].cls === 'new');
let rnd = 0; const fake = () => (rnd += 0.1) % 1;
const built = S.buildSheets([{ fp: fp('1'), label: 'S-101 Key plan' }, { fp: fp('8'), label: 'S-104', chg: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } }], S.matchSheets([{ fp: fp('1'), label: 'S-101 Key plan' }, { fp: fp('8'), label: 'S-104' }], old.slice(0, 1)), old.slice(0, 1), fake);
t('a matched sheet keeps its key; a new one gets its own', built[0].k === 'a' && built[0].cls === 'unchanged' && built[1].k !== 'a' && /^s-/.test(built[1].k) && built[1].cls === 'new');
t('the sheet list carries no decisions (they come from the previous entry when the review opens)', !('ad' in built[0]) && !('od' in built[0]));
t('the changed area is kept with the sheet', built[1].chg && built[1].chg.w === 0.3);

// ---- carry-over classes (decision 4 table) ----
const prev = { revCode: 'P02', pNo: 2, cNo: 0, status: 'partial', sheets: [
  { k: 'a', p: 0, l: 'S-101', fp: fp('1'), ad: 'reviewed', ab: 'HT', od: 'approved', ob: 'AR', ot: '2026-12-27', rv: 'P02' },
  { k: 'b', p: 1, l: 'S-102', fp: fp('2'), ad: 'reviewed', ab: 'HT' },
  { k: 'c', p: 2, l: 'S-103', fp: fp('3'), ad: 'reviewed', od: 'revise_resubmit' },
  { k: 'd', p: 3, l: 'S-104', fp: fp('4'), ad: 'reviewed', od: 'approved' }] };
const entry = { status: 'shared', revCode: 'P03', pNo: 3, sheets: [
  { k: 'a', p: 0, l: 'S-101', cls: 'unchanged', of: 'a' }, { k: 'b', p: 1, l: 'S-102', cls: 'unchanged', of: 'b' },
  { k: 'c', p: 2, l: 'S-103', cls: 'unchanged', of: 'c' }, { k: 'd', p: 3, l: 'S-104', cls: 'changed', of: 'd', chg: { x: 0, y: 0, w: .5, h: .5 } }, { k: 'e', p: 4, l: 'S-105', cls: 'new' }] };
r = S.resolveSheets({ pageCount: 5, entry, prev });
t('unchanged, previously approved -> Approved, carried from P02', r[0].owner && r[0].owner.d === 'approved' && r[0].owner.carried && r[0].owner.from === 'P02');
t('unchanged, previously REVIEWED only -> REVIEWED carried, the Owner still decides', r[1].admin && r[1].admin.carried && !r[1].owner);
t('unchanged, previously returned -> Open, flagged "not changed since it was returned"', !r[2].admin && !r[2].owner && r[2].nc);
t('changed -> Open, with its changed area', !r[3].admin && !r[3].owner && r[3].chg && r[3].cls === 'changed');
t('new -> Open', !r[4].admin && !r[4].owner && r[4].cls === 'new');
t('Admin: carried approvals count as done; the open and changed sheets do not', S.closeResult('admin', r).open === 3);
r = S.resolveSheets({ pageCount: 5, entry, prev, reopen: { admin: ['a'] } });
t('a reviewer can reopen a carried sheet', !r[0].owner && !r[0].admin);
r = S.resolveSheets({ pageCount: 5, entry, prev, stamps: [st(0, 'revise_resubmit', 'owner')] });
t('a new stamp on a carried sheet replaces the carried decision', r[0].owner.d === 'revise_resubmit' && !r[0].owner.carried);
r = S.resolveSheets({ pageCount: 5, entry, prev, stamps: [1, 2, 3, 4].map(i => st(i, 'approved', 'owner')) });
t('small change after approval: only changed sheets need stamps, then A1', S.closeResult('owner', r).result === 'published');
const cs = S.closedSheets(r, entry.sheets, 'C01');
t('closed sheets keep "carried from" and the revision each was first approved in', cs[0].from === 'P02' && cs[0].rv === 'P02' && cs[3].rv === 'C01' && !cs[3].from);

// ---- legacy entries (decision 5) ----
t('old submitted entry: every page open', S.upgradedSheets({ status: 'shared' }, 3).every(s => !s.ad && !s.od));
t('old S4 entry: every page REVIEWED', S.upgradedSheets({ status: 'reviewed' }, 2).every(s => s.ad === 'reviewed'));
t('old A1 entry: every page APPROVED, C01', S.upgradedSheets({ status: 'published' }, 2).every(s => s.od === 'approved' && s.rv === 'C01'));
r = S.resolveSheets({ pageCount: 2, entry: { status: 'shared', sheets: [{ k: 'p1', p: 0, cls: 'unchanged', of: 'p1' }, { k: 'p2', p: 1, cls: 'changed', of: 'p2' }] }, prev: { status: 'published', revision: '00' } });
t('a resubmission of an old A1 carries the approval of its unchanged pages', r[0].owner && r[0].owner.d === 'approved' && r[0].owner.from === 'C01' && !r[1].owner);
t('summary: 12 of 14 sheets approved', (() => { const s = S.sheetSummary({ sheets: Array.from({ length: 14 }, (_, i) => ({ k: 'x' + i, od: i < 12 ? 'approved' : 'revise_resubmit' })) }); return s.total === 14 && s.approved === 12 && s.returned === 2 })());
const lr = S.lifecycleRows(S.resolveSheets({ pageCount: 5, entry, prev }), { revCode: 'P03' });
t('Lifecycle Record sheet table: sheet, label, first approved, Admin, Owner, carried', eq(lr[0], ['1', 'S-101', 'P02', 'REVIEWED, HT', 'APPROVED, AR, 2026-12-27', 'Yes, from P02']) && lr[4][5] === 'No');

// ---- changed area and fingerprints ----
const W = 100, H = 50, a = new Uint8Array(W * H).fill(255), b = new Uint8Array(W * H).fill(255);
t('identical drawings: no changed area', S.diffBox(a, b, W, H) === null);
for (let y = 10; y < 20; y++) for (let x = 60; x < 70; x++) b[y * W + x] = 0;
const box = S.diffBox(a, b, W, H);
t('a changed area is boxed (with a small margin)', box && box.x < 0.6 && box.x + box.w > 0.69 && box.y < 0.2 && box.y + box.h > 0.38 && box.w < 0.2);
t('a different page size counts as the whole sheet changed', eq(S.diffBox(a, new Uint8Array(10), W, H), { x: 0, y: 0, w: 1, h: 1 }));
t('greyscale: see-through pixels show white paper', eq(Array.from(S.greyFrom(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255]))), [0, 255, 255]));
t('fingerprint scale: about 72 dpi, at most 1600 px on the long side', S.fpScale(595, 842) === 1 && Math.round(S.fpScale(2384, 1684) * 2384) === 1600);
t('sheet label: the first text with two letters or digits', S.firstLabel([{ str: ' ' }, { str: '-' }, { str: 'S-102  Denah  Pondasi' }]) === 'S-102 Denah Pondasi');

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
