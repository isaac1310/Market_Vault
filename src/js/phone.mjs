/* What this phone does for the person holding it: how big the text is, its colours, and
   keeping the screen on while a list is open. */
import { lsGet, lsSet } from "./store.mjs";

var KEY_TEXT = "familyLists.textSize";
export var TEXT_SIZES = [{ id: "normal", label: "רגיל" }, { id: "large", label: "גדול" }, { id: "larger", label: "גדול מאוד" }];
export function textSize() { var id = lsGet(KEY_TEXT); return TEXT_SIZES.some(function (t) { return t.id === id; }) ? id : "normal"; }
export function setTextSize(id) { lsSet(KEY_TEXT, id); applyTextSize(); }
/* the sizes themselves are in styles/app.css */
export function applyTextSize() { document.documentElement.dataset.text = textSize(); }

/* `bar` is the strip of the phone above the app, light and dark; the colours
   themselves are in styles/app.css, and index.html sets the look before the first drawing */
var KEY_LOOK = "familyLists.look";
export var LOOKS = [{ id: "sand", label: "כחול וחול", bar: ["#e9ddc9", "#2f2a22"] }, { id: "plum", label: "שזיף וטורקיז", bar: ["#ecdbe3", "#30252c"] }];
export function lookNow() { var id = lsGet(KEY_LOOK); return LOOKS.some(function (l) { return l.id === id; }) ? id : LOOKS[0].id; }
export function setLook(id) { lsSet(KEY_LOOK, id); applyLook(); }
export function applyLook() {
  var look = LOOKS.filter(function (l) { return l.id === lookNow(); })[0];
  document.documentElement.dataset.look = look.id;
  document.querySelectorAll("meta[name=theme-color]").forEach(function (m, i) { m.content = look.bar[i]; });
}

var lock = null, wanted = false, asking = false;
/* The phone lets go by itself when the app is hidden, so this is asked again
   when it comes back. A phone that refuses (low battery) just dims as usual. */
export function keepAwake(on) {
  wanted = on;
  if (!on) { if (lock) { lock.release(); lock = null; } return; }
  if (lock || asking || !navigator.wakeLock || document.hidden) return;
  asking = true;
  navigator.wakeLock.request("screen").then(function (l) {
    asking = false; lock = l;
    l.addEventListener("release", function () { if (lock === l) lock = null; });
    if (!wanted) keepAwake(false);
  }, function () { asking = false; });
}
