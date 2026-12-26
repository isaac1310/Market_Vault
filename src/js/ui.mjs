/* Drawing the frame, dialogs, and the one way to change the catalogue. */
import { esc } from "./format.mjs";
import { APP_NAME } from "./version.mjs";
import { brandMark } from "./bag.mjs";
import { keepAwake } from "./phone.mjs";
import { currentShop, save, setCurrentShop, store } from "./store.mjs";
import { view } from "./catalog.mjs";
import { normalizeState } from "./schema.mjs";
import { family, invertOps, worksOffline } from "./family.mjs";
import { sendOps } from "./sync.mjs";

export function el(id) { return document.getElementById(id); }

var ICONS = {
  compare: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>',
  products: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  stores: '<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="16" cy="19.5" r="1.3"/>',
  data: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.3"/>',
  back: '<path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>',
  pencil: '<path d="M4 20l1-4.2L16.3 4.5a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.2 19zM14.3 6.5l3.2 3.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="2.4"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke-width="2.4"/>',
  minus: '<path d="M5 12h14" stroke-width="2.4"/>',
  prev: '<path d="M9 5l7 7-7 7" stroke-width="2.2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  down: '<path d="M6 9l6 6 6-6" stroke-width="2.8"/>',
  grip: '<path d="M5 9h14M5 15h14"/>',
  camera: '<path d="M4 8h3.5l1.5-2.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M3.5 17l5-4.5 3.5 3 4-4 4.5 4.5"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4.5l3 2"/>',
  undo: '<path d="M14 6l5 4.5-5 4.5M19 10.5H9.5a4.5 4.5 0 0 0 0 9H12"/>',
  broom: '<path d="M20.500 3.500l-7.500 7.500M9.500 9l5.500 5.500M9.500 9C7.500 11.500 5.500 12.500 3 13c.5 4 4 7.500 8 8 .5-2.500 1.500-4.500 4-6.500M6 15.500l2-1.500M8.500 18.500l2-2"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'
};
/* a picture of the product itself, for the list; only what this app makes is shown */
export function thumbImg(thumb) { return /^data:image\/(webp|jpeg);base64,[\w+/=]+$/.test(thumb || "") ? '<img class="thumb" alt="" src="' + thumb + '">' : ""; }
/* a drawing given as one path: departments and kinds of list */
export function drawing(path) { return '<span class="tile" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + path + '"/></svg></span>'; }
/* a web address found in a note (linkIn), by the site it opens */
export function linkTo(link) { return link ? '<a class="link-out" draggable="false" target="_blank" rel="noopener noreferrer" href="' + esc(link.url) + '" aria-label="פתיחת ' + esc(link.site) + '">' + icon("open") + '<bdi dir="ltr">' + esc(link.site) + "</bdi></a>" : ""; }
export function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>"; }

/* ---------- screens ---------- */
/* Three tabs. The lists and the catalogue share one, and a list with its own
   screens stays under it. */
var TABS = [["stores", "קניות"], ["compare", "בדיקה"], ["data", "הגדרות"]];
var screens = {};
/* draw() is the body. more: head() and foot() around it, bare = no tab bar,
   quiet() = redraw only this much when someone else changes a list, because
   the user is typing here. */
export function registerScreen(id, draw, more) { screens[id] = Object.assign({ draw: draw, head: function () { return ""; }, foot: function () { return ""; } }, more); }
export function titleBar(title, end) { return '<div class="bar bar--title"><h1>' + title + "</h1>" + (end || "") + "</div>"; }
/* the app's own name, on the page it opens on */
export function brandBar() { return '<div class="brand">' + brandMark() + '<h1 dir="ltr">' + APP_NAME + "</h1></div>"; }
export function backBar(title, sub, act, end, iconName, label) {
  return '<div class="bar"><button type="button" class="icon-btn" data-act="' + act + '" aria-label="' + (label || "חזרה") + '">' + icon(iconName || "prev") + '</button><div class="bar__text"><h1>' + title + "</h1>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>" + (end || "") + "</div>";
}
/* the shop you are in, on the price check only */
export function shopChip() {
  var shop = currentShop();
  return '<button type="button" class="shop-chip" id="shopChip" data-act="shop-pick" aria-label="' + (shop ? "החנות הנוכחית: " + esc(shop) + ". החלפה" : "בחירת חנות נוכחית") + '">' + icon("pin") + "<span>" + (shop ? esc(shop) : "באיזו חנות?") + "</span></button>";
}

export function render() {
  /* the whole screen is redrawn, so put keyboard focus back where it was */
  var focused = document.activeElement && document.activeElement.id, scr = screens[view.screen], tab = view.screen === "compare" || view.screen === "data" ? view.screen : "stores";
  el("tabbar").innerHTML = TABS.map(function (t) {
    return '<button type="button" id="tab_' + t[0] + '" data-screen="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : "") + "><i>" + icon(t[0]) + "</i><span>" + t[1] + "</span></button>";
  }).join("");
  keepAwake(view.screen === "list" || view.screen === "add");
  document.body.className = "on-" + view.screen + (scr.bare ? " bare" : "");
  el("head").innerHTML = scr.head();
  el("main").innerHTML = alerts() + scr.draw();
  el("foot").innerHTML = scr.foot();
  var again = focused && el(focused);
  if (again && document.activeElement !== again) again.focus({ preventScroll: true });
}
/* a change that did not come from this screen: from another phone, or a late save */
export function redrawShared() {
  var quiet = screens[view.screen].quiet;
  if (quiet) quiet(); else render();
}
function alerts() {
  if (store.saveFailed) return '<div class="notice" role="alert"><p><b>השינויים לא נשמרו במכשיר.</b> הם יאבדו כשהדף ייסגר. כדאי לשמור עותק עכשיו.</p><button type="button" class="btn" data-act="export">שמירת עותק</button></div>';
  if (store.note) return '<div class="notice" role="alert"><p>' + esc(store.note) + '</p><button type="button" class="btn" data-act="note-close">הבנתי</button></div>';
  return "";
}
/* An address is a screen, or a screen and what it is about: "list/super".
   `trail` mirrors the browser's history, so a back arrow in the app and the
   phone's own back button end in the same place. */
var trail = [], scrolls = {};
export function setScreen(address) {
  var parts = String(address || "").split("/"), id = parts[0] === "calc" ? "compare" : parts[0]; /* old bookmarks */
  if (!screens[id]) { id = "stores"; parts = [id]; }
  var arg = parts.slice(1).join("/"), next = arg ? id + "/" + arg : id, moved = next !== view.address;
  var back = trail.length > 1 && trail[trail.length - 2] === next;
  if (moved && view.address) scrolls[view.address] = window.scrollY;
  view.screen = id; view.arg = arg; view.address = next;
  if (back) trail.pop(); else if (trail[trail.length - 1] !== next) trail.push(next);
  if (location.hash.slice(1) !== next) location.hash = next;
  render();
  if (moved) window.scrollTo(0, back ? scrolls[next] || 0 : 0);
}
export function goBack(parent) {
  if (trail.length > 1 && trail[trail.length - 2] === parent) history.back(); else replaceScreen(parent);
}
/* go there without leaving this screen behind in the history */
export function replaceScreen(address) {
  trail.pop();
  history.replaceState(null, "", "#" + address);
  setScreen(address);
}

/* ---------- changing data ----------
   Every edit goes through here: keep an undo copy, change, save, redraw, and
   only say it worked if it reached the device. The family's lists have their own
   way in, change(), below. */
export function commit(label, change, extra) {
  var before = { json: JSON.stringify(store.state), shop: currentShop() };
  change();
  var ok = save();
  /* a change without its own undo ends the previous one: undoing across it would drop it */
  store.undo = label ? before : null;
  hideToast();
  render();
  if (ok && label) toast(label, undo, 7000, extra);
  return ok;
}
function undo() {
  if (!store.undo) return;
  store.state = normalizeState(JSON.parse(store.undo.json));
  setCurrentShop(store.undo.shop); /* a renamed or deleted shop comes back as the current one too */
  store.undo = null;
  save(); hideToast(); render();
}
/* Change the shared lists. Undo writes the opposite of these writes and nothing
   more, so what someone else changed meanwhile stays. */
export function change(label, ops, failed, extra) {
  if (!ops.length) return false;
  if (!family.online && !worksOffline(ops)) { toast("אין קליטה. את השינוי הזה אפשר לעשות כשהיא תחזור."); return false; }
  var back = invertOps(family.data, ops);
  hideToast();
  sendOps(ops).catch(failed || function () { toast("השינוי לא נשמר. כדאי לנסות שוב."); });
  if (label) toast(label, function () { change("", back); hideToast(); }, extra ? 7000 : 0, extra);
  return true;
}
/* One edit that touches this phone's prices and the family's lists together:
   both or neither, and one undo for the two. */
export function commitShared(label, edit, ops) {
  if (!ops.length) return commit(label, edit);
  if (!family.online) { toast("אין קליטה. את השינוי הזה אפשר לעשות כשהיא תחזור."); return false; }
  var back = invertOps(family.data, ops), ok = commit(label, edit);
  sendOps(ops).catch(function () { toast("השינוי ברשימות לא נשמר. כדאי לנסות שוב."); });
  if (ok && label) toast(label, function () { undo(); change("", back); }, 7000);
  return ok;
}
var toastTimer = null;
/* `extra`: one more thing to do right after, { label, run } */
export function toast(text, onUndo, ms, extra) {
  hideToast();
  el("toast").innerHTML = '<div class="toast"><span>' + esc(text) + "</span>" + (extra ? '<button type="button" id="toastMore">' + esc(extra.label) + "</button>" : "") + (onUndo ? '<button type="button" id="undoBtn">ביטול</button>' : "") + "</div>";
  if (onUndo) el("undoBtn").addEventListener("click", onUndo);
  if (extra) el("toastMore").addEventListener("click", function () { hideToast(); extra.run(); });
  toastTimer = setTimeout(hideToast, ms || 5000);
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
  el("sheetSearchWrap").hidden = items.filter(function (it) { return it.html == null && !it.keep; }).length < 10;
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
