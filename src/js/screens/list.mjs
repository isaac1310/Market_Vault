/* One list, at home and in the shop alike. A tap puts a product in the cart, a
   second one in the cart sheet takes it out; there is no shopping mode. One
   button ends the shop and clears the cart, and it clears by itself too. */
import { esc } from "../format.mjs";
import { LIST_UNITS, amountText, artOf, copiesOf, deleteListOps, editOps, family, finishOps, itemId, itemsIn, nameKey, nameOf, noteOf, notesOf, removeOps, returnAllOps, stepQty, tapOps, viewOf } from "../family.mjs";
import { productNameTaken, view } from "../catalog.mjs";
import { store } from "../store.mjs";
import { NEW_DEPT, fillDepts } from "../pickers.mjs";
import { ask, backBar, change, closeDialog, commitShared, drawing, el, goBack, icon, openDialog, render, thumbImg, toast } from "../ui.mjs";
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
  var v = viewOf(family.data, view.arg, Date.now()), left = v.need.length;
  return backBar(esc(l.name), "", "list-back",
      '<button type="button" class="icon-btn" data-screen="compare" aria-label="בדיקת מחיר">' + icon("compare") + '</button><button type="button" class="icon-btn" id="listDelete" data-act="list-delete" aria-label="מחיקת הרשימה"' + (family.online ? "" : " disabled") + ">" + icon("bin") + '</button><button type="button" class="btn btn--head" data-screen="edit/' + view.arg + '">עריכה</button>') +
    (v.cart.length ? '<div class="progress"><div class="progress__row"><div><b class="num">' + v.cart.length + " מתוך " + v.total + " בעגלה, " + v.pct + "%</b><span>" + (!left ? "הכול בעגלה" : left === 1 ? "נשאר מוצר אחד" : "נשארו " + left + " מוצרים") +
      "</span></div>" + (left ? finishBtn("btn--finish") : "") + '</div><div class="progress__track" role="progressbar" aria-label="התקדמות הקנייה" aria-valuenow="' + v.pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + v.pct + '%"></i></div></div>' : "");
}
export function drawList() {
  var l = listHere();
  if (!l) return goneHtml();
  var v = viewOf(family.data, view.arg, Date.now()), past = allPast === view.arg ? v.past : v.past.slice(0, PAST_SHOWN), html = familyNotice(), notes = notesOf(family.data);
  if (!v.need.length) html += '<div class="empty">' + bagArt("bag--mid") + "<h2>" + (v.cart.length ? "הכול בעגלה" : "אין מה לקנות כרגע") + "</h2>" + (v.cart.length ? finishBtn("btn--primary btn--full") : "") + "<p>" + (v.cart.length ? "הסיום מפנה את הרשימה לקנייה הבאה. מה שקניתם נשמר בקניות קודמות." : "מוסיפים מוצר בכפתור למטה.") + "</p></div>";
  html += v.groups.map(function (g) {
    return '<section class="card card--list card--dept" data-key="dept|' + esc(g.dept) + '"><div class="dept">' + drawing(artOf(g.dept)) + "<h2>" + esc(g.dept) + "</h2>" + gripBtn("dept_" + g.dept, g.dept) + "</div>" + g.items.map(function (x) { return needRow(x, noteOf(family.data, x.id, notes)); }).join("") + "</section>";
  }).join("");
  if (v.past.length) html += '<section class="card card--list"><div class="dept"><h2>קניתם בעבר</h2><small>לחיצה מחזירה לרשימה</small></div>' + past.map(function (x) {
    return slideRow(x, '<button type="button" class="item__main" id="tap_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', החזרה לרשימה"><span class="dot dot--add">' + icon("plus") + '</span><span class="item__text">' + esc(x.name) + "</span></button>" + photoBtn(x) + editBtn(x));
  }).join("") + (past.length < v.past.length ? '<button type="button" class="btn btn--text btn--full" data-act="past-all">עוד ' + (v.past.length - past.length) + "</button>" : "") + "</section>";
  if (el("itemDlg").open) drawPhotoField();
  if (el("cartDlg").open) drawCart(); /* someone else may be ticking too */
  return html;
}
function finishBtn(kind) { return '<button type="button" class="btn ' + kind + '" id="finish" data-act="cart-finish"' + (family.online ? "" : " disabled") + ">סיום קנייה</button>"; }
export function pastBtn() { return '<button type="button" class="btn btn--past" id="openPast" data-act="past-open">' + icon("history") + "<span>קניות קודמות</span></button>"; }
function slideRow(x, inside) {
  return '<div class="item"><div class="item__bin" aria-hidden="true">' + icon("bin") + '<span>מחיקה</span></div><div class="item__slide" data-swipe="' + esc(x.id) + '">' + inside + "</div></div>";
}
function faceOf(email) { return '<span class="face" role="img" aria-label="נוסף על ידי ' + esc(nameOf(email)) + '">' + esc(nameOf(email).charAt(0).toUpperCase()) + "</span>"; }
function photoBtn(x, face) {
  var pic = thumbImg(x.thumb);
  return pic ? '<button type="button" class="photo-btn" id="photo_' + esc(x.id) + '" data-act="photo-open" data-i="' + esc(x.id) + '" aria-label="תמונה של ' + esc(x.name) + '">' + pic + (face || "") + "</button>" : "";
}
function editBtn(x) { return '<button type="button" class="icon-btn edit-btn" id="edit_' + esc(x.id) + '" data-act="item-edit" data-i="' + esc(x.id) + '" aria-label="עריכת ' + esc(x.name) + '">' + icon("pencil") + "</button>"; }
function needRow(x, note) {
  /* who added it sits on the photo when there is one, so the name keeps its room */
  var face = x.by === family.me ? "" : faceOf(x.by), photo = photoBtn(x, face);
  return slideRow(x, '<button type="button" class="item__main" id="tap_' + esc(x.id) + '" data-act="item-tap" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', סימון שנקנה"><span class="dot"></span><span class="item__text">' + esc(x.name) + (note ? "<small>" + esc(note) + "</small>" : "") + "</span>" +
    (photo ? "" : face) + "</button>" + photo +
    '<button type="button" class="qty" id="qty_' + esc(x.id) + '" data-act="item-edit" data-i="' + esc(x.id) + '" aria-label="כמות של ' + esc(x.name) + ", " + esc(amountText(x)) + '"><span class="num">' + esc(amountText(x)) + "</span></button>" + editBtn(x));
}
export function listFoot() {
  if (!listHere()) return "";
  var n = viewOf(family.data, view.arg, Date.now()).cart.length;
  return '<button type="button" class="btn btn--add" id="addItem" data-screen="add/' + view.arg + '"' + (family.online ? "" : " disabled") + ">" + icon("plus") + "הוספת מוצר</button>" +
    (n ? '<button type="button" class="btn btn--cart" id="openCart" data-act="cart-open" aria-haspopup="dialog">' + icon("check") + 'בעגלה <span class="num">' + n + "</span></button>" : "");
}

/* ---------- actions ---------- */
/* for the whole family, so it asks first, and undo brings back the list with all in it */
export function deleteList(leave) {
  var l = listHere(), id = view.arg, n = itemsIn(family.data, id).length;
  ask("למחוק את הרשימה " + l.name + "? היא תימחק אצל כל המשפחה" + (n === 0 ? "." : n === 1 ? ", יחד עם המוצר שבה." : ", יחד עם " + n + " המוצרים שבה, כולל מה שקניתם בעבר."), "מחיקה", true).then(function (yes) {
    if (yes && change("הרשימה נמחקה: " + l.name, deleteListOps(family.data, id))) leave();
  });
}
export function itemById(id) { return family.data.items[id] ? Object.assign({ id: id }, family.data.items[id]) : null; }
export function removeItem(id) { var x = itemById(id); if (x) change("נמחק: " + x.name, removeOps(x)); }
/* ---------- in the cart ----------
   Under the thumb for the whole trip: what was ticked, the last one first, and
   one tap puts it back. The sheet stays open, for more than one mistake. */
function drawCart() {
  var l = listHere(), cart = l ? viewOf(family.data, view.arg, Date.now()).cart : [];
  if (!cart.length) { closeDialog(el("cartDlg")); return; }
  el("cartTitle").textContent = "בעגלה, " + cart.length;
  el("cartBody").innerHTML = '<div class="rows">' + cart.map(function (x) {
    var at = new Date(x.boughtAt), time = String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0");
    return '<button type="button" class="item__main" data-act="cart-back" data-i="' + esc(x.id) + '" aria-label="' + esc(x.name) + ', החזרה לרשימה"><span class="dot dot--done">' + icon("check") + '</span><span class="item__text">' + esc(x.name) + "<small>" + esc(amountText(x)) + " · " + esc(nameOf(x.boughtBy)) + ', <span class="num">' + time + '</span></small></span><span class="undo">' + icon("undo") + "החזרה</span></button>";
  }).join("") + "</div>";
}
var shown = null;
export function openItem(x) {
  shown = Object.assign({}, x);
  el("iTitle").textContent = x.name;
  el("iName").value = x.name; el("iNote").value = noteOf(family.data, x.id);
  el("iUnit").innerHTML = LIST_UNITS.map(function (u) { return "<option>" + u + "</option>"; }).join(""); el("iUnit").value = x.unit;
  fillDepts("iCat", x.cat);
  drawQty();
  openPhotoField(x.id);
  openDialog(el("itemDlg"), saveItem); /* closing keeps what was changed: there is nothing to confirm */
}
function drawQty() { el("iQty").textContent = Math.round(shown.qty * 100) / 100; }
function saveItem() {
  var x = shown && itemById(shown.id), name = el("iName").value.trim().replace(/\s+/g, " ") || (x && x.name);
  if (!x) return;
  var next = { name: name, qty: shown.qty, unit: el("iUnit").value, note: el("iNote").value.trim(), cat: el("iCat").value === NEW_DEPT ? x.cat : el("iCat").value }, id = itemId(x.list, name);
  if (id !== x.id && family.data.items[id]) { next.name = x.name; toast(name + " כבר ברשימה, ולכן השם לא שונה."); change("", editOps(family.data, x, next)); return; }
  /* its saved prices follow a new name, unless another list still uses the old one */
  var p = id !== x.id && copiesOf(family.data, x.name).length < 2 && !productNameTaken(name) && store.state.products.filter(function (y) { return nameKey(y.name) === nameKey(x.name); })[0];
  if (p) commitShared("", function () { p.name = name; }, editOps(family.data, x, next)); else change("", editOps(family.data, x, next));
}
export var listActions = {
  "cart-open": function () { drawCart(); openDialog(el("cartDlg")); },
  "cart-back": function (d) { var x = itemById(d.i); if (x && x.boughtAt) change("", tapOps(x, family.me, Date.now())); },
  "cart-all-back": function () { var ops = returnAllOps(family.data, view.arg, family.me, Date.now()); change("כל העגלה חזרה לרשימה", ops); },
  "cart-finish": function () {
    var ops = finishOps(family.data, view.arg, Date.now()), n = ops.length;
    if (change("הקנייה הסתיימה: " + (n === 1 ? "מוצר אחד" : n + " מוצרים"), ops)) window.scrollTo(0, 0);
  },
  "list-back": function () { goBack("stores"); },
  "list-delete": function () { deleteList(function () { goBack("stores"); }); },
  "item-tap": function (d) {
    var x = itemById(d.i);
    if (x) change((x.boughtAt ? "חזר לרשימה: " : "בעגלה: ") + x.name, tapOps(x, family.me, Date.now()));
  },
  "item-edit": function (d) { var x = itemById(d.i); if (x) openItem(x); },
  "item-less": function () { shown.unit = el("iUnit").value; shown.qty = stepQty(shown, -1); drawQty(); },
  "item-more": function () { shown.unit = el("iUnit").value; shown.qty = stepQty(shown, 1); drawQty(); },
  "item-remove": function () { closeDialog(el("itemDlg")); removeItem(shown.id); },
  "past-all": function () { allPast = view.arg; render(); }
};
export function wireList() {
  el("itemForm").addEventListener("submit", function (ev) { ev.preventDefault(); closeDialog(el("itemDlg")); saveItem(); });
}
