/* Wiring and start-up. */
import { load } from "./store.mjs";
import { view } from "./catalog.mjs";
import { loadCompare } from "./compare.mjs";
import { registerScreen, setScreen, wireDialogs } from "./ui.mjs";
import { pickForField, pickShop } from "./pickers.mjs";
import { wireForms } from "./forms.mjs";
import { checkActions, drawCheck, focusField, wireCheck } from "./screens/check.mjs";
import { drawProducts, productActions, wireProducts } from "./screens/products.mjs";
import { drawShopping, shoppingActions } from "./screens/shopping.mjs";
import { drawSettings, settingsActions, wireSettings } from "./screens/settings.mjs";
import { runSelfTest } from "./selftest.mjs";

registerScreen("compare", drawCheck);
registerScreen("products", drawProducts);
registerScreen("stores", drawShopping);
registerScreen("data", drawSettings);

/* every button names its action in data-act */
var actions = Object.assign({ "shop-pick": function () { pickShop(); } }, checkActions, productActions, shoppingActions, settingsActions);
document.addEventListener("click", function (ev) {
  var b = ev.target.closest("[data-screen], [data-pick], [data-act]");
  if (!b) return;
  if (b.dataset.screen) setScreen(b.dataset.screen);
  else if (b.dataset.pick) pickForField(b.dataset.pick);
  else actions[b.dataset.act](b.dataset);
});
window.addEventListener("hashchange", function () { if (location.hash.slice(1) !== view.screen) setScreen(location.hash.slice(1)); });

wireDialogs(); wireForms(); wireCheck(); wireProducts(); wireSettings();
load();
loadCompare();
setScreen(location.hash.slice(1));
focusField("c0price");

window.__selftest = function () {
  var r = runSelfTest();
  r.results.forEach(function (x) { if (!x.ok) console.warn("FAIL: " + x.name + (x.note ? " — " + x.note : "")); });
  console.log("Market Vault " + r.version + ": " + (r.total - r.failed) + "/" + r.total + " passed");
  return r;
};
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) navigator.serviceWorker.register("./sw.js").catch(function () {});
