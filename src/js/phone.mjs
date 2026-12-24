/* What this phone does for the person holding it: how big the text is, and
   keeping the screen on while a list is open. */
import { lsGet, lsSet } from "./store.mjs";

var KEY_TEXT = "familyLists.textSize";
export var TEXT_SIZES = [{ id: "normal", label: "רגיל" }, { id: "large", label: "גדול" }, { id: "larger", label: "גדול מאוד" }];
export function textSize() { var id = lsGet(KEY_TEXT); return TEXT_SIZES.some(function (t) { return t.id === id; }) ? id : "normal"; }
export function setTextSize(id) { lsSet(KEY_TEXT, id); applyTextSize(); }
/* the sizes themselves are in styles/app.css */
export function applyTextSize() { document.documentElement.dataset.text = textSize(); }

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
