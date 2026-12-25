/* Adding: one tap on a suggestion, or type and press Enter. The screen stays, so
   a whole shop goes in one after the other; the back arrow returns to the list.
   The list itself has the same search on top: typing there shows the results in
   place of the list, and a pick brings the list back. */
import { esc } from "../format.mjs";
import { store } from "../store.mjs";
import { addOps, amountText, artOf, deptOf, family, itemId, nameKey, suggest } from "../family.mjs";
import { view } from "../catalog.mjs";
import { backBar, change, drawing, el, goBack, icon, render, thumbImg } from "../ui.mjs";
import { drawPhotoField } from "./photos.mjs";
import { familyNotice } from "./lists.mjs";
import { drawList, goneHtml, itemById, listFoot, listHead, listHere, openItem, pastBtn } from "./list.mjs";

var query = "", shownFor = "", found = [];
var calm = [], added = []; /* the suggestions before typing keep their places while products are tapped; what went in since the screen opened */
export function addHead() {
  var l = listHere(), name = l ? l.name : "";
  return backBar("הוספה ל" + (/^[א-ת]/.test(name) ? "" : "-") + esc(name), added.length && shownFor === view.address ? "נוספו " + added.length + ": " + esc(added.join(", ")) : "", "add-back");
}
export function drawAdd() {
  if (!listHere()) return goneHtml();
  start();
  return familyNotice() + searchBox("כותבים שם של מוצר") + '<div id="addResults">' + resultsHtml() + "</div>";
}
/* the list, with the search on top of it */
export function drawListScreen() {
  if (!listHere()) return drawList();
  start();
  return '<div class="search-row">' + searchBox("חיפוש והוספה") + pastBtn() + '</div><div id="addResults">' + (query.trim() ? resultsHtml() : drawList()) + "</div>";
}
export function redrawListScreen() {
  /* while someone is typing the field itself must stay, or the keyboard jumps */
  if (!listHere() || !document.activeElement || document.activeElement.id !== "addQ") { render(); return; }
  el("head").innerHTML = listHead(); el("foot").innerHTML = listFoot();
  el("addResults").innerHTML = query.trim() ? resultsHtml() : drawList();
}
/* a search belongs to one visit to one screen */
export function newSearch() { shownFor = ""; }
function start() { if (shownFor !== view.address) { shownFor = view.address; query = ""; calm = []; added = []; } }
function searchBox(hint) {
  return '<div class="search"><input id="addQ" type="text" enterkeyhint="done" aria-label="' + hint + '" placeholder="' + hint + '" autocomplete="off" maxlength="60" value="' + esc(query) + '"><button type="button" class="icon-btn" data-act="add-clear" id="addClear" aria-label="ניקוי"' + (query ? "" : " hidden") + ">" + icon("close") + "</button></div>";
}
function isOn(x) { var here = family.data.items[itemId(view.arg, x.name)]; return !!here && !here.boughtAt; }
function resultsHtml() {
  var q = query.trim();
  if (!q && (!calm.length || calm.every(isOn))) calm = suggest(family.data, store.state.products, view.arg, "", 12);
  found = q ? suggest(family.data, store.state.products, view.arg, query, 12) : calm;
  if (q && !found.some(function (x) { return nameKey(x.name) === nameKey(q); })) found = found.concat({ name: q.replace(/\s+/g, " "), cat: deptOf(family.data, q), isNew: true });
  var fresh = q && found[found.length - 1].isNew ? found.length - 1 : -1;
  return (q ? "" : '<h2 class="label-row">' + (found[0] && found[0].times ? "קונים הרבה" : "מוצרים נפוצים") + "</h2>") +
    /* first, so the keyboard never hides it */
    (fresh < 0 ? "" : '<button type="button" class="btn btn--new" data-act="add-pick" data-n="' + fresh + '" id="pick_' + fresh + '">' + icon("plus") + "<span>מוצר חדש: <b>" + esc(found[fresh].name) + "</b><small>" + esc(found[fresh].cat) + "</small></span></button>") +
    (fresh === 0 ? "" : '<div class="card card--list">') + found.map(function (x, i) {
    if (i === fresh) return "";
    var here = family.data.items[itemId(view.arg, x.name)], on = here && !here.boughtAt;
    return '<button type="button" class="tilerow__main" data-act="add-pick" data-n="' + i + '" id="pick_' + i + '">' + (thumbImg(x.thumb) || drawing(artOf(x.cat))) + '<span class="item__text">' + esc(x.name) + "<small>" +
      (on ? "כבר ברשימה, " + esc(amountText(here)) : esc(x.cat) + (x.rank === 5 ? ", " + esc(x.says) : "")) + '</small></span><span class="dot ' + (on ? "dot--on" : "dot--add") + '">' + icon(on ? "check" : "plus") + "</span></button>";
  }).join("") + (fresh === 0 ? "" : "</div>");
}
export function redrawAdd() {
  if (view.screen === "list") { redrawListScreen(); return; }
  if (!el("addResults") || !listHere()) return;
  /* an undone one is no longer "added" */
  added = added.filter(function (n) { return isOn({ name: n }); });
  if (el("itemDlg").open) drawPhotoField();
  el("addResults").innerHTML = resultsHtml(); el("head").innerHTML = addHead();
}
function pick(x) {
  var list = view.arg, here = family.data.items[itemId(list, x.name)];
  if (here && !here.boughtAt) { openItem(itemById(itemId(list, x.name))); return; }
  var typed = !!query;
  added.push(x.name);
  if (!change("נוסף: " + x.name, addOps(family.data, list, x, family.me))) { added.pop(); return; }
  if (typed) { calm = []; clearSearch(); }
}
function clearSearch() { query = ""; el("addQ").value = ""; el("addClear").hidden = true; el("addQ").focus({ preventScroll: true }); redrawAdd(); if (view.screen === "list") window.scrollTo(0, 0); }
function leave() { newSearch(); goBack("list/" + view.arg); }
export var addActions = {
  "add-back": leave,
  "add-clear": clearSearch,
  "add-pick": function (d) { pick(found[Number(d.n)]); }
};
export function wireAdd() {
  /* tapping a result must not close the keyboard between two products */
  document.addEventListener("mousedown", function (ev) { if (ev.target.closest("#addResults [data-act=add-pick]")) ev.preventDefault(); });
  document.addEventListener("input", function (ev) {
    if (ev.target.id !== "addQ") return;
    query = ev.target.value; el("addClear").hidden = !query; redrawAdd();
  });
  /* phone keyboards say they are still composing when Enter ends the word */
  document.addEventListener("keydown", function (ev) {
    if (ev.target.id !== "addQ" || ev.key !== "Enter" || !query.trim()) return;
    ev.preventDefault();
    pick(found.filter(function (x) { return nameKey(x.name) === nameKey(query); })[0]);
  });
}
