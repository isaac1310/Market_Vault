/* Ranking one product's prices, and reading its history. */
import { UNITS, basisOf, cur, isMeasured, totalBase, unitPriceIn, entryStatus } from "./units.mjs";
import { storeKey } from "./catalog.mjs";

export function rankEntries(product) {
  var basis = basisOf(product);
  var rows = product.entries.map(function (e) {
    var s = cur(e), st = entryStatus(e, basis);
    return { entry: e, snap: s, status: st, up: st === "ok" ? unitPriceIn(s, basis) : null };
  });
  var ok = rows.filter(function (r) { return r.up != null; }).sort(function (a, b) { return a.up - b.up; });
  var rest = rows.filter(function (r) { return r.up == null; });

  /* Nothing is measured: rank by pack price so the card still says something,
     but flag it loudly — packs of unknown size are not comparable. */
  if (!ok.length && rows.length > 1) {
    var byPack = rows.slice().sort(function (a, b) { return a.snap.price - b.snap.price; });
    var cheapest = byPack[0].snap.price;
    byPack.forEach(function (r) { r.isPackBest = r.snap.price === cheapest; });
    return { basis: basis, rows: byPack, bestValue: null, fallback: true };
  }

  var best = ok.length ? ok[0].up : null;
  ok.forEach(function (r) { r.isBest = ok.length > 1 && r.up === best; r.deltaPct = best > 0 ? (r.up - best) / best * 100 : 0; });
  return { basis: basis, rows: ok.concat(rest), bestValue: best, fallback: false };
}

/* Migrated products default to "ליחידה" because v1 had no pack data. The first
   time a real measurement arrives in a different dimension — you type grams on
   a product still marked as units — adopt it, otherwise the row you just
   completed would read "לא ניתן להשוות" and the work would look wasted.
   An established basis (one that already has measured entries) is never hijacked. */
export function adoptBasis(product, snap) {
  if (!product || !snap || !isMeasured(snap)) return;
  var newDim = UNITS[snap.unit].dim;
  var basis = basisOf(product);
  if (basis.dim === newDim) return;
  var established = product.entries.some(function (e) {
    var s = cur(e);
    return isMeasured(s) && s !== snap && UNITS[s.unit].dim === basis.dim;
  });
  if (established) return;
  product.defaultUnit = snap.unit;
}

/* ---------- price history helpers (sparkline + "is this a good price?") ----------
   Everything here reads an entry's OWN history, normalized to its product's
   basis, so a pack-size change mid-history never registers as a price move. */
export function historySeries(entry, basis) {
  var out = [];
  entry.history.forEach(function (h) {
    var up = unitPriceIn(h, basis);
    if (up != null) out.push({ v: up, date: h.date, unit: true });
  });
  if (out.length) return out;
  /* no measured snapshots: fall back to pack price, flagged as such */
  return entry.history.map(function (h) { return { v: h.price, date: h.date, unit: false }; });
}

export function priceVerdict(entry, basis) {
  var s = historySeries(entry, basis);
  if (s.length < 2) return null;
  var vals = s.map(function (x) { return x.v; });
  var now = vals[vals.length - 1];
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  var kind, text;
  if (now <= min) { kind = "low"; text = "הזול ביותר עד היום"; }
  else if (now >= max) { kind = "high"; text = "היקר ביותר עד היום"; }
  else if (now > avg) { kind = "high"; text = "מעל הממוצע"; }
  else { kind = "low"; text = "מתחת לממוצע"; }
  return { kind: kind, text: text, now: now, min: min, max: max, avg: avg, unit: s[0].unit, points: s.length };
}

/* Only a like-for-like unit-price change is a trend. Two unmeasured snapshots
   may be different pack sizes, so a raw ₪ delta between them would read as a
   price move that never happened. */
export function trendOf(entry) {
  var h = entry.history;
  if (h.length < 2) return null;
  var a = h[h.length - 2], b = h[h.length - 1];
  if (!isMeasured(a) || !isMeasured(b)) return null;
  if (UNITS[a.unit].dim !== UNITS[b.unit].dim) return null;
  var pa = a.price / totalBase(a), pb = b.price / totalBase(b);
  if (pa === pb) return null;
  return { dir: pb > pa ? "up" : "down", text: Math.round(Math.abs(pb - pa) / pa * 100) + "%" };
}

export function median(nums) {
  if (!nums.length) return null;
  var a = nums.slice().sort(function (x, y) { return x - y; });
  var m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/* "Is this a good price?" — a unit price against everything recorded for the
   product. `usual` is the median regular price, so one odd entry or an old sale
   does not move it; `best` is the lowest price currently on record anywhere.
   Within 5% of usual is simply the usual price. Null: nothing to compare with. */
export var USUAL_BAND = 0.05;
export function checkPrice(product, up, basis) {
  if (!product || !(up > 0)) return null;
  var regular = [], all = [], best = null;
  product.entries.forEach(function (e) {
    e.history.forEach(function (h) {
      var u = unitPriceIn(h, basis);
      if (u == null) return;
      all.push(u);
      if (!h.isSale) regular.push(u);
      else if (h.regularPrice) regular.push(u / h.price * h.regularPrice);
    });
    var now = unitPriceIn(cur(e), basis);
    if (now != null && (!best || now < best.up)) best = { up: now, shop: e.storeName, date: cur(e).date, isSale: !!cur(e).isSale };
  });
  if (!all.length) return null;
  var usual = median(regular.length ? regular : all), diff = up / usual - 1;
  var kind = diff > USUAL_BAND ? "high" : diff < -USUAL_BAND || up < best.up ? "good" : "usual";
  return { kind: kind, usual: usual, diffPct: diff * 100, best: best, isLowest: up < best.up, points: all.length };
}

/* The pack this product usually comes in: last seen in this shop, else anywhere. */
export function usualPack(product, shop) {
  var here = null, any = null;
  product.entries.forEach(function (e) {
    var s = cur(e);
    if (!isMeasured(s)) return;
    if (!any || s.date > any.date) any = s;
    if (storeKey(e.storeName) === storeKey(shop) && (!here || s.date > here.date)) here = s;
  });
  if (here || any) return here || any;
  return product.defaultUnit === "kg" ? { qty: 1, size: 1, unit: "kg" } : null; /* sold by weight */
}
