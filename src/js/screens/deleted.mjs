/* נמחקו לאחרונה: what anyone in the family deleted in the last month, and one tap
   that brings it back. */
import { ageLabel, esc } from "../format.mjs";
import { store } from "../store.mjs";
import { family, nameOf, photosIn } from "../family.mjs";
import { sendQuiet, trashNow } from "../sync.mjs";
import { KINDS, TRASH_DAYS, expiredOps, restoreOps, restorePrices } from "../trash.mjs";
import { forgetAgreed } from "../prices.mjs";
import { view } from "../catalog.mjs";
import { backBar, commitShared, goBack, icon, render } from "../ui.mjs";
import { bagArt } from "../bag.mjs";
import { pageLoader } from "../loader.mjs";
import { familyGate } from "./lists.mjs";

var bin = { state: "", rows: [] };
function loadBin() {
  var asked = bin = { state: "loading", rows: [] };
  function done(state, rows) { if (bin !== asked) return; asked.state = state; asked.rows = rows; if (view.screen === "deleted") render(); }
  trashNow().then(function (all) {
    var out = expiredOps(all, photosIn(family.data), Date.now()), gone = out.map(function (o) { return o.id; });
    if (out.length) sendQuiet(out);
    done("ready", all.filter(function (t) { return gone.indexOf(t.id) < 0; }).sort(function (a, b) { return b.at - a.at; }));
  }).catch(function () { done("failed", []); });
}
export function openBin() { bin = { state: "", rows: [] }; }
export function deletedHead() { return backBar("נמחקו לאחרונה", "", "deleted-back"); }
export function drawDeleted() {
  var gate = familyGate();
  if (gate) return gate;
  if (!bin.state) loadBin();
  if (bin.state === "loading") return pageLoader("טוענים את מה שנמחק");
  if (bin.state === "failed") return '<div class="empty"><h2>לא הצלחנו לטעון</h2><p>צריך אינטרנט כדי לראות מה נמחק.</p><button type="button" class="btn btn--primary" data-act="deleted-retry">ניסיון נוסף</button></div>';
  if (!bin.rows.length) return '<div class="empty">' + bagArt("bag--mid") + "<h2>לא נמחק כלום לאחרונה</h2><p>מוצרים, רשימות ומחירים שנמחקים נשמרים כאן " + TRASH_DAYS + " יום.</p></div>";
  return '<section class="card card--list">' + bin.rows.map(function (t, i) {
    var many = t.kind === "price" && t.products && t.products[0] ? t.products[0].entries : [];
    return '<div class="item__main"><span class="item__text">' + esc(t.name) + "<small>" + (KINDS[t.kind] || "") + (many.length === 1 ? " ב" + esc(many[0].storeName) : many.length ? ", " + many.length + " מחירים" : "") + " · " + ageLabel(dayOfMs(t.at)) + " · " + esc(nameOf(t.by)) +
      '</small></span><button type="button" class="btn btn--text" data-act="deleted-back-one" data-n="' + i + '" aria-label="שחזור ' + esc(t.name) + '">' + icon("undo") + "שחזור</button></div>";
  }).join("") + '</section><p class="hint">נשמר ' + TRASH_DAYS + " יום, לכל המשפחה.</p>";
}
function dayOfMs(ms) { var d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
export var deletedActions = {
  "deleted-back": function () { goBack("data"); },
  "deleted-retry": function () { loadBin(); render(); },
  "deleted-back-one": function (d) {
    var t = bin.rows[Number(d.n)];
    if (!t) return;
    if (!family.online) { commitShared("", function () {}, restoreOps(family.data, t)); return; } /* says why not */
    bin.rows = bin.rows.filter(function (x) { return x !== t; });
    forgetAgreed((t.products || []).reduce(function (ids, p) { return ids.concat(p.entries.map(function (e) { return e.id; })); }, []));
    commitShared("שוחזר: " + t.name, function () { restorePrices(store.state.products, t); }, restoreOps(family.data, t));
  }
};
