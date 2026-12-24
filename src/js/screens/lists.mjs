/* קניות: the family's lists, and signing in to them. */
import { esc } from "../format.mjs";
import { store } from "../store.mjs";
import { neededProducts } from "../basket.mjs";
import { deptFor, listIcon } from "../departments.mjs";
import { addOps, allLists, applyOps, family, itemsIn, members, moveListOps, nameOf } from "../family.mjs";
import { leaveFamily, openDemo, reconnect, signIn, warmUp } from "../sync.mjs";
import { OFFER_DEMO } from "../config.mjs";
import { bagArt } from "../bag.mjs";
import { change, commit, drawing, el, icon, openSheet, setScreen } from "../ui.mjs";

export function segments(on) {
  function seg(id, label) { return '<button type="button" data-screen="' + id + '" aria-pressed="' + (on === id) + '">' + label + "</button>"; }
  return '<div class="segs">' + seg("stores", "רשימות") + seg("products", "כל המוצרים") + "</div>";
}
/* what stands in for a shared screen until the lists have arrived; "" once they have */
export function familyGate() {
  var s = family.status;
  if (s === "ready") return "";
  if (s === "loading") return '<div class="empty" role="status">' + bagArt("bag--mid") + "<h2>טוענים את הרשימות…</h2></div>";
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
  if (!family.online) return '<div class="notice notice--dark" role="status"><p><b>אין חיבור לאינטרנט</b><br>אפשר לראות את הרשימה. לשנות אותה אפשר כשהחיבור יחזור.</p></div>';
  if (family.slow) return '<div class="notice notice--dark" role="status"><p><b>השינוי האחרון עוד לא נשמר</b><br>החיבור איטי. לא סוגרים את האפליקציה עד שההודעה נעלמת.</p></div>';
  return "";
}

export function listsHead() {
  var ready = family.status === "ready", faces = ready ? members().slice(0, 4) : [];
  if (!ready) return '<div class="bar bar--title"><h1>קניות</h1></div>' + segments("stores");
  return '<div class="hero"><div><h1>קניות</h1><div class="faces"><span aria-hidden="true">' + faces.map(function (m) { return "<i>" + esc(nameOf(m).charAt(0).toUpperCase()) + "</i>"; }).join("") + "</span><small>" +
    (family.kind === "demo" ? "נתוני בדיקה" : members().length > 1 ? "משותף למשפחה" : "רק אצלכם בינתיים") + "</small></div></div>" + bagArt("bag--hero") + "</div>" + segments("stores");
}
export function drawLists() {
  var gate = familyGate();
  if (gate) return gate;
  var lists = allLists(family.data), old = neededProducts().length;
  return familyNotice() +
    (old ? '<div class="notice"><p>' + (old === 1 ? "מוצר אחד מסומן" : old + " מוצרים מסומנים") + ' מהרשימה הישנה באפליקציה.</p><button type="button" class="btn" data-act="old-list">העברה לרשימה משותפת</button></div>' : "") +
    (lists.length ? "" : '<div class="empty">' + bagArt("bag--mid") + "<h2>עוד אין רשימות</h2><p>יוצרים את הראשונה, למשל ״סופר״.</p></div>") +
    '<ul class="stack">' + lists.map(function (l) {
      var n = itemsIn(family.data, l.id).filter(function (x) { return !x.boughtAt; }).length;
      return '<li class="tilerow" data-key="list|' + l.id + '"><button type="button" class="tilerow__main" id="list_' + l.id + '" data-screen="list/' + l.id + '">' + drawing(listIcon(l.stores.concat(l.name))) + "<b>" + esc(l.name) + "</b>" +
        (n ? '<span class="count num" aria-label="' + n + ' לקנות">' + n + "</span>" : "") + "</button>" + gripBtn("list_grip_" + l.id, l.name) + "</li>";
    }).join("") + '</ul><button type="button" class="btn btn--dashed" data-screen="edit/new">' + icon("plus") + "רשימה חדשה</button>";
}
export function gripBtn(id, label) {
  return '<button type="button" class="grip" id="' + esc(id) + '" data-grip="' + esc(label) + '" aria-label="שינוי מקום: ' + esc(label) + '. גוררים, או משתמשים בחצים">' + icon("grip") + "</button>";
}

/* what was marked with the cart button before the lists were shared */
function moveOldList(listId) {
  var next = JSON.parse(JSON.stringify(family.data)), ops = [];
  neededProducts().forEach(function (p) { var more = addOps(next, listId, { name: p.name, cat: deptFor(p.name, p.category) }, family.me); applyOps(next, more); ops = ops.concat(more); });
  if (ops.length && !change("", ops)) return;
  commit("", function () { store.state.products.forEach(function (p) { p.needed = false; }); });
  setScreen("list/" + listId);
}
export var listsActions = {
  "family-in": function () { signIn(); },
  "family-demo": function () { openDemo(); },
  "family-retry": function () { reconnect(); },
  "family-out": function () { leaveFamily(); setScreen("stores"); },
  "old-list": function () {
    openSheet("לאיזו רשימה להעביר?", allLists(family.data).map(function (l) { return { label: l.name, run: function () { moveOldList(l.id); } }; }));
  }
};
export function dropList(from, to, after) { change("", moveListOps(family.data, from, to, after)); el("list_grip_" + from) && el("list_grip_" + from).focus({ preventScroll: true }); }
