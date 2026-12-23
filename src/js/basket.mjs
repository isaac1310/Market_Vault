/* Across products: how shops rank, and what the shopping list costs in each. */
import { UNITS, basisOf, cur, isMeasured, totalBase, unitPriceIn } from "./units.mjs";
import { store } from "./store.mjs";
import { storeKey } from "./catalog.mjs";
import { rankEntries, median } from "./pricing.mjs";

/* ---------- store rollup ----------
   Two rules keep this honest:
   1) A store only "wins" a product when the comparison was normalized —
      pack-price-only products are excluded and counted separately.
   2) The gap statistic is a MEDIAN, not a mean: one freak outlier must not
      make an otherwise expensive store look competitive. */
export function storeStats() {
  var stores = {};
  var comparable = 0, packOnly = 0;
  function touch(name) {
    var k = storeKey(name);
    if (!stores[k]) stores[k] = { name: k, carries: 0, wins: 0, gaps: [], lastSeen: "" };
    return stores[k];
  }
  store.state.products.forEach(function (p) {
    var r = rankEntries(p);
    if (r.fallback || r.bestValue == null) packOnly++; else comparable++;
    p.entries.forEach(function (e) {
      var st = touch(e.storeName), s = cur(e);
      st.carries++;
      if (s.date > st.lastSeen) st.lastSeen = s.date;
    });
    if (r.fallback || r.bestValue == null) return;
    /* reuse the card's own isBest flag: a lone comparable price is not a win,
       there was nothing to beat. Keeps this screen reconciled with the cards. */
    r.rows.forEach(function (row) {
      if (row.up == null) return;
      var st = touch(row.entry.storeName);
      if (row.isBest) st.wins++;
      else if (row.deltaPct > 0) st.gaps.push(row.deltaPct);
    });
  });
  var list = Object.keys(stores).map(function (k) {
    var s = stores[k];
    s.medianGap = median(s.gaps);
    return s;
  });
  list.sort(function (a, b) { return b.wins - a.wins || a.carries - b.carries; });
  return { stores: list, comparable: comparable, packOnly: packOnly };
}

/* ---------- shopping list / basket ----------
   Two different questions, so two different numbers:
   • packTotal — what you actually hand over at the till, summing the cheapest
     pack each store sells. Not comparable between stores selling different
     pack sizes, which is exactly why it is not shown alone.
   • fairTotal — the cost of the SAME quantity everywhere. For each product we
     pick a reference amount (the smallest measured pack anyone sells, so it is
     buyable at every store) and price it at each store's unit price.
   Products with no pack data cannot appear in fairTotal and are counted. */
export function neededProducts() { return store.state.products.filter(function (p) { return p.needed; }); }

/* smallest measured pack across all stores, in the product's base units */
export function referenceAmount(p) {
  var amounts = [];
  p.entries.forEach(function (e) {
    var s = cur(e);
    if (isMeasured(s) && UNITS[s.unit].dim === basisOf(p).dim) amounts.push(totalBase(s));
  });
  return amounts.length ? Math.min.apply(null, amounts) : null;
}

export function basketFor(storeName) {
  var k = storeKey(storeName);
  var packTotal = 0, fairTotal = 0, have = 0, fairHave = 0, missing = [], unnormalized = 0;
  neededProducts().forEach(function (p) {
    var basis = basisOf(p);
    var mine = p.entries.filter(function (e) { return storeKey(e.storeName) === k; });
    if (!mine.length) { missing.push(p.name); return; }
    have++;
    packTotal += Math.min.apply(null, mine.map(function (e) { return cur(e).price; }));

    var ref = referenceAmount(p);
    var unitPrices = mine.map(function (e) { return unitPriceIn(cur(e), basis); })
                         .filter(function (u) { return u != null; });
    if (ref == null || !unitPrices.length) { unnormalized++; return; }
    /* unitPriceIn is per basis.amount base units — scale to the reference */
    fairTotal += (Math.min.apply(null, unitPrices) / basis.amount) * ref;
    fairHave++;
  });
  return { store: k, packTotal: packTotal, fairTotal: fairTotal, have: have,
           fairHave: fairHave, missing: missing, unnormalized: unnormalized };
}

function shopKeys() {
  var names = {};
  store.state.products.forEach(function (p) { p.entries.forEach(function (e) { names[storeKey(e.storeName)] = 1; }); });
  return Object.keys(names);
}

/* A basket is `complete` only when every listed product has a unit price in
   that shop. Only complete baskets are ranked against each other: a total that
   leaves a product out always looks cheaper than one that includes it. */
export function basketRanking() {
  var need = neededProducts().length;
  var list = shopKeys().map(basketFor).filter(function (b) { return b.have > 0; });
  list.forEach(function (b) { b.complete = b.fairHave === need; });
  list.sort(function (a, b) {
    if (a.complete !== b.complete) return a.complete ? -1 : 1;
    if (a.complete) return a.fairTotal - b.fairTotal;
    return b.fairHave - a.fairHave || b.have - a.have;
  });
  return { list: list, need: need };
}

/* Cheapest pair of shops for the whole list, priced for the same quantity as
   the baskets. Returned only when it really beats the best single shop. */
export function bestSplit() {
  var need = neededProducts(), keys = shopKeys(), best = null;
  if (need.length < 2 || keys.length < 2) return null;
  function costAt(p, k) {
    var basis = basisOf(p), ref = referenceAmount(p);
    var ups = p.entries.filter(function (e) { return storeKey(e.storeName) === k; })
      .map(function (e) { return unitPriceIn(cur(e), basis); }).filter(function (u) { return u != null; });
    return ref == null || !ups.length ? Infinity : Math.min.apply(null, ups) / basis.amount * ref;
  }
  var costs = need.map(function (p) { return keys.map(function (k) { return costAt(p, k); }); });
  for (var i = 0; i < keys.length; i++) for (var j = i + 1; j < keys.length; j++) {
    var total = costs.reduce(function (sum, row) { return sum + Math.min(row[i], row[j]); }, 0);
    if (isFinite(total) && (!best || total < best.total)) best = { a: keys[i], b: keys[j], total: total, covered: need.length };
  }
  if (!best) return null;
  var single = Math.min.apply(null, keys.map(function (k, n) { return costs.reduce(function (sum, row) { return sum + row[n]; }, 0); }));
  best.saving = isFinite(single) ? single - best.total : null;
  return best.saving !== null && best.saving < 0.005 ? null : best;
}
