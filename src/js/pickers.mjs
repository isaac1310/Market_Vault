/* Choosing or creating a shop, product or category from a list. */
import { uid } from "./format.mjs";
import { currentShop, setCurrentShop, store } from "./store.mjs";
import { cur } from "./units.mjs";
import { categories, categoryExists, productNameTaken, storeCounts, storeExists, storeKey, storeNames } from "./catalog.mjs";
import { compare } from "./compare.mjs";
import { family, nameKey } from "./family.mjs";
import { commit, el, openSheet, promptText, render } from "./ui.mjs";

export function newShop() {
  return promptText("חנות חדשה", "שם החנות", "", function (v) { return storeExists(v) ? "החנות כבר ברשימה." : null; }).then(function (name) {
    if (name) commit("", function () { store.state.stores.push(name); store.state.stores.sort(); });
    return name;
  });
}
export function newCategory() {
  return promptText("קטגוריה חדשה", "שם הקטגוריה", "", function (v) { return categoryExists(v) ? "הקטגוריה כבר ברשימה." : null; }).then(function (name) {
    if (name) commit("", function () { store.state.categories.push(name); store.state.categories.sort(); });
    return name;
  });
}

export function pickShop(then) {
  function choose(name) { setCurrentShop(name); render(); if (then) then(name); }
  var items = [{ label: "חנות חדשה…", keep: true, run: function () { newShop().then(function (n) { if (n) choose(n); }); } }];
  /* the shops you record most come first: usually it is one of the same few */
  var counts = storeCounts();
  storeNames().sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (n) { items.push({ label: n, selected: n === currentShop(), run: function () { choose(n); } }); });
  if (currentShop() && !then) items.push({ label: "בלי חנות", run: function () { choose(""); } });
  openSheet("באיזו חנות קונים עכשיו?", items);
}

/* on a family list first, then what this shop is known to sell, then most recent */
export function likelyProducts() {
  var shop = storeKey(currentShop()), wanted = {};
  Object.keys(family.data.items).forEach(function (id) { var x = family.data.items[id]; if (!x.boughtAt) wanted[nameKey(x.name)] = 1; });
  function rank(p) {
    var last = p.entries.reduce(function (d, e) { return cur(e).date > d ? cur(e).date : d; }, "");
    var here = p.entries.some(function (e) { return storeKey(e.storeName) === shop; });
    return (wanted[nameKey(p.name)] ? "2" : "1") + (here ? "2" : "1") + last;
  }
  return store.state.products.map(function (p) { return { p: p, r: rank(p) }; })
    .sort(function (a, b) { return a.r < b.r ? 1 : a.r > b.r ? -1 : 0; }).map(function (x) { return x.p; });
}
export function pickProduct(then) {
  var items = [{ label: "מוצר חדש…", keep: true, run: function () {
    promptText("מוצר חדש", "שם המוצר", "", function (v) { return productNameTaken(v) ? "כבר יש מוצר בשם הזה." : null; }).then(function (name) {
      if (!name) return;
      var p = { id: uid("p"), name: name, category: "", defaultUnit: compare.offers[0].unit, notes: "", migratedFrom: null, needed: false, entries: [] };
      commit("", function () { store.state.products.unshift(p); });
      then(p);
    });
  } }];
  likelyProducts().forEach(function (p) { items.push({ label: p.name, sub: p.category, selected: p.id === compare.productId, run: function () { then(p); } }); });
  openSheet("מה בודקים?", items);
}

/* fills the shop or category field of an open form */
export function pickForField(kind) {
  var isShop = kind === "store", input = el(isShop ? "eStore" : "pCat");
  function set(v) { if (v != null) input.value = v; input.focus(); }
  var items = [{ label: isShop ? "חנות חדשה…" : "קטגוריה חדשה…", keep: true, run: function () { (isShop ? newShop() : newCategory()).then(set); } }];
  if (!isShop) items.push({ label: "ללא קטגוריה", keep: true, run: function () { set(""); } });
  (isShop ? storeNames() : categories()).forEach(function (n) {
    items.push({ label: n, selected: input.value.trim() === n, run: function () { set(n); } });
  });
  openSheet(isShop ? "בחירת חנות" : "בחירת קטגוריה", items);
}
