/* The saved prices, shared by the family.
   Each price sits on its product in the general list: a field price_<id> on the
   item with list "". This phone keeps its own full copy in the store, so the
   screens and saving work as they always did, also with no connection. After
   every change, here or elsewhere, reconcile() compares the two copies with
   what both sides last agreed on (`base`):
     only we changed it      send it
     only they changed it    take it
     both changed it         keep every recorded price from both
   A price leaves the family only when someone deleted it (`gone`), never because
   a phone happens not to have it. */
import { uid } from "./format.mjs";
import { SCHEMA_VERSION, migrateV1, normalizeState } from "./schema.mjs";
import { SEED_V1 } from "./seed.mjs";
import { lsGet, lsSet, save, store, watchSaves } from "./store.mjs";
import { cur } from "./units.mjs";
import { storeKey, deptOfProduct } from "./catalog.mjs";
import { addOps, family, itemId, nameKey } from "./family.mjs";
import { sendOps } from "./sync.mjs";

var FIELD = "price_", RETRY_MS = 30000, WAIT_MS = 1000;
function keyOf(what) { return "familyPrices." + what + (family.kind === "demo" ? ".demo" : ""); }
function readMap(what) { try { return JSON.parse(lsGet(keyOf(what))) || {}; } catch (e) { return {}; } }

/* ---------- one price, always written the same way, so two can be compared ---------- */
function cleanEntry(id, e) {
  var p = normalizeState({ version: SCHEMA_VERSION, products: [{ name: "x", entries: [{ id: id, storeName: e.storeName, note: e.note, migratedFrom: e.migratedFrom, history: e.history }] }] }).products[0];
  return p.entries[0] || null;
}
function metaOf(p) { return { unit: p.defaultUnit, category: p.category, notes: p.notes }; }
function cleanMeta(m) { return { unit: String(m.unit || "unit"), category: String(m.category || ""), notes: String(m.notes || "") }; }
/* every price in the family: id -> { key, name, e, text } and each product's own settings */
export function sharedPrices(data) {
  var out = { entries: {}, metas: {}, count: 0 };
  Object.keys(data.items).forEach(function (id) {
    var x = data.items[id], key = nameKey(x.name);
    if (x.list !== "" || !key) return;
    Object.keys(x).forEach(function (f) {
      var e = f.indexOf(FIELD) === 0 && x[f] && cleanEntry(f.slice(FIELD.length), x[f]);
      if (e) { out.entries[e.id] = { key: key, name: x.name, e: e, text: key + "|" + JSON.stringify(e) }; out.count++; }
    });
    if (x.pricing) out.metas[key] = cleanMeta(x.pricing);
  });
  return out;
}
var sampleLooks = null;
/* the example prices a new phone starts with, as they came */
export function untouchedSeed(e) {
  if (!sampleLooks) { sampleLooks = {}; migrateV1(JSON.parse(JSON.stringify(SEED_V1))).products.forEach(function (p) { p.entries.forEach(function (s) { sampleLooks[s.migratedFrom] = looks(s); }); }); }
  function looks(s) { return JSON.stringify([s.storeName, s.note, s.history.map(function (h) { return [h.price, h.date, h.size]; })]); }
  return !!e.migratedFrom && sampleLooks[e.migratedFrom] === looks(e);
}
/* the same shop, pack and brand, recorded on two phones */
function sameThing(a, b) {
  var x = cur(a), y = cur(b);
  return storeKey(a.storeName) === storeKey(b.storeName) && a.note === b.note && x.qty === y.qty && x.size === y.size && x.unit === y.unit;
}
export function joinHistory(a, b) {
  var seen = {};
  return a.concat(b).filter(function (h) { var k = JSON.stringify(h); return seen[k] ? false : (seen[k] = true); })
    .map(function (h, i) { return { h: h, i: i }; }).sort(function (x, y) { return x.h.date < y.h.date ? -1 : x.h.date > y.h.date ? 1 : x.i - y.i; }).map(function (x) { return x.h; });
}

/* What to send, and what to change here. `products` is changed in place unless
   `hold`: then only what needs no change here is sent, and the rest waits. */
export function settlePrices(products, data, base, gone, me, hold) {
  var theirs = sharedPrices(data), writes = {}, dropped = [], changed = false, mine = {}, byKey = {};
  function write(key, name, field, value) { (writes[key] = writes[key] || { name: name, fields: {} }).fields[field] = value; }
  function push(p, e) { write(nameKey(p.name), p.name, FIELD + e.id, { storeName: e.storeName, note: e.note, migratedFrom: e.migratedFrom, history: e.history }); }
  function clear(f, id) { write(f.key, f.name, FIELD + id, null); }
  function remove(p, id) { p.entries = p.entries.filter(function (e) { return e.id !== id; }); changed = true; }
  function leaveIfEmpty(p) {
    if (p.entries.length) return;
    products.splice(products.indexOf(p), 1);
    if (byKey[nameKey(p.name)] === p) delete byKey[nameKey(p.name)];
  }
  function home(f) { /* the product here that a price from the family belongs to */
    if (!byKey[f.key]) {
      var m = theirs.metas[f.key] || { unit: "unit", category: "", notes: "" };
      byKey[f.key] = normalizeState({ version: SCHEMA_VERSION, products: [{ id: uid("p"), name: f.name, category: m.category, defaultUnit: m.unit, notes: m.notes, entries: [] }] }).products[0];
      products.unshift(byKey[f.key]);
    }
    return byKey[f.key];
  }
  /* the same product twice here: one was made while the other was on its way */
  products.slice().forEach(function (p) {
    var k = nameKey(p.name), first = byKey[k];
    if (!first) { byKey[k] = p; return; }
    if (hold) return;
    first.entries = first.entries.concat(p.entries); products.splice(products.indexOf(p), 1); changed = true;
  });
  products.forEach(function (p) { p.entries.forEach(function (e) { mine[e.id] = { p: p, e: e }; }); });

  Object.keys(mine).forEach(function (id) {
    var p = mine[id].p, e = mine[id].e, clean = cleanEntry(id, e), key = nameKey(p.name), f = theirs.entries[id], b = base[id], text = key + "|" + JSON.stringify(clean);
    if (!clean || (f && f.text === text)) return;
    if (!f) {
      var taken = b === text, sample = theirs.count > 0 && untouchedSeed(e); /* deleted by someone, or never really ours */
      if (taken || sample) { if (!hold) { dropped.push({ name: p.name, entry: e }); remove(p, id); leaveIfEmpty(p); } return; }
      var twin = Object.keys(theirs.entries).filter(function (t) { return !mine[t] && !gone[t] && theirs.entries[t].key === key && sameThing(theirs.entries[t].e, e); })[0];
      if (!twin) { push(p, clean); return; }
      if (hold) return;
      var t = theirs.entries[twin], both = joinHistory(t.e.history, clean.history);
      e.id = twin; mine[twin] = mine[id]; e.history = both; e.migratedFrom = t.e.migratedFrom; changed = true;
      if (both.length !== t.e.history.length) push(p, e);
      return;
    }
    if (b === f.text) { push(p, clean); if (f.key !== key) clear(f, id); return; }
    if (hold) return;
    changed = true;
    if (b !== text) e.history = joinHistory(f.e.history, clean.history); else { e.storeName = f.e.storeName; e.note = f.e.note; e.migratedFrom = f.e.migratedFrom; e.history = f.e.history; }
    if (f.key !== key) { /* renamed there */
      if (!byKey[f.key]) { delete byKey[key]; p.name = f.name; byKey[f.key] = p; }
      else { remove(p, id); home(f).entries.push(e); leaveIfEmpty(p); p = home(f); }
    }
    if (b !== text) push(p, e);
  });
  Object.keys(theirs.entries).forEach(function (id) {
    var f = theirs.entries[id];
    if (mine[id]) return;
    if (gone[id]) clear(f, id);
    else if (!hold) { home(f).entries.push(JSON.parse(JSON.stringify(f.e))); changed = true; }
  });
  /* how to compare it, its saved category and note */
  products.forEach(function (p) {
    var key = nameKey(p.name), m = JSON.stringify(cleanMeta(metaOf(p))), t = theirs.metas[key] && JSON.stringify(theirs.metas[key]), b = base["=" + key];
    if (!p.entries.length || m === t) return;
    if (!t || b === t) write(key, p.name, "pricing", cleanMeta(metaOf(p)));
    else if (!hold) { p.defaultUnit = theirs.metas[key].unit; p.category = theirs.metas[key].category; p.notes = theirs.metas[key].notes; changed = true; }
  });
  var ops = [], next = 0;
  Object.keys(writes).forEach(function (key) {
    var w = writes[key], id = itemId("", w.name), was = data.items[id], fields = w.fields;
    if (!was) {
      if (Object.keys(fields).every(function (f) { return fields[f] === null; })) return;
      var p = byKey[key] || { name: w.name }, made = addOps(data, "", { name: w.name, cat: deptOfProduct(p), unit: p.defaultUnit === "kg" || p.defaultUnit === "g" ? "ק״ג" : "", boughtAt: 1 }, me)[0].set;
      made.pos += next++; fields = Object.assign(made, fields);
    } else fields = Object.assign({ list: "", name: was.name, cat: was.cat, boughtAt: was.boughtAt || 1 }, fields);
    ops.push({ col: "items", id: id, merge: fields });
  });
  return { ops: ops, changed: changed, dropped: dropped };
}
/* what both sides hold alike, to be compared with next time */
export function agreedPrices(products, data, base) {
  var theirs = sharedPrices(data), out = {};
  products.forEach(function (p) {
    var key = nameKey(p.name), m = JSON.stringify(cleanMeta(metaOf(p)));
    p.entries.forEach(function (e) {
      var f = theirs.entries[e.id], clean = cleanEntry(e.id, e), text = key + "|" + JSON.stringify(clean);
      if (f && f.text === text) out[e.id] = text; else if (base[e.id]) out[e.id] = base[e.id];
    });
    if (theirs.metas[key]) { if (JSON.stringify(theirs.metas[key]) === m) out["=" + key] = m; else if (base["=" + key]) out["=" + key] = base["=" + key]; }
  });
  return out;
}

/* ---------- on this phone ---------- */
var seenIds = {}, sending = 0, pausedUntil = 0, settling = false, settleTimer = null, redrawPulled = function () {};
function idsHere() { var ids = {}; store.state.products.forEach(function (p) { p.entries.forEach(function (e) { ids[e.id] = 1; }); }); return ids; }
export function pricesJoined() { return lsGet(keyOf("joined")) === "1"; }
function canSettle() { return family.status === "ready" && family.fresh && family.online; }
/* prices of this phone's own that the family does not have yet; 0 once they are shared */
export function pricesToShare() {
  if (!canSettle() || pricesJoined()) return 0;
  var n = 0; store.state.products.forEach(function (p) { p.entries.forEach(function (e) { if (!untouchedSeed(e)) n++; }); });
  return n;
}
export function joinPrices() {
  if (!lsSet(keyOf("before"), JSON.stringify(store.state))) return false; /* no copy, no change */
  lsSet(keyOf("joined"), "1");
  reconcilePrices();
  return true;
}
/* prices brought back after someone deleted them are new again, not "deleted by the others" */
export function forgetAgreed(ids) {
  var base = readMap("base");
  if (!ids.length) return;
  ids.forEach(function (id) { delete base[id]; });
  lsSet(keyOf("base"), JSON.stringify(base));
}
function settleLater(ms) { clearTimeout(settleTimer); settleTimer = setTimeout(reconcilePrices, ms); }
function noteSave() {
  var now = idsHere(), gone = readMap("gone");
  if (pricesJoined()) {
    Object.keys(seenIds).forEach(function (id) { if (!now[id]) gone[id] = 1; });
    Object.keys(now).forEach(function (id) { delete gone[id]; });
    lsSet(keyOf("gone"), JSON.stringify(gone));
    settleLater(0); /* a change to the lists in the same step comes first */
  }
  seenIds = now;
}
export function startPrices(redraw) { redrawPulled = redraw; seenIds = idsHere(); watchSaves(noteSave); }
export function reconcilePrices() {
  if (settling || !canSettle()) return;
  if (!pricesJoined()) {
    /* a phone with no prices of its own has nothing to ask about */
    if (pricesToShare() || !sharedPrices(family.data).count) return;
    if (!lsSet(keyOf("before"), JSON.stringify(store.state))) return;
    lsSet(keyOf("joined"), "1");
  }
  if (Date.now() < pausedUntil) { settleLater(pausedUntil - Date.now()); return; }
  settling = true;
  try {
    /* an open form, or an undo still on offer, holds the prices as they were */
    var hold = (!!store.undo && !!document.getElementById("undoBtn")) || !!document.querySelector("dialog[open]"), base = readMap("base"), gone = readMap("gone"), kept = JSON.stringify(store.state);
    var plan = settlePrices(store.state.products, family.data, base, gone, family.me, hold);
    if (plan.dropped.length) lsSet(keyOf("dropped"), JSON.stringify({ list: [].concat(readMap("dropped").list || [], plan.dropped).slice(-300) }));
    if (plan.changed) {
      seenIds = idsHere();
      if (!save(true)) { store.state = normalizeState(JSON.parse(kept)); seenIds = idsHere(); return; }
    }
    if (plan.ops.length) {
      sending++;
      sendOps(plan.ops).then(function () { sending--; settleLater(0); }, function () { sending--; pausedUntil = Date.now() + RETRY_MS; settleLater(RETRY_MS); });
    } else if (!sending) {
      var agreed = JSON.stringify(agreedPrices(store.state.products, family.data, base)), theirs = sharedPrices(family.data).entries;
      if (agreed !== lsGet(keyOf("base"))) lsSet(keyOf("base"), agreed);
      Object.keys(gone).forEach(function (id) { if (!theirs[id]) delete gone[id]; });
      if (JSON.stringify(gone) !== lsGet(keyOf("gone"))) lsSet(keyOf("gone"), JSON.stringify(gone));
    }
    if (hold) settleLater(WAIT_MS);
    if (plan.changed) redrawPulled();
  } finally { settling = false; }
}
