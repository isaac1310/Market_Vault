/* כל המוצרים: every product the family has, once, by department, with its best
   price where this phone has one. Tap for the prices, or to add the first. The
   plus puts it on a shared list. */
import { basisOf, cur, unitPriceIn } from "../units.mjs";
import { ageLabel, esc, money, moneyU, packLabel, shortDate } from "../format.mjs";
import { store } from "../store.mjs";
import { catalogue, deptOfProduct, findProduct, storeKey, view } from "../catalog.mjs";
import { priceVerdict, rankEntries, trendOf } from "../pricing.mjs";
import { storeStats } from "../basket.mjs";
import { OTHER_DEPT } from "../departments.mjs";
import { addOps, allLists, artOf, copiesOf, deptNames, family, itemId, nameKey, noteOf, removeOps } from "../family.mjs";
import { ask, brandBar, change, commit, drawing, el, icon, openSheet, render, setScreen, thumbImg } from "../ui.mjs";
import { openEntry, openPaste, openProduct, priceDraft } from "../forms.mjs";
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
function onList(name, l) { var id = l && itemId(l.id, name), x = id && family.data.items[id]; return x && !x.boughtAt ? Object.assign({ id: id }, x) : null; }
/* Off the list again: what this screen just put there goes, and what the list
   knew before goes back under "bought before", with its note and photo. */
var fresh = {};
function toggleOn(name, l) {
  var x = onList(name, l), id = itemId(l.id, name), p = priced(name), copy = copiesOf(family.data, name)[0];
  if (x) {
    var back = fresh[id];
    change("הוסר מ" + l.name + ": " + name, back === "new" && !x.note && !x.times && !x.photo ? removeOps(x) : [{ col: "items", id: id, patch: back && back !== "new" ? back : { boughtAt: 1, boughtBy: "" } }]);
    return;
  }
  var unit = copy ? copy.unit : p && (p.defaultUnit === "kg" || p.defaultUnit === "g") ? "ק״ג" : "", was = family.data.items[id];
  if (change("נוסף ל" + l.name + ": " + name, addOps(family.data, l.id, { name: name, cat: deptOfProduct(p || { name: name }), unit: unit }, family.me))) fresh[id] = was ? { boughtAt: was.boughtAt, boughtBy: was.boughtBy } : "new";
}
function priced(name) { return store.state.products.filter(function (p) { return p.name === name; })[0] || store.state.products.filter(function (p) { return nameKey(p.name) === nameKey(name); })[0]; }

export function drawProducts() {
  var f = view.filter, rows = catalogue();
  return '<div class="search-row"><input id="q" type="search" placeholder="חיפוש מוצר או חנות" aria-label="חיפוש מוצר או חנות" autocomplete="off" value="' + esc(f.q) + '"><button type="button" class="btn btn--primary" id="addProduct" data-act="add">הוספה</button></div>' +
    '<div class="chips" id="deptChips" role="group" aria-label="סינון לפי מחלקה">' + chipsHtml(rows) + "</div>" +
    (f.store ? '<div class="card__head"><h2>מוצרים ב' + esc(f.store) + '</h2><button type="button" class="btn" data-act="store-clear">כל החנויות</button></div>' : "") + shopsHtml() +
    '<div id="results">' + listHtml(rows) + "</div>";
}
/* departments with something in them, in the family's order */
function deptsIn(rows) {
  return deptNames(family.data).concat(rows.map(function (r) { return r.dept; })).filter(function (d, i, all) { return all.indexOf(d) === i && rows.some(function (r) { return r.dept === d; }); })
    .sort(function (a, b) { return (a === OTHER_DEPT) - (b === OTHER_DEPT); });
}
function chipsHtml(rows) {
  var depts = deptsIn(rows), f = view.filter;
  if (depts.indexOf(f.dept) < 0) f.dept = ""; /* renamed, deleted or emptied meanwhile */
  if (depts.length < 2) return "";
  return [""].concat(depts).map(function (d) { return '<button type="button" class="chip" id="chip_' + esc(d) + '" data-act="dept" data-v="' + esc(d) + '" aria-pressed="' + (f.dept === d) + '">' + (esc(d) || "הכל") + "</button>"; }).join("");
}
/* the search box, and how far the departments were pushed aside, stay as they are */
export function redrawProducts() {
  var chips = el("deptChips"), rows = catalogue(), focused = document.activeElement && document.activeElement.id;
  if (!chips) return;
  var at = chips.scrollLeft;
  chips.innerHTML = chipsHtml(rows); chips.scrollLeft = at;
  el("results").innerHTML = listHtml(rows);
  if (focused && el(focused) && document.activeElement !== el(focused)) el(focused).focus({ preventScroll: true });
}
function listHtml(rows) {
  var f = view.filter, words = f.q.trim().toLowerCase().split(/\s+/);
  if (!rows.length) return '<div class="empty"><h2>עוד אין מוצרים</h2><p>מוסיפים מוצר ראשון, או שומרים אחד ממסך ההשוואה.</p></div>';
  var list = rows.filter(function (r) {
    var entries = r.p ? r.p.entries : [];
    if (f.dept && r.dept !== f.dept) return false;
    if (f.store && !entries.some(function (e) { return storeKey(e.storeName) === f.store; })) return false;
    var text = [r.name, r.dept, r.note].concat(entries.map(function (e) { return e.storeName + " " + e.note; })).join(" ").toLowerCase();
    return words.every(function (w) { return text.indexOf(w) > -1; });
  });
  if (!list.length) return '<div class="empty"><h2>לא נמצאו מוצרים</h2><button type="button" class="btn" data-act="filters-clear">ניקוי החיפוש והסינון</button></div>';
  var to = targetList();
  return deptsIn(list).map(function (d) {
    var mine = list.filter(function (r) { return r.dept === d; });
    return '<section class="card card--list"><div class="dept">' + drawing(artOf(d)) + "<h2>" + esc(d) + '</h2><small class="num">' + mine.length + '</small></div><ul class="products">' + mine.map(function (r) { return productHtml(r, to); }).join("") + "</ul></section>";
  }).join("");
}
function productHtml(row, to) {
  var p = row.p, r = p && rankEntries(p), top = r && r.rows[0], sub = row.note, end = "", on = !!onList(row.name, to), key = esc(p ? p.id : row.item.id);
  if (!top) end = '<span class="row__end is-add">הוספת מחיר</span>';
  else if (top.up != null) {
    sub = (top.isBest ? "הכי זול ב" : "") + top.entry.storeName + " · " + ageLabel(top.snap.date);
    end = '<span class="row__end num"><bdi>' + moneyU(top.up) + "</bdi><small>" + r.basis.label + "</small></span>";
  } else {
    sub = (p.entries.length > 1 ? p.entries.length + " מחירים" : top.entry.storeName) + " · חסר גודל אריזה";
    end = '<span class="row__end is-pack num"><bdi>' + money(top.snap.price) + "</bdi><small>מחיר אריזה</small></span>";
  }
  return '<li class="product"><button type="button" class="product__main" id="open_' + key + '" ' + (top || p ? 'data-act="product-open" data-p="' + key + '"' : 'data-act="product-price" data-n="' + esc(row.name) + '"') + ">" + thumbImg(row.thumb) + '<span class="row__text"><b>' + esc(row.name) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + end + "</button>" +
    '<button type="button" class="product__need" id="need_' + key + '" data-act="need" data-n="' + esc(row.name) + '" aria-pressed="' + on + '" aria-label="' + esc(row.name) + (to ? " ברשימה " + esc(to.name) : " ברשימת הקניות") + '"><span class="dot ' + (on ? "dot--on" : "dot--add") + '">' + icon(on ? "check" : "plus") + "</span></button></li>";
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
  var copy = copiesOf(family.data, p.name)[0], notes = [p.notes, copy ? noteOf(family.data, copy.id) : ""].filter(function (n, i, all) { return n && all.indexOf(n) === i; });
  if (notes.length) items.unshift({ html: notes.map(function (n) { return '<p class="hint">' + esc(n) + "</p>"; }).join("") });
  if (family.status === "ready" && allLists(family.data).length) {
    items.push({ html: "<h3>באילו רשימות?</h3>" });
    allLists(family.data).forEach(function (l) {
      var on = !!onList(p.name, l);
      items.push({ label: l.name, end: on ? "ברשימה" : "הוספה", best: on, keep: true, run: function () { toggleOn(p.name, l); } });
    });
    items.push({ html: "<h3>המוצר</h3>" });
  }
  items.push(
    { label: "הוספת מחיר", keep: true, run: function () { openEntry("add", p); } },
    { label: "עריכת המוצר", keep: true, run: function () { openProduct(p); } },
    /* a product on the family's lists stays there, and so stays on this screen */
    { label: copy ? "מחיקת המחירים שלו" : "מחיקת המוצר", keep: true, danger: true, run: function () {
      ask(copy ? "למחוק את כל המחירים של " + p.name + "? המוצר יישאר ברשימות." : "למחוק את " + p.name + " ואת כל המחירים שלו?", "מחיקה", true).then(function (yes) {
        if (yes) commit((copy ? "נמחקו המחירים של " : "נמחק: ") + p.name, function () { store.state.products = store.state.products.filter(function (x) { return x.id !== p.id; }); });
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
  dept: function (d) { view.filter.dept = d.v; redrawProducts(); },
  need: function (d) { var l = targetList(); if (l) toggleOn(d.n, l); else setScreen("stores"); },
  "product-price": function (d) { var x = copiesOf(family.data, d.n)[0]; if (x) openEntry("add", priceDraft(d.n, deptOfProduct({ name: d.n }), x.unit)); },
  "product-open": function (d) { openProductSheet(findProduct(d.p)); },
  "store-clear": function () { view.filter.store = ""; render(); },
  "filters-clear": function () { view.filter = { q: "", dept: "", store: "" }; render(); },
  "go-data": function () { setScreen("data"); },
  "store-open": function (d) { view.filter = { q: "", dept: "", store: d.s }; render(); window.scrollTo(0, 0); }
};
export function wireProducts() {
  document.addEventListener("input", function (ev) {
    if (ev.target.id !== "q") return;
    view.filter.q = ev.target.value;
    redrawProducts();
  });
}
