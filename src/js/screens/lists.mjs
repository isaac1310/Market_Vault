/* קניות: the family's lists, and signing in to them. */
import { esc } from "../format.mjs";
import { store } from "../store.mjs";
import { neededProducts } from "../basket.mjs";
import { listIcon } from "../departments.mjs";
import { addManyOps, allLists, deptOf, family, itemsIn, members, moveListOps, nameOf } from "../family.mjs";
import { joinPrices, pricesToShare } from "../prices.mjs";
import { leaveFamily, openDemo, reconnect, signIn, warmUp } from "../sync.mjs";
import { OFFER_DEMO } from "../config.mjs";
import { bagArt } from "../bag.mjs";
import { pageLoader } from "../loader.mjs";
import { brandBar, change, commit, drawing, el, icon, openSheet, render, say, setScreen, toast } from "../ui.mjs";

export function segments(on) {
  function seg(id, label) { return '<button type="button" data-screen="' + id + '" aria-pressed="' + (on === id) + '">' + label + "</button>"; }
  return '<div class="segs">' + seg("stores", "רשימות") + seg("products", "כל המוצרים") + "</div>";
}
/* what stands in for a shared screen until the lists have arrived; "" once they have */
export function familyGate() {
  var s = family.status;
  if (s === "ready") return "";
  if (s === "loading") return pageLoader("טוענים את הרשימות");
  if (s === "denied") return '<div class="empty">' + bagArt("bag--mid") + "<h2>החשבון הזה עוד לא במשפחה</h2><p>מבקשים ממי שכבר ברשימות להוסיף את <b dir=\"ltr\">" + esc(family.me) + '</b> בהגדרות, ואז מנסים שוב.</p><button type="button" class="btn btn--primary" data-act="family-retry">ניסיון נוסף</button><button type="button" class="btn btn--text" data-act="family-in">כניסה עם חשבון אחר</button></div>';
  if (s === "failed") return '<div class="empty">' + bagArt("bag--mid") + '<h2>לא הצלחנו להתחבר לרשימות</h2><p>בודקים שיש אינטרנט ומנסים שוב. בדיקת המחירים עובדת כרגיל.</p><button type="button" class="btn btn--primary" data-act="family-retry">ניסיון נוסף</button></div>';
  warmUp();
  return '<div class="empty welcome">' + bagArt("bag--big") + "<h2>הקניות של המשפחה</h2><p>רשימה אחת לכולם, וכל שינוי מופיע מיד אצל כולם.</p>" +
    '<button type="button" class="btn btn--primary btn--full" id="signIn" data-act="family-in">כניסה עם חשבון Google</button>' +
    (OFFER_DEMO ? '<button type="button" class="btn btn--text" id="tryDemo" data-act="family-demo">לנסות עם נתוני בדיקה</button>' : "") +
    '<p class="hint">נכנסים פעם אחת. רק מי שנוסף למשפחה רואה את הרשימות.</p></div>';
}
/* one line above any shared list while something keeps it from being shared */
export function familyNotice() {
  if (!family.online) return '<div class="notice notice--dark" role="status"><p><b>אין קליטה, וממשיכים כרגיל</b><br>מה שמסמנים ומוסיפים נשמר בטלפון, ונשלח לבד כשהקליטה חוזרת.</p></div>';
  if (family.slow) return '<div class="notice notice--dark" role="status"><p><b>הקליטה חלשה</b><br>השינויים האחרונים שמורים בטלפון, ויישלחו לבד.</p></div>';
  return "";
}

/* once, on a phone that has prices from before they were shared */
export function pricesNotice() {
  var n = pricesToShare();
  return n ? '<div class="notice" id="pricesNotice"><p>' + (n === 1 ? "מחיר אחד שמור" : n + " מחירים שמורים") + ' רק בטלפון הזה. אחרי השיתוף כל המשפחה תראה ותעדכן את אותם מחירים.</p><button type="button" class="btn btn--primary" id="pricesShare" data-act="prices-share">שיתוף</button></div>' : "";
}
export function listsHead() {
  var ready = family.status === "ready", faces = ready ? members().slice(0, 4) : [];
  if (!ready) return '<div class="bar bar--title">' + brandBar() + "</div>" + segments("stores");
  return '<div class="hero"><div>' + brandBar() + '<div class="faces"><span aria-hidden="true">' + faces.map(function (m) { return "<i>" + esc(nameOf(m).charAt(0).toUpperCase()) + "</i>"; }).join("") + "</span><small>" +
    (family.kind === "demo" ? "נתוני בדיקה" : members().length > 1 ? "משותף למשפחה" : "רק אצלכם בינתיים") + "</small></div></div>" + bagArt("bag--hero") + "</div>" + segments("stores");
}
export function drawLists() {
  var gate = familyGate();
  if (gate) return gate;
  /* lists with something to buy come first; the order inside each group is the family's */
  var lists = allLists(family.data).map(function (l) { return Object.assign(l, { left: itemsIn(family.data, l.id).filter(function (x) { return !x.boughtAt; }).length }); });
  var full = lists.filter(function (l) { return l.left; }), empty = lists.filter(function (l) { return !l.left; }), old = neededProducts().length;
  return familyNotice() + pricesNotice() +
    (old ? '<div class="notice"><p>' + (old === 1 ? "מוצר אחד מסומן" : old + " מוצרים מסומנים") + ' מהרשימה הישנה באפליקציה.</p><button type="button" class="btn" data-act="old-list">העברה לרשימה משותפת</button></div>' : "") +
    (lists.length ? "" : '<div class="empty">' + bagArt("bag--mid") + "<h2>עוד אין רשימות</h2><p>יוצרים את הראשונה, למשל ״סופר״.</p></div>") +
    '<ul class="stack">' + full.map(listRow).join("") + (full.length && empty.length ? '<li class="label-row">אין מה לקנות</li>' : "") + empty.map(listRow).join("") + '</ul><button type="button" class="btn btn--dashed" data-screen="edit/new">' + icon("plus") + 'רשימה חדשה</button><button type="button" class="btn btn--text" id="allPast" data-act="past-everything">' + icon("history") + "קניות קודמות מכל הרשימות</button>";
}
function listRow(l) {
  var n = l.left;
  return '<li class="tilerow" data-key="list|' + l.id + '"><button type="button" class="tilerow__main" id="list_' + l.id + '" data-screen="list/' + l.id + '">' + drawing(listIcon(l.stores.concat(l.name))) + "<b>" + esc(l.name) + "</b>" +
    (n ? '<span class="count num" aria-label="' + n + ' לקנות">' + n + "</span>" : "") + "</button>" + gripBtn("list_grip_" + l.id, l.name) + "</li>";
}
export function gripBtn(id, label) {
  return '<button type="button" class="grip" id="' + esc(id) + '" data-grip="' + esc(label) + '" aria-label="שינוי מקום: ' + esc(label) + '. גוררים, או משתמשים בחצים">' + icon("grip") + "</button>";
}

/* what was marked with the cart button before the lists were shared */
function moveOldList(listId) {
  var ops = addManyOps(family.data, listId, neededProducts().map(function (p) { return { name: p.name, cat: deptOf(family.data, p.name, p.category) }; }), family.me, Date.now());
  if (ops.length && !change("", ops)) return;
  commit("", function () { store.state.products.forEach(function (p) { p.needed = false; }); });
  setScreen("list/" + listId);
}
export var listsActions = {
  "prices-share": function () { if (joinPrices()) { render(); toast("המחירים משותפים עכשיו לכל המשפחה"); } else say("אין מקום לשמור עותק של המחירים, ולכן הם לא שותפו."); },
  "family-in": function () { signIn(); },
  "family-demo": function () { openDemo(); },
  "family-retry": function () { reconnect(); },
  "family-out": function () {
    if (family.waiting) { say("יש שינויים שעוד לא נשלחו למשפחה. אפשר לצאת אחרי שהקליטה חוזרת."); return; }
    leaveFamily(); setScreen("stores");
  },
  "old-list": function () {
    openSheet("לאיזו רשימה להעביר?", allLists(family.data).map(function (l) { return { label: l.name, run: function () { moveOldList(l.id); } }; }));
  }
};
function leftIn(id) { return itemsIn(family.data, id).some(function (x) { return !x.boughtAt; }); }
export function dropList(from, to, after) {
  if (leftIn(from) !== leftIn(to)) { toast("רשימות שאין בהן מה לקנות מופיעות תמיד בסוף."); return; }
  change("", moveListOps(family.data, from, to, after)); el("list_grip_" + from) && el("list_grip_" + from).focus({ preventScroll: true });
}
