/* The departments, built-in and the family's own: adding, renaming, deleting. Opened from the
   list's edit screen, from a product's sheet and from the settings. */
import { addDeptOps, deleteDeptOps, deptNames, deptSymbol, deptSymbolOps, deptsToAdd, family, nameKey, renameDeptOps } from "../family.mjs";
import { SYMBOLS } from "../symbols.mjs";
import { ask, change, closeDialog, drawing, el, openSheet, promptText, render } from "../ui.mjs";
import { NEW_DEPT, fillDepts } from "../pickers.mjs";

function taken(name) { return deptNames(family.data).some(function (d) { return nameKey(d) === nameKey(name); }); }
function typeName(title, was) {
  return promptText(title, "שם המחלקה", was, function (v) { return v.length > 30 ? "השם ארוך מדי." : nameKey(v) !== nameKey(was) && taken(v) ? "כבר יש מחלקה בשם הזה." : null; });
}
function add(name) { if (!name || !change("נוספה מחלקה: " + name, addDeptOps(family.data, name))) return false; render(); return true; }
/* every symbol to pick from, for a list and for a department */
export function symbolGrid(prefix, act, now, title) {
  return '<div class="icons" role="group" aria-labelledby="' + title + '">' + SYMBOLS.map(function (x) {
    return '<button type="button" id="' + prefix + x.id + '" data-act="' + act + '" data-n="' + x.id + '" aria-pressed="' + (x.id === now) + '" aria-label="' + x.label + '" title="' + x.label + '">' + drawing(x.art) + "</button>";
  }).join("") + "</div>";
}
export function markSymbol(prefix, now) { SYMBOLS.forEach(function (x) { el(prefix + x.id).setAttribute("aria-pressed", String(x.id === now)); }); }
var choosing = ""; /* the department whose symbol is being picked */
function pickSymbol(name) {
  choosing = name;
  openSheet("סמל ל" + name, [{ html: symbolGrid("sym_", "dept-symbol-pick", deptSymbol(family.data, name), "sheetTitle") }]);
}
export var deptActions = {
  "dept-symbol": function (d) { pickSymbol(d.n); },
  "dept-symbol-pick": function (d) {
    closeDialog(el("sheetDlg"));
    if (deptSymbol(family.data, choosing) !== d.n && change("הסמל של " + choosing + " הוחלף", deptSymbolOps(family.data, choosing, d.n))) render();
  },
  "dept-add": function () {
    var ready = deptsToAdd(family.data).map(function (d) { return { label: d, run: function () { add(d); } }; });
    openSheet("מחלקה חדשה", ready.concat({ label: "שם אחר…", run: function () { typeName("מחלקה חדשה", "").then(add); } }));
  },
  "dept-own": function (d) {
    var name = d.n;
    openSheet(name, [
      { label: "שינוי שם", run: function () { typeName("שינוי שם", name).then(function (v) { if (v && v !== name && change("השם שונה ל" + v, renameDeptOps(family.data, name, v))) render(); }); } },
      { label: "שינוי סמל", run: function () { pickSymbol(name); } },
      { label: "מחיקה", danger: true, run: function () {
        ask("למחוק את המחלקה " + name + "? המוצרים שבה יעברו למחלקה אחרת ולא יימחקו.", "מחיקה", true).then(function (yes) { if (yes && change("נמחקה המחלקה: " + name, deleteDeptOps(family.data, name))) render(); });
      } }]);
  }
};
export function wireDepts() {
  ["iCat", "pCat"].forEach(function (id) {
    el(id).addEventListener("change", function () {
      var before = this.dataset.was;
      if (this.value !== NEW_DEPT) { this.dataset.was = this.value; return; }
      fillDepts(id, before);
      typeName("מחלקה חדשה", "").then(function (v) { fillDepts(id, add(v) ? v : before); });
    });
  });
}
