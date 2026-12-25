/* What was deleted in the last month, so a mistake noticed the next day can still
   be put back. No DOM, no network.
   Each deletion leaves one document beside the photos: a place nobody listens to,
   read only when someone opens נמחקו לאחרונה, and already covered by the rules.
     { trash: 1, at, by, kind, name, docs: [{col, id, set}], products: [products with only the prices that went] } */
import { nameKey } from "./family.mjs";

export var TRASH_DAYS = 30;
export var KINDS = { product: "מוצר", list: "רשימה", price: "מחיר", shop: "חנות" };
function copy(x) { return JSON.parse(JSON.stringify(x)); } /* also drops what was never set, which Firestore refuses */
/* `ops` are the deletions themselves: what they delete is what is kept */
export function trashOps(data, kind, name, ops, products, me, now) {
  var docs = ops.filter(function (o) { return o.del && data[o.col] && data[o.col][o.id]; }).map(function (o) { return { col: o.col, id: o.id, set: data[o.col][o.id] }; });
  products = (products || []).filter(function (p) { return p && p.entries.length; });
  return !docs.length && !products.length ? [] : [{ col: "photos", id: "trash_" + now.toString(36) + Math.random().toString(36).slice(2, 7), set: copy({ trash: 1, at: now, by: me, kind: kind, name: name, docs: docs, products: products }) }];
}
export function photosInTrash(entries) {
  return entries.reduce(function (all, t) { return all.concat((t.docs || []).map(function (d) { return d.set.photo; })); }, []).filter(Boolean);
}
/* Back as it was. What the family has made again meanwhile stays as it is now. */
export function restoreOps(data, t) {
  var was = Object.assign({}, t);
  delete was.id;
  return (t.docs || []).filter(function (d) { return data[d.col] && !data[d.col][d.id]; }).map(function (d) { return { col: d.col, id: d.id, set: d.set }; })
    .concat({ col: "photos", id: t.id, del: true, was: was });
}
/* the prices that went, back into this phone's own; the family gets them from there */
export function restorePrices(products, t) {
  (t.products || []).forEach(function (p) {
    var here = products.filter(function (x) { return nameKey(x.name) === nameKey(p.name); })[0];
    if (!here) { products.unshift(copy(p)); return; }
    p.entries.forEach(function (e) { if (!here.entries.some(function (x) { return x.id === e.id; })) here.entries.push(copy(e)); });
  });
}
/* older than a month: out for good, with the photos only they held */
export function expiredOps(entries, held, now) {
  var old = entries.filter(function (t) { return now - t.at > TRASH_DAYS * 86400000; }), kept = held.concat(photosInTrash(entries.filter(function (t) { return old.indexOf(t) < 0; })));
  return old.map(function (t) { return { col: "photos", id: t.id, del: true }; })
    .concat(photosInTrash(old).filter(function (id, i, all) { return all.indexOf(id) === i && kept.indexOf(id) < 0; }).map(function (id) { return { col: "photos", id: id, del: true }; }));
}
