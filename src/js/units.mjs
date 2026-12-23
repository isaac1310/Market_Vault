/* Units and the normalisation contract: every price comparison goes through here. */

export var UNITS = {
  g:    { dim: "mass",   base: 1,    label: "גרם" },
  kg:   { dim: "mass",   base: 1000, label: "ק״ג" },
  ml:   { dim: "volume", base: 1,    label: "מ״ל" },
  l:    { dim: "volume", base: 1000, label: "ליטר" },
  unit: { dim: "count",  base: 1,    label: "יח׳" }
};
/* canonical display basis per product default unit */
export var BASES = {
  g:    { dim: "mass",   amount: 100,  label: "ל-100 גרם" },
  kg:   { dim: "mass",   amount: 1000, label: "לק״ג" },
  ml:   { dim: "volume", amount: 100,  label: "ל-100 מ״ל" },
  l:    { dim: "volume", amount: 1000, label: "לליטר" },
  unit: { dim: "count",  amount: 1,    label: "ליחידה" }
};
export function basisOf(product) { return BASES[product.defaultUnit] || BASES.unit; }

export function cur(entry) { return entry.history[entry.history.length - 1]; }

export function isMeasured(snap) {
  return !!snap && UNITS[snap.unit] && isFinite(snap.qty) && snap.qty > 0 && isFinite(snap.size) && snap.size > 0;
}
/* total amount in the dimension's base units (g / ml / count) */
export function totalBase(snap) { return snap.qty * snap.size * UNITS[snap.unit].base; }

/* unit price of a snapshot expressed in a given basis; null when not comparable */
export function unitPriceIn(snap, basis) {
  if (!isMeasured(snap)) return null;
  if (UNITS[snap.unit].dim !== basis.dim) return null;
  /* a ₪0 row is bad data, not a bargain — excluded from ranking entirely */
  if (!isFinite(snap.price) || snap.price <= 0) return null;
  return (snap.price / totalBase(snap)) * basis.amount;
}
export function entryStatus(entry, basis) {
  var s = cur(entry);
  if (!isMeasured(s)) return "missing";
  if (UNITS[s.unit].dim !== basis.dim) return "dimension";
  return "ok";
}
