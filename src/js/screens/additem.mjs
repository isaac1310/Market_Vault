/* Adding: what this list had before, then every product the family has by
   department, or type and press Enter. The screen stays, so a whole shop goes in
   one after the other; the back arrow returns to the list.
   The list itself has the same search on top: typing there shows the results in
   place of the list, and a pick brings the list back. */
import { esc } from "../format.mjs";
import { store } from "../store.mjs";
import { unvisited, visitNews } from "../news.mjs";
import { cleanName, sameKey } from "../names.mjs";
import { addOps, amountText, artOf, byDept, deptOf, family, itemId, nameKey, suggest, toAdd, viewOf } from "../family.mjs";
import { closeTo, existing, view } from "../catalog.mjs";
import { backBar, change, drawing, el, goBack, icon, openSheet, render, thumbImg } from "../ui.mjs";
import { drawPhotoField } from "./photos.mjs";
import { familyNotice } from "./lists.mjs";
import { drawList, goneHtml, itemById, listFoot, listHead, listHere, openItem, topBtns, newsHere } from "./list.mjs";

var query = "", shownFor = "", found = [];
var USED_SHOWN = 8, FOUND_SHOWN = 20;
var calm = null, added = []; /* what was used before keeps its place while products are tapped; what went in since the screen opened */
var tapped = ""; /* the row under the finger, which must not move away from it */
var only = "", allUsed = false; /* one department, and all that was used before */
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
  return '<div class="search-row">' + searchBox("חיפוש והוספה") + topBtns() + '</div><div id="addResults">' + (query.trim() ? resultsHtml() : drawList()) + "</div>";
}
export function redrawListScreen() {
  /* while someone is typing the field itself must stay, or the keyboard jumps */
  if (!listHere() || !document.activeElement || document.activeElement.id !== "addQ") { render(); return; }
  el("head").innerHTML = listHead(); el("foot").innerHTML = listFoot();
  el("addResults").innerHTML = query.trim() ? resultsHtml() : drawList();
}
/* a search belongs to one visit to one screen */
export function newSearch() { shownFor = ""; }
function start() { if (shownFor !== view.address) { shownFor = view.address; query = ""; calm = null; added = []; only = ""; allUsed = false; } }
function searchBox(hint) {
  return '<div class="search"><input id="addQ" type="text" enterkeyhint="done" aria-label="' + hint + '" placeholder="' + hint + '" autocomplete="off" maxlength="60" value="' + esc(query) + '"><button type="button" class="icon-btn" data-act="add-clear" id="addClear" aria-label="ניקוי"' + (query ? "" : " hidden") + ">" + icon("close") + "</button></div>";
}
function isOn(x) { var here = family.data.items[itemId(view.arg, x.name)]; return !!here && !here.boughtAt; }
function resultsHtml() { return query.trim() ? foundHtml(query.trim()) : allHtml(); }
function rowHtml(x, i) {
  var here = family.data.items[itemId(view.arg, x.name)], on = here && !here.boughtAt, sub = on ? "כבר ברשימה, " + amountText(here) : x.rank === 5 ? x.says : "";
  return '<button type="button" class="tilerow__main" data-act="add-pick" data-n="' + i + '" id="pick_' + i + '">' + thumbImg(x.thumb) + '<span class="item__text">' + esc(x.name) + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="dot ' + (on ? "dot--on" : "dot--add") + '">' + icon(on ? "check" : "plus") + "</span></button>";
}
function groupHtml(g, start) {
  return '<section class="card card--list"><div class="dept">' + drawing(artOf(g.dept)) + "<h2>" + esc(g.dept) + '</h2><small class="num">' + g.items.length + "</small></div>" + g.items.map(function (x, i) { return rowHtml(x, start + i); }).join("") + "</section>";
}
/* `found` holds the products in the order they are drawn: a button names its place there */
function groupsHtml(groups) {
  return groups.map(function (g) { var start = found.length; found = found.concat(g.items); return groupHtml(g, start); }).join("");
}
function allHtml() {
  var to = toAdd(family.data, store.state.products, view.arg), html = "";
  if (!calm) calm = to.used;
  if (!to.groups.some(function (g) { return g.dept === only; })) only = "";
  found = only ? [] : allUsed ? calm : calm.slice(0, USED_SHOWN);
  if (found.length) html = '<section class="card card--list" id="usedBefore"><div class="dept">' + icon("history") + "<h2>קניתם בעבר</h2></div>" + found.map(rowHtml).join("") +
    (found.length < calm.length ? '<button type="button" class="btn btn--text btn--full" id="usedAll" data-act="add-used">עוד ' + (calm.length - found.length) + "</button>" : "") + "</section>";
  return html + '<h2 class="label-row">כל המוצרים</h2><div class="chips" id="addChips" role="group" aria-label="סינון לפי מחלקה">' + [""].concat(to.groups.map(function (g) { return g.dept; })).map(function (d) {
    return '<button type="button" class="chip" id="addchip_' + esc(d) + '" data-act="add-dept" data-v="' + esc(d) + '" aria-pressed="' + (only === d) + '">' + (esc(d) || "הכל") + "</button>";
  }).join("") + "</div>" + groupsHtml(to.groups.filter(function (g) { return !only || g.dept === only; }));
}
/* the product whose name was typed, when there is one */
var typedIs = null;
function productBy(name) { return name ? suggest(family.data, store.state.products, view.arg, name, FOUND_SHOWN).filter(function (x) { return nameKey(x.name) === nameKey(name); })[0] : null; }
/* Enter is quick and blind, so a close name asks first. The button that says
   מוצר חדש does not: whoever taps it has seen what there is. */
function pickTyped() {
  var close = typedIs ? [] : closeTo(query), fresh = found.filter(function (x) { return x.isNew; })[0];
  if (!close.length) { if (typedIs || fresh) pick(typedIs || fresh); return; }
  openSheet("אולי זה מוצר שכבר יש?", close.map(function (n) { return { label: n, sub: "כבר קיים", best: true, run: function () { pick(productBy(n)); } }; })
    .concat({ label: "מוצר חדש: " + fresh.name, run: function () { pick(fresh); } }));
}
/* the department of the best match comes first */
function foundHtml(q) {
  var all = suggest(family.data, store.state.products, view.arg, query, FOUND_SHOWN), html = "";
  found = [];
  html = groupsHtml(byDept(all.map(function (x) { return x.cat; }).filter(function (d, i, ds) { return ds.indexOf(d) === i; }), all, function (x) { return x.cat; }));
  typedIs = all.filter(function (x) { return sameKey(x.name) === sameKey(q); })[0] || productBy((existing(q) || {}).name);
  if (typedIs) return all.indexOf(typedIs) > -1 ? html : groupsHtml([{ dept: typedIs.cat, items: [typedIs] }]) + html;
  var name = cleanName(q);
  if (!name) return html;
  var fresh = { name: name, cat: deptOf(family.data, name), isNew: true }, n = found.push(fresh) - 1;
  /* a close name the search itself does not find: לימונים, when there is לימון */
  var like = closeTo(name).filter(function (c) { return !all.some(function (x) { return nameKey(x.name) === nameKey(c); }); }).map(productBy).filter(Boolean);
  if (like.length) html = '<section class="card card--list" id="closeOnes"><div class="dept"><h2>שם דומה כבר קיים</h2></div>' + like.map(function (x) { return rowHtml(x, found.push(x) - 1); }).join("") + "</section>" + html;
  /* first, so the keyboard never hides it */
  return '<button type="button" class="btn btn--new" data-act="add-pick" data-n="' + n + '" id="pick_' + n + '">' + icon("plus") + "<span>מוצר חדש: <b>" + esc(fresh.name) + "</b><small>" + esc(fresh.cat) + "</small></span></button>" + html;
}
export function redrawAdd() {
  if (view.screen === "list") { redrawListScreen(); return; }
  if (!el("addResults") || !listHere()) return;
  /* an undone one is no longer "added" */
  added = added.filter(function (n) { return isOn({ name: n }); });
  if (el("itemDlg").open) drawPhotoField();
  var focused = document.activeElement && document.activeElement.id, chips = el("addChips"), at = chips ? chips.scrollLeft : 0, row = tapped && el(tapped), top = row ? row.getBoundingClientRect().top : 0;
  el("addResults").innerHTML = resultsHtml(); el("head").innerHTML = addHead();
  if (el("addChips")) el("addChips").scrollLeft = at;
  if (row && el(tapped)) window.scrollBy(0, el(tapped).getBoundingClientRect().top - top);
  if (focused && el(focused) && document.activeElement !== el(focused)) el(focused).focus({ preventScroll: true });
}
function pick(x) {
  var list = view.arg, here = family.data.items[itemId(list, x.name)];
  if (here && !here.boughtAt) { openItem(itemById(itemId(list, x.name))); return; }
  var typed = !!query;
  added.push(x.name);
  if (!change("נוסף: " + x.name, addOps(family.data, list, x, family.me))) { added.pop(); return; }
  if (typed) { calm = null; clearSearch(); }
}
function clearSearch() { query = ""; el("addQ").value = ""; el("addClear").hidden = true; el("addQ").focus({ preventScroll: true }); redrawAdd(); if (view.screen === "list") window.scrollTo(0, 0); }
function leave() { newSearch(); goBack("list/" + view.arg); }
export var addActions = {
  "add-back": leave,
  /* to each new product in turn, wherever it stands on the list */
  "news-go": function () {
    var x = unvisited(newsHere(viewOf(family.data, view.arg, Date.now())))[0];
    if (!x) return;
    if (query) { newSearch(); render(); }
    visitNews(x.id); el("head").innerHTML = listHead();
    var row = el("tap_" + x.id);
    if (!row) return;
    row.closest(".item").classList.add("is-called");
    row.scrollIntoView({ block: "center" }); row.focus({ preventScroll: true });
  },
  "add-clear": clearSearch,
  "add-dept": function (d) { only = d.v; redrawAdd(); },
  "add-used": function () { allUsed = true; redrawAdd(); },
  "add-pick": function (d) { tapped = query ? "" : "pick_" + d.n; pick(found[Number(d.n)]); tapped = ""; }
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
    pickTyped();
  });
}
