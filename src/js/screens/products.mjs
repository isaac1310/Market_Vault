/* כל המוצרים: one line per product with its best price; tap for the rest. The
   plus puts it on a shared list. */
import { basisOf, cur, unitPriceIn } from "../units.mjs";
import { ageLabel, esc, money, moneyU, packLabel, shortDate } from "../format.mjs";
import { store } from "../store.mjs";
import { categories, findProduct, storeKey, view } from "../catalog.mjs";
import { priceVerdict, rankEntries, trendOf } from "../pricing.mjs";
import { storeStats } from "../basket.mjs";
import { deptFor } from "../departments.mjs";
import { addOps, allLists, family, itemId, removeOps } from "../family.mjs";
import { ask, brandBar, change, commit, el, icon, openSheet, render, setScreen } from "../ui.mjs";
import { openEntry, openPaste, openProduct } from "../forms.mjs";
import { segments } from "./lists.mjs";

export function productsHead() { return '<div class="bar bar--title">' + brandBar() + "</div>" + segments("products"); }
/* the list the plus buttons fill: the one opened last, else the first */
var lastList = "";
export function rememberList(id) { lastList = id; }
function targetList() {
  if (family.status !== "ready") return null;
  var lists = allLists(family.data);
  return lists.filter(function (l) { return l.id === lastList; })[0] || lists[0] || null;
}
function onList(p, l) { var x = l && family.data.items[itemId(l.id, p.name)]; return x && !x.boughtAt ? Object.assign({ id: itemId(l.id, p.name) }, x) : null; }
function toggleOn(p, l) {
  var x = onList(p, l);
  if (x) change("הוסר מ" + l.name + ": " + p.name, removeOps(x));
  else change("נוסף ל" + l.name + ": " + p.name, addOps(family.data, l.id, { name: p.name, cat: deptFor(p.name, p.category), unit: p.defaultUnit === "kg" || p.defaultUnit === "g" ? "ק״ג" : "" }, family.me));
}

export function drawProducts() {
  var f = view.filter, cats = categories();
  function chip(value, label) { return '<button type="button" class="chip" data-act="cat" data-v="' + esc(value) + '" aria-pressed="' + (f.cat === value) + '">' + esc(label) + "</button>"; }
  return '<div class="search-row"><input id="q" type="search" placeholder="חיפוש מוצר או חנות" aria-label="חיפוש מוצר או חנות" autocomplete="off" value="' + esc(f.q) + '"><button type="button" class="btn btn--primary" id="addProduct" data-act="add">הוספה</button></div>' +
    (cats.length ? '<div class="chips" role="group" aria-label="סינון לפי קטגוריה">' + chip("", "הכל") + cats.map(function (c) { return chip(c, c); }).join("") + "</div>" : "") +
    (f.store ? '<div class="card__head"><h2>מוצרים ב' + esc(f.store) + '</h2><button type="button" class="btn" data-act="store-clear">כל החנויות</button></div>' : "") +
    '<div id="results">' + listHtml() + "</div>" + shopsHtml();
}
export function redrawResults() { if (el("results")) el("results").innerHTML = listHtml(); }
function listHtml() {
  var f = view.filter, q = f.q.trim().toLowerCase();
  if (!store.state.products.length) return '<div class="empty"><h2>עוד אין מוצרים</h2><p>מוסיפים מוצר ראשון, או שומרים אחד ממסך ההשוואה.</p></div>';
  var list = store.state.products.filter(function (p) {
    if (f.cat && p.category !== f.cat) return false;
    if (f.store && !p.entries.some(function (e) { return storeKey(e.storeName) === f.store; })) return false;
    return !q || (p.name + " " + p.category + " " + p.entries.map(function (e) { return e.storeName + " " + e.note; }).join(" ")).toLowerCase().indexOf(q) > -1;
  });
  if (!list.length) return '<div class="empty"><h2>לא נמצאו מוצרים</h2><button type="button" class="btn" data-act="filters-clear">ניקוי החיפוש והסינון</button></div>';
  return '<ul class="products">' + list.map(productHtml).join("") + "</ul>";
}
function productHtml(p) {
  var r = rankEntries(p), top = r.rows[0], sub, end = "", to = targetList(), on = !!onList(p, to);
  if (!top) sub = "עוד אין מחירים";
  else if (top.up != null) {
    sub = (top.isBest ? "הכי זול ב" : "") + top.entry.storeName + " · " + ageLabel(top.snap.date);
    end = '<span class="row__end num"><bdi>' + moneyU(top.up) + "</bdi><small>" + r.basis.label + "</small></span>";
  } else {
    sub = (p.entries.length > 1 ? p.entries.length + " מחירים" : top.entry.storeName) + " · חסר גודל אריזה";
    end = '<span class="row__end is-pack num"><bdi>' + money(top.snap.price) + "</bdi><small>מחיר אריזה</small></span>";
  }
  return '<li class="product"><button type="button" class="product__main" id="open_' + esc(p.id) + '" data-act="product-open" data-p="' + esc(p.id) + '"><span class="row__text"><b>' + esc(p.name) + "</b><small>" + esc(sub) + "</small></span>" + end + "</button>" +
    '<button type="button" class="product__need" id="need_' + esc(p.id) + '" data-act="need" data-p="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="' + esc(p.name) + (to ? " ברשימה " + esc(to.name) : " ברשימת הקניות") + '"><span class="dot ' + (on ? "dot--on" : "dot--add") + '">' + icon(on ? "check" : "plus") + "</span></button></li>";
}

export function openProductSheet(p) {
  var r = rankEntries(p);
  var items = r.rows.map(function (row) {
    var s = row.snap, tr = trendOf(row.entry);
    return { label: row.entry.storeName, tag: s.isSale ? "מבצע" : "", best: row.isBest,
      sub: [packLabel(s), row.entry.note, ageLabel(s.date), tr ? (tr.dir === "up" ? "התייקר ב-" : "הוזל ב-") + tr.text : ""].filter(Boolean).join(" · "),
      end: row.up != null ? moneyU(row.up) : money(s.price),
      endSub: row.up != null ? r.basis.label : row.status === "missing" ? "מחיר אריזה" : "נמדד אחרת",
      run: function () { openEntrySheet(p, row.entry); } };
  });
  if (p.notes) items.unshift({ html: '<p class="hint">' + esc(p.notes) + "</p>" });
  if (family.status === "ready" && allLists(family.data).length) {
    items.push({ html: "<h3>באילו רשימות?</h3>" });
    allLists(family.data).forEach(function (l) {
      var on = !!onList(p, l);
      items.push({ label: l.name, end: on ? "ברשימה" : "הוספה", best: on, keep: true, run: function () { toggleOn(p, l); } });
    });
    items.push({ html: "<h3>המוצר</h3>" });
  }
  items.push(
    { label: "הוספת מחיר", keep: true, run: function () { openEntry("add", p); } },
    { label: "עריכת המוצר", keep: true, run: function () { openProduct(p); } },
    { label: "מחיקת המוצר", keep: true, danger: true, run: function () {
      ask("למחוק את " + p.name + " ואת כל המחירים שלו?", "מחיקה", true).then(function (yes) {
        if (yes) commit("נמחק: " + p.name, function () { store.state.products = store.state.products.filter(function (x) { return x.id !== p.id; }); });
      });
    } });
  openSheet(p.name, items);
}
function openEntrySheet(p, e) {
  var basis = basisOf(p), v = priceVerdict(e, basis);
  var fmt = v && v.unit ? moneyU : money;
  var history = (v ? '<p><b>' + v.text + '</b> <span class="hint num">טווח <bdi>' + fmt(v.min) + "</bdi> עד <bdi>" + fmt(v.max) + "</bdi></span></p>" : "") +
    '<div class="rows">' + e.history.slice().reverse().map(function (h) {
      var up = unitPriceIn(h, basis);
      return '<div class="row"><span class="row__text num">' + shortDate(h.date) + (h.isSale ? ' <span class="tag tag--sale">מבצע</span>' : "") + "<small>" + esc(packLabel(h)) + '</small></span><span class="row__end num"><bdi>' + money(h.price) + "</bdi>" +
        (up != null ? "<small><bdi>" + moneyU(up) + "</bdi> " + basis.label + "</small>" : "") + "</span></div>";
    }).join("") + "</div>";
  openSheet(p.name + " ב" + e.storeName, [
    { label: "עדכון למחיר חדש", sub: "המחיר הקודם נשאר בהיסטוריה", run: function () { openEntry("update", p, e); } },
    { label: "תיקון הפרטים", sub: cur(e).qty == null ? "כולל השלמת גודל אריזה" : "", run: function () { openEntry("edit", p, e); } },
    { label: "מחיקת המחיר", danger: true, run: function () {
      ask("למחוק את המחיר של " + p.name + " ב" + e.storeName + "?", "מחיקה", true).then(function (yes) {
        if (yes) commit("המחיר נמחק", function () { p.entries = p.entries.filter(function (x) { return x.id !== e.id; }); });
      });
    } },
    { html: "<h3>היסטוריה</h3>" + history }
  ]);
}

function shopsHtml() {
  var stats = storeStats(), ranked = stats.stores.filter(function (s) { return s.wins > 0 || s.gaps.length; });
  if (!stats.stores.length || view.filter.store) return "";
  return '<details class="card"><summary>איזו חנות זולה יותר?</summary>' + (!ranked.length ? '<p class="hint">עוד אין מוצר עם מחיר להשוואה בשתי חנויות. השלמת גודל האריזה תאפשר את זה.</p><button type="button" class="btn" data-act="go-data">השלמת נתונים</button>'
    : '<div class="rows">' + ranked.map(function (s) {
      return '<button type="button" class="row" data-act="store-open" data-s="' + esc(s.name) + '"><span class="row__text">' + esc(s.name) + "<small>" + (s.medianGap != null ? "כשהיא יקרה יותר, בדרך כלל ב-" + Math.round(s.medianGap) + "%" : "הכי זולה בכל מה שהושווה") + '</small></span><span class="row__end num">' + s.wins + " מתוך " + (s.wins + s.gaps.length) + "<small>הכי זול</small></span></button>";
    }).join("") + "</div>") + "</details>";
}

export var productActions = {
  add: function () {
    openSheet("הוספת מוצר", [
      { label: "מילוי ידני", run: function () { openProduct(null); } },
      { label: "מתמונה, בעזרת Claude", sub: "מצלמים ב-Claude ומדביקים כאן את התשובה", run: openPaste }
    ]);
  },
  cat: function (d) { view.filter.cat = d.v; render(); },
  need: function (d) { var p = findProduct(d.p), l = targetList(); if (l) toggleOn(p, l); else setScreen("stores"); },
  "product-open": function (d) { openProductSheet(findProduct(d.p)); },
  "store-clear": function () { view.filter.store = ""; render(); },
  "filters-clear": function () { view.filter = { q: "", cat: "", store: "" }; render(); },
  "go-data": function () { setScreen("data"); },
  "store-open": function (d) { view.filter = { q: "", cat: "", store: d.s }; render(); window.scrollTo(0, 0); }
};
export function wireProducts() {
  document.addEventListener("input", function (ev) {
    if (ev.target.id !== "q") return;
    view.filter.q = ev.target.value;
    redrawResults();
  });
}
