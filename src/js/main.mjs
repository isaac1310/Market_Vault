/* Wiring and start-up. */
import { load, lsGet, lsSet } from "./store.mjs";
import { view } from "./catalog.mjs";
import { loadCompare } from "./compare.mjs";
import { family } from "./family.mjs";
import { KEY_SIGNED, startFamily } from "./sync.mjs";
import { reconcilePrices, startPrices } from "./prices.mjs";
import { redrawShared, registerScreen, setScreen, wireDialogs } from "./ui.mjs";
import { closeNews } from "./news.mjs";
import { gestureBusy, wireGestures } from "./gestures.mjs";
import { pickForField, pickShop } from "./pickers.mjs";
import { wireForms } from "./forms.mjs";
import { checkActions, checkHead, drawCheck, focusField, redrawQuick, wireCheck } from "./screens/check.mjs";
import { drawProducts, productActions, productsHead, redrawProducts, rememberList, wireProducts } from "./screens/products.mjs";
import { drawLists, dropList, listsActions, listsHead } from "./screens/lists.mjs";
import { listActions, listFoot, listHead, removeItem, wireList } from "./screens/list.mjs";
import { addActions, addHead, drawAdd, drawListScreen, newSearch, redrawAdd, redrawListScreen, wireAdd } from "./screens/additem.mjs";
import { applyLook, applyTextSize, keepAwake } from "./phone.mjs";
import { photoActions, wirePhotos } from "./screens/photos.mjs";
import { deptActions, wireDepts } from "./screens/depts.mjs";
import { closeOpening, showOpening } from "./loader.mjs";
import { APP_NAME } from "./version.mjs";
import { drawPast, pastActions, pastHead } from "./screens/past.mjs";
import { deletedActions, deletedHead, drawDeleted } from "./screens/deleted.mjs";
import { drawEdit, dropDept, editActions, editFoot, editHead, wireEdit } from "./screens/editlist.mjs";
import { drawSettings, settingsActions, settingsHead, wireSettings } from "./screens/settings.mjs";
import { runSelfTest } from "./selftest.mjs";

registerScreen("compare", drawCheck, { head: checkHead, quiet: redrawQuick });
registerScreen("stores", drawLists, { head: listsHead });
registerScreen("products", drawProducts, { head: productsHead, quiet: redrawProducts });
registerScreen("list", drawListScreen, { head: listHead, foot: listFoot, bare: true, quiet: redrawListScreen });
registerScreen("add", drawAdd, { head: addHead, bare: true, quiet: redrawAdd });
registerScreen("edit", drawEdit, { head: editHead, foot: editFoot, bare: true, quiet: function () {} });
registerScreen("past", drawPast, { head: pastHead, bare: true });
registerScreen("deleted", drawDeleted, { head: deletedHead, bare: true });
registerScreen("data", drawSettings, { head: settingsHead });

/* every button names its action in data-act */
var actions = Object.assign({ "shop-pick": function () { pickShop(); } }, checkActions, productActions, listsActions, listActions, addActions, pastActions, deletedActions, deptActions, photoActions, editActions, settingsActions);
/* The app opens on the lists; on the list itself, for someone who was in one. */
var KEY_LAST = "familyLists.lastScreen";
function show(address) {
  if (address !== view.address) newSearch();
  setScreen(address);
  if (view.screen === "stores") closeNews(); /* the next visit is a new opening */
  if (view.screen === "list") rememberList(view.arg);
  if (/^(stores|list)$/.test(view.screen)) lsSet(KEY_LAST, view.address);
}
document.addEventListener("click", function (ev) {
  var b = ev.target.closest("[data-screen], [data-pick], [data-act]");
  if (!b) return;
  if (b.dataset.screen) show(b.dataset.screen);
  else if (b.dataset.pick) pickForField();
  else actions[b.dataset.act](b.dataset);
});
window.addEventListener("hashchange", function () { if (location.hash.slice(1) !== view.address) show(location.hash.slice(1)); });

/* a change from another phone waits for the finger to lift */
var late = false;
function sharedChanged() { reconcilePrices(); if (family.status !== "loading") closeOpening(); if (gestureBusy()) late = true; else redrawShared(); }
wireGestures({
  remove: removeItem,
  move: function (from, to, after) {
    var kind = from.split("|")[0], id = from.slice(kind.length + 1);
    (kind === "list" ? dropList : dropDept)(id, to.slice(kind.length + 1), after);
  },
  settled: function () { if (late) { late = false; redrawShared(); } }
});

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
wireDialogs(); wireForms(); wireCheck(); wireProducts(); wireList(); wireAdd(); wireEdit(); wireDepts(); wirePhotos(); wireSettings();
applyTextSize(); applyLook();
load();
loadCompare();
startPrices(redrawShared);
startFamily(sharedChanged);
show(location.hash.slice(1) || (lsGet(KEY_SIGNED) ? lsGet(KEY_LAST) : ""));
if (family.status === "loading" && /^(stores|list)$/.test(view.screen)) showOpening(APP_NAME);
focusField("c0price");
/* a product ticked hours ago moves to "bought before" while the app stays open */
document.addEventListener("visibilitychange", function () { if (!document.hidden) keepAwake(view.screen === "list" || view.screen === "add"); if (!document.hidden && family.status === "ready") sharedChanged(); });

window.__selftest = function () {
  var r = runSelfTest();
  r.results.forEach(function (x) { if (!x.ok) console.warn("FAIL: " + x.name + (x.note ? " — " + x.note : "")); });
  console.log(r.version + ": " + (r.total - r.failed) + "/" + r.total + " passed");
  return r;
};
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) navigator.serviceWorker.register("./sw.js").catch(function () {});
