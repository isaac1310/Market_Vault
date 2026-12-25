/* What others added to a list while it is open here. No DOM, no network: the
   products on screen are compared with the ones that were there at the opening,
   so nothing about it is written to the family's data. */
var SETTLE_MS = 10000, visit = null;
export function closeNews() { visit = null; }
/* `need`, `off`: the products still to buy and the ones that came off; `sure`:
   the server has answered, or there is no reception. Until then the list is only
   what this phone remembered, and what comes in belongs to the opening.
   Returns what is new, in the order it stands on the list. */
export function newsOn(listId, need, off, me, sure, now) {
  if (!visit || visit.list !== listId) visit = { list: listId, at: now, settled: false, seen: {}, fresh: {}, shown: {} };
  var n = visit, here = {}, below = {};
  off.forEach(function (x) { below[x.id] = 1; });
  need.forEach(function (x) {
    here[x.id] = 1;
    if (n.seen[x.id] || n.fresh[x.id]) return;
    if (!n.settled || x.by === me) n.seen[x.id] = 1; else n.fresh[x.id] = 1;
  });
  if (sure || now - n.at > SETTLE_MS) n.settled = true;
  Object.keys(n.fresh).forEach(function (id) { if (!here[id]) { seenNow(id); } });
  /* gone from the list altogether: new again when someone adds it again */
  Object.keys(n.seen).forEach(function (id) { if (!here[id] && !below[id]) delete n.seen[id]; });
  return need.filter(function (x) { return n.fresh[x.id]; });
}
function seenNow(id) { delete visit.fresh[id]; delete visit.shown[id]; visit.seen[id] = 1; }
/* whatever this phone itself changes is no news here */
export function noNews(ops) { if (visit) ops.forEach(function (o) { if (o.col === "items") seenNow(o.id); }); }
export function isNews(id) { return !!visit && !!visit.fresh[id]; }
/* the line on top stands until each one was visited; the mark stays on the product */
export function unvisited(rows) { return rows.filter(function (x) { return visit && !visit.shown[x.id]; }); }
export function visitNews(id) { if (visit) visit.shown[id] = 1; }
export function newsText(rows) {
  return rows.length === 1 ? "נוסף מוצר חדש: " + rows[0].name : "נוספו " + rows.length + " מוצרים חדשים: " + rows.slice(0, 2).map(function (x) { return x.name; }).join(", ") + (rows.length > 2 ? " ועוד" : "");
}
