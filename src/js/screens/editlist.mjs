/* A new list: one tap on a shop makes its list, or a name for any other kind.
   An existing one: its name, and the order its departments stand in, which can
   also be dragged on the list itself. */
import { esc, uid } from "../format.mjs";
import { storeNames, view } from "../catalog.mjs";
import { allLists, artOf, deleteListOps, deptOrder, family, moveDeptOps, nameKey, newListOps } from "../family.mjs";
import { OTHER_DEPT } from "../departments.mjs";
import { ask, backBar, change, drawing, el, goBack, icon, render, replaceScreen } from "../ui.mjs";
import { familyNotice, gripBtn } from "./lists.mjs";
import { goneHtml, listHere } from "./list.mjs";

var draft = null; /* what is typed, until it is saved */
function isNew() { return view.arg === "new"; }
function ready() { return family.status === "ready" && (isNew() || !!listHere()); }
export function editHead() { return backBar(isNew() ? "רשימה חדשה" : "עריכת הרשימה", "", "edit-back", "", "close", "חזרה בלי לשמור"); }
export function drawEdit() {
  if (!ready()) return goneHtml();
  if (!draft || draft.id !== view.arg) draft = { id: view.arg, name: isNew() ? "" : listHere().name, err: "" };
  return familyNotice() + (isNew() ? newHtml() : nameField("שם הרשימה", "") +
    '<section class="group"><h2>סדר המחלקות</h2><p class="hint">גוררים לפי סדר ההליכה בחנות</p><div class="card card--list">' + deptOrder(family.data, listHere()).map(function (d) {
      return '<div class="tilerow" data-key="dept|' + esc(d) + '">' + (d === OTHER_DEPT ? '<div class="tilerow__main">' + drawing(artOf(d)) + "<b>" + esc(d) + "</b></div>" : '<button type="button" class="tilerow__main" data-act="dept-own" data-n="' + esc(d) + '">' + drawing(artOf(d)) + "<b>" + esc(d) + "</b><small>שינוי</small></button>") + gripBtn("dept_" + d, d) + "</div>";
    }).join("") + '</div><button type="button" class="btn btn--dashed" data-act="dept-add">' + icon("plus") + 'מחלקה חדשה</button></section><button type="button" class="btn btn--danger btn--full" data-act="edit-delete">מחיקת הרשימה</button>');
}
function nameField(label, hint) {
  return '<div class="field"><label for="lName">' + label + '</label><input id="lName" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="' + hint + '" value="' + esc(draft.name) + '"><p class="err" role="alert">' + esc(draft.err) + "</p></div>";
}
function newHtml() {
  var shops = shopsWithoutList();
  return (shops.length ? '<section class="group"><h2>רשימה לחנות</h2><p class="hint">לחיצה על חנות יוצרת לה רשימה</p><div class="chips chips--wrap">' + shops.map(function (n) {
    return '<button type="button" class="chip" data-act="edit-shop" data-n="' + esc(n) + '">' + esc(n) + "</button>";
  }).join("") + '</div></section>' : "") + '<section class="group"><h2>' + (shops.length ? "רשימה אחרת" : "רשימה חדשה") + "</h2>" + nameField("שם הרשימה", "למשל: יום הולדת, טיול") +
    '<button type="button" class="btn btn--primary btn--full" data-act="edit-save">יצירת הרשימה</button></section>';
}
export function editFoot() { return ready() && !isNew() ? '<button type="button" class="btn btn--primary btn--grow" data-act="edit-save">שמירה</button>' : ""; }
function nameTaken(name, but) { return allLists(family.data).some(function (l) { return l.id !== but && nameKey(l.name) === nameKey(name); }); }
/* this phone's shops, and the ones the family already uses */
function shopsWithoutList() {
  var out = [];
  allLists(family.data).reduce(function (a, l) { return a.concat(l.stores); }, []).concat(storeNames()).forEach(function (n) { if (out.indexOf(n) < 0 && !nameTaken(n)) out.push(n); });
  return out.sort();
}
function create(name, shops) {
  var id = uid("l");
  if (!change("", newListOps(family.data, id, name, shops))) return;
  draft = null; replaceScreen("list/" + id);
}
function leaveEdit() { var to = isNew() ? "stores" : "list/" + view.arg; draft = null; goBack(to); }
export function dropDept(from, to, after) {
  change("", moveDeptOps(family.data, view.arg, from, to, after)); render();
  var grip = el("dept_" + from);
  if (grip) { grip.focus({ preventScroll: true }); grip.scrollIntoView({ block: "nearest" }); }
}
export var editActions = {
  "edit-back": leaveEdit,
  "edit-shop": function (d) { create(d.n, [d.n]); },
  "edit-save": function () {
    var name = draft.name.trim(), id = view.arg;
    draft.err = !name ? "צריך לתת לרשימה שם." : nameTaken(name, id) ? "כבר יש רשימה בשם הזה." : "";
    if (draft.err) { render(); el("lName").focus(); return; }
    if (isNew()) { create(name, []); return; }
    var l = listHere(), patch = { name: name };
    if (l.stores.join() === l.name) patch.stores = []; /* it was the shop's list, and has another name now */
    if (l.name !== name && !change("", [{ col: "lists", id: id, patch: patch }])) return;
    leaveEdit();
  },
  "edit-delete": function () {
    var l = listHere(), id = view.arg;
    ask("למחוק את הרשימה " + l.name + "? היא תימחק אצל כל המשפחה, יחד עם המוצרים שבה.", "מחיקה", true).then(function (yes) {
      if (yes && change("הרשימה נמחקה: " + l.name, deleteListOps(family.data, id))) { draft = null; replaceScreen("stores"); }
    });
  }
};
export function wireEdit() {
  document.addEventListener("input", function (ev) { if (ev.target.id === "lName" && draft) { draft.name = ev.target.value; draft.err = ""; } });
  document.addEventListener("keydown", function (ev) { if (ev.target.id === "lName" && ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); editActions["edit-save"](); } });
}
