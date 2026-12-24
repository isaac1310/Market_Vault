/* Adding: one tap on a suggestion, or type and press Enter. Both add and go
   straight back to the list. */
import { esc } from "../format.mjs";
import { store } from "../store.mjs";
import { DEPTS, guessDept } from "../departments.mjs";
import { addOps, amountText, family, itemId, nameKey, suggest } from "../family.mjs";
import { view } from "../catalog.mjs";
import { backBar, change, drawing, el, goBack, icon } from "../ui.mjs";
import { familyNotice } from "./lists.mjs";
import { goneHtml, itemById, listHere, openItem } from "./list.mjs";

var query = "", shownFor = "", found = [];
export function addHead() {
  var l = listHere(), name = l ? l.name : "";
  return backBar("הוספה ל" + (/^[א-ת]/.test(name) ? "" : "-") + esc(name), "", "add-back");
}
export function drawAdd() {
  if (!listHere()) return goneHtml();
  if (shownFor !== view.arg) { shownFor = view.arg; query = ""; }
  return familyNotice() + '<div class="search"><input id="addQ" type="text" enterkeyhint="done" aria-label="שם המוצר" placeholder="כותבים שם של מוצר" autocomplete="off" maxlength="60" value="' + esc(query) + '"><button type="button" class="icon-btn" data-act="add-clear" id="addClear" aria-label="ניקוי"' + (query ? "" : " hidden") + ">" + icon("close") + '</button></div><div id="addResults">' + resultsHtml() + "</div>";
}
function resultsHtml() {
  var q = query.trim();
  found = suggest(family.data, store.state.products, view.arg, query, 8);
  if (q && !found.some(function (x) { return nameKey(x.name) === nameKey(q); })) found.unshift({ name: q.replace(/\s+/g, " "), cat: guessDept(q), isNew: true });
  return (q ? "" : '<h2 class="label-row">' + (found[0] && found[0].times ? "קונים הרבה" : "מוצרים נפוצים") + "</h2>") + '<div class="card card--list">' + found.map(function (x, i) {
    var here = family.data.items[itemId(view.arg, x.name)], on = here && !here.boughtAt;
    return '<button type="button" class="tilerow__main" data-act="add-pick" data-n="' + i + '" id="pick_' + i + '">' + drawing(DEPTS[x.cat] || DEPTS["אחר"]) + '<span class="item__text">' + esc(x.name) + "<small>" +
      (on ? "כבר ברשימה, " + esc(amountText(here)) : (x.isNew ? "מוצר חדש, " : "") + esc(x.cat)) + '</small></span><span class="dot ' + (on ? "dot--on" : "dot--add") + '">' + icon(on ? "check" : "plus") + "</span></button>";
  }).join("") + "</div>";
}
export function redrawAdd() { if (el("addResults") && listHere()) el("addResults").innerHTML = resultsHtml(); }
function pick(x) {
  var list = view.arg, here = family.data.items[itemId(list, x.name)];
  if (here && !here.boughtAt) { leave(); openItem(itemById(itemId(list, x.name))); return; }
  if (change("נוסף: " + x.name, addOps(family.data, list, x, family.me))) leave();
}
function leave() { shownFor = ""; goBack("list/" + view.arg); }
export var addActions = {
  "add-back": leave,
  "add-clear": function () { query = ""; el("addQ").value = ""; el("addClear").hidden = true; redrawAdd(); el("addQ").focus(); },
  "add-pick": function (d) { pick(found[Number(d.n)]); }
};
export function wireAdd() {
  document.addEventListener("input", function (ev) {
    if (ev.target.id !== "addQ") return;
    query = ev.target.value; el("addClear").hidden = !query; redrawAdd();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.target.id !== "addQ" || ev.key !== "Enter" || ev.isComposing || !query.trim()) return;
    ev.preventDefault();
    pick(found.filter(function (x) { return nameKey(x.name) === nameKey(query); })[0]);
  });
}
