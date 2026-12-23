/* Drawing the frame, dialogs, and the one way to change the catalogue. */
import { esc } from "./format.mjs";
import { currentShop, save, setCurrentShop, store } from "./store.mjs";
import { view } from "./catalog.mjs";
import { normalizeState } from "./schema.mjs";

export function el(id) { return document.getElementById(id); }

var ICONS = {
  compare: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>',
  products: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  stores: '<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="16" cy="19.5" r="1.3"/>',
  data: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.3"/>',
  back: '<path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};
export function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>"; }

/* ---------- screens ---------- */
var TABS = [["compare", "בדיקה"], ["products", "מוצרים"], ["stores", "קניות"], ["data", "הגדרות"]];
var screens = {};
export function registerScreen(id, draw) { screens[id] = draw; }

export function render() {
  /* the whole screen is redrawn, so put keyboard focus back where it was */
  var focused = document.activeElement && document.activeElement.id;
  el("tabbar").innerHTML = TABS.map(function (t) {
    return '<button type="button" id="tab_' + t[0] + '" data-screen="' + t[0] + '"' + (view.screen === t[0] ? ' aria-current="page"' : "") + ">" + icon(t[0]) + "<span>" + t[1] + "</span></button>";
  }).join("");
  var shop = currentShop();
  el("shopChip").innerHTML = icon("pin") + "<span>" + (shop ? esc(shop) : "באיזו חנות?") + "</span>";
  el("shopChip").setAttribute("aria-label", shop ? "החנות הנוכחית: " + shop + ". החלפה" : "בחירת חנות נוכחית");
  document.body.classList.toggle("on-check", view.screen === "compare");
  el("main").innerHTML = alerts() + screens[view.screen]();
  var again = focused && el(focused);
  if (again && document.activeElement !== again) again.focus({ preventScroll: true });
}
function alerts() {
  if (store.saveFailed) return '<div class="notice" role="alert"><p><b>השינויים לא נשמרו במכשיר.</b> הם יאבדו כשהדף ייסגר. כדאי לשמור עותק עכשיו.</p><button type="button" class="btn" data-act="export">שמירת עותק</button></div>';
  if (store.note) return '<div class="notice" role="alert"><p>' + esc(store.note) + '</p><button type="button" class="btn" data-act="note-close">הבנתי</button></div>';
  return "";
}
export function setScreen(id) {
  if (id === "calc") id = "compare"; /* old bookmarks */
  var next = screens[id] ? id : "compare", moved = next !== view.screen;
  view.screen = next;
  if (location.hash.slice(1) !== next) location.hash = next;
  render();
  if (moved) window.scrollTo(0, 0);
}

/* ---------- changing data ----------
   Every edit goes through here: keep an undo copy, change, save, redraw, and
   only say it worked if it reached the device. */
export function commit(label, change) {
  var before = { json: JSON.stringify(store.state), shop: currentShop() };
  change();
  var ok = save();
  /* a change without its own undo ends the previous one: undoing across it would drop it */
  store.undo = label ? before : null;
  hideToast();
  render();
  if (ok && label) toast(label, true);
  return ok;
}
function undo() {
  if (!store.undo) return;
  store.state = normalizeState(JSON.parse(store.undo.json));
  setCurrentShop(store.undo.shop); /* a renamed or deleted shop comes back as the current one too */
  store.undo = null;
  save(); hideToast(); render();
}
var toastTimer = null;
export function toast(text, canUndo) {
  hideToast();
  el("toast").innerHTML = '<div class="toast"><span>' + esc(text) + "</span>" + (canUndo ? '<button type="button" id="undoBtn">ביטול</button>' : "") + "</div>";
  if (canUndo) el("undoBtn").addEventListener("click", undo);
  toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() { clearTimeout(toastTimer); el("toast").innerHTML = ""; }

/* ---------- dialogs ----------
   closeDialog: done. cancelDialog: the user backed out, so tell the owner. */
var open = [];
export function openDialog(d, onCancel) {
  d._onCancel = onCancel || null;
  open = open.filter(function (x) { return x !== d; }).concat(d);
  if (!d.open) d.showModal();
  var scroll = d.querySelector(".dlg__scroll"); if (scroll) scroll.scrollTop = 0;
}
export function closeDialog(d) {
  open = open.filter(function (x) { return x !== d; });
  d._onCancel = null;
  if (d.open) d.close();
}
export function cancelDialog(d) { var fn = d._onCancel; closeDialog(d); if (fn) fn(); }

export function wireDialogs() {
  document.querySelectorAll("dialog").forEach(function (d) {
    d.addEventListener("cancel", function (ev) { ev.preventDefault(); cancelDialog(d); });
    d.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-close]") || (ev.target === d && d === el("sheetDlg"))) cancelDialog(d);
    });
  });
  /* some engines swallow Esc inside a modal dialog */
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && open.length) { ev.preventDefault(); cancelDialog(open[open.length - 1]); }
  });
  el("sheetBody").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-i]"); if (!b) return;
    var item = sheetItems[Number(b.dataset.i)];
    closeDialog(el("sheetDlg"));
    item.run();
  });
  el("sheetSearch").addEventListener("input", drawSheet);
}

/* A list to choose from. Items: {label, sub, end, endSub, best, danger, keep, run} or {html}.
   `keep` items stay visible while searching. */
var sheetItems = [];
export function openSheet(title, items) {
  sheetItems = items;
  el("sheetTitle").textContent = title;
  el("sheetSearch").value = "";
  el("sheetSearchWrap").hidden = items.length < 10;
  drawSheet();
  openDialog(el("sheetDlg"));
}
function drawSheet() {
  var q = el("sheetSearch").value.trim().toLowerCase();
  el("sheetBody").innerHTML = '<div class="rows">' + sheetItems.map(function (it, i) {
    if (it.html != null) return q ? "" : '<div class="sheet-html">' + it.html + "</div>";
    if (q && !it.keep && it.label.toLowerCase().indexOf(q) === -1) return "";
    return '<button type="button" class="row' + (it.danger ? " row--danger" : "") + (it.best ? " row--best" : "") + '" data-i="' + i + '"><span class="row__text">' + esc(it.label) +
      (it.tag ? ' <span class="tag tag--sale">' + esc(it.tag) + "</span>" : "") + (it.sub ? "<small>" + esc(it.sub) + "</small>" : "") + "</span>" +
      (it.end ? '<span class="row__end num"><bdi>' + esc(it.end) + "</bdi>" + (it.endSub ? "<small>" + esc(it.endSub) + "</small>" : "") + "</span>" : "") +
      (it.selected ? icon("check") : "") + "</button>";
  }).join("") + "</div>";
}

export function askChoice(text, buttons) {
  return new Promise(function (resolve) {
    el("askText").textContent = text;
    el("askFoot").innerHTML = buttons.map(function (b, i) {
      return '<button type="button" class="btn ' + (b.cls || "") + '" data-choice="' + i + '">' + esc(b.label) + "</button>";
    }).join("");
    el("askFoot").onclick = function (ev) {
      var b = ev.target.closest("[data-choice]"); if (!b) return;
      closeDialog(el("askDlg")); resolve(buttons[Number(b.dataset.choice)].value);
    };
    openDialog(el("askDlg"), function () { resolve(null); });
  });
}
export function ask(text, okLabel, danger) {
  return askChoice(text, [{ label: okLabel, value: true, cls: danger ? "btn--danger" : "btn--primary" }, { label: "ביטול", value: false }])
    .then(function (v) { return v === true; });
}
export function say(text) { return askChoice(text, [{ label: "הבנתי", value: true, cls: "btn--primary" }]); }

export function promptText(title, label, initial, validate) {
  return new Promise(function (resolve) {
    el("promptTitle").textContent = title; el("promptLabel").textContent = label;
    var input = el("promptInput");
    input.value = initial || ""; el("promptErr").textContent = "";
    el("promptForm").onsubmit = function (ev) {
      ev.preventDefault();
      var v = input.value.trim(), problem = v ? validate(v) : "צריך למלא שם.";
      if (problem) { el("promptErr").textContent = problem; input.focus(); return; }
      closeDialog(el("promptDlg")); resolve(v);
    };
    openDialog(el("promptDlg"), function () { resolve(null); });
    input.focus(); input.select();
  });
}
