// Starter working-folder presets, folder signature codes, and blueprint helpers (assets/js/also-folder-templates.js).
// Run: node tests/folder-templates.test.mjs
import {
  FOLDER_CODE_RE,
  BLUEPRINT_MAX,
  FOLDER_PRESETS,
  PRESET_NAMES,
  presetFolders,
  normalizeFolderCode,
  makeFolderCode,
  cleanFolderPath,
  cleanBlueprint,
  stripFolderSignature,
  applyFolderSignature
} from '../assets/js/also-folder-templates.js';

let pass = 0, fail = 0;
const t = (n, c, extra = '') => { if (c) { pass++; console.log('PASS', n, extra) } else { fail++; console.log('FAIL', n, extra) } };

t('Indonesian construction role presets are available (Perencana, Kontraktor, Pengawas)',
  !!FOLDER_PRESETS['Construction — Design & Planning (Perencana)'] &&
  !!FOLDER_PRESETS['Construction — Contractor (Kontraktor)'] &&
  !!FOLDER_PRESETS['Construction — Supervision & MK (Pengawas)']);

t('Custom Project starts empty so Owner/Admin defines the institutional folder structure',
  Array.isArray(FOLDER_PRESETS['Custom Project'].folders) && presetFolders('Custom Project').length === 0);

t('every preset folder has a valid normalized folder code matching FOLDER_CODE_RE',
  PRESET_NAMES.every(name => presetFolders(name).every(f => f.path && FOLDER_CODE_RE.test(f.code))));

t('presetFolders returns defensive copies (editing does not mutate FOLDER_PRESETS)', (() => {
  const a = presetFolders('Software Development');
  a[0].code = 'HACK';
  return presetFolders('Software Development')[0].code !== 'HACK';
})());

t('normalizeFolderCode uppercases, cleans separators, and rejects invalid/short codes',
  normalizeFolderCode('ded str') === 'DED-STR' &&
  normalizeFolderCode('  rab_01  ') === 'RAB-01' &&
  normalizeFolderCode('a') === '' &&
  normalizeFolderCode('---') === '' &&
  normalizeFolderCode('ABCDEFGHIJKLMNOPQRST').length === 16);

t('makeFolderCode derives readable codes from nested paths',
  makeFolderCode('04. Gambar DED/Struktur') === 'DED-STRU' &&
  makeFolderCode('02. Shop Drawings') === 'SHOP' &&
  FOLDER_CODE_RE.test(makeFolderCode('04. Gambar DED/Struktur')),
  makeFolderCode('04. Gambar DED/Struktur') + ' | ' + makeFolderCode('02. Shop Drawings'));

t('makeFolderCode avoids colliding with ISO 19650 status prefixes (A1, B1, S4, CR)',
  !/^(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)$/.test(makeFolderCode('A1')) &&
  !/^(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)$/.test(makeFolderCode('S4')) &&
  !/^(?:S[0-7]|A[0-9]{1,2}|B[0-9]{1,2}|CR)$/.test(makeFolderCode('CR')));

t('cleanFolderPath normalizes slashes, trims whitespace, blocks traversal, and caps depth at 4',
  cleanFolderPath(' 04. Gambar DED \\ .. \\ Struktur / Zona A / Lantai 1 / Extra ') === '04. Gambar DED/Struktur/Zona A/Lantai 1' &&
  cleanFolderPath('../..') === '');

t('cleanBlueprint deduplicates paths case-insensitively, fills missing codes, and caps at BLUEPRINT_MAX', (() => {
  const list = cleanBlueprint([
    { path: '04. Gambar DED/Struktur', code: 'ded-str' },
    { path: '04. gambar ded/struktur', code: 'DUP' },
    { path: '05. RAB & Spektek', code: '' },
    { path: '../..', code: 'BAD' }
  ]);
  const big = cleanBlueprint(Array.from({ length: BLUEPRINT_MAX + 15 }, (_, i) => ({ path: `Folder ${i + 1}`, code: `F${String(i + 1).padStart(2, '0')}` })));
  return list.length === 2 && list[0].code === 'DED-STR' && FOLDER_CODE_RE.test(list[1].code) && big.length === BLUEPRINT_MAX;
})());

t('applyFolderSignature prefixes plain names and never duplicates when applied twice',
  applyFolderSignature('Foundation plan_P01.pdf', 'DED-STR') === 'DED-STR_Foundation plan_P01.pdf' &&
  applyFolderSignature('DED-STR_Foundation plan_P01.pdf', 'DED-STR') === 'DED-STR_Foundation plan_P01.pdf');

t('applyFolderSignature inserts the folder code after ISO 19650 stage prefixes (S4-AA, A1, B1)',
  applyFolderSignature('A1_Foundation plan_C01.pdf', 'DED-STR') === 'A1_DED-STR_Foundation plan_C01.pdf' &&
  applyFolderSignature('S4-AA_Foundation plan_P01.pdf', 'DED-STR') === 'S4-AA_DED-STR_Foundation plan_P01.pdf' &&
  applyFolderSignature('B1_DED-STR_Foundation plan_P01.pdf', 'DED-STR') === 'B1_DED-STR_Foundation plan_P01.pdf');

t('stripFolderSignature removes only the matching leading folder code',
  stripFolderSignature('DED-STR_Foundation plan', 'DED-STR') === 'Foundation plan' &&
  stripFolderSignature('DED-ARS_Foundation plan', 'DED-STR') === 'DED-ARS_Foundation plan');

console.log(`${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
