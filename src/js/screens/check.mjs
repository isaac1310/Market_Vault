/* Standing at the shelf, one hand free: is this a good price?
   The shop is remembered and the pack is filled in from last time, so the usual
   check is: pick the product, type the price, read one word. */
import { BASES, UNITS, basisOf } from "../units.mjs";
import { ageLabel, esc, moneyU, todayISO, trimNum, uid } from "../format.mjs";
import { currentShop, store } from "../store.mjs";
import { applyPerKilo, deptOfProduct, deptsBySize, findProduct, perKiloEntries, storeKey } from "../catalog.mjs";
import { allLists, family, itemId, tapOps } from "../family.mjs";
import { adoptBasis, checkPrice, usualPack } from "../pricing.mjs";
import { OFFER_NAMES, basisForDim, blankOffer, calcVerdict, clearCompare, compare, matchingEntry, offerLabel, readOffer, saveCompare, setOfferUnit, startOffer, untouched } from "../compare.mjs";
import { change, commit, el, icon, openSheet, render, shopChip, titleBar } from "../ui.mjs";
import { draftOf, likelyProducts, pickProduct, pickShop, unpriced } from "../pickers.mjs";
import { openProductSheet } from "./products.mjs";

var active = "c0price"; /* the field the number pad types into */
var replace = true;     /* the next digit starts the number over */
var dept = "";          /* narrows the product buttons; stays on between checks at one counter */
var moreOpen = {};      /* packs showing brand and sale */

function product() { return compare.productId ? findProduct(compare.productId) || (compare.draft && compare.draft.id === compare.productId ? compare.draft : null) : null; }
/* speak the product's own terms: meat per kilo, tuna per 100 grams */
function basisFor(o) {
  var p = product();
  if (p && basisOf(p).dim === o.dim) return basisOf(p);
  var same = compare.offers.slice(0, compare.count).every(function (x) { return x.unit === o.unit; });
  return same ? BASES[o.unit] : basisForDim(o.dim);
}
function perUnit(o) { return o.price / o.base * basisFor(o).amount; }
/* the pack a save would record, or null while there is no clear answer */
function chosen(v) {
  if (compare.count === 1) return v.offers[0] || null;
  return v.kind === "ok" || v.kind === "tie" ? v.best : null;
}

export function checkHead() { return titleBar("בדיקה", shopChip()); }
export function drawCheck() {
  var v = calcVerdict(), p = product(), many = compare.count > 1, html = "";
  html += '<div class="check' + (many ? " many" : "") + '"><div id="answer" aria-live="polite" style="display:contents">' + answerHtml(v) + "</div>";
  html += '<button type="button" class="btn what" id="what" data-act="check-product"><span>' + (p ? esc(p.name) : "מה בודקים?") + "</span><small>" + (p ? "החלפה" : "בחירת מוצר") + "</small></button>";
  if (!p && !many) html += '<div id="quick" style="display:contents">' + quickHtml() + "</div>";
  html += '<div class="packs' + (many ? " packs--many" : "") + '">';
  for (var i = 0; i < compare.count; i++) html += packHtml(i, v, many);
  html += '</div><div class="check__links">' + (compare.count < 3 ? '<button type="button" class="btn btn--text" id="addPack" data-act="check-add">השוואה לאריזה נוספת</button>' : "<span></span>") +
    '<button type="button" class="btn btn--text" id="clearAll" data-act="check-clear">ניקוי</button></div>';
  html += '<button type="button" class="btn btn--primary btn--full save-wide" id="saveWide" data-act="check-save"' + (chosen(v) ? "" : " disabled") + ">שמירת המחיר</button>";
  return html + keypadHtml(v) + "</div>";
}

/* every department, then the products: all of the chosen one, or the likeliest */
function quickHtml() {
  var all = deptsBySize(), list = likelyProducts();
  if (all.indexOf(dept) < 0) dept = ""; /* renamed, deleted or emptied meanwhile */
  function chip(c) { return '<button type="button" class="chip" data-act="check-cat" data-v="' + esc(c) + '" id="cat_' + esc(c) + '" aria-pressed="' + (c === dept) + '">' + esc(c) + "</button>"; }
  if (dept) list = list.filter(function (x) { return deptOfProduct(x) === dept; }).concat(unpriced().filter(function (r) { return r.dept === dept; }));
  else list = list.slice(0, 8);
  return (all.length > 1 ? '<div class="chips cats" role="group" aria-label="מחלקות"><button type="button" class="chip" id="allCats" data-act="check-cats" aria-haspopup="dialog">כל המחלקות</button>' + all.map(chip).join("") + "</div>" : "") +
    '<div class="chips" role="group" aria-label="' + (dept ? "מוצרים במחלקה " + esc(dept) : "מוצרים נפוצים") + '">' + list.map(function (x) {
      return '<button type="button" class="chip" data-act="check-quick" ' + (x.entries ? 'data-p="' + esc(x.id) : 'data-n="' + esc(x.name)) + '">' + esc(x.name) + "</button>";
    }).join("") + (list.length ? "" : '<span class="hint">אין עדיין מוצרים במחלקה הזאת</span>') + "</div>";
}
/* chosen from the sheet, it may be far along the row */
function showDept() { redrawQuick(); var on = el("cat_" + dept); if (on) on.scrollIntoView({ block: "nearest", inline: "center" }); }
/* the family's departments arrive a moment after the screen; the rest of it stays put */
export function redrawQuick() {
  var focused = document.activeElement, act = focused && el("quick") && el("quick").contains(focused) && focused.dataset;
  if (!el("quick")) return;
  var cats = el("quick").querySelector(".cats"), at = cats ? cats.scrollLeft : 0;
  el("quick").innerHTML = quickHtml();
  cats = el("quick").querySelector(".cats"); if (cats) cats.scrollLeft = at;
  if (act) Array.prototype.some.call(el("quick").querySelectorAll("button"), function (b) { if (b.dataset.act === act.act && b.dataset.v === act.v && b.dataset.p === act.p && b.dataset.n === act.n) { b.focus({ preventScroll: true }); return true; } });
}

function answerHtml(v) {
  function box(kind, title, text) { return '<div class="answer' + (kind ? " answer--" + kind : "") + '"><h1>' + title + "</h1>" + text + "</div>"; }
  if (compare.count > 1) {
    if (v.kind === "incomplete") return box("", "איזו אריזה משתלמת?", "<p>מחיר וגודל לכל אריזה</p>");
    if (v.kind === "mixed") return box("", "אי אפשר להשוות", "<p>האריזות נמדדות אחרת: משקל, נפח או יחידות</p>");
    if (v.kind === "tie") return box("usual", "אותו מחיר", "<p>אין הבדל בין הזולות</p>" + checkLine(v.best));
    return box("good", esc(offerLabel(v.best.i)), "<p>זול ב-<b class=\"num\">" + Math.max(1, Math.round(v.savePct)) + "%</b>" + (v.sorted.length > 2 ? " מהיקרה" : "") +
      (v.regularWinner ? ", אבל רק בזכות המבצע" : "") + "</p>" + checkLine(v.best));
  }
  var o = v.offers[0], p = product();
  if (!o) return box("", "המחיר טוב?", "<p>" + (p ? "עכשיו המחיר" + (compare.offers[0].size ? "" : " וגודל האריזה") : "בוחרים מוצר ומקלידים מחיר") + "</p>");
  var unit = '<b class="num"><bdi>' + moneyU(perUnit(o)) + "</bdi></b> " + basisFor(o).label;
  if (!p) return box("", unit, "<p>כדי לדעת אם זה מחיר טוב, בוחרים מוצר</p>");
  var c = checkPrice(p, perUnit(o), basisFor(o));
  if (!c) return box("", unit, noReference(p));
  var pct = Math.round(Math.abs(c.diffPct));
  var title = c.kind === "good" ? "מחיר טוב" : c.kind === "high" ? "יקר" : "מחיר רגיל";
  var why = c.isLowest ? "הכי זול שרשמת" : pct < 1 ? "כמו בדרך כלל" : pct + "% " + (c.diffPct < 0 ? "פחות" : "יותר") + " מהרגיל";
  var cheaper = !c.isLowest && c.best.up < perUnit(o) * 0.99 ? "<p>" + esc(c.best.shop) + ': <b class="num"><bdi>' + moneyU(c.best.up) + "</bdi></b>" + (c.best.isSale ? " במבצע" : "") + ", " + esc(ageLabel(c.best.date)) + "</p>" : "";
  return box(c.kind, title, "<p>" + unit + ", " + why + "</p>" + cheaper + '<button type="button" class="linkish" data-act="check-history">כל המחירים</button>');
}
/* with two packs, one line on whether the better one is good at all */
function checkLine(o) {
  var c = checkPrice(product(), perUnit(o), basisFor(o));
  return !c ? "" : "<p>" + (c.kind === "good" ? "וגם מחיר טוב לעומת הרגיל" : c.kind === "high" ? "אבל יקר לעומת הרגיל" : "מחיר רגיל למוצר הזה") + "</p>";
}
function kiloHere(p) { return perKiloEntries().filter(function (x) { return x.product === p; }); }
function noReference(p) {
  var kilo = kiloHere(p).length;
  if (kilo) return "<p>" + (kilo === 1 ? "שמור מחיר אחד שרשום" : "שמורים " + kilo + " מחירים שרשומים") + ' ״לקילו״</p><button type="button" class="btn" data-act="check-kilo">להשוות לפיהם</button>';
  return "<p>" + (p.entries.length ? "למחירים השמורים חסר גודל אריזה, או שהם נמדדו אחרת" : "זה המחיר הראשון למוצר. שומרים, ובפעם הבאה תהיה תשובה") + "</p>";
}

function unitText(i, v) {
  var o = v.offers.filter(function (x) { return x.i === i; })[0];
  return o ? "<bdi>" + moneyU(perUnit(o)) + "</bdi> " + basisFor(o).label : "";
}
function isBest(i, v) { return v.kind === "ok" && v.best.i === i; }
function packHtml(i, v, many) {
  var o = compare.offers[i], name = OFFER_NAMES[i], id = "c" + i, open = !!moreOpen[i] || o.isSale;
  function number(field, label) {
    /* inputmode none: our own number pad is under the thumb, the phone's stays closed */
    return "<label>" + label + '<input class="num" dir="ltr" inputmode="none" autocomplete="off" id="' + id + field + '" data-c="' + i + '" data-f="' + field + '" value="' + esc(o[field]) + '"' + (many ? ' aria-label="' + label + ", " + name + '"' : "") + "></label>";
  }
  return '<section class="pack' + (isBest(i, v) ? " pack--best" : "") + '" id="pack' + i + '" aria-label="' + name + '">' +
    (many ? '<div class="pack__head"><b>' + esc(offerLabel(i)) + '</b><span class="num" id="' + id + 'up">' + unitText(i, v) + "</span></div>" : "") +
    '<div class="pack__line">' + number("price", "מחיר ₪") + number("size", "גודל") +
      '<label>יחידה<select id="' + id + 'unit" data-c="' + i + '" data-f="unit">' + Object.keys(UNITS).map(function (u) {
        return '<option value="' + u + '"' + (o.unit === u ? " selected" : "") + ">" + UNITS[u].label + "</option>";
      }).join("") + "</select></label>" + number("qty", "אריזות") +
      '<button type="button" class="icon-btn" id="' + id + 'more" data-act="check-more" data-i="' + i + '" aria-expanded="' + open + '" aria-label="מבצע ומותג, ' + name + '">' + icon("more") + "</button></div>" +
    (open ? '<div class="pack__more"><label class="switch"><input type="checkbox" id="' + id + 'sale" data-c="' + i + '" data-f="isSale"' + (o.isSale ? " checked" : "") + "><span>במבצע</span></label>" +
      '<input id="' + id + 'brand" data-c="' + i + '" data-f="brand" value="' + esc(o.brand) + '" placeholder="מותג (לא חובה)" aria-label="מותג, ' + name + '" maxlength="40" autocomplete="off">' +
      (o.isSale ? '<label for="' + id + 'regular">מחיר רגיל ₪</label><input class="num" dir="ltr" inputmode="none" id="' + id + 'regular" data-c="' + i + '" data-f="regular" value="' + esc(o.regular) + '" autocomplete="off">' : "") +
      (many ? '<button type="button" class="btn btn--text" data-act="check-remove" data-i="' + i + '">הסרת האריזה</button>' : "") + "</div>" : "") + "</section>";
}
function keypadHtml(v) {
  function key(k, label, cls, body) { return '<button type="button" tabindex="-1" data-key="' + k + '"' + (cls ? ' class="' + cls + '"' : "") + (label ? ' aria-label="' + label + '"' : "") + ">" + (body || k) + "</button>"; }
  return '<div class="keypad" role="group" aria-label="לוח מספרים">' + key("1") + key("2") + key("3") + key("back", "מחיקת ספרה", "", icon("back")) + key("4") + key("5") + key("6") + key("next", "לשדה הבא", "key-next", "הבא") +
    key("7") + key("8") + key("9") + '<button type="button" class="key-save" id="saveKey" data-act="check-save"' + (chosen(v) ? "" : " disabled") + ">שמירה</button>" + key(".", "נקודה") + key("0") + key("00") + "</div>";
}

/* typing redraws the answer only, so the field keeps its place */
function refresh() {
  var v = calcVerdict();
  el("answer").innerHTML = answerHtml(v);
  el("saveKey").disabled = el("saveWide").disabled = !chosen(v);
  if (compare.count > 1) for (var i = 0; i < compare.count; i++) {
    el("pack" + i).classList.toggle("pack--best", isBest(i, v));
    el("c" + i + "up").innerHTML = unitText(i, v);
  }
}
export function focusField(id) {
  var f = el(id); if (!f) return;
  active = id; replace = true;
  f.focus({ preventScroll: true }); f.select();
}
function press(k) {
  var f = el(active) || el("c0price");
  if (!f) return;
  if (document.activeElement !== f) f.focus({ preventScroll: true });
  if (k === "next") { nextField(f); return; }
  var was = f.value;
  if (k === "back") f.value = replace ? "" : was.slice(0, -1);
  else {
    var base = replace ? "" : was;
    if (k === "." && base.indexOf(".") > -1) return;
    if (/\.\d\d$/.test(base) && f.dataset.f !== "size") return; /* agorot are two digits */
    if (base.length >= 8) return;
    f.value = k === "." && !base ? "0." : (base === "0" && k !== "." ? "" : base) + k;
  }
  replace = false;
  f.dispatchEvent(new Event("input", { bubbles: true }));
}
/* price → size → next pack; a pack already filled in from last time is skipped */
function nextField(f) {
  var i = Number(f.dataset.c), size = el("c" + i + "size");
  if (f.dataset.f === "price" && (!size.value || compare.count === 1)) focusField(size.id);
  else focusField(el("c" + (i + 1) + "price") ? "c" + (i + 1) + "price" : "c0price");
}

/* ---------- actions ---------- */
function setProduct(p) {
  var switched = !!compare.productId; /* then the pack on screen belongs to the last product */
  compare.productId = p.id; compare.draft = findProduct(p.id) ? null : p;
  var pack = usualPack(p, currentShop()), o = compare.offers[0];
  if (pack && (compare.count === 1 || untouched(o))) { setOfferUnit(0, pack.unit); o.qty = String(pack.qty); o.size = trimNum(pack.size); }
  else if (!pack && (untouched(o) || (switched && compare.count === 1))) { var s = startOffer(p); setOfferUnit(0, s.unit); o.qty = s.qty; o.size = s.size; }
  saveCompare(); render(); focusField("c0price");
}
function savePrice() {
  var pick = chosen(calcVerdict());
  if (!pick) return;
  if (!currentShop()) { pickShop(function (name) { if (name) savePrice(); }); return; }
  var p = product(), shop = currentShop(), o = readOffer(pick.i);
  if (!p) { pickProduct(function (x) { compare.productId = x.id; compare.draft = findProduct(x.id) ? null : x; savePrice(); }); return; }
  var snap = { qty: o.qty, size: o.size, unit: o.unit, price: o.price, isSale: o.isSale, date: todayISO(), regularPrice: o.regular };
  /* ready for the next item before the redraw */
  clearCompare(); moreOpen = {}; active = "c0price";
  commit("נשמר: " + p.name + " ב" + shop, function () {
    if (!findProduct(p.id)) store.state.products.unshift(p);
    var same = matchingEntry(p, shop, snap, o.brand);
    if (same) same.history.push(snap);
    else p.entries.push({ id: uid("e"), storeName: shop, note: o.brand, migratedFrom: null, history: [snap] });
    adoptBasis(p, snap);
  }, tickAfter(p.name, shop));
}
/* standing at the shelf with the price saved, it is usually also in the basket */
function tickAfter(name, shop) {
  if (family.status !== "ready") return null;
  var on = allLists(family.data).filter(function (l) { var x = family.data.items[itemId(l.id, name)]; return x && !x.boughtAt; });
  var l = on.filter(function (y) { return y.stores.concat(y.name).some(function (s) { return storeKey(s) === storeKey(shop); }); })[0] || on[0];
  return l ? { label: "סימון ב" + l.name, run: function () {
    var id = itemId(l.id, name), x = family.data.items[id];
    if (x && !x.boughtAt) change("סומן ב" + l.name + ": " + name, tapOps(Object.assign({ id: id }, x), family.me, Date.now()));
  } } : null;
}
export var checkActions = {
  "check-product": function () { pickProduct(setProduct); },
  "check-quick": function (d) { setProduct(d.p ? findProduct(d.p) : draftOf(d.n)); },
  "check-cat": function (d) { dept = dept === d.v ? "" : d.v; redrawQuick(); },
  "check-cats": function () {
    openSheet("כל המחלקות", deptsBySize().map(function (c) { return { label: c, selected: c === dept, run: function () { dept = c; showDept(); } }; }));
  },
  "check-add": function () { compare.offers[compare.count] = blankOffer(compare.offers[0].unit); compare.count++; saveCompare(); render(); focusField(compare.offers[0].price ? "c" + (compare.count - 1) + "price" : "c0price"); },
  "check-remove": function (d) {
    compare.offers.splice(Number(d.i), 1); compare.offers.push(blankOffer(compare.offers[0].unit));
    compare.count--; moreOpen = {}; saveCompare(); render(); focusField("c0price");
  },
  "check-clear": function () { clearCompare(); moreOpen = {}; dept = ""; render(); focusField("c0price"); },
  "check-more": function (d) { moreOpen[d.i] = !(moreOpen[d.i] || compare.offers[d.i].isSale) || compare.offers[d.i].isSale; render(); },
  "check-history": function () { openProductSheet(product()); },
  "check-kilo": function () { var p = product(), list = kiloHere(p); commit("המחירים סומנו לקילו", function () { applyPerKilo(list); }); },
  "check-save": savePrice
};
export function wireCheck() {
  document.addEventListener("input", function (ev) {
    var d = ev.target.dataset;
    if (d.c == null) return;
    var i = Number(d.c);
    if (d.f === "isSale") { moreOpen[i] = true; compare.offers[i].isSale = ev.target.checked; saveCompare(); render(); return; }
    if (d.f === "unit") { setOfferUnit(i, ev.target.value); saveCompare(); render(); return; }
    compare.offers[i][d.f] = ev.target.value;
    saveCompare(); refresh();
  });
  document.addEventListener("focusin", function (ev) {
    if (ev.target.getAttribute("inputmode") === "none" && ev.target.id !== active) { active = ev.target.id; replace = true; ev.target.select(); }
  });
  document.addEventListener("click", function (ev) {
    if (ev.target.getAttribute && ev.target.getAttribute("inputmode") === "none") { replace = true; ev.target.select(); }
  });
  /* pointerdown, not click: no delay, and the field never loses focus */
  document.addEventListener("pointerdown", function (ev) {
    var k = ev.target.closest(".keypad [data-key]");
    if (!k) return;
    ev.preventDefault(); press(k.dataset.key);
  });
  document.addEventListener("mousedown", function (ev) { if (ev.target.closest(".keypad")) ev.preventDefault(); });
  /* screen readers and switch access send a click with no pointer */
  document.addEventListener("click", function (ev) {
    var k = ev.detail === 0 && ev.target.closest(".keypad [data-key]");
    if (k) press(k.dataset.key);
  });
  document.addEventListener("keydown", function (ev) {
    if (!ev.target.dataset || ev.target.dataset.c == null || ev.target.inputMode !== "none") return;
    if (ev.key === "Enter") { ev.preventDefault(); nextField(ev.target); }
    else replace = false;
  });
}
