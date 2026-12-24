/* Questions about the catalogue: which products, categories and shops exist. */
import { basisOf, cur, entryStatus, isMeasured } from "./units.mjs";
import { store } from "./store.mjs";

/* what the user is looking at — never saved */
export var view = { screen: "compare", arg: "", address: "", filter: { q: "", cat: "", store: "" } };

export function storeKey(name) { return String(name || "").trim(); }

export function findProduct(id) { return store.state.products.filter(function (p) { return p.id === id; })[0]; }

/* union of categories in use and user-created ones that have no products yet */
export function categories() {
  var set = {};
  store.state.products.forEach(function (p) { if (p.category) set[p.category] = 1; });
  (store.state.categories || []).forEach(function (c) { if (c) set[c] = 1; });
  return Object.keys(set).sort();
}
export function categoryCounts() {
  var map = {};
  categories().forEach(function (c) { map[c] = 0; });
  store.state.products.forEach(function (p) { if (p.category) map[p.category] = (map[p.category] || 0) + 1; });
  return map;
}
/* categories that hold products, fullest first */
export function categoriesBySize() {
  var n = categoryCounts();
  return categories().filter(function (c) { return n[c]; }).sort(function (a, b) { return n[b] - n[a]; });
}
/* One product per name, app-wide. Two rows called "חזה עוף" are not just
   confusing: mergeInto keys on the name, so an import would silently fold them
   into one and lose prices. exceptId lets a product keep its own name on edit. */
/* Editing a product's category while a category view.filter is active used to make
   the card vanish with no explanation — the save had worked, but the product
   was now filtered out, which reads as "moving categories does nothing". */
export function filterHidesProduct(product) {
  if (!product) return false;
  if (view.filter.cat && product.category !== view.filter.cat) return true;
  if (view.filter.store && !product.entries.some(function (e) { return storeKey(e.storeName) === view.filter.store; })) return true;
  return false;
}

export function productNameTaken(name, exceptId) {
  var k = String(name || "").trim().toLowerCase();
  if (!k) return false;
  return store.state.products.some(function (p) {
    return p.id !== exceptId && String(p.name).trim().toLowerCase() === k;
  });
}
export function categoryExists(name) {
  return categories().some(function (c) { return c.toLowerCase() === name.toLowerCase(); });
}
export function storeNames() {
  var set = {};
  store.state.products.forEach(function (p) { p.entries.forEach(function (e) { if (e.storeName) set[storeKey(e.storeName)] = 1; }); });
  (store.state.stores || []).forEach(function (s) { if (s) set[s] = 1; });
  return Object.keys(set).sort();
}
export function storeCounts() {
  var map = {};
  storeNames().forEach(function (s) { map[s] = 0; });
  store.state.products.forEach(function (p) {
    p.entries.forEach(function (e) { var k = storeKey(e.storeName); map[k] = (map[k] || 0) + 1; });
  });
  return map;
}
export function storeExists(name) {
  return storeNames().some(function (s) { return s.toLowerCase() === name.toLowerCase(); });
}

/* every entry that still has no pack data, in display order */
export function incompleteEntries() {
  var out = [];
  store.state.products.forEach(function (p) {
    var b = basisOf(p);
    p.entries.forEach(function (e) { if (entryStatus(e, b) !== "ok") out.push({ product: p, entry: e }); });
  });
  return out;
}

/* Prices whose note says, as a statement of its own, that they are per kilo
   ("לקילו"), but whose pack was never filled in. A mention inside a longer
   remark ("רגיל 79.9 לקילו") does not count: there the price is something else. */
export function perKiloEntries() {
  var out = [];
  store.state.products.forEach(function (p) {
    if (basisOf(p).dim !== "mass") return;
    p.entries.forEach(function (e) {
      if (!isMeasured(cur(e)) && e.note.split("·").some(function (part) { return part.trim() === "לקילו"; })) out.push({ product: p, entry: e });
    });
  });
  return out;
}
export function applyPerKilo(list) {
  list.forEach(function (x) { var s = cur(x.entry); s.qty = 1; s.size = 1; s.unit = "kg"; });
}
