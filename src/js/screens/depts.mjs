/* The family's own departments: adding, renaming, deleting. Opened from the
   list's edit screen, from a product's sheet and from the settings. */
import { EXTRA_DEPTS } from "../departments.mjs";
import { addDeptOps, deleteDeptOps, deptNames, family, nameKey, renameDeptOps } from "../family.mjs";
import { ask, change, el, openSheet, promptText, render } from "../ui.mjs";
import { NEW_DEPT, fillDepts } from "./list.mjs";

function taken(name) { return deptNames(family.data).some(function (d) { return nameKey(d) === nameKey(name); }); }
function typeName(title, was) {
  return promptText(title, "שם המחלקה", was, function (v) { return v.length > 30 ? "השם ארוך מדי." : nameKey(v) !== nameKey(was) && taken(v) ? "כבר יש מחלקה בשם הזה." : null; });
}
function add(name) { if (!name || !change("נוספה מחלקה: " + name, addDeptOps(family.data, name))) return false; render(); return true; }
export var deptActions = {
  "dept-add": function () {
    var ready = EXTRA_DEPTS.filter(function (x) { return !taken(x.name); }).map(function (x) { return { label: x.name, run: function () { add(x.name); } }; });
    openSheet("מחלקה חדשה", ready.concat({ label: "שם אחר…", run: function () { typeName("מחלקה חדשה", "").then(add); } }));
  },
  "dept-own": function (d) {
    var name = d.n;
    openSheet(name, [
      { label: "שינוי שם", run: function () { typeName("שינוי שם", name).then(function (v) { if (v && v !== name && change("השם שונה ל" + v, renameDeptOps(family.data, name, v))) render(); }); } },
      { label: "מחיקה", danger: true, run: function () {
        ask("למחוק את המחלקה " + name + "? המוצרים שבה יעברו למחלקה אחרת ולא יימחקו.", "מחיקה", true).then(function (yes) { if (yes && change("נמחקה המחלקה: " + name, deleteDeptOps(family.data, name))) render(); });
      } }]);
  }
};
export function wireDepts() {
  var before = "";
  el("iCat").addEventListener("focus", function () { before = this.value; });
  el("iCat").addEventListener("change", function () {
    if (this.value !== NEW_DEPT) { before = this.value; return; }
    fillDepts(before);
    typeName("מחלקה חדשה", "").then(function (v) { fillDepts(add(v) ? v : before); });
  });
}
