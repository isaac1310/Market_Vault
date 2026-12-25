/* Two finger gestures on the lists: a product that swipes away, and a handle that
   drags a list or a department. Marked in the HTML with data-swipe="id", and with data-key="kind|id"
   around a [data-grip]. Neither redraws anything while the finger is down. */
import { el } from "./ui.mjs";

/* A handle has to be held still before it moves anything, so a thumb that only
   scrolls past, or brushes it, changes nothing. A mouse has no such trouble: it
   drags once it moves. */
var SWIPE_PX = 120, EDGE_PX = 70, HOLD_MS = 350, STILL_PX = 8;
var swipe = null, drag = null, held = null, justSwiped = false, settled = function () {};

/* a redraw under the finger would drop what it holds */
export function gestureBusy() { return !!(drag || held || (swipe && swipe.on)); }

/* handlers.remove(id); handlers.move(fromKey, toKey, after); handlers.settled() */
export function wireGestures(handlers) {
  var main = el("main");
  settled = handlers.settled;
  main.addEventListener("pointerdown", function (ev) {
    if (ev.button || swipe || drag || held) return;
    var grip = ev.target.closest("[data-grip]"), row = ev.target.closest("[data-swipe]");
    if (grip) hold(ev, grip);
    else if (row) swipe = { row: row, id: row.dataset.swipe, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, on: false };
  });
  window.addEventListener("pointermove", function (ev) {
    if (drag && ev.pointerId === drag.pointer) { drag.x = ev.clientX; drag.y = ev.clientY; aim(); return; }
    if (held && ev.pointerId === held.pointer) {
      if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < STILL_PX) return;
      if (held.mouse) startDrag(letGo(), ev); else letGo();
      return;
    }
    if (!swipe || ev.pointerId !== swipe.pointer) return;
    var dx = ev.clientX - swipe.x, dy = ev.clientY - swipe.y;
    if (!swipe.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) * 1.5 > Math.abs(dx)) { swipe = null; return; } /* scrolling */
      if (Math.abs(dx) < 16) return;
      swipe.on = true; swipe.row.parentNode.classList.add("is-swiping");
      try { swipe.row.setPointerCapture(swipe.pointer); } catch (e) { /* the finger already left */ }
    }
    swipe.dx = dx;
    swipe.row.style.transform = "translateX(" + dx + "px)";
    swipe.row.parentNode.classList.toggle("is-left", dx < 0);
    swipe.row.parentNode.classList.toggle("is-ready", Math.abs(dx) > SWIPE_PX);
  });
  /* once it is held, the finger moves the department and not the page */
  main.addEventListener("touchmove", function (ev) { if (drag && ev.cancelable) ev.preventDefault(); }, { passive: false });
  function end(ev, cancelled) {
    if (held && ev.pointerId === held.pointer) { letGo(); settled(); return; }
    if (drag && ev.pointerId === drag.pointer) { endDrag(cancelled ? null : handlers.move); return; }
    if (!swipe || ev.pointerId !== swipe.pointer) return;
    var s = swipe; swipe = null;
    if (!s.on) return;
    justSwiped = true; setTimeout(function () { justSwiped = false; }, 60); /* the click that follows is not a tap */
    s.row.style.transform = ""; s.row.parentNode.classList.remove("is-swiping", "is-left", "is-ready");
    if (!cancelled && Math.abs(s.dx) > SWIPE_PX) handlers.remove(s.id);
    settled();
  }
  window.addEventListener("pointerup", function (ev) { end(ev, false); });
  window.addEventListener("pointercancel", function (ev) { end(ev, true); });
  document.addEventListener("click", function (ev) { if (justSwiped) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  main.addEventListener("contextmenu", function (ev) { if (ev.target.closest("[data-grip], [data-swipe]")) ev.preventDefault(); });
  /* the same moves from a keyboard: up and down on the handle */
  main.addEventListener("keydown", function (ev) {
    var grip = ev.target.closest("[data-grip]"), step = ev.key === "ArrowUp" ? -1 : ev.key === "ArrowDown" ? 1 : 0;
    if (!grip || !step) return;
    ev.preventDefault();
    var key = grip.closest("[data-key]").dataset.key, rows = rowsLike(key), next = rows[rows.findIndex(function (r) { return r.dataset.key === key; }) + step];
    if (next) handlers.move(key, next.dataset.key, step > 0);
  });
}
function kindOf(key) { return key.split("|")[0]; }
function rowsLike(key) { return Array.prototype.filter.call(el("main").querySelectorAll("[data-key]"), function (r) { return kindOf(r.dataset.key) === kindOf(key); }); }

function hold(ev, grip) {
  held = { grip: grip, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, mouse: ev.pointerType === "mouse", timer: 0 };
  grip.classList.add("is-held");
  if (!held.mouse) held.timer = setTimeout(function () { var at = { clientX: held.x, clientY: held.y }; if (navigator.vibrate) navigator.vibrate(15); startDrag(letGo(), at); }, HOLD_MS);
}
function letGo() { var h = held; clearTimeout(h.timer); h.grip.classList.remove("is-held"); held = null; return h; }
function startDrag(from, ev) {
  var grip = from.grip, row = grip.closest("[data-key]"), box = row.getBoundingClientRect(), ghost = document.createElement("div");
  ghost.className = "ghost"; ghost.textContent = grip.dataset.grip; ghost.setAttribute("aria-hidden", "true");
  document.body.appendChild(ghost);
  drag = { key: row.dataset.key, row: row, ghost: ghost, pointer: from.pointer, x: ev.clientX, y: ev.clientY, over: null, after: false, timer: setInterval(edge, 30) };
  ghost.style.right = (document.documentElement.clientWidth - box.right + 8) + "px";
  row.classList.add("is-dragged");
  /* whole departments move: fold them to their names so all fit on the screen,
     and keep the one being held under the finger */
  document.body.classList.add("is-sorting");
  window.scrollBy(0, row.getBoundingClientRect().top - box.top);
  try { grip.setPointerCapture(from.pointer); } catch (e) { /* the finger already left */ }
  aim();
}
function aim() {
  drag.ghost.style.top = (drag.y - 60) + "px";
  var at = document.elementFromPoint(drag.x, drag.y), row = at && at.closest("[data-key]"), kind = kindOf(drag.key);
  if (row) {
    var other = kindOf(row.dataset.key), box = row.getBoundingClientRect();
    if (other === kind) {
      clearMark();
      drag.over = row; drag.after = drag.y > box.top + box.height / 2;
      if (row !== drag.row) row.classList.add(drag.after ? "mark-after" : "mark-before");
    }
  }
}
function clearMark() { if (drag.over) drag.over.classList.remove("mark-after", "mark-before"); }
/* near the top or bottom of what is visible, the page scrolls under the finger */
function edge() {
  var top = el("head").getBoundingClientRect().bottom, bottom = Math.min(el("foot").getBoundingClientRect().top || innerHeight, el("tabbar").getBoundingClientRect().top || innerHeight, innerHeight);
  var d = drag.y < Math.max(0, top) + EDGE_PX ? -9 : drag.y > bottom - EDGE_PX ? 9 : 0, was = window.scrollY;
  if (d) { window.scrollBy(0, d); if (window.scrollY !== was) aim(); }
}
function endDrag(move) {
  var d = drag, to = d.over && d.over !== d.row ? d.over.dataset.key : "";
  clearInterval(d.timer); clearMark(); document.body.classList.remove("is-sorting"); d.ghost.remove(); d.row.classList.remove("is-dragged");
  drag = null;
  if (move && to) move(d.key, to, d.after);
  settled();
}
