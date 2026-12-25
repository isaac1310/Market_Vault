/* Everything that touches localStorage. The keys and the saved format are the
   ones v7.0 used — changing either would strand the data on people's phones. */
import { ageDays, todayISO } from "./format.mjs";
import { SEED_V1 } from "./seed.mjs";
import { SCHEMA_VERSION, migrateV1, normalizeState } from "./schema.mjs";

export var KEY_V2 = "priceTracker.v2";
export var KEY_V1 = "priceTracker.v1";
export var KEY_BACKUP = "priceTracker.v2.backup";
export var KEY_CORRUPT = "priceTracker.v2.corrupt";
/* Device preferences: outside the state, so export and import never carry them. */
export var KEY_SHOP = "priceTracker.shop";
export var KEY_CALC = "priceTracker.calc";
export var KEY_EXPORTED = "priceTracker.lastExport";
export var BACKUP_NAG_DAYS = 30;

export var store = {
  state: { version: SCHEMA_VERSION, products: [], categories: [], stores: [] },
  saveFailed: false, /* the last save of the catalogue did not reach the device */
  note: "",          /* something the user should know about their data */
  undo: null         /* one level, in memory only */
};

export function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
export function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

/* told after every save, except the ones that bring in the family's prices */
var onSave = function () {};
export function watchSaves(fn) { onSave = fn; }
/* Returns whether it worked. Callers must not announce "saved" on false. */
export function save(quiet) {
  var ok = lsSet(KEY_V2, JSON.stringify(store.state));
  store.saveFailed = !ok;
  if (!quiet) onSave();
  return ok;
}

export function load() {
  var raw = lsGet(KEY_V2);
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.products)) throw new Error("bad shape");
      var version = Number(parsed.version); /* read first: migrations change it */
      if (version > SCHEMA_VERSION) throw new Error("newer schema");
      store.state = normalizeState(parsed);
      if (version !== SCHEMA_VERSION) save();
      return;
    } catch (e) {
      store.note = "לא הצלחנו לקרוא את הנתונים השמורים, ולכן נטענה רשימה התחלתית. עותק של הנתונים המקוריים נשמר במכשיר.";
      lsSet(KEY_CORRUPT, raw);
    }
  }
  try {
    var v1 = JSON.parse(lsGet(KEY_V1) || "null");
    if (v1 && Array.isArray(v1.products) && v1.products.length) {
      store.state = migrateV1(v1); save(); return;
    }
  } catch (e) { /* unreadable v1: fall through to the seed */ }
  store.state = migrateV1(SEED_V1);
  save();
}

/* ---------- the shop you are standing in ---------- */
export function currentShop() { return (lsGet(KEY_SHOP) || "").trim(); }
export function setCurrentShop(name) { lsSet(KEY_SHOP, name || ""); }

/* ---------- backups: the data lives on one device, so ask for a copy ---------- */
export function lastExportDate() {
  var v = lsGet(KEY_EXPORTED);
  return /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
}
export function markExported() { lsSet(KEY_EXPORTED, todayISO()); }
export function backupOverdue() {
  if (!store.state.products.length) return false;
  var d = ageDays(lastExportDate());
  return d === null || d > BACKUP_NAG_DAYS;
}
