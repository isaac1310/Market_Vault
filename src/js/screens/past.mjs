/* קניות קודמות: what this list bought, shop by shop; or, from the lists page, what
   all of them did, also the ones deleted since. One tap puts a product back on
   the list, or the whole shop. */
import { esc, shortDate } from "../format.mjs";
import { DAYS_BACK, addManyOps, allLists, allShops, amountText, family, itemId, justBought, listNameOf, nameOf, shopsOf } from "../family.mjs";
import { pastPurchases } from "../sync.mjs";
import { view } from "../catalog.mjs";
import { backBar, change, goBack, icon, openSheet, render, setScreen } from "../ui.mjs";
import { bagArt } from "../bag.mjs";
import { pageLoader } from "../loader.mjs";
import { familyGate, familyNotice } from "./lists.mjs";
import { goneHtml, listHere } from "./list.mjs";

var WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
/* fetched when the screen opens; nobody else can see it change while they look */
var trips = { list: "", state: "", rows: [] }, openDays = {};

function loadPast() {
  var asked = trips = { list: view.arg, state: "loading", rows: [] };
  openDays = {};
  function done(state, rows) { if (trips !== asked) return; asked.state = state; asked.rows = rows; if (view.screen === "past") render(); }
  pastPurchases(Date.now() - DAYS_BACK * 86400000).then(function (rows) { done("ready", rows); }, function () { done("failed", []); });
}
function everything() { return view.arg === "all"; }
function shops() { return everything() ? allShops(family.data, trips.rows) : shopsOf(family.data, trips.rows, view.arg).map(function (s) { return Object.assign(s, { list: view.arg }); }); }
function keyOfShop(s) { return everything() ? s.day + "_" + s.list : String(s.day); }
export function pastHead() { var l = listHere(); return backBar("קניות קודמות", everything() ? "כל הרשימות" : l ? esc(l.name) : "", "past-back"); }
export function drawPast() {
  var l = listHere();
  if (!l && !everything()) return goneHtml();
  if (everything() && familyGate()) return familyGate();
  if (trips.list !== view.arg) loadPast();
  if (trips.state === "loading") return pageLoader("טוענים את הקניות");
  if (trips.state === "failed") return '<div class="empty"><h2>לא הצלחנו לטעון את הקניות</h2><button type="button" class="btn btn--primary" data-act="past-retry">ניסיון נוסף</button></div>';
  var all = shops();
  if (!all.length) return '<div class="empty">' + bagArt("bag--mid") + "<h2>עוד אין קניות קודמות</h2><p>כל מוצר שמסמנים ברשימה נשמר כאן, לפי תאריך.</p></div>";
  return familyNotice() + all.map(shopHtml).join("") + '<p class="hint">כאן רואים את שלושת החודשים האחרונים.</p>';
}
function dayName(at) { var d = new Date(at); return (d.getDay() === 6 ? "" : "יום ") + WEEKDAYS[d.getDay()]; }
function dateOf(day) { var s = String(day); return shortDate(s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6)); }
/* what a tap would do: "" = goes back on the list, else why there is nothing to do */
function standing(p) { var x = family.data.lists[p.list] && family.data.items[itemId(p.list, p.name)], now = Date.now(); return !x ? "" : !x.boughtAt ? "כבר ברשימה" : justBought(x, now) ? "סומן עכשיו" : ""; }
function shopHtml(s, i) {
  var key = keyOfShop(s), open = key in openDays ? openDays[key] : i === 0, free = s.items.filter(function (p) { return !standing(p); }).length, who = [];
  s.items.forEach(function (p) { if (who.indexOf(nameOf(p.by)) < 0) who.push(nameOf(p.by)); });
  return '<section class="card card--list"><button type="button" class="shop" id="day_' + esc(key) + '" data-act="past-day" data-d="' + esc(key) + '" aria-expanded="' + open + '"><span class="item__text">' + dayName(s.at) + ' <span class="num">' + dateOf(s.day) + "</span><small>" + (everything() ? esc(listNameOf(family.data, s.list)) + " · " : "") +
    (s.items.length === 1 ? "מוצר אחד" : s.items.length + " מוצרים") + " · " + esc(who.join(", ")) + "</small></span>" + icon("down") + "</button>" +
    (!open ? "" : (free > 1 ? '<div class="shop__all"><button type="button" class="btn btn--full" id="all_' + esc(key) + '" data-act="past-all-back" data-d="' + esc(key) + '">' + icon("plus") + "להחזיר לרשימה " + (free === s.items.length ? "את כל הקנייה" : "את כל השאר, " + free) + "</button></div>" : "") +
      s.items.map(function (p) {
        var why = standing(p), text = '<span class="item__text">' + esc(p.name) + "<small>" + esc(amountText(p)) + (why ? " · " + why : "") + "</small></span>";
        return why ? '<div class="item__main">' + text + '<span class="dot dot--on">' + icon("check") + "</span></div>"
          : '<button type="button" class="item__main" data-act="past-one" data-d="' + esc(key) + '" data-n="' + esc(p.name) + '" aria-label="' + esc(p.name) + ', החזרה לרשימה">' + text + '<span class="dot dot--add">' + icon("plus") + "</span></button>";
      }).join("")) + "</section>";
}
function shopOn(key) { return shops().filter(function (s) { return keyOfShop(s) === key; })[0]; }
/* on the list it was bought for; when that one is gone, on the one they pick */
function putBack(s, products, label) {
  function add(l) {
    var ops = addManyOps(family.data, l, products.filter(function (p) { return !standing(p); }).map(function (p) { return Object.assign({}, p, { list: l }); }), family.me, Date.now());
    change(label || ops.length + " מוצרים חזרו לרשימה", ops);
  }
  if (family.data.lists[s.list]) { add(s.list); return; }
  openSheet("לאיזו רשימה להחזיר?", allLists(family.data).map(function (l) { return { label: l.name, run: function () { add(l.id); } }; }));
}
export var pastActions = {
  "past-open": function () { trips = { list: "", state: "", rows: [] }; setScreen("past/" + view.arg); },
  "past-everything": function () { trips = { list: "", state: "", rows: [] }; setScreen("past/all"); },
  "past-back": function () { goBack(everything() ? "stores" : "list/" + view.arg); },
  "past-retry": function () { loadPast(); render(); },
  "past-day": function (d) { var first = keyOfShop(shops()[0]) === d.d; openDays[d.d] = !(d.d in openDays ? openDays[d.d] : first); render(); },
  "past-one": function (d) { var s = shopOn(d.d); putBack(s, s.items.filter(function (x) { return x.name === d.n; }), "חזר לרשימה: " + d.n); },
  "past-all-back": function (d) { var s = shopOn(d.d); putBack(s, s.items); }
};
