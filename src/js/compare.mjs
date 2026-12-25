/* The pack in your hand, and optionally one or two more beside it. */
import { UNITS, BASES, basisOf, cur } from "./units.mjs";
import { num } from "./format.mjs";
import { KEY_CALC, lsGet, lsSet } from "./store.mjs";
import { storeKey, findProduct } from "./catalog.mjs";

export var OFFER_NAMES = ["אריזה א׳", "אריזה ב׳", "אריזה ג׳"];

/* One kilo until told otherwise. Only kilos and litres are commonly sold by the
   one; "1 gram" or "1 diaper" would be a wrong answer waiting to be saved. */
function sizeFor(unit) { return unit === "kg" || unit === "l" ? "1" : ""; }
export function blankOffer(unit) {
  unit = unit || "kg";
  return { qty: "1", size: sizeFor(unit), unit: unit, price: "", brand: "", isSale: false, regular: "" };
}
/* nothing typed: still the pack the app itself put there */
export function untouched(o) { return o.price === "" && o.qty === "1" && (o.size === "" || o.size === sizeFor(o.unit)); }
/* a product with no pack on record: a kilo if it is weighed, else its own unit and no size */
export function startOffer(product) {
  var b = basisOf(product);
  return blankOffer(b.dim === "mass" ? "kg" : BASES[product.defaultUnit] ? product.defaultUnit : "unit");
}
export var compare = {
  offers: [blankOffer(), blankOffer(), blankOffer()],
  count: 1,
  productId: null, /* the product this comparison is about, if known */
  draft: null /* that product, while it has no price here: it is saved with its first one */
};

export function offerLabel(i) { return compare.offers[i].brand.trim() || OFFER_NAMES[i]; }

export function readOffer(i) {
  var o = compare.offers[i];
  var qty = o.qty === "" ? 1 : num(o.qty), size = num(o.size), price = num(o.price);
  if (!(qty > 0) || !(size > 0) || !(price > 0) || !UNITS[o.unit]) return null;
  var regular = o.isSale && o.regular !== "" ? num(o.regular) : null;
  return { i: i, letter: ["A", "B", "C"][i], dim: UNITS[o.unit].dim, base: qty * size * UNITS[o.unit].base,
           price: price, qty: qty, size: size, unit: o.unit, brand: (o.brand || "").trim(),
           isSale: !!o.isSale, regular: regular > 0 ? regular : null };
}
export function basisForDim(dim) { return dim === "mass" ? BASES.g : dim === "volume" ? BASES.ml : BASES.unit; }

export function calcVerdict() {
  var offers = [];
  for (var i = 0; i < compare.count; i++) { var o = readOffer(i); if (o) offers.push(o); }
  offers.forEach(function (o) {
    var amount = basisForDim(o.dim).amount;
    o.up = o.price / o.base * amount;
    o.upRegular = o.regular != null ? o.regular / o.base * amount : null;
  });
  if (offers.length < 2) return { kind: "incomplete", have: offers.length, offers: offers };
  var dim = offers[0].dim;
  if (offers.some(function (o) { return o.dim !== dim; })) return { kind: "mixed", offers: offers };
  var sorted = offers.slice().sort(function (a, b) { return a.up - b.up; });
  var best = sorted[0], worst = sorted[sorted.length - 1];
  /* a tie for first place is a tie, even when a third pack costs more */
  var tie = Math.abs(sorted[1].up - best.up) < 1e-9;
  var regularWinner = null;
  if (best.isSale && best.upRegular != null) {
    regularWinner = sorted.filter(function (o) { return o !== best && o.up < best.upRegular; })[0] || null;
  }
  return { kind: tie ? "tie" : "ok", basis: basisForDim(dim), offers: offers, sorted: sorted, best: best, worst: worst,
    savePct: (worst.up - best.up) / worst.up * 100, regularWinner: regularWinner };
}

/* The unit almost always matches across packs, so an untouched pack follows. */
export function setOfferUnit(i, unit) {
  function set(o) { if (o.size === "" || o.size === sizeFor(o.unit)) o.size = sizeFor(unit); o.unit = unit; }
  compare.offers.forEach(function (o, j) { if (j === i || (j > i && untouched(o))) set(o); });
}

/* Same shop and pack seen before → a newer price for it, not a second row that
   leaves the old price looking current. A brand must match when one is given;
   without one, only an unambiguous single row is updated. */
export function matchingEntry(product, shop, snap, brand) {
  var same = product.entries.filter(function (e) {
    var s = cur(e);
    return storeKey(e.storeName) === storeKey(shop) && s.qty === snap.qty && s.size === snap.size && s.unit === snap.unit;
  });
  var exact = same.filter(function (e) { return e.note === brand; })[0];
  return exact || (!brand && same.length === 1 ? same[0] : null);
}

export function saveCompare() {
  return lsSet(KEY_CALC, JSON.stringify({ offers: compare.offers, count: compare.count, product: compare.productId }));
}
export function loadCompare() {
  try {
    var c = JSON.parse(lsGet(KEY_CALC) || "null");
    if (!c || !Array.isArray(c.offers)) return;
    compare.offers = [0, 1, 2].map(function (i) {
      var o = c.offers[i] || {};
      return { qty: o.qty == null || o.qty === "" ? "1" : String(o.qty), size: String(o.size || ""), unit: UNITS[o.unit] ? o.unit : "g",
        price: String(o.price || ""), brand: String(o.brand || ""), isSale: !!o.isSale, regular: String(o.regular || "") };
    });
    compare.count = c.count === 3 ? 3 : c.count === 2 ? 2 : 1;
    while (compare.count > 1 && untouched(compare.offers[compare.count - 1])) compare.count--;
    compare.productId = c.product && findProduct(c.product) ? c.product : null;
    /* an empty check saved before kilos became the default */
    if (!compare.productId && compare.count === 1 && untouched(compare.offers[0]) && !compare.offers[0].size) compare.offers = [blankOffer(), blankOffer(), blankOffer()];
  } catch (e) { /* unreadable: start blank */ }
}
export function clearCompare() {
  compare.offers = [blankOffer(), blankOffer(), blankOffer()];
  compare.count = 1; compare.productId = null; compare.draft = null;
  saveCompare();
}
