/* Choosing or creating a shop, product or department from a list. */
import { esc, uid } from "./format.mjs";
import { currentShop, setCurrentShop, store } from "./store.mjs";
import { cur } from "./units.mjs";
import { catalogue, closeTo, deptOfProduct, existing, storeCounts, storeExists, storeKey, storeNames } from "./catalog.mjs";
import { compare } from "./compare.mjs";
import { cleanName, closeText } from "./names.mjs";
import { addGeneralOps, deptNames, family, firstName, knownDept, nameKey } from "./family.mjs";
import { commit, commitShared, el, openSheet, promptText, render } from "./ui.mjs";

export function newShop() {
  return promptText("חנות חדשה", "שם החנות", "", function (v) { return storeExists(v) ? "החנות כבר ברשימה." : null; }).then(function (name) {
    if (name) commit("", function () { store.state.stores.push(name); store.state.stores.sort(); });
    return name;
  });
}
/* the departments in a form's drop-down; the last line adds one, for the family (see depts.mjs) */
export var NEW_DEPT = "+";
export function fillDepts(id, chosen) {
  var names = deptNames(family.data), shared = family.status === "ready";
  if (shared) chosen = knownDept(family.data, chosen); else if (names.indexOf(chosen) < 0) names.push(chosen);
  el(id).innerHTML = names.map(function (d) { return "<option>" + esc(d) + "</option>"; }).join("") + (shared ? '<option value="' + NEW_DEPT + '">מחלקה חדשה…</option>' : "");
  el(id).value = el(id).dataset.was = chosen; /* what "מחלקה חדשה…" goes back to when it is given up */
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
  Object.keys(family.data.items).forEach(function (id) { var x = family.data.items[id]; if (!x.boughtAt && family.data.lists[x.list]) wanted[nameKey(x.name)] = 1; });
  function rank(p) {
    var last = p.entries.reduce(function (d, e) { return cur(e).date > d ? cur(e).date : d; }, "");
    var here = p.entries.some(function (e) { return storeKey(e.storeName) === shop; });
    return (wanted[nameKey(p.name)] ? "2" : "1") + (here ? "2" : "1") + last;
  }
  return store.state.products.map(function (p) { return { p: p, r: rank(p) }; })
    .sort(function (a, b) { return a.r < b.r ? 1 : a.r > b.r ? -1 : 0; }).map(function (x) { return x.p; });
}
/* what the family's lists know and this phone has no price for */
export function unpriced() { return catalogue().filter(function (r) { return !r.p; }); }
/* It is only on the family's list so far, and joins this phone's prices with its
   first one. */
export function priceDraft(name, dept, listUnit) {
  return { id: uid("p"), name: name, category: firstName(family.data, dept), defaultUnit: listUnit === "ק״ג" ? "kg" : listUnit === "ליטר" ? "l" : "g", notes: "", migratedFrom: null, needed: false, entries: [] };
}
export function draftOf(name) {
  var row = unpriced().filter(function (r) { return r.name === name; })[0];
  return priceDraft(name, row.dept, row.item.unit);
}
export function pickProduct(then) {
  var items = [{ label: "מוצר חדש…", keep: true, run: function () {
    var asked = "";
    promptText("מוצר חדש", "שם המוצר", "", function (v) {
      var close = existing(v) || asked === v ? [] : closeTo(v);
      asked = v;
      return close.length ? closeText(close) : null;
    }).then(function (typed) {
      var name = cleanName(typed), row = name && existing(name);
      if (!name) return;
      if (row) { then(row.p || draftOf(row.name)); return; } /* it is there already */
      var p = { id: uid("p"), name: name, category: "", defaultUnit: compare.offers[0].unit, notes: "", migratedFrom: null, needed: false, entries: [] };
      commitShared("", function () { store.state.products.unshift(p); }, family.status === "ready" && family.online ? addGeneralOps(family.data, { name: name }, family.me) : []);
      then(p);
    });
  } }];
  likelyProducts().forEach(function (p) { items.push({ label: p.name, sub: deptOfProduct(p), selected: p.id === compare.productId, run: function () { then(p); } }); });
  unpriced().forEach(function (r) { items.push({ label: r.name, sub: r.dept, run: function () { then(draftOf(r.name)); } }); });
  openSheet("מה בודקים?", items);
}

/* fills the shop field of the price form */
export function pickForField() {
  var input = el("eStore");
  function set(v) { if (v != null) input.value = v; input.focus(); }
  openSheet("בחירת חנות", [{ label: "חנות חדשה…", keep: true, run: function () { newShop().then(set); } }].concat(storeNames().map(function (n) {
    return { label: n, selected: input.value.trim() === n, run: function () { set(n); } };
  })));
}
