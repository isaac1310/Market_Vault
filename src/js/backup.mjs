/* The family's lists inside the backup file, next to the prices. No DOM, no network.

   The file is the price data with one more key, `familyLists`, so an older
   version still reads its prices and a file without the key still loads.
   Loading only ever brings back what is missing. What is there now stays as it
   is, because it belongs to the whole family and may be newer than the file. */
import { DEPT_NAMES } from "./departments.mjs";
import { LIST_UNITS, allLists, applyOps, deptNames, itemId, knownDept, nameKey, nameNow, ownDepts, photosIn, purchaseId, copiesOf } from "./family.mjs";

var FORMAT = 1;
/* no addresses of who is in the family: a file must not decide who gets in */
export function listsBackup(data, purchases, photos, now) {
  var home = data.family.home;
  return { format: FORMAT, savedAt: now, depts: home.depts || [], gone: home.gone || [], was: home.was || {}, art: home.art || {}, lists: data.lists, items: data.items, purchases: purchases, photos: photos };
}

function text(v, max) { return typeof v === "string" ? v.slice(0, max) : ""; }
function number(v, or) { return typeof v === "number" && isFinite(v) ? v : or; }
function names(v) { return Array.isArray(v) ? v.map(function (n) { return text(n, 30).trim(); }).filter(Boolean) : []; }
function picture(v) { return typeof v === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ""; }
/* the lists in a file, with anything unexpected left out; null when it holds none */
export function readListsBackup(file) {
  var b = file && file.familyLists;
  if (!b || typeof b !== "object" || b.format !== FORMAT || !b.lists || !b.items) return null;
  var out = { savedAt: number(b.savedAt, 0), depts: names(b.depts), gone: names(b.gone).filter(function (d) { return DEPT_NAMES.indexOf(d) > -1; }), was: {}, art: {}, lists: [], items: [], purchases: [], photos: {} };
  Object.keys(b.was || {}).forEach(function (k) { if (out.depts.indexOf(k) > -1 && typeof b.was[k] === "string") out.was[k] = b.was[k]; });
  Object.keys(b.art || {}).forEach(function (k) { if (text(k, 30) === k && typeof b.art[k] === "string") out.art[k] = text(b.art[k], 20); });
  Object.keys(b.lists).forEach(function (id) {
    var l = b.lists[id] || {}, name = text(l.name, 40).trim();
    if (name && /^[\w-]+$/.test(id)) out.lists.push({ id: id, name: name, stores: names(l.stores), depts: names(l.depts), pos: number(l.pos, 0), icon: text(l.icon, 20), dropped: (Array.isArray(l.dropped) ? l.dropped : []).map(function (x) { return product(x || {}); }).filter(function (x) { return x.name; }).map(function (x) { return { name: x.name, qty: x.qty, unit: x.unit }; }) });
  });
  function product(x) { return { list: text(x.list, 60), name: text(x.name, 60).trim(), cat: text(x.cat, 30), qty: number(x.qty, 1) > 0 ? number(x.qty, 1) : 1, unit: LIST_UNITS.indexOf(x.unit) < 0 ? LIST_UNITS[0] : x.unit, by: text(x.by, 120) }; }
  Object.keys(b.items).forEach(function (id) {
    var x = b.items[id] || {}, p = product(x);
    if (p.name) out.items.push(Object.assign(p, { note: text(x.note, 500), pos: number(x.pos, 0), boughtAt: number(x.boughtAt, 0), boughtBy: text(x.boughtBy, 120), times: number(x.times, 0), off: number(x.off, 0), photo: text(x.photo, 60), thumb: picture(x.thumb) }));
  });
  (Array.isArray(b.purchases) ? b.purchases : []).forEach(function (x) { if (x && x.name && number(x.at, 0)) out.purchases.push(Object.assign(product(x), { at: x.at })); });
  Object.keys(b.photos || {}).forEach(function (id) { if (picture(b.photos[id])) out.photos[id] = b.photos[id]; });
  return out;
}

/* what the file would bring back. `bought` is every purchase there is now. */
export function restorePlan(data, saved, bought) {
  var next = JSON.parse(JSON.stringify({ family: data.family, lists: data.lists, items: data.items })), ops = [], plan = { ops: ops, lists: [], depts: [], items: 0 };
  function run(o) { ops.push(o); applyOps(next, [o]); }
  var home = next.family.home, now = {}; /* what a department in the file is called today */
  if (!allLists(data).length && !ownDepts(data).length && !(home.gone || []).length) {
    if (saved.depts.length || saved.gone.length) run({ col: "family", id: "home", patch: { depts: saved.depts, gone: saved.gone, was: saved.was } });
    plan.depts = saved.depts.slice();
  } else {
    var add = [], was = Object.assign({}, home.was);
    saved.depts.forEach(function (d) {
      if (deptNames(next).concat(add).some(function (h) { return nameKey(h) === nameKey(d); })) return;
      var first = saved.was[d], today = DEPT_NAMES.indexOf(first) > -1 && nameNow(next, first);
      if (today) { now[d] = today; return; } /* it was a renamed built-in one, and that one is here */
      add.push(d); if (first) was[d] = first;
    });
    if (add.length) run({ col: "family", id: "home", patch: Object.assign({ depts: ownDepts(next).concat(add) }, JSON.stringify(was) === JSON.stringify(home.was || {}) ? {} : { was: was }) });
    plan.depts = add;
  }
  var art = Object.assign({}, next.family.home.art), more = false;
  Object.keys(saved.art).forEach(function (d) { var name = now[d] || d; if (!art[name] && deptNames(next).indexOf(name) > -1) { art[name] = saved.art[d]; more = true; } });
  if (more) run({ col: "family", id: "home", patch: { art: art } });
  var goesTo = {};
  saved.lists.forEach(function (l) {
    var same = next.lists[l.id] ? l.id : (allLists(next).filter(function (h) { return nameKey(h.name) === nameKey(l.name); })[0] || {}).id;
    goesTo[l.id] = same || l.id;
    if (same) return;
    plan.lists.push(l.name);
    run({ col: "lists", id: l.id, set: Object.assign({ name: l.name, stores: l.stores, depts: l.depts.map(function (d) { return now[d] || d; }), pos: l.pos }, l.icon ? { icon: l.icon } : {}, l.dropped.length ? { dropped: l.dropped } : {}) });
  });
  var held = photosIn(data);
  saved.items.forEach(function (x) {
    var list = goesTo[x.list] || "", id = itemId(list, x.name); /* "": the general list */
    if (next.items[id] || (!list && copiesOf(next, x.name).length)) return;
    var full = saved.photos[x.photo] || held.indexOf(x.photo) > -1;
    if (full && held.indexOf(x.photo) < 0) { held.push(x.photo); ops.push({ col: "photos", id: x.photo, set: { image: full } }); }
    run({ col: "items", id: id, set: Object.assign({}, x, { list: list, cat: knownDept(next, now[x.cat] || x.cat), photo: full ? x.photo : "", thumb: full ? x.thumb : "" }) });
    plan.items++;
  });
  var have = {};
  bought.forEach(function (p) { have[purchaseId(p.list, p.name, p.at)] = 1; });
  saved.purchases.forEach(function (p) {
    var list = goesTo[p.list], id = list && purchaseId(list, p.name, p.at);
    if (!id || have[id]) return;
    have[id] = 1; ops.push({ col: "purchases", id: id, set: Object.assign({}, p, { list: list }) });
  });
  return plan;
}
