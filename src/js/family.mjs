/* The family's shared lists: what they hold, and how each change is written.
   No DOM and no network here. A change is a list of small writes, so two phones
   can change different things in one list at the same moment, and undoing a
   change puts back only what that change touched:
     { col, id, set: {whole document} } | { col, id, patch: {fields} } | { col, id, del: true }
     { col, id, merge: {fields} }: a patch that makes the document if it is not there */
import { guessDeptSymbol, isSymbol, symbolArt } from "./symbols.mjs";
import { DEPT_NAMES, DEPTS, EXTRA_DEPTS, OTHER_DEPT, builtIn, commonProducts, deptFor, isKnownDept, ownDeptFor } from "./departments.mjs";

export var LIST_UNITS = ["יח׳", "ק״ג", "אריזות", "ליטר"];
/* A product that was ticked or taken off stays at the bottom of its list, under
   "ירדו מהרשימה", until someone puts it back or presses סיום קנייה. For this long
   a tick counts as part of the shop going on now: it is in the progress, and
   putting it back also takes back the purchase. */
export var CART_MS = 4 * 3600 * 1000;

export var family = {
  kind: "",             /* "firebase", or "demo" for test data */
  status: "signedout",  /* signedout | loading | ready | denied | failed */
  me: "", online: true,
  fresh: false,         /* the products came from the server, not from an empty memory */
  waiting: false,       /* this phone holds changes that have not reached the others yet */
  slow: false,          /* and has held them for a while */
  data: emptyFamily()
};
export function emptyFamily() { return { family: { home: { emails: [], names: {} } }, lists: {}, items: {} }; }

/* ---------- people ---------- */
export function members() { return family.data.family.home.emails; }
export function nameOf(email) { return family.data.family.home.names[email] || String(email || "").split("@")[0]; }

/* ---------- questions ---------- */
export function nameKey(name) { return String(name || "").trim().replace(/\s+/g, " ").replace(/['`’]/g, "׳").replace(/["”“]/g, "״").toLowerCase(); }
/* made from the name, so two people adding the same product at once add it once */
export function itemId(listId, name) { return listId + "~" + encodeURIComponent(nameKey(name)); }
function byPos(a, b) { return a.pos - b.pos || (a.id < b.id ? -1 : 1); }
function rowsOf(docs) { return Object.keys(docs).map(function (id) { return Object.assign({ id: id }, docs[id]); }); }
export function allLists(data) { return rowsOf(data.lists).sort(byPos); }
export function itemsIn(data, listId) { return rowsOf(data.items).filter(function (x) { return x.list === listId; }).sort(byPos); }
/* `off` says why a product is not on the list: TICKED, or REMOVED without being
   bought. Ticks from before 8.8.0 have none, and go to "bought before" by age. */
export var TICKED = 1;
export var REMOVED = 2;
export function stageOf(item, now) { return !item.boughtAt ? "need" : item.off || now - item.boughtAt < CART_MS ? "off" : "past"; }
export function justBought(item, now) { return !!item.boughtAt && item.off !== REMOVED && now - item.boughtAt < CART_MS; }

/* ---------- departments ----------
   The built-in ones, and the family's own, which sit on the family's document
   so everyone has them: `depts` are their names, `gone` the built-in ones the
   family took out, `was` the first name of each renamed one. Renaming a built-in
   one takes it out and adds one of their own in its place, so a phone that still
   runs 8.2.1, which knows only `depts`, shows its products under the new name. */
export function ownDepts(data) { return data.family.home.depts || []; }
function goneDepts(data) { return data.family.home.gone || []; }
function firstNames(data) { return data.family.home.was || {}; }
/* what a built-in department is called now; "" when it was deleted */
export function nameNow(data, dept) {
  if (goneDepts(data).indexOf(dept) < 0) return dept;
  return ownDepts(data).filter(function (d) { return firstNames(data)[d] === dept; })[0] || "";
}
export function deptNames(data) {
  var builtIns = DEPT_NAMES.filter(function (d) { return d !== OTHER_DEPT; }).map(function (d) { return nameNow(data, d); }).filter(Boolean);
  return builtIns.concat(ownDepts(data).filter(function (d) { return builtIns.indexOf(d) < 0; }), OTHER_DEPT);
}
/* a department that is gone counts as "אחר" */
export function knownDept(data, cat) {
  if (ownDepts(data).indexOf(cat) > -1) return cat;
  return DEPTS[cat] && nameNow(data, cat) || OTHER_DEPT;
}
/* where a product belongs, from the category saved with its price and its name */
export function deptOf(data, name, category) {
  if (ownDepts(data).indexOf(category) > -1) return category;
  var renamed = category && !DEPTS[category] && ownDepts(data).filter(function (d) { return firstNames(data)[d] === category; })[0];
  if (renamed) return renamed;
  var d = nameNow(data, deptFor(name, category)) || nameNow(data, deptFor(name)) || OTHER_DEPT;
  return d === OTHER_DEPT ? ownDeptFor(ownDepts(data), name, firstNames(data)) : d;
}
/* What to save with a price: the first name of a renamed department. Prices stay
   on each phone, so nobody can rewrite them when the family changes a name. */
export function firstName(data, dept) {
  var first = firstNames(data)[dept];
  return first && deptOf(data, "", first) === dept ? first : dept;
}
/* one product on every list that knows it, in the order of the lists */
export function copiesOf(data, name) {
  var k = productKey(itemId("", name));
  return allLists(data).map(function (l) { return itemId(l.id, name); }).filter(function (id) { return data.items[id]; }).map(function (id) { return Object.assign({ id: id }, data.items[id]); })
    .concat(generalItems(data).filter(function (x) { return productKey(x.id) === k; }));
}
/* ---------- the general product list ----------
   The products belong to the family, not to a list. One that is on no list is
   kept too: under no list (list ""), or as it was when its list was deleted. */
export function generalItems(data) { return rowsOf(data.items).filter(function (x) { return !data.lists[x.list]; }).sort(byPos); }
export function addGeneralOps(data, product, me) {
  return copiesOf(data, product.name).length ? [] : addOps(data, "", Object.assign({}, product, { boughtAt: 1 }), me);
}
/* off one list for good; the last copy moves to the general list */
export function dropOps(data, item) {
  var last = copiesOf(data, item.name).length < 2, kept = Object.assign({}, data.items[item.id], { list: "", boughtAt: 1, boughtBy: "", off: 0 });
  if (last) return removeOps(item).concat({ col: "items", id: itemId("", item.name), set: kept });
  /* what only this copy had moves to another one */
  var other = copiesOf(data, item.name).filter(function (x) { return x.id !== item.id; }), more = {}, note = noteOf(data, item.id);
  if (item.photo && !other.some(function (x) { return x.photo; })) { more.photo = item.photo; more.thumb = item.thumb; }
  if (note && !other.some(function (x) { return x.note === note; })) more.note = note;
  return removeOps(item).concat(Object.keys(more).length ? { col: "items", id: other[0].id, patch: more } : []);
}
/* out of the family altogether, on every list */
export function deleteProductOps(data, name) { return copiesOf(data, name).reduce(function (ops, x) { return ops.concat(removeOps(x)); }, []); }
/* לימון and לימונים: maybe the same thing, for a person to decide */
export function looseKey(name) { return nameKey(name).split(" ").map(function (w) { return w.length > 3 ? w.replace(/(ים|ות|ה)$/, "").replace(/[ךםןףץ]$/, function (c) { return "כמנפצ"["ךםןףץ".indexOf(c)]; }) : w; }).join(" "); }
/* the symbol someone picked for a department (`art`, by its name today); without one a
   renamed department keeps the one it had */
function pickedArt(data) { return data.family.home.art || {}; }
export function deptSymbol(data, name) {
  var picked = pickedArt(data)[name], first = firstNames(data)[name];
  return isSymbol(picked) ? picked : guessDeptSymbol(isKnownDept(first) ? first : name);
}
export function artOf(name) { return symbolArt(deptSymbol(family.data, name)); }
export function deptSymbolOps(data, name, id) {
  var art = Object.assign({}, pickedArt(data)); art[name] = id;
  return [homeOp({ art: art })];
}
/* the ready-made departments the family does not have: never added, or deleted */
export function deptsToAdd(data) {
  var have = deptNames(data).map(nameKey), was = firstNames(data), used = ownDepts(data).map(function (d) { return was[d]; });
  return goneDepts(data).concat(EXTRA_DEPTS.map(function (x) { return x.name; })).filter(function (d) { return have.indexOf(nameKey(d)) < 0 && used.indexOf(d) < 0; });
}
/* the family's department order for a list; a department added later goes last,
   before "אחר" when that one stands at the end */
export function deptOrder(data, list) {
  var names = deptNames(data), order = (list.depts || []).filter(function (d) { return names.indexOf(d) > -1; }), late = names.filter(function (d) { return order.indexOf(d) < 0; });
  var end = order[order.length - 1] === OTHER_DEPT ? order.length - 1 : order.length;
  return order.slice(0, end).concat(late, order.slice(end));
}
/* one list, ready to draw */
export function viewOf(data, listId, now) {
  var all = itemsIn(data, listId), list = data.lists[listId];
  function stage(s) { return all.filter(function (x) { return stageOf(x, now) === s; }); }
  function newest(a, b) { return b.boughtAt - a.boughtAt || byPos(a, b); }
  var need = stage("need"), off = stage("off").sort(newest), done = off.filter(function (x) { return justBought(x, now); }).length, total = need.length + done;
  var groups = byDept(deptOrder(data, list), need, function (x) { return knownDept(data, x.cat); });
  return { need: need, off: off, done: done, past: stage("past").sort(newest), groups: groups, total: total, pct: total ? Math.round(done / total * 100) : 0 };
}
export function amountText(item) { return qtyText(item.qty) + " " + (item.qty === 1 && item.unit === "אריזות" ? "אריזה" : item.unit); }
function qtyText(n) { return String(Math.round(n * 100) / 100); }
export function stepQty(item, dir) {
  var by = item.unit === "ק״ג" ? 0.5 : 1, next = Math.round((item.qty + dir * by) * 100) / 100;
  return next > 0 ? next : item.qty;
}

/* ---------- changes ---------- */
function lastPos(rows) { return rows.reduce(function (m, x) { return Math.max(m, x.pos); }, 0); }
function dayOf(ms) { var d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
/* one a day for each product: what "קניות קודמות" is made of */
export function purchaseId(listId, name, at) { return itemId(listId, name) + "~" + dayOf(at); }
function purchase(item, by, at) {
  return { col: "purchases", id: purchaseId(item.list, item.name, at), set: { list: item.list, name: item.name, cat: item.cat, qty: item.qty, unit: item.unit, by: by, at: at } };
}
function backOp(id, me) { return { col: "items", id: id, patch: { boughtAt: 0, boughtBy: "", off: 0, by: me } }; }
export function addOps(data, listId, product, me) {
  var id = itemId(listId, product.name), was = data.items[id];
  if (was) return was.boughtAt ? [backOp(id, me)] : [];
  return [{ col: "items", id: id, set: {
    list: listId, name: product.name.trim().replace(/\s+/g, " "), cat: product.cat && knownDept(data, product.cat) === product.cat ? product.cat : deptOf(data, product.name), qty: product.qty || 1,
    unit: LIST_UNITS.indexOf(product.unit) < 0 ? LIST_UNITS[0] : product.unit, note: product.note || noteOf(data, id), by: me,
    pos: lastPos(itemsIn(data, listId)) + 1, boughtAt: product.boughtAt || 0, boughtBy: "", times: product.times || 0, photo: product.photo || "", thumb: product.photo ? product.thumb : "" } }];
}
/* several at once. What is already on the list, or was bought just now, stays
   as it is. */
export function addManyOps(data, listId, products, me, now) {
  var next = { family: data.family, lists: data.lists, items: Object.assign({}, data.items) }, ops = [];
  products.forEach(function (p) {
    var was = next.items[itemId(listId, p.name)], more = was && justBought(was, now) ? [] : addOps(next, listId, p, me);
    applyOps(next, more); ops = ops.concat(more);
  });
  return ops;
}
/* purchases of one list as shops: newest day first, in department order inside */
export function shopsOf(data, purchases, listId) {
  var days = {}, order = deptOrder(data, data.lists[listId] || {});
  function place(p) { return order.indexOf(knownDept(data, p.cat)); }
  purchases.forEach(function (p) { if (p.list === listId) { var d = dayOf(p.at); (days[d] = days[d] || { day: d, at: p.at, items: [] }).items.push(p); } });
  return Object.keys(days).sort().reverse().map(function (d) {
    days[d].items.sort(function (a, b) { return place(a) - place(b) || a.at - b.at; });
    return days[d];
  });
}
/* one tap: bought, or back on the list. A tick from just now was a mistake, so its
   purchase goes too; an older one really happened, and stays in the past shops. */
export function tapOps(item, me, now) {
  var at = item.boughtAt, times = item.times || 0;
  if (!at) return [{ col: "items", id: item.id, patch: { boughtAt: now, boughtBy: me, off: TICKED, times: times + 1 } }, purchase(item, me, now)];
  if (!justBought(item, now)) return [backOp(item.id, me)];
  var bought = purchase(item, item.boughtBy, at);
  return [{ col: "items", id: item.id, patch: { boughtAt: 0, boughtBy: "", off: 0, times: Math.max(0, times - 1) } }, { col: "purchases", id: bought.id, del: true, was: bought.set }];
}
/* off the list without buying it: no purchase, and easy to put back */
export function takeOffOps(item, me, now) { return [{ col: "items", id: item.id, patch: { boughtAt: now, boughtBy: me, off: REMOVED } }]; }
/* everything still to buy goes down to ירדו מהרשימה, as if each was taken off */
export function clearOps(data, listId, me, now) {
  return viewOf(data, listId, now).need.reduce(function (ops, x) { return ops.concat(takeOffOps(x, me, now)); }, []);
}
/* סיום קנייה: what came off the list moves to "bought before", for everyone. The ticks
   move back in time, so phones that do not know this button see it too, also
   when their clock is slow. The shop itself was written with each tick. */
export function finishOps(data, listId, now) {
  return viewOf(data, listId, now).off.reduce(function (ops, x) {
    return ops.concat(neverBought(x) ? dropOps(data, x) : { col: "items", id: x.id, patch: { off: 0, boughtAt: Math.min(x.boughtAt, now) - 2 * CART_MS } });
  }, []).concat(rememberOps(data, listId, viewOf(data, listId, now).off.filter(neverBought)));
}
/* ---------- what a list let go ----------
   A product that leaves a list for good is one of all the products again, and the list
   itself keeps its name (`dropped`), so bringing everything back finds it. */
var DROPPED_MAX = 100;
function rememberOps(data, listId, items) {
  if (!items.length || !data.lists[listId]) return [];
  var names = items.map(function (x) { return nameKey(x.name); });
  var kept = (data.lists[listId].dropped || []).filter(function (x) { return names.indexOf(nameKey(x.name)) < 0; });
  return [{ col: "lists", id: listId, patch: { dropped: kept.concat(items.map(function (x) { return { name: x.name, qty: x.qty, unit: x.unit }; })).slice(-DROPPED_MAX) } }];
}
/* one product off the list for good */
export function forgetOps(data, item) { return dropOps(data, item).concat(rememberOps(data, item.list, [item])); }
/* not the ones that are on the list again, or that the family deleted everywhere since */
export function droppedFrom(data, listId) {
  return ((data.lists[listId] || {}).dropped || []).filter(function (x) { return !data.items[itemId(listId, x.name)] && copiesOf(data, x.name).length; });
}
/* taken off without buying, and this list never bought it before: it goes back to
   being one of all the products, and does not pass for something that was bought */
export function neverBought(x) { return x.off === REMOVED && !x.times; }
/* back on the list, all at once: what came off it, and (`past`) also what was bought before
   and what the list let go */
export function returnAllOps(data, listId, me, now, past) {
  var v = viewOf(data, listId, now);
  return v.off.concat(past ? v.past : []).reduce(function (ops, x) { return ops.concat(tapOps(x, me, now)); }, []).concat(past ? droppedOps(data, listId, me, now) : []);
}
function droppedOps(data, listId, me, now) {
  if (!((data.lists[listId] || {}).dropped || []).length) return [];
  return addManyOps(data, listId, droppedFrom(data, listId).map(function (x) {
    return Object.assign({}, copiesOf(data, x.name)[0], { qty: x.qty, unit: x.unit, boughtAt: 0, times: 0 });
  }), me, now).concat({ col: "lists", id: listId, patch: { dropped: [] } });
}
export function removeOps(item) { return [{ col: "items", id: item.id, del: true }]; }
/* ---------- notes ----------
   A product has one note, the same in every list. Each list's copy keeps the
   text, so deleting a list loses nothing. Copies that differ (written before
   8.4.0, or by a phone that has not updated) are shown together until someone
   edits the note, which then writes the one text to all of them. */
function productKey(id) { return id.slice(id.indexOf("~") + 1); }
export function notesOf(data) {
  var all = {}, out = {};
  Object.keys(data.items).forEach(function (id) { var n = data.items[id].note, k = productKey(id); if (n) (all[k] = all[k] || []).push(n); });
  Object.keys(all).forEach(function (k) {
    var texts = all[k].filter(function (n, i) { return all[k].indexOf(n) === i; });
    out[k] = texts.filter(function (n) { return !texts.some(function (m) { return m !== n && m.indexOf(n) > -1; }); }).join(", ");
  });
  return out;
}
export function noteOf(data, id, notes) { return (notes || notesOf(data))[productKey(id)] || ""; }
/* The name is part of the id, so a new name is a new document. The name, the note
   and the department belong to the product, so every copy gets them. A list that
   already has the new name keeps both. */
export function editOps(data, item, next) {
  var id = itemId(item.list, next.name), patch = {}, shared = {}, note = noteOf(data, item.id);
  ["name", "qty", "unit", "cat"].forEach(function (k) { if (next[k] !== item[k]) patch[k] = next[k]; });
  if (id !== item.id) return rowsOf(data.items).filter(function (x) { return productKey(x.id) === productKey(item.id); }).reduce(function (ops, x) {
    var to = itemId(x.list, next.name), gone = { col: "items", id: x.id, del: true };
    if (data.items[to]) return data.lists[x.list] ? ops : ops.concat(gone);
    return ops.concat(gone, { col: "items", id: to, set: Object.assign({}, data.items[x.id], x.id === item.id ? patch : { name: next.name, cat: next.cat }, { note: next.note }) });
  }, []);
  if (next.note !== note) shared.note = next.note;
  if (next.cat !== item.cat) shared.cat = next.cat;
  if ("note" in shared && next.note !== item.note) patch.note = next.note;
  return [{ id: id, patch: patch }].concat(rowsOf(data.items).filter(function (x) { return x.id !== id && productKey(x.id) === productKey(id); }).map(function (x) {
    var more = {};
    Object.keys(shared).forEach(function (k) { if (x[k] !== shared[k]) more[k] = shared[k]; });
    return { id: x.id, patch: more };
  })).filter(function (o) { return Object.keys(o.patch).length; }).map(function (o) { return { col: "items", id: o.id, patch: o.patch }; });
}

/* a place between two neighbours; only the moved one is written */
function placed(rows, movedId, refId, after) {
  var rest = rows.filter(function (x) { return x.id !== movedId; }), at = rest.findIndex(function (x) { return x.id === refId; });
  if (at < 0) return null;
  if (after) at++;
  var before = rest[at - 1], next = rest[at];
  return !before ? next.pos - 1 : !next ? before.pos + 1 : (before.pos + next.pos) / 2;
}
export function moveListOps(data, id, refId, after) {
  var pos = placed(allLists(data), id, refId, after);
  return pos == null || id === refId ? [] : [{ col: "lists", id: id, patch: { pos: pos } }];
}
export function moveDeptOps(data, listId, dept, ref, after) {
  if (dept === ref) return [];
  var order = deptOrder(data, data.lists[listId]).filter(function (d) { return d !== dept; });
  order.splice(order.indexOf(ref) + (after ? 1 : 0), 0, dept);
  return [{ col: "lists", id: listId, patch: { depts: order } }];
}
/* `icon`: the drawing someone picked. Without one the app goes by the name (`iconOf`). */
export function newListOps(data, id, name, stores, icon) {
  return [{ col: "lists", id: id, set: Object.assign({ name: name, stores: stores, depts: deptNames(data), pos: lastPos(allLists(data)) + 1 }, icon ? { icon: icon } : {}) }];
}
/* its products stay in the general list, and undo has them all in their places */
export function deleteListOps(data, listId) { return [{ col: "lists", id: listId, del: true }]; }
/* its name stays for as long as its shops can be looked back at */
export var DAYS_BACK = 90;
export function oldListOps(data, listId, now) {
  var was = data.family.home.oldLists || {}, next = {};
  Object.keys(was).forEach(function (id) { if (now - was[id].at < (DAYS_BACK + 10) * 86400000) next[id] = was[id]; });
  next[listId] = { name: data.lists[listId].name, at: now };
  return [homeOp({ oldLists: next })];
}
export function listNameOf(data, id) { var old = (data.family.home.oldLists || {})[id]; return data.lists[id] ? data.lists[id].name : old ? old.name : "רשימה שנמחקה"; }
/* the shops of all the lists together, also of the ones that are gone */
export function allShops(data, purchases) {
  var ids = purchases.map(function (p) { return p.list; }).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
  return ids.reduce(function (all, id) { return all.concat(shopsOf(data, purchases, id).map(function (s) { return Object.assign(s, { list: id }); })); }, [])
    .sort(function (a, b) { return b.day - a.day || b.at - a.at; });
}
/* With no reception, the everyday changes to a list wait on the phone and go out
   later. What would write over the rest of the family (departments, lists,
   photos, a product's name or its deletion) waits for a connection. */
export function worksOffline(ops) {
  return ops.every(function (o) {
    if (o.col === "lists") return !!o.patch && Object.keys(o.patch).join() === "dropped";
    return (o.col === "items" || o.col === "purchases") && !(o.del && o.id.charAt(0) === "~");
  });
}
function homeOp(patch) { return { col: "family", id: "home", patch: patch }; }
function withHome(data, patch) { return { family: { home: Object.assign({}, data.family.home, patch) } }; }
function without(names, name) { return names.filter(function (d) { return d !== name; }); }
/* products the new department knows move into it, unless someone has put them
   where the app would not have. A deleted built-in one comes back as it was. */
export function addDeptOps(data, name) {
  var patch = goneDepts(data).indexOf(name) > -1 ? { gone: without(goneDepts(data), name) } : { depts: ownDepts(data).concat(name) }, next = withHome(data, patch);
  return [homeOp(patch)].concat(rowsOf(data.items).filter(function (x) { return knownDept(data, x.cat) === deptOf(data, x.name) && deptOf(next, x.name) === name; })
    .map(function (x) { return { col: "items", id: x.id, patch: { cat: name } }; }));
}
export function renameDeptOps(data, from, to) {
  function swap(names) { return names.map(function (d) { return d === from ? to : d; }); }
  var own = ownDepts(data), gone = goneDepts(data), was = Object.assign({}, firstNames(data)), first = was[from] || from, patch = {};
  delete was[from];
  if (gone.indexOf(to) > -1) { patch.gone = without(gone, to); patch.depts = without(own, from); } /* a built-in one gets its first name back */
  else { patch.depts = own.indexOf(from) < 0 ? own.concat(to) : swap(own); if (first !== to) was[to] = first; }
  if (own.indexOf(from) < 0) patch.gone = (patch.gone || gone).concat(from);
  if (JSON.stringify(was) !== JSON.stringify(firstNames(data))) patch.was = was;
  if (pickedArt(data)[from]) { patch.art = Object.assign({}, pickedArt(data)); patch.art[to] = patch.art[from]; delete patch.art[from]; }
  return [homeOp(patch)].concat(
    allLists(data).filter(function (l) { return (l.depts || []).indexOf(from) > -1; }).map(function (l) { return { col: "lists", id: l.id, patch: { depts: swap(l.depts) } }; }),
    rowsOf(data.items).filter(function (x) { return x.cat === from; }).map(function (x) { return { col: "items", id: x.id, patch: { cat: to } }; }));
}
export function deleteDeptOps(data, name) {
  var was = Object.assign({}, firstNames(data)), patch = ownDepts(data).indexOf(name) < 0 ? { gone: goneDepts(data).concat(name) } : { depts: without(ownDepts(data), name) };
  if (was[name]) { delete was[name]; patch.was = was; }
  if (pickedArt(data)[name]) { patch.art = Object.assign({}, pickedArt(data)); delete patch.art[name]; }
  var next = withHome(data, patch);
  return [homeOp(patch)].concat(rowsOf(data.items).filter(function (x) { return x.cat === name; })
    .map(function (x) { return { col: "items", id: x.id, patch: { cat: deptOf(next, x.name) } }; }));
}
/* ---------- photos ----------
   A product carries a tiny picture for the list. The full one is a document of
   its own that nobody listens to, so it is read only when someone opens it.
   Products with one name may share a photo; once the last of them lets go, the
   full one is deleted (see dropLoosePhotos in sync.mjs). */
export function setPhotoOps(item, id, full, thumb) {
  return [{ col: "photos", id: id, set: { image: full } }, { col: "items", id: item.id, patch: { photo: id, thumb: thumb } }];
}
export function removePhotoOps(item) { return [{ col: "items", id: item.id, patch: { photo: "", thumb: "" } }]; }
export function photosIn(data) {
  var ids = {};
  Object.keys(data.items).forEach(function (id) { if (data.items[id].photo) ids[data.items[id].photo] = 1; });
  return Object.keys(ids);
}
export function membersOps(emails) { return [{ col: "family", id: "home", patch: { emails: emails } }]; }

/* ---------- applying and undoing ---------- */
export function applyOps(data, ops) {
  ops.forEach(function (o) {
    var docs = data[o.col];
    if (!docs) return; /* purchases and photos are fetched when asked for, not kept here */
    if (o.del) delete docs[o.id];
    else if (o.set) docs[o.id] = Object.assign({}, o.set);
    else if (o.merge) docs[o.id] = Object.assign({}, docs[o.id], o.merge);
    else if (docs[o.id]) docs[o.id] = Object.assign({}, docs[o.id], o.patch);
  });
}
/* worked out before the change is made */
export function invertOps(data, ops) {
  return ops.map(function (o) {
    var was = data[o.col] ? data[o.col][o.id] : o.was;
    if (!o.patch) return was ? { col: o.col, id: o.id, set: Object.assign({}, was) } : { col: o.col, id: o.id, del: true };
    var back = {};
    Object.keys(o.patch).forEach(function (k) { back[k] = was && was[k] !== undefined ? was[k] : null; });
    return { col: o.col, id: o.id, patch: back };
  }).reverse();
}

/* ---------- search ----------
   What this list knows, then the other lists, then the price catalogue, then
   common products. One line per name. The words can come in any order, and a
   product is found by its note too. */
function knownTo(data, products, listId) {
  var seen = {}, out = [], notes = notesOf(data);
  function add(name, cat, unit, times, from) {
    var k = nameKey(name), had = seen[k];
    if (k && !had) { had = seen[k] = { name: name, cat: cat, unit: unit, times: times || 0, order: out.length }; out.push(had); }
    if (had && from && !had.says) had.says = noteOf(data, from.id, notes);
    if (had && !had.photo && from && from.photo) { had.photo = from.photo; had.thumb = from.thumb; }
  }
  var mine = itemsIn(data, listId), others = rowsOf(data.items).filter(function (x) { return x.list !== listId; });
  mine.concat(others).forEach(function (x) { add(x.name, knownDept(data, x.cat), x.unit, x.times, x); });
  products.forEach(function (p) { add(p.name, deptOf(data, p.name, p.category), p.defaultUnit === "kg" || p.defaultUnit === "g" ? "ק״ג" : LIST_UNITS[0]); });
  var own = out.length;
  commonProducts().forEach(function (c) { add(c.name, deptOf(data, c.name, c.cat), LIST_UNITS[0]); });
  return { all: out, own: out.slice(0, own) };
}
/* What the add screen shows before anything is typed: what this list had before
   (the most bought first), then every product the family has, by department in
   this list's walking order. A family that has only just started gets the common
   products too. */
var FEW = 30;
export function toAdd(data, products, listId) {
  var known = knownTo(data, products, listId), rows = known.own.length < FEW ? known.all : known.own, byKey = {};
  rows.forEach(function (x) { byKey[nameKey(x.name)] = x; });
  var used = itemsIn(data, listId).filter(function (x) { return x.boughtAt && !neverBought(x); }).sort(function (a, b) { return (b.times || 0) - (a.times || 0) || b.boughtAt - a.boughtAt; }).map(function (x) { return byKey[nameKey(x.name)]; });
  return { used: used, groups: byDept(deptOrder(data, data.lists[listId]), rows.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }), function (x) { return x.cat; }) };
}
/* rows under their departments, in the given order, the empty ones left out */
export function byDept(order, rows, deptFor) {
  return order.map(function (d) { return { dept: d, items: rows.filter(function (x) { return deptFor(x) === d; }) }; }).filter(function (g) { return g.items.length; });
}
export function suggest(data, products, listId, query, limit) {
  var out = knownTo(data, products, listId).all, q = nameKey(query);
  if (!q) {
    out = out.filter(function (x) { return !data.items[itemId(listId, x.name)] || data.items[itemId(listId, x.name)].boughtAt; });
    out.sort(function (a, b) { return b.times - a.times || a.order - b.order; });
    return out.slice(0, limit);
  }
  var words = q.split(" ");
  function hasAll(text) { return words.every(function (w) { return text.indexOf(w) > -1; }); }
  function rank(x) {
    var k = nameKey(x.name);
    return k === q ? 0 : k.indexOf(q) === 0 ? 1 : k.indexOf(" " + q) > -1 ? 2 : k.indexOf(q) > -1 ? 3 : hasAll(k) ? 4 : hasAll(k + " " + nameKey(x.says)) ? 5 : 9;
  }
  return out.map(function (x) { return Object.assign(x, { rank: rank(x) }); }).filter(function (x) { return x.rank < 9; })
    .sort(function (a, b) { return a.rank - b.rank || b.times - a.times || a.order - b.order; }).slice(0, limit);
}

/* ---------- bringing lists in from OurGroceries ----------
   Their JSON has no published format, so this looks for the shape rather than
   for exact names: things with a name and a list of named things inside.
   Plain text or CSV works too, one product a line: "תפוחים (3)". */
export function readLists(text, fallbackName) {
  var found = [], cats = {};
  function label(x) { return typeof x === "string" ? x : x && typeof x === "object" ? String(x.name || x.value || x.item || x.title || "") : ""; }
  function product(x) {
    var m = /^(.*?)\s*\((\d+(?:\.\d+)?)\)\s*$/.exec(label(x).trim()), o = typeof x === "object" && x ? x : {};
    var cat = o.category && label(o.category) || cats[o.categoryId] || "";
    return { name: (m ? m[1] : label(x)).trim().slice(0, 60), qty: m ? Number(m[2]) : Number(o.quantity) > 0 ? Number(o.quantity) : 1, unit: String(o.unit || ""), note: String(o.note || o.notes || "").slice(0, 500), category: cat,
      done: !!(o.crossedOff || o.crossedOffAt || o.crossed_off || o.checked) };
  }
  function walk(x) {
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (!x || typeof x !== "object") return;
    var inside = Object.keys(x).filter(function (k) { return Array.isArray(x[k]) && x[k].length && x[k].every(label); })[0];
    if (label(x) && inside) { found.push({ name: label(x).trim(), items: x[inside].map(product).filter(function (p) { return p.name; }) }); return; }
    Object.keys(x).forEach(function (k) { walk(x[k]); });
  }
  function learn(x) {
    if (!x || typeof x !== "object") return;
    Object.keys(x).forEach(function (k) {
      if (/categor/i.test(k) && Array.isArray(x[k])) x[k].forEach(function (c) { if (c && c.id) cats[c.id] = label(c); });
      learn(x[k]);
    });
  }
  var json = null;
  try { json = JSON.parse(text); } catch (e) { /* plain text */ }
  if (Array.isArray(json) && json.length && json.every(function (x) { return label(x) && !Object.keys(x).some(function (k) { return Array.isArray(x[k]); }); })) found.push({ name: "", items: json.map(product) }); /* products of no list */
  else if (json && typeof json === "object") { learn(json); walk(json); }
  else {
    var lines = String(text || "").split(/\r?\n/).map(function (l) { return l.replace(/^[\s\-•*]+/, "").trim(); }).filter(Boolean);
    if (/^(item|name|description)\b/i.test(lines[0] || "")) lines = lines.slice(1).map(function (l) { return l.split(",")[0].replace(/^"|"$/g, ""); });
    if (lines.length) found.push({ name: fallbackName, items: lines.map(product) });
  }
  return found;
}
/* departments the file names and the family does not have yet */
export function missingDepts(data, found) {
  var have = deptNames(data).map(nameKey), out = [];
  found.forEach(function (f) { f.items.forEach(function (p) {
    var name = p.category.trim().replace(/\s+/g, " "), k = nameKey(name);
    if (builtIn(name) && nameNow(data, builtIn(name))) return;
    name = builtIn(name) || name; k = nameKey(name); /* a deleted one comes back */
    if (!name || name.length > 30 || NO_DEPT.test(name) || have.indexOf(k) > -1) return;
    have.push(k); out.push(name);
  }); });
  return out;
}
var NO_DEPT = /^(uncategori[sz]ed|none|other|ללא קטגוריה)$/i;
/* into the family's lists: a list with the same name is added to, never doubled.
   One with no name goes to the general list; `priced` is the department of each
   product this phone has prices for. */
export function importOps(data, found, me, newId, priced) {
  var next = JSON.parse(JSON.stringify(data)), ops = [];
  function run(more) { applyOps(next, more); ops = ops.concat(more); }
  missingDepts(data, found).forEach(function (name) { run(addDeptOps(next, name)); });
  found.forEach(function (f, i) {
    if (!f.name) {
      f.items.forEach(function (p) { run(addGeneralOps(next, { name: p.name, cat: priced && priced[nameKey(p.name)] || deptOf(next, p.name, p.category), unit: p.unit, note: p.note }, me)); });
      return;
    }
    var same = allLists(next).filter(function (l) { return nameKey(l.name) === nameKey(f.name); })[0], id = same ? same.id : newId + i;
    if (!same) run(newListOps(next, id, f.name, []));
    f.items.forEach(function (p) {
      if (next.items[itemId(id, p.name)]) return;
      run(addOps(next, id, { name: p.name, cat: deptOf(next, p.name, p.category), qty: p.qty, unit: p.unit, note: p.note, boughtAt: p.done ? 1 : 0 }, me));
    });
  });
  return ops;
}
