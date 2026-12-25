/* Data format: migrations, validation of anything read back in, and merging. */
import { UNITS, BASES, cur } from "./units.mjs";
import { uid, todayISO } from "./format.mjs";
import { sameKey } from "./names.mjs";

export var SCHEMA_VERSION = 6;

/* categories whose v1 prices were already per-kilo get a mass basis; rest default to count */
export var CAT_UNIT = { "בשר": "kg", "עוף": "kg", "דגים": "kg", "ירקות ופירות": "kg" };

export function migrateV1(v1) {
  var out = { version: SCHEMA_VERSION, products: [], categories: [], stores: [] };
  (v1 && v1.products || []).forEach(function (p) {
    var prod = {
      id: uid("p"), name: String(p.name || "ללא שם"), category: String(p.category || ""),
      defaultUnit: CAT_UNIT[p.category] || "unit", notes: "", entries: [],
      migratedFrom: p.id || null
    };
    (p.stores || []).forEach(function (s) {
      var hist = (Array.isArray(s.history) && s.history.length ? s.history : [{ price: s.currentPrice, date: s.lastUpdated }])
        .filter(function (h) { return isFinite(Number(h.price)); })
        .map(function (h) { return { qty: null, size: null, unit: null, price: Number(h.price), isSale: false, date: h.date || todayISO(), regularPrice: null }; });
      if (!hist.length) return;
      prod.entries.push({
        id: uid("e"), storeName: String(s.storeName || "?"), note: String(s.note || ""),
        migratedFrom: s.id || null, history: hist
      });
    });
    if (prod.entries.length) out.products.push(prod);
  });
  return out;
}

/* v2 → v3 adds nothing but the categories list; kept explicit so the version
   number and the shape it implies never drift apart. */
export function migrateV2toV3(s) {
  if (!s || Number(s.version) >= 3) return s;
  s.version = 3;
  if (!Array.isArray(s.categories)) s.categories = [];
  return s;
}
/* v3 → v4 adds the shopping-list flag; absent means false. */
export function migrateV3toV4(s) {
  if (!s || Number(s.version) >= 4) return s;
  s.version = 4;
  (s.products || []).forEach(function (p) { if (typeof p.needed !== "boolean") p.needed = false; });
  return s;
}

/* v4 → v5 adds the user-managed shop list; absent means "derive from entries". */
export function migrateV4toV5(s) {
  if (!s || Number(s.version) >= 5) return s;
  s.version = 5;
  if (!Array.isArray(s.stores)) s.stores = [];
  return s;
}
/* v5 → v6: a sale snapshot may carry the shelf's regular price. Speaks the
   SOURCE version's keys explicitly (fastTracker lesson 12) — never iterates a
   current constant, so a later rename cannot silently drop a field here. */
export var V5_SNAPSHOT_KEYS = ["qty", "size", "unit", "price", "isSale", "date"];
export function migrateV5toV6(s) {
  if (!s || Number(s.version) >= 6) return s;
  s.version = 6;
  (s.products || []).forEach(function (p) {
    (p.entries || []).forEach(function (e) {
      (e.history || []).forEach(function (h) {
        var next = {};
        V5_SNAPSHOT_KEYS.forEach(function (k) { next[k] = h[k]; });
        next.regularPrice = null;
        for (var k in next) h[k] = next[k];
      });
    });
  });
  return s;
}

export function normalizeState(p) {
  var out = { version: SCHEMA_VERSION, products: [], categories: [], stores: [] };
  var v = Number(p && p.version);
  if (v && v !== 2 && v !== 3 && v !== 4 && v !== 5 && v !== 6) return out; /* unknown schema — refuse rather than guess */
  migrateV2toV3(p);
  migrateV3toV4(p);
  migrateV4toV5(p);
  migrateV5toV6(p);
  if (Array.isArray(p.categories)) {
    p.categories.forEach(function (c) {
      c = String(c || "").trim();
      if (c && out.categories.indexOf(c) === -1) out.categories.push(c);
    });
    out.categories.sort();
  }
  if (Array.isArray(p.stores)) {
    p.stores.forEach(function (c) {
      c = String(c || "").trim();
      if (c && out.stores.indexOf(c) === -1) out.stores.push(c);
    });
    out.stores.sort();
  }
  (p.products || []).forEach(function (pr) {
    if (!pr || !pr.name) return;
    var prod = {
      id: pr.id || uid("p"), name: String(pr.name), category: String(pr.category || ""),
      defaultUnit: BASES[pr.defaultUnit] ? pr.defaultUnit : "unit",
      notes: String(pr.notes || ""), migratedFrom: pr.migratedFrom || null,
      needed: !!pr.needed, entries: []
    };
    (pr.entries || []).forEach(function (e) {
      var hist = (e.history || []).filter(function (h) { return h && isFinite(Number(h.price)) && Number(h.price) >= 0; })
        .map(function (h) {
          return {
            qty: isFinite(Number(h.qty)) && Number(h.qty) > 0 ? Number(h.qty) : null,
            size: isFinite(Number(h.size)) && Number(h.size) > 0 ? Number(h.size) : null,
            unit: UNITS[h.unit] ? h.unit : null,
            price: Number(h.price), isSale: !!h.isSale, date: String(h.date || todayISO()),
            regularPrice: isFinite(Number(h.regularPrice)) && Number(h.regularPrice) > 0 ? Number(h.regularPrice) : null
          };
        });
      if (!hist.length) return;
      prod.entries.push({ id: e.id || uid("e"), storeName: String(e.storeName || "?"), note: String(e.note || ""), migratedFrom: e.migratedFrom || null, history: hist });
    });
    out.products.push(prod);
  });
  return out;
}

export function validateImport(text) {
  var parsed;
  try { parsed = JSON.parse(text); } catch (e) { return { error: "הקובץ אינו JSON תקין." }; }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.products)) return { error: "מבנה קובץ לא מוכר — חסרה רשימת products." };
  if (!parsed.products.length) return { error: "הקובץ אינו מכיל מוצרים." };
  var isV1 = parsed.products.some(function (p) { return Array.isArray(p.stores); });
  var next = isV1 ? migrateV1(parsed) : normalizeState(parsed);
  if (!next.products.length) return { error: "לא נמצאו רשומות תקינות בקובץ." };
  return { data: next, isV1: isV1 };
}
/* pack fields are part of the identity: the same store/date/price can be two
   genuinely different pack sizes, and a re-import after a price edit must not
   collapse onto the old row. */
export function entryKey(prodName, e) {
  var s = cur(e);
  return [prodName, e.storeName, s.date, s.price, s.qty, s.size, s.unit].join("|");
}
export function mergeInto(base, incoming) {
  var byName = {};
  if (!Array.isArray(base.categories)) base.categories = [];
  (incoming.categories || []).forEach(function (c) {
    if (c && base.categories.indexOf(c) === -1) base.categories.push(c);
  });
  base.categories.sort();
  if (!Array.isArray(base.stores)) base.stores = [];
  (incoming.stores || []).forEach(function (s) {
    if (s && base.stores.indexOf(s) === -1) base.stores.push(s);
  });
  base.stores.sort();
  base.products.forEach(function (p) { var k = sameKey(p.name); if (!byName[k]) byName[k] = p; });
  incoming.products.forEach(function (ip) {
    var k = sameKey(ip.name), target = base.products.filter(function (p) { return p.name === ip.name; })[0] || byName[k];
    if (!target) { base.products.push(ip); byName[k] = ip; return; }
    var seen = {};
    target.entries.forEach(function (e) { seen[entryKey(target.name, e)] = 1; });
    ip.entries.forEach(function (e) { if (!seen[entryKey(target.name, e)]) target.entries.push(e); });
    if (!target.notes && ip.notes) target.notes = ip.notes;
  });
  return base;
}
