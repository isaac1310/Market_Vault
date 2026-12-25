/* Questions about the catalogue: which products, departments and shops exist. */
import { basisOf, cur, entryStatus, isMeasured } from "./units.mjs";
import { store } from "./store.mjs";
import { EXTRA_DEPTS, OTHER_DEPT } from "./departments.mjs";
import { allLists, copiesOf, generalItems, deptNames, deptOf, family, itemsIn, knownDept, nameKey, noteOf, notesOf } from "./family.mjs";
import { closeNames, sameKey, sameName } from "./names.mjs";

/* what the user is looking at — never saved */
export var view = { screen: "stores", arg: "", address: "", filter: { q: "", dept: "", store: "" } };

export function storeKey(name) { return String(name || "").trim(); }

export function findProduct(id) { return store.state.products.filter(function (p) { return p.id === id; })[0]; }

/* ---------- departments ----------
   One for each product, everywhere. The family's lists decide; for a product
   they do not know it comes from the category saved with its price, which is
   never rewritten by itself, so older versions and backups keep reading it. */
export function deptOfProduct(p) {
  var copy = copiesOf(family.data, p.name)[0], saved = p.category;
  if (copy) return knownDept(family.data, copy.cat);
  if (saved === OTHER_DEPT) return saved;
  if (family.status !== "ready" && EXTRA_DEPTS.some(function (x) { return x.name === saved; })) return saved; /* signed out */
  return deptOf(family.data, p.name, saved);
}
/* departments that hold products with prices, fullest first */
/* the ones with prices first, the most used on top, then the rest of the family's */
export function deptsBySize() {
  var n = {};
  store.state.products.forEach(function (p) { var d = deptOfProduct(p); n[d] = (n[d] || 0) + 1; });
  return deptNames(family.data).concat(Object.keys(n)).filter(function (d, i, all) { return all.indexOf(d) === i; }).map(function (d, i) { return { d: d, n: n[d] || 0, i: i }; })
    .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (x) { return x.d; });
}
/* Every product once: the ones with prices on this phone (`p`), and the ones the
   family knows (`item`), on a list or not. Only the same name makes the two one line; near
   ones stay apart, because a wrong guess would mix up prices. */
export function catalogue() {
  var data = family.data, notes = notesOf(data), seen = {}, out = [];
  function add(name, p, item, dept) {
    var row = { name: name, p: p, item: item, dept: dept, note: item ? noteOf(data, item.id, notes) : "", thumb: item ? item.thumb : "" };
    seen[nameKey(name)] = row; out.push(row);
  }
  store.state.products.forEach(function (p) { add(p.name, p, copiesOf(data, p.name)[0], deptOfProduct(p)); });
  allLists(data).reduce(function (all, l) { return all.concat(itemsIn(data, l.id)); }, []).concat(generalItems(data)).forEach(function (x) {
    var row = seen[nameKey(x.name)];
    if (!row) add(x.name, null, x, knownDept(data, x.cat)); else if (!row.thumb) row.thumb = x.thumb;
  });
  return out.sort(function (a, b) { return a.name.localeCompare(b.name, "he"); });
}

/* the product a typed name means, and the ones it may have meant */
export function existing(name) {
  var rows = catalogue(), n = sameName(rows.map(function (r) { return r.name; }), name);
  return n ? rows.filter(function (r) { return r.name === n; })[0] : null;
}
export function closeTo(name) { return closeNames(catalogue().map(function (r) { return r.name; }), name).slice(0, 2); }
/* where a price for `p` belongs: a draft joins the products here, unless one by
   that name came in meanwhile */
export function homeOf(p) {
  var here = findProduct(p.id) || store.state.products.filter(function (x) { return nameKey(x.name) === nameKey(p.name); })[0];
  if (!here) store.state.products.unshift(here = p);
  return here;
}
/* One product per name, app-wide. Two rows called "חזה עוף" are not just
   confusing: mergeInto keys on the name, so an import would silently fold them
   into one and lose prices. exceptId lets a product keep its own name on edit. */
/* Moving a product to another department while the list is narrowed to one used
   to make it vanish with no explanation — the save had worked, but the product
   was now filtered out, which reads as "moving it does nothing". */
export function filterHidesProduct(product) {
  if (!product) return false;
  if (view.filter.dept && deptOfProduct(product) !== view.filter.dept) return true;
  if (view.filter.store && !product.entries.some(function (e) { return storeKey(e.storeName) === view.filter.store; })) return true;
  return false;
}

export function productNameTaken(name, exceptId) {
  var k = sameKey(name);
  if (!k) return false;
  return store.state.products.some(function (p) {
    return p.id !== exceptId && sameKey(p.name) === k;
  });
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
