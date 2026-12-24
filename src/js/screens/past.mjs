/* קניות קודמות: what this list bought, shop by shop. One tap puts a product back
   on the list, or the whole shop. */
import { esc, shortDate } from "../format.mjs";
import { addManyOps, amountText, family, itemId, nameOf, shopsOf, stageOf } from "../family.mjs";
import { pastPurchases } from "../sync.mjs";
import { view } from "../catalog.mjs";
import { backBar, change, goBack, icon, render, setScreen } from "../ui.mjs";
import { bagArt } from "../bag.mjs";
import { pageLoader } from "../loader.mjs";
import { familyNotice } from "./lists.mjs";
import { goneHtml, listHere } from "./list.mjs";

var DAYS_BACK = 90, WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
/* fetched when the screen opens; nobody else can see it change while they look */
var trips = { list: "", state: "", rows: [] }, openDays = {};

function loadPast() {
  var asked = trips = { list: view.arg, state: "loading", rows: [] };
  openDays = {};
  function done(state, rows) { if (trips !== asked) return; asked.state = state; asked.rows = rows; if (view.screen === "past") render(); }
  pastPurchases(Date.now() - DAYS_BACK * 86400000).then(function (rows) { done("ready", rows); }, function () { done("failed", []); });
}
export function pastHead() { var l = listHere(); return backBar("קניות קודמות", l ? esc(l.name) : "", "past-back"); }
export function drawPast() {
  var l = listHere();
  if (!l) return goneHtml();
  if (trips.list !== view.arg) loadPast();
  if (trips.state === "loading") return pageLoader("טוענים את הקניות");
  if (trips.state === "failed") return '<div class="empty"><h2>לא הצלחנו לטעון את הקניות</h2><button type="button" class="btn btn--primary" data-act="past-retry">ניסיון נוסף</button></div>';
  var shops = shopsOf(family.data, trips.rows, view.arg);
  if (!shops.length) return '<div class="empty">' + bagArt("bag--mid") + "<h2>עוד אין קניות קודמות</h2><p>כל מוצר שמסמנים ברשימה נשמר כאן, לפי תאריך.</p></div>";
  return familyNotice() + shops.map(shopHtml).join("") + '<p class="hint">כאן רואים את שלושת החודשים האחרונים.</p>';
}
function dayName(at) { var d = new Date(at); return (d.getDay() === 6 ? "" : "יום ") + WEEKDAYS[d.getDay()]; }
function dateOf(day) { var s = String(day); return shortDate(s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6)); }
/* what a tap would do: "" = goes back on the list, else why there is nothing to do */
function standing(p) { var x = family.data.items[itemId(view.arg, p.name)], s = x ? stageOf(x, Date.now()) : "past"; return s === "need" ? "כבר ברשימה" : s === "cart" ? "בעגלה עכשיו" : ""; }
function shopHtml(s, i) {
  var open = s.day in openDays ? openDays[s.day] : i === 0, free = s.items.filter(function (p) { return !standing(p); }).length, who = [];
  s.items.forEach(function (p) { if (who.indexOf(nameOf(p.by)) < 0) who.push(nameOf(p.by)); });
  return '<section class="card card--list"><button type="button" class="shop" id="day_' + s.day + '" data-act="past-day" data-d="' + s.day + '" aria-expanded="' + open + '"><span class="item__text">' + dayName(s.at) + ' <span class="num">' + dateOf(s.day) + "</span><small>" +
    (s.items.length === 1 ? "מוצר אחד" : s.items.length + " מוצרים") + " · " + esc(who.join(", ")) + "</small></span>" + icon("down") + "</button>" +
    (!open ? "" : (free > 1 ? '<div class="shop__all"><button type="button" class="btn btn--full" id="all_' + s.day + '" data-act="past-all-back" data-d="' + s.day + '">' + icon("plus") + "להחזיר לרשימה " + (free === s.items.length ? "את כל הקנייה" : "את כל השאר, " + free) + "</button></div>" : "") +
      s.items.map(function (p) {
        var why = standing(p), text = '<span class="item__text">' + esc(p.name) + "<small>" + esc(amountText(p)) + (why ? " · " + why : "") + "</small></span>";
        return why ? '<div class="item__main">' + text + '<span class="dot dot--on">' + icon("check") + "</span></div>"
          : '<button type="button" class="item__main" data-act="past-one" data-d="' + s.day + '" data-n="' + esc(p.name) + '" aria-label="' + esc(p.name) + ', החזרה לרשימה">' + text + '<span class="dot dot--add">' + icon("plus") + "</span></button>";
      }).join("")) + "</section>";
}
function shopOn(day) { return shopsOf(family.data, trips.rows, view.arg).filter(function (s) { return s.day === Number(day); })[0]; }
export var pastActions = {
  "past-open": function () { trips = { list: "", state: "", rows: [] }; setScreen("past/" + view.arg); },
  "past-back": function () { goBack("list/" + view.arg); },
  "past-retry": function () { loadPast(); render(); },
  "past-day": function (d) { var first = shopsOf(family.data, trips.rows, view.arg)[0].day === Number(d.d); openDays[d.d] = !(d.d in openDays ? openDays[d.d] : first); render(); },
  "past-one": function (d) {
    var p = shopOn(d.d).items.filter(function (x) { return x.name === d.n; });
    change("חזר לרשימה: " + d.n, addManyOps(family.data, view.arg, p, family.me, Date.now()));
  },
  "past-all-back": function (d) {
    var ops = addManyOps(family.data, view.arg, shopOn(d.d).items, family.me, Date.now());
    change(ops.length + " מוצרים חזרו לרשימה", ops);
  }
};
