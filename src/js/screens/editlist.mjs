/* A list's own details: name, shops, and the order its departments stand in,
   which can also be dragged on the list itself. */
import { esc, uid } from "../format.mjs";
import { storeNames, view } from "../catalog.mjs";
import { deptArt } from "../departments.mjs";
import { allLists, deleteListOps, deptOrder, family, moveDeptOps, nameKey, newListOps, ownDepts } from "../family.mjs";
import { ask, backBar, change, drawing, el, goBack, icon, promptText, render, replaceScreen } from "../ui.mjs";
import { familyNotice, gripBtn } from "./lists.mjs";
import { goneHtml, listHere } from "./list.mjs";

var draft = null; /* what is typed, until it is saved */
function isNew() { return view.arg === "new"; }
function ready() { return family.status === "ready" && (isNew() || !!listHere()); }
export function editHead() { return backBar(isNew() ? "רשימה חדשה" : "עריכת הרשימה", "", "edit-back", "", "close", "חזרה בלי לשמור"); }
export function drawEdit() {
  if (!ready()) return goneHtml();
  if (!draft || draft.id !== view.arg) draft = isNew() ? { id: "new", name: "", stores: [], err: "" } : { id: view.arg, name: listHere().name, stores: listHere().stores.slice(), err: "" };
  return familyNotice() + '<div class="field"><label for="lName">שם הרשימה</label><input id="lName" maxlength="40" autocomplete="off" placeholder="למשל: סופר" value="' + esc(draft.name) + '"><p class="err" role="alert">' + esc(draft.err) + "</p></div>" +
    '<section class="group"><h2>חנויות</h2><div class="chips chips--wrap">' + knownShops().map(function (n) {
      return '<button type="button" class="chip" data-act="edit-shop" data-n="' + esc(n) + '" aria-pressed="' + (draft.stores.indexOf(n) > -1) + '">' + esc(n) + "</button>";
    }).join("") + '<button type="button" class="chip chip--more" data-act="edit-shop-new">חנות אחרת</button></div></section>' +
    (isNew() ? "" : '<section class="group"><h2>סדר המחלקות</h2><p class="hint">גוררים לפי סדר ההליכה בחנות</p><div class="card card--list">' + deptOrder(family.data, listHere()).map(function (d) {
      return '<div class="tilerow" data-key="dept|' + esc(d) + '">' + (ownDepts(family.data).indexOf(d) < 0 ? '<div class="tilerow__main">' + drawing(deptArt(d)) + "<b>" + esc(d) + "</b></div>" : '<button type="button" class="tilerow__main" data-act="dept-own" data-n="' + esc(d) + '">' + drawing(deptArt(d)) + "<b>" + esc(d) + "</b><small>שינוי</small></button>") + gripBtn("dept_" + d, d) + "</div>";
    }).join("") + '</div><button type="button" class="btn btn--dashed" data-act="dept-add">' + icon("plus") + 'מחלקה חדשה</button></section><button type="button" class="btn btn--danger btn--full" data-act="edit-delete">מחיקת הרשימה</button>');
}
export function editFoot() { return ready() ? '<button type="button" class="btn btn--primary btn--grow" data-act="edit-save">שמירה</button>' : ""; }
/* this phone's shops, and the ones the family already uses */
function knownShops() {
  var out = [];
  draft.stores.concat(allLists(family.data).reduce(function (a, l) { return a.concat(l.stores); }, []), storeNames()).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); });
  return out.sort();
}
function leaveEdit() { var to = isNew() ? "stores" : "list/" + view.arg; draft = null; goBack(to); }
export function dropDept(from, to, after) {
  change("", moveDeptOps(family.data, view.arg, from, to, after)); render();
  var grip = el("dept_" + from);
  if (grip) { grip.focus({ preventScroll: true }); grip.scrollIntoView({ block: "nearest" }); }
}
export var editActions = {
  "edit-back": leaveEdit,
  "edit-shop": function (d) { var i = draft.stores.indexOf(d.n); if (i < 0) draft.stores.push(d.n); else draft.stores.splice(i, 1); render(); },
  "edit-shop-new": function () {
    promptText("חנות אחרת", "שם החנות", "", function () { return null; }).then(function (n) { if (n && draft) { if (draft.stores.indexOf(n) < 0) draft.stores.push(n); render(); } });
  },
  "edit-save": function () {
    var name = draft.name.trim(), id = view.arg;
    var taken = allLists(family.data).some(function (l) { return l.id !== id && nameKey(l.name) === nameKey(name); });
    draft.err = !name ? "צריך לתת לרשימה שם." : taken ? "כבר יש רשימה בשם הזה." : "";
    if (draft.err) { render(); el("lName").focus(); return; }
    if (isNew()) {
      id = uid("l");
      if (!change("", newListOps(family.data, id, name, draft.stores))) return;
      draft = null; replaceScreen("list/" + id);
      return;
    }
    var l = listHere();
    if ((l.name !== name || l.stores.join("|") !== draft.stores.join("|")) && !change("", [{ col: "lists", id: id, patch: { name: name, stores: draft.stores } }])) return;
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
}
