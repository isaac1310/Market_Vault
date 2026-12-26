/* One list, at home and in the shop alike. A tap marks a product as bought, the
   cross takes it off without buying, and either way it waits at the bottom, one
   tap from coming back; there is no shopping mode. One button ends the shop and
   clears the bottom. */
import { esc, linkIn } from "../format.mjs";
import { LIST_UNITS, amountText, artOf, byDept, clearOps, deleteListOps, deptOrder, droppedFrom, editOps, family, finishOps, forgetOps, itemId, itemsIn, knownDept, nameKey, nameOf, noteOf, notesOf, oldListOps, returnAllOps, stepQty, takeOffOps, tapOps, viewOf, REMOVED } from "../family.mjs";
import { isNews, newsOn, newsText, unvisited } from "../news.mjs";
import { cleanName } from "../names.mjs";
import { existing, productNameTaken, storeKey, storeNames, view } from "../catalog.mjs";
import { currentShop, store } from "../store.mjs";
import { money, moneyU } from "../format.mjs";
import { rankEntries, usualPack } from "../pricing.mjs";
import { openEntry } from "../forms.mjs";
import { trashOps } from "../trash.mjs";
import { NEW_DEPT, draftOf, fillDepts } from "../pickers.mjs";
import { ask, backBar, change, closeDialog, commitShared, drawing, el, goBack, icon, linkTo, openDialog, render, thumbImg, toast } from "../ui.mjs";
import { bagArt } from "../bag.mjs";
import { drawPhotoField, openPhotoField } from "./photos.mjs";
import { familyGate, familyNotice, gripBtn } from "./lists.mjs";

var PAST_SHOWN = 12, allPast = "";
/* the list on screen, or null when it is gone or has not arrived */
export function listHere() { return family.status === "ready" && family.data.lists[view.arg] || null; }
export function goneHtml() {
  return familyGate() || '<div class="empty">' + bagArt("bag--mid") + '<h2>הרשימה כבר לא קיימת</h2><button type="button" class="btn btn--primary" data-screen="stores">לכל הרשימות</button></div>';
}

export function listHead() {
  var l = listHere();
  if (!l) return backBar("רשימה", "", "list-back");
  var v = viewOf(family.data, view.arg, Date.now()), left = v.need.length, news = unvisited(newsHere(v));
  return backBar(esc(l.name), "", "list-back",
      '<button type="button" class="icon-btn" data-screen="compare" aria-label="בדיקת מחיר">' + icon("compare") + '</button><button type="button" class="icon-btn" id="listDelete" data-act="list-delete" aria-label="מחיקת הרשימה"' + (family.online ? "" : " disabled") + ">" + icon("bin") + '</button><button type="button" class="btn btn--head" data-screen="edit/' + view.arg + '">עריכה</button>') +
    (v.done ? '<div class="progress"><div class="progress__row"><b class="num">' + v.done + " מתוך " + v.total + " סומנו, " + v.pct + "%</b><span>" + (!left ? "לא נשאר כלום" : left === 1 ? "נשאר מוצר אחד" : "נשארו " + left + " מוצרים") +
      '</span></div><div class="progress__track" role="progressbar" aria-label="התקדמות הקנייה" aria-valuenow="' + v.pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + v.pct + '%"></i></div></div>' : "") +
    (news.length ? '<button type="button" class="news" id="news" data-act="news-go">' + icon("down") + "<span>" + esc(newsText(news)) + "</span></button>" : "");
}
/* what someone else added since this list was opened here */
export function newsHere(v) { return newsOn(view.arg, v.groups.reduce(function (all, g) { return all.concat(g.items); }, []), v.off, family.me, family.fresh || !family.online, Date.now()); }
export function drawList() {
  var l = listHere();
  if (!l) return goneHtml();
  var v = viewOf(family.data, view.arg, Date.now()), past = allPast === view.arg ? v.past : v.past.slice(0, PAST_SHOWN), html = familyNotice(), notes = notesOf(family.data), prices = {};
  store.state.products.forEach(function (p) { if (p.entries.length) prices[nameKey(p.name)] = p; });
  if (!v.need.length) html += '<div class="empty">' + bagArt("bag--mid") + "<h2>" + (v.done ? "הכול סומן" : "אין מה לקנות כרגע") + "</h2>" + (v.done ? finishBtn("btn--primary btn--full") : "") + "<p>" + (v.done ? "הסיום מפנה את הרשימה לקנייה הבאה. מה שקניתם נשמר בקניות קודמות." : "מוסיפים מוצר בכפתור למטה.") + "</p></div>";
  html += v.groups.map(function (g) {
    return '<section class="card card--list card--dept" data-key="dept|' + esc(g.dept) + '"><div class="dept"><button type="button" class="tile-btn" data-act="dept-symbol" data-n="' + esc(g.dept) + '" aria-label="שינוי הסמל של ' + esc(g.dept) + '">' + drawing(artOf(g.dept)) + "</button><h2>" + esc(g.dept) + "</h2>" + gripBtn("dept_" + g.dept, g.dept) + "</div>" + g.items.map(function (x) { var note = noteOf(family.data, x.id, notes), link = linkIn(note); return needRow(x, [link ? link.rest : note, priceLine(prices[nameKey(x.name)], l)].filter(Boolean).join(" · "), link); }).join("") + "</section>";
  }).join("");
  /* what came off the list, whoever took it off, until someone clears it */
  if (v.off.length) html += '<section class="card card--list card--off"><div class="dept"><h2>ירדו מהרשימה</h2><small>לחיצה מחזירה לרשימה</small></div>' + v.off.map(function (x) {
    return slideRow(x, '<button type="button" class="item__main" id="tap_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', החזרה לרשימה">' + offDot(x) + '<span class="item__text"><s>' + esc(x.name) + "</s></span></button>" + photoBtn(x) + editBtn(x) + backBtn(x));
  }).join("") + (v.need.length || !v.done ? '<div class="off__end">' + finishBtn("btn--full") + "</div>" : "") + "</section>";
  if (v.past.length) html += '<section class="card card--list"><div class="dept"><h2>קניתם בעבר</h2><small>לחיצה מחזירה לרשימה</small></div>' + byDept(deptOrder(family.data, l), past, function (x) { return knownDept(family.data, x.cat); }).map(function (g) { return '<div class="dept dept--sub"><h3>' + esc(g.dept) + "</h3></div>" + g.items.map(pastRow).join(""); }).join("") + (past.length < v.past.length ? '<button type="button" class="btn btn--text btn--full" data-act="past-all">עוד ' + (v.past.length - past.length) + "</button>" : "") + "</section>";
  if (el("itemDlg").open) drawPhotoField();
  if (el("cartDlg").open) drawOff(); /* someone else may be ticking too */
  return html;
}
/* where it is cheapest, as far as the family has recorded */
export function priceLine(p, l) {
  if (!p) return "";
  var r = rankEntries(p), top = r.rows[0], here = l.stores.some(function (s) { return storeKey(s) === storeKey(top.entry.storeName); });
  return (r.rows.length > 1 && !here ? "זול יותר ב" : "") + top.entry.storeName + " " + (top.up != null ? moneyU(top.up) + " " + r.basis.label : money(top.snap.price) + " לאריזה");
}
/* the price that was just paid: offered after a tick, never asked for */
function priceAfter(x) {
  var l = listHere(), shops = l ? l.stores.concat(storeNames().filter(function (s) { return storeKey(s) === storeKey(l.name); })) : [], now = currentShop();
  var shop = shops.some(function (s) { return storeKey(s) === storeKey(now); }) || !shops.length ? now : shops.length === 1 || storeKey(shops[0]) === storeKey(l.name) ? shops[0] : "";
  var p = store.state.products.filter(function (y) { return nameKey(y.name) === nameKey(x.name); })[0] || draftOf(x.name), pack = usualPack(p, shop);
  openEntry("add", p, null, { shop: shop, pack: pack || (x.unit === "ק״ג" ? { size: 1, qty: 1, unit: "kg" } : null) });
}
function pastRow(x) {
  return slideRow(x, '<button type="button" class="item__main" id="tap_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', החזרה לרשימה"><span class="dot dot--add">' + icon("plus") + '</span><span class="item__text">' + esc(x.name) + "</span></button>" + photoBtn(x) + editBtn(x));
}
/* bought, or taken off without buying */
function offDot(x) { return x.off === REMOVED ? '<span class="dot dot--off">' + icon("close") + "</span>" : '<span class="dot dot--done">' + icon("check") + "</span>"; }
function finishBtn(kind) { return '<button type="button" class="btn ' + kind + '" id="finish" data-act="cart-finish">סיום קנייה</button>'; }
/* beside the search: past shops, and the whole list at once, both ways. They keep their
   place when there is nothing to do, and then a tap says so. */
export function topBtns() {
  var v = viewOf(family.data, view.arg, Date.now());
  function btn(id, act, pic, label, on) { return '<button type="button" class="btn btn--top" id="' + id + '" data-act="' + act + '"' + (on ? "" : ' aria-disabled="true"') + ">" + icon(pic) + "<span>" + label + "</span></button>"; }
  return '<div class="top-btns">' + btn("openPast", "past-open", "history", "קניות<br>קודמות", true) + btn("listBack", "list-back-all", "undo", "החזרת<br>הכול", backCount(v) > 0) + btn("listClear", "list-clear", "broom", "ניקוי<br>הרשימה", v.need.length > 0) + "</div>";
}
function backCount(v) { return v.off.length + v.past.length + droppedFrom(family.data, view.arg).length; }
function slideRow(x, inside) {
  return '<div class="item"><div class="item__bin" aria-hidden="true">' + icon(x.boughtAt ? "bin" : "close") + "<span>" + (x.boughtAt ? "מחיקה" : "הסרה") + '</span></div><div class="item__slide" data-swipe="' + esc(x.id) + '">' + inside + "</div></div>";
}
function faceOf(email) { return '<span class="face" role="img" aria-label="נוסף על ידי ' + esc(nameOf(email)) + '">' + esc(nameOf(email).charAt(0).toUpperCase()) + "</span>"; }
function photoBtn(x, face) {
  var pic = thumbImg(x.thumb);
  return pic ? '<button type="button" class="photo-btn" id="photo_' + esc(x.id) + '" data-act="photo-open" data-i="' + esc(x.id) + '" aria-label="תמונה של ' + esc(x.name) + '">' + pic + (face || "") + "</button>" : "";
}
function editBtn(x) { return '<button type="button" class="icon-btn edit-btn" id="edit_' + esc(x.id) + '" data-act="item-edit" data-i="' + esc(x.id) + '" aria-label="עריכת ' + esc(x.name) + '">' + icon("pencil") + "</button>"; }
/* down to the bottom of the list without buying, and back up: the same place on both rows */
function offBtn(x) { return '<button type="button" class="icon-btn off-btn" id="off_' + esc(x.id) + '" data-act="item-off" data-i="' + esc(x.id) + '" aria-label="הורדת ' + esc(x.name) + ' מהרשימה">' + icon("close") + "</button>"; }
function backBtn(x) { return '<button type="button" class="icon-btn off-btn off-btn--back" id="back_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="החזרת ' + esc(x.name) + ' לרשימה">' + icon("undo") + "</button>"; }
function needRow(x, note, link) {
  /* who added it sits on the photo when there is one, so the name keeps its room */
  var face = x.by === family.me ? "" : faceOf(x.by), photo = photoBtn(x, face);
  return slideRow(x, '<button type="button" class="item__main" id="tap_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', סימון שנקנה"><span class="dot"></span><span class="item__text">' + esc(x.name) + (photo ? "" : face) + (isNews(x.id) ? ' <span class="tag tag--new">חדש</span>' : "") + (note ? "<small>" + esc(note) + "</small>" : "") + "</span></button>" + photo +
    '<button type="button" class="qty" id="qty_' + esc(x.id) + '" data-act="item-edit" data-i="' + esc(x.id) + '" aria-label="כמות של ' + esc(x.name) + ", " + esc(amountText(x)) + '"><span class="num">' + esc(amountText(x)) + "</span></button>" + editBtn(x) + offBtn(x) + (link ? '<div class="item__link">' + linkTo(link) + "</div>" : ""));
}
export function listFoot() {
  if (!listHere()) return "";
  var n = viewOf(family.data, view.arg, Date.now()).off.length;
  return '<button type="button" class="btn btn--add" id="addItem" data-screen="add/' + view.arg + '">' + icon("plus") + "הוספת מוצר</button>" +
    (n ? '<button type="button" class="btn btn--cart" id="openCart" data-act="cart-open" aria-haspopup="dialog">' + icon("check") + 'ירדו <span class="num">' + n + "</span></button>" : "");
}

/* ---------- actions ---------- */
function listGoneOps(id) {
  var ops = deleteListOps(family.data, id), now = Date.now();
  return ops.concat(oldListOps(family.data, id, now), trashOps(family.data, "list", listHere().name, ops, [], family.me, now));
}
/* for the whole family, so it asks first, and undo brings back the list with all in it */
export function deleteList(leave) {
  var l = listHere(), id = view.arg, n = itemsIn(family.data, id).length;
  ask("למחוק את הרשימה " + l.name + "? היא תימחק אצל כל המשפחה" + (n === 0 ? "." : ". המוצרים שבה יישארו בכל המוצרים.") + " אפשר לשחזר אותה בהגדרות במשך 30 יום.", "מחיקה", true).then(function (yes) {
    if (yes && change("הרשימה נמחקה: " + l.name, listGoneOps(id))) leave();
  });
}
export function itemById(id) { return family.data.items[id] ? Object.assign({ id: id }, family.data.items[id]) : null; }
/* off the list first, and from the bottom of it for good; the product itself is
   deleted in כל המוצרים */
export function removeItem(id) { var x = itemById(id); if (x) change(x.boughtAt ? "נמחק מהרשימה: " + x.name : "ירד מהרשימה: " + x.name, x.boughtAt ? forgetOps(family.data, x) : takeOffOps(x, family.me, Date.now())); }
/* ---------- off the list ----------
   Under the thumb for the whole trip: what came off, the last one first, and
   one tap puts it back. The sheet stays open, for more than one mistake. */
function drawOff() {
  var l = listHere(), off = l ? viewOf(family.data, view.arg, Date.now()).off : [];
  if (!off.length) { closeDialog(el("cartDlg")); return; }
  el("cartTitle").textContent = "ירדו מהרשימה, " + off.length;
  el("cartBody").innerHTML = '<div class="rows">' + off.map(function (x) {
    var at = new Date(x.boughtAt), time = at.toDateString() === new Date().toDateString() ? String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") : String(at.getDate()).padStart(2, "0") + "/" + String(at.getMonth() + 1).padStart(2, "0");
    return '<button type="button" class="item__main" data-act="cart-back" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', החזרה לרשימה">' + offDot(x) + '<span class="item__text">' + esc(x.name) + "<small>" + (x.off === REMOVED ? "הוסר בלי קנייה" : esc(amountText(x))) + " · " + esc(nameOf(x.boughtBy)) + ', <span class="num">' + time + '</span></small></span><span class="undo">' + icon("undo") + "החזרה</span></button>";
  }).join("") + "</div>";
}
var shown = null;
export function openItem(x) {
  shown = Object.assign({}, x);
  el("iTitle").textContent = x.name;
  el("iRemove").textContent = x.boughtAt ? "מחיקה" : "הסרה מהרשימה";
  el("iName").value = x.name; el("iNote").value = noteOf(family.data, x.id); drawNoteLink();
  el("iUnit").innerHTML = LIST_UNITS.map(function (u) { return "<option>" + u + "</option>"; }).join(""); el("iUnit").value = x.unit;
  fillDepts("iCat", x.cat);
  drawQty();
  openPhotoField(x.id);
  openDialog(el("itemDlg"), saveItem); /* closing keeps what was changed: there is nothing to confirm */
}
function drawNoteLink() { el("iLink").innerHTML = linkTo(linkIn(el("iNote").value)); }
function drawQty() { el("iQty").textContent = Math.round(shown.qty * 100) / 100; }
function saveItem() {
  var x = shown && itemById(shown.id), name = cleanName(el("iName").value) || (x && x.name);
  if (!x) return;
  var row = nameKey(name) !== nameKey(x.name) && existing(name), old = row && nameKey(row.name) !== nameKey(x.name) && existing(x.name);
  if (old) name = row.name; /* the product they already have, as it is written there */
  var next = { name: name, qty: shown.qty, unit: el("iUnit").value, note: el("iNote").value.trim(), cat: el("iCat").value === NEW_DEPT ? x.cat : el("iCat").value }, id = itemId(x.list, name);
  if (id !== x.id && family.data.items[id]) { next.name = x.name; toast(name + " כבר ברשימה, ולכן השם לא שונה."); change("", editOps(family.data, x, next)); return; }
  if (old && old.p && row.p) { next.name = x.name; toast("כבר יש " + name + " עם מחירים משלו, ולכן השם לא שונה."); change("", editOps(family.data, x, next)); return; }
  /* its saved prices follow a new name */
  var p = id !== x.id && !productNameTaken(name) && store.state.products.filter(function (y) { return nameKey(y.name) === nameKey(x.name); })[0];
  if (p) commitShared("", function () { p.name = name; }, editOps(family.data, x, next)); else change("", editOps(family.data, x, next));
}
export var listActions = {
  "cart-open": function () { drawOff(); openDialog(el("cartDlg")); },
  /* one tap, nothing to choose: what came off, and what was bought before */
  "list-back-all": function () {
    var ops = returnAllOps(family.data, view.arg, family.me, Date.now(), true), n = backCount(viewOf(family.data, view.arg, Date.now()));
    if (!n) { toast("אין מוצרים להחזיר לרשימה."); return; }
    change(n === 1 ? "מוצר אחד חזר לרשימה" : n + " מוצרים חזרו לרשימה", ops);
  },
  "cart-back": function (d) { var x = itemById(d.i); if (x && x.boughtAt) change("", tapOps(x, family.me, Date.now())); },
  "cart-all-back": function () { var ops = returnAllOps(family.data, view.arg, family.me, Date.now()); change("הכול חזר לרשימה", ops); },
  "cart-finish": function () {
    var ops = finishOps(family.data, view.arg, Date.now()), n = viewOf(family.data, view.arg, Date.now()).off.length;
    if (change("הקנייה הסתיימה: " + (n === 1 ? "מוצר אחד" : n + " מוצרים"), ops)) window.scrollTo(0, 0);
  },
  "list-back": function () { goBack("stores"); },
  "list-clear": function () {
    var ops = clearOps(family.data, view.arg, family.me, Date.now());
    if (!ops.length) { toast("הרשימה כבר ריקה."); return; }
    change(ops.length === 1 ? "מוצר אחד ירד מהרשימה" : ops.length + " מוצרים ירדו מהרשימה", ops);
  },
  "list-delete": function () { deleteList(function () { goBack("stores"); }); },
  "item-tap": function (d) {
    var x = itemById(d.i);
    if (x) change((x.boughtAt ? "חזר לרשימה: " : "סומן: ") + x.name, tapOps(x, family.me, Date.now()), null, x.boughtAt ? null : { label: "מחיר", run: function () { priceAfter(x); } });
  },
  "item-off": function (d) { removeItem(d.i); },
  "item-edit": function (d) { var x = itemById(d.i); if (x) openItem(x); },
  "item-less": function () { shown.unit = el("iUnit").value; shown.qty = stepQty(shown, -1); drawQty(); },
  "item-more": function () { shown.unit = el("iUnit").value; shown.qty = stepQty(shown, 1); drawQty(); },
  "item-remove": function () { closeDialog(el("itemDlg")); removeItem(shown.id); },
  "past-all": function () { allPast = view.arg; render(); }
};
export function wireList() {
  el("iNote").addEventListener("input", drawNoteLink);
  el("itemForm").addEventListener("submit", function (ev) { ev.preventDefault(); closeDialog(el("itemDlg")); saveItem(); });
}
