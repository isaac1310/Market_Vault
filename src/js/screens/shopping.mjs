/* The shopping list, and where it is cheapest. */
import { esc, ageLabel, money, moneyU } from "../format.mjs";
import { rankEntries } from "../pricing.mjs";
import { basketRanking, bestSplit, neededProducts, storeStats } from "../basket.mjs";
import { view } from "../catalog.mjs";
import { icon, setScreen } from "../ui.mjs";

export function drawShopping() {
  var need = neededProducts();
  if (!need.length) return '<section class="card empty"><h2>רשימת הקניות ריקה</h2><p>במסך המוצרים מסמנים את העגלה ליד כל מה שצריך, וכאן רואים איפה הכי זול.</p><button type="button" class="btn btn--primary" data-act="go-products">בחירת מוצרים</button></section>' + shopsHtml();
  return '<section class="card"><h2>רשימת קניות</h2><div class="rows">' + need.map(function (p) {
    var top = rankEntries(p).rows[0], measured = top && top.up != null;
    return '<div class="row"><span class="row__text">' + esc(p.name) + "<small>" + (measured ? esc((top.isBest ? "הכי זול ב" : "") + top.entry.storeName + " · " + ageLabel(top.snap.date)) : "אין מחיר להשוואה") + "</small></span>" +
      (measured ? '<span class="row__end num"><bdi>' + moneyU(top.up) + "</bdi><small>" + rankEntries(p).basis.label + "</small></span>" : "") +
      '<button type="button" class="icon-btn" data-act="need" data-p="' + esc(p.id) + '" aria-label="הסרת ' + esc(p.name) + ' מהרשימה">' + icon("check") + "</button></div>";
  }).join("") + "</div></section>" + basketHtml() + shopsHtml();
}
function basketHtml() {
  var r = basketRanking(), split = bestSplit();
  var full = r.list.filter(function (b) { return b.complete; }), part = r.list.filter(function (b) { return !b.complete && b.fairHave; });
  if (!full.length && !part.length) return "";
  function row(b, best) {
    return '<div class="row' + (best ? " row--best" : "") + '"><span class="row__text">' + esc(b.store) + "<small>" + (b.complete ? "יש מחיר לכל הרשימה" : "מחיר להשוואה ל-" + b.fairHave + " מתוך " + r.need) + '</small></span><span class="row__end num"><bdi>' + money(b.fairTotal) + "</bdi></span></div>";
  }
  return '<section class="card"><div><h2>כמה עולה הסל בכל חנות</h2><p class="hint">מחושב לאותה כמות בכל חנות, ולכן שונה ממה שתשלמו בקופה.</p></div>' +
    (full.length ? '<div class="rows">' + full.map(function (b, i) { return row(b, i === 0 && full.length > 1); }).join("") + "</div>" : "<p>אין חנות עם מחיר להשוואה לכל הרשימה.</p>") +
    (split ? '<p><span class="tag">פיצול</span> ' + esc(split.a) + " יחד עם " + esc(split.b) + ': <b class="num"><bdi>' + money(split.total) + "</bdi></b>" + (split.saving != null ? ', חיסכון של <b class="num"><bdi>' + money(split.saving) + "</bdi></b>" : "") + "</p>" : "") +
    (part.length ? '<div><h3>סל חלקי, לא להשוואה</h3><div class="rows">' + part.slice(0, 5).map(function (b) { return row(b, false); }).join("") + "</div></div>" : "") + "</section>";
}
function shopsHtml() {
  var stats = storeStats(), ranked = stats.stores.filter(function (s) { return s.wins > 0 || s.gaps.length; });
  if (!stats.stores.length) return "";
  if (!ranked.length) return '<section class="card"><h2>איזו חנות זולה יותר?</h2><p class="hint">עוד אין מוצר עם מחיר להשוואה בשתי חנויות. השלמת גודל האריזה תאפשר את זה.</p><button type="button" class="btn" data-act="go-data">השלמת נתונים</button></section>';
  return '<section class="card"><h2>איזו חנות זולה יותר?</h2><div class="rows">' + ranked.map(function (s) {
    var n = s.wins + s.gaps.length;
    return '<button type="button" class="row" data-act="store-open" data-s="' + esc(s.name) + '"><span class="row__text">' + esc(s.name) + "<small>" + (s.medianGap != null ? "כשהיא יקרה יותר, בדרך כלל ב-" + Math.round(s.medianGap) + "%" : "הכי זולה בכל מה שהושווה") + '</small></span><span class="row__end num">' + s.wins + " מתוך " + n + "<small>הכי זול</small></span></button>";
  }).join("") + "</div></section>";
}
export var shoppingActions = {
  "go-data": function () { setScreen("data"); },
  "store-open": function (d) { view.filter = { q: "", cat: "", store: d.s }; setScreen("products"); }
};
