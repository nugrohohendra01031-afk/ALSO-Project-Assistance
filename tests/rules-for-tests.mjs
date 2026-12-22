// Firestore rules as the tests load them.
// The app's own rule tests check the app as it works when it is open, so they run with the
// maintenance pause (firestore.rules, maintenanceOn()) switched off. tests/maintenance-switch.test.mjs
// checks the rules exactly as written, pause included.
import { readFileSync } from 'fs';
export const MAINTENANCE_ON = 'function maintenanceOn() { return true; }';
export const MAINTENANCE_OFF = 'function maintenanceOn() { return false; }';
export function rulesAsWritten() { return readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'); }
export function openRules() { return rulesAsWritten().replace(MAINTENANCE_ON, MAINTENANCE_OFF); }
