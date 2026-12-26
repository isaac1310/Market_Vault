/* Logic suite. The build runs it and refuses to ship on a failure; in the
   browser it is __selftest(). Pure logic: it never touches saved products. */
import { closeNews, isNews, newsOn, newsText, noNews, unvisited, visitNews } from "./news.mjs";
import { cleanName, closeNames, sameName } from "./names.mjs";
import { APP_VERSION } from "./version.mjs";
import { BASES, basisOf, cur, entryStatus, unitPriceIn } from "./units.mjs";
import { linkIn, ageLabel, shortDate, todayISO } from "./format.mjs";
import { SCHEMA_VERSION, mergeInto, migrateV1, normalizeState, validateImport } from "./schema.mjs";
import { KEY_EXPORTED, backupOverdue, currentShop, lastExportDate, lsSet, save, store } from "./store.mjs";
import { applyPerKilo, catalogue, deptOfProduct, deptsBySize, filterHidesProduct, perKiloEntries, productNameTaken, storeCounts, storeKey, storeNames, view } from "./catalog.mjs";
import { adoptBasis, checkPrice, median, priceVerdict, rankEntries, trendOf, usualPack } from "./pricing.mjs";
import { SYMBOLS, symbolArt, symbolOf } from "./symbols.mjs";
import { basketFor, basketRanking, bestSplit, storeStats } from "./basket.mjs";
import { blankOffer, calcVerdict, compare, matchingEntry, setOfferUnit, startOffer } from "./compare.mjs";
import { parseProductPaste, pastePrompt } from "./paste.mjs";
import { REMOVED, oldListOps, listNameOf, allShops, worksOffline, CART_MS, takeOffOps, addGeneralOps, generalItems, copiesOf, dropOps, deleteProductOps, looseKey, family, clearOps, finishOps, forgetOps, droppedFrom, deptSymbol, deptSymbolOps, firstName, returnAllOps, noteOf, removeOps, deptNames, deptsToAdd, knownDept, missingDepts, photosIn, removePhotoOps, setPhotoOps, addDeptOps, addManyOps, addOps, deleteDeptOps, deptOf, deptOrder, ownDepts, renameDeptOps, amountText, applyOps, deleteListOps, editOps, emptyFamily, importOps, invertOps, itemId, itemsIn, moveDeptOps, moveListOps, newListOps, readLists, stageOf, shopsOf, stepQty, suggest, toAdd, tapOps, viewOf } from "./family.mjs";
import { expiredOps, restoreOps, restorePrices, trashOps } from "./trash.mjs";
import { offersDemo } from "./config.mjs";
import { SEED_V1 } from "./seed.mjs";
import { agreedPrices, settlePrices, sharedPrices, untouchedSeed } from "./prices.mjs";
import { listsBackup, readListsBackup, restorePlan } from "./backup.mjs";
import { DEPT_NAMES, deptFor, guessDept, ownDeptFor } from "./departments.mjs";

export function snap(qty, size, unit, price, date, isSale) {
  return { qty: qty, size: size, unit: unit, price: price, isSale: !!isSale, date: date || "2026-01-01", regularPrice: null };
}
export function entryOf(store, snaps) { return { id: "t_" + store, storeName: store, note: "", history: snaps }; }
export function near(a, b) { return a != null && Math.abs(a - b) < 0.005; }

export function selfTests() {
  var T = [];
  function t(name, fn) { T.push({ name: name, fn: fn }); }

  t("מחיר ליחידה — 4×98 גרם ב-24.90 = ₪6.35 ל-100 גרם", function () {
    return near(unitPriceIn(snap(4, 98, "g", 24.90), BASES.g), 6.35);
  });
  t("מחיר ליחידה — 8×98 גרם ב-40 = ₪5.10 ל-100 גרם", function () {
    return near(unitPriceIn(snap(8, 98, "g", 40), BASES.g), 5.10);
  });
  t("מארז 8 זול יותר ממארז 4 (הבדיקה המרכזית)", function () {
    return unitPriceIn(snap(8, 98, "g", 40), BASES.g) < unitPriceIn(snap(4, 98, "g", 24.90), BASES.g);
  });
  t("המרת ק״ג↔גרם — 1.25 ק״ג ב-39.90 = ₪31.92 לק״ג", function () {
    return near(unitPriceIn(snap(1, 1.25, "kg", 39.90), BASES.kg), 31.92);
  });
  t("המרת ק״ג↔גרם — 990 גרם ב-32.90 = ₪33.23 לק״ג", function () {
    return near(unitPriceIn(snap(1, 990, "g", 32.90), BASES.kg), 33.23);
  });
  t("המרת ליטר↔מ״ל — 2×750 מ״ל ב-15 = ₪10 לליטר", function () {
    return near(unitPriceIn(snap(2, 750, "ml", 15), BASES.l), 10);
  });
  t("מידות שונות אינן מושוות (משקל מול יחידות)", function () {
    return unitPriceIn(snap(6, 1, "unit", 30), BASES.g) === null;
  });
  t("רשומה ללא נתוני אריזה אינה מקבלת מחיר ליחידה", function () {
    return unitPriceIn(snap(null, null, null, 20), BASES.g) === null &&
           entryStatus(entryOf("x", [snap(null, null, null, 20)]), BASES.g) === "missing";
  });
  t("כמות או מחיר לא תקינים נדחים", function () {
    return unitPriceIn(snap(0, 98, "g", 10), BASES.g) === null &&
           unitPriceIn(snap(4, 98, "g", -1), BASES.g) === null;
  });
  t("דירוג — הזול ליחידה מסומן כהכי משתלם", function () {
    var p = { id: "tp", name: "t", category: "", defaultUnit: "g", notes: "", entries: [
      entryOf("יקר", [snap(4, 98, "g", 24.90)]),
      entryOf("זול", [snap(8, 98, "g", 40)])
    ] };
    var r = rankEntries(p);
    return r.rows[0].entry.storeName === "זול" && r.rows[0].isBest === true && r.rows[1].isBest === false;
  });
  t("דירוג — רשומה שאינה ניתנת להשוואה יורדת לסוף וללא כוכב", function () {
    var p = { id: "tp", name: "t", category: "", defaultUnit: "g", notes: "", entries: [
      entryOf("ללא", [snap(null, null, null, 5)]),
      entryOf("תקין", [snap(4, 98, "g", 24.90)])
    ] };
    var r = rankEntries(p);
    return r.rows[0].entry.storeName === "תקין" && r.rows[1].up === null && !r.rows[1].isBest;
  });
  t("מגמה — ירידת מחיר ליחידה מזוהה", function () {
    var e = entryOf("s", [snap(1, 100, "g", 10, "2026-01-01"), snap(1, 100, "g", 8, "2026-02-01")]);
    var tr = trendOf(e);
    return tr && tr.dir === "down";
  });
  t("מחשבון — תיקו מזוהה", function () {
    var v = withCalc([{ qty: 2, size: 100, unit: "g", price: 10 }, { qty: 4, size: 100, unit: "g", price: 20 }], calcVerdict);
    return v.kind === "tie";
  });
  t("מחשבון — מידות מעורבות מסורבות", function () {
    var v = withCalc([{ qty: 1, size: 1, unit: "kg", price: 10 }, { qty: 1, size: 1, unit: "unit", price: 10 }], calcVerdict);
    return v.kind === "mixed";
  });
  t("מחשבון — חיסכון 19.7% במקרה הטונה", function () {
    var v = withCalc([{ qty: 4, size: 98, unit: "g", price: 24.90 }, { qty: 8, size: 98, unit: "g", price: 40 }], calcVerdict);
    return v.kind === "ok" && v.best.letter === "B" && Math.abs(v.savePct - 19.7) < 0.15;
  });
  t("המרה מגרסה 1 — לא ממציאה נתוני אריזה", function () {
    var v1 = { version: 1, products: [{ id: "a", name: "מוצר", category: "בשר", stores: [
      { id: "s", storeName: "חנות", note: "הערה", currentPrice: 50, lastUpdated: "2026-01-01", history: [{ price: 50, date: "2026-01-01" }] }] }] };
    var out = migrateV1(v1);
    var e = out.products[0].entries[0];
    return out.products.length === 1 && e.note === "הערה" && cur(e).qty === null &&
           entryStatus(e, basisOf(out.products[0])) === "missing";
  });
  t("המרה מגרסה 1 — בשר/עוף/דגים מושווים לפי ק״ג", function () {
    var v1 = { version: 1, products: [{ id: "a", name: "עוף", category: "עוף", stores: [
      { id: "s", storeName: "c", note: "", currentPrice: 20, lastUpdated: "2026-01-01", history: [{ price: 20, date: "2026-01-01" }] }] }] };
    return migrateV1(v1).products[0].defaultUnit === "kg";
  });
  t("ייבוא — קובץ פגום נדחה", function () {
    return !!validateImport("{not json").error && !!validateImport('{"a":1}').error;
  });
  t("ייבוא — קובץ גרסה 1 מזוהה ומומר", function () {
    var r = validateImport(JSON.stringify({ version: 1, products: [{ id: "a", name: "n", category: "c", stores: [
      { id: "s", storeName: "st", note: "", currentPrice: 5, lastUpdated: "2026-01-01", history: [{ price: 5, date: "2026-01-01" }] }] }] }));
    return !r.error && r.isV1 === true && r.data.products.length === 1;
  });
  t("מיזוג — רשומה זהה אינה מוכפלת", function () {
    var mk = function () { return { version: 2, products: [{ id: "p", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("חנות", [snap(1, 100, "g", 10, "2026-01-01")])] }] }; };
    var merged = mergeInto(mk(), mk());
    return merged.products.length === 1 && merged.products[0].entries.length === 1;
  });
  t("מיזוג — רשומה חדשה מתווספת", function () {
    var base = { version: 2, products: [{ id: "p", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("א", [snap(1, 100, "g", 10, "2026-01-01")])] }] };
    var inc = { version: 2, products: [{ id: "q", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("ב", [snap(1, 100, "g", 12, "2026-01-02")])] }] };
    return mergeInto(base, inc).products[0].entries.length === 2;
  });
  t("נירמול — קטגוריות שנוצרו ידנית נשמרות", function () {
    var out = normalizeState({ version: 2, categories: ["ניקיון", "ניקיון", ""], products: [] });
    return out.categories.length === 1 && out.categories[0] === "ניקיון";
  });
  t("סכמה — נתוני גרסה 2 נטענים ומשודרגים לגרסה הנוכחית", function () {
    var out = normalizeState({ version: 2, products: [{ name: "מוצר", entries: [entryOf("x", [snap(1, 100, "g", 5)])] }] });
    return out.version === SCHEMA_VERSION && out.products.length === 1 && out.products[0].needed === false;
  });
  t("סכמה — סימון “צריך לקנות” נשמר", function () {
    var out = normalizeState({ version: 4, products: [{ name: "מוצר", needed: true, entries: [entryOf("x", [snap(1, 100, "g", 5)])] }] });
    return out.products[0].needed === true;
  });
  t("חנויות — ניצחון נספר רק בהשוואה מנורמלת", function () {
    var saved = store.state;
    store.state = { version: 4, categories: [], products: [
      { id: "a", name: "מנורמל", category: "", defaultUnit: "g", notes: "", needed: false, entries: [
        entryOf("זולה", [snap(8, 98, "g", 40)]), entryOf("יקרה", [snap(4, 98, "g", 24.90)])] },
      { id: "b", name: "ללא אריזה", category: "", defaultUnit: "g", notes: "", needed: false, entries: [
        entryOf("יקרה", [snap(null, null, null, 1)]), entryOf("זולה", [snap(null, null, null, 99)])] }
    ] };
    var r = storeStats();
    store.state = saved;
    var cheap = r.stores.filter(function (s) { return s.name === "זולה"; })[0];
    var pricey = r.stores.filter(function (s) { return s.name === "יקרה"; })[0];
    return r.comparable === 1 && r.packOnly === 1 && cheap.wins === 1 && pricey.wins === 0;
  });
  t("חנויות — פער מיוצג בחציון ולא בממוצע", function () {
    return median([1, 2, 300]) === 2;
  });
  t("סל — חנות ללא כל המוצרים מסומנת בכיסוי חלקי", function () {
    var saved = store.state;
    store.state = { version: 4, categories: [], products: [
      { id: "a", name: "א", category: "", defaultUnit: "g", notes: "", needed: true, entries: [entryOf("ש", [snap(1, 100, "g", 10)])] },
      { id: "b", name: "ב", category: "", defaultUnit: "g", notes: "", needed: true, entries: [entryOf("ר", [snap(1, 100, "g", 5)])] }
    ] };
    var br = basketRanking();
    store.state = saved;
    return br.need === 2 && br.list.length === 2 && br.list[0].have === 1;
  });
  t("גיל מחיר — תיאור הגיל בעברית", function () {
    return ageLabel("2026-07-31", "2026-07-31") === "היום" &&
           ageLabel("2026-07-30", "2026-07-31") === "אתמול" &&
           ageLabel("2026-07-28", "2026-07-31") === "לפני 3 ימים" &&
           ageLabel("2026-07-01", "2026-07-31") === "לפני חודש";
  });
  t("גיל מחיר — תאריך חסר או פגום אינו מפיל את התיאור", function () {
    return ageLabel(null) === "" && ageLabel("לא תאריך") === "";
  });
  t("גיבוי — מאגר ריק אינו מבקש גיבוי", function () {
    var saved = store.state, savedKey = lastExportDate();
    store.state = { version: 5, categories: [], stores: [], products: [] };
    lsSet(KEY_EXPORTED, "");
    var quiet = backupOverdue() === false;
    store.state = saved; lsSet(KEY_EXPORTED, savedKey);
    return quiet;
  });
  t("גיבוי — מאגר עם נתונים שמעולם לא גובה מבקש גיבוי", function () {
    var saved = store.state, savedKey = lastExportDate();
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false, entries: [] }] };
    lsSet(KEY_EXPORTED, "");
    var asks = backupOverdue() === true;
    store.state = saved; lsSet(KEY_EXPORTED, savedKey);
    return asks;
  });
  t("גיבוי — גיבוי טרי משתיק את ההתראה, ישן מחזיר אותה", function () {
    var saved = store.state, savedKey = lastExportDate();
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false, entries: [] }] };
    lsSet(KEY_EXPORTED, todayISO());
    var quiet = backupOverdue() === false;
    var old = new Date(Date.now() - 60 * 86400000);
    var pad = function (n) { return String(n).padStart(2, "0"); };
    lsSet(KEY_EXPORTED, old.getFullYear() + "-" + pad(old.getMonth() + 1) + "-" + pad(old.getDate()));
    var asks = backupOverdue() === true;
    store.state = saved; lsSet(KEY_EXPORTED, savedKey);
    return quiet && asks;
  });
  t("סינון — מוצר שיצא מהמחלקה המסוננת מזוהה כמוסתר", function () {
    var savedF = view.filter, savedS = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [] };
    var p = { id: "a", name: "כרעיים", category: "בשר", defaultUnit: "kg", notes: "", needed: false, entries: [] };
    view.filter = { q: "", dept: "דגים", store: "" };
    var hidden = filterHidesProduct(p);
    view.filter = { q: "", dept: "בשר ועוף", store: "" };
    var shown = filterHidesProduct(p);
    view.filter = { q: "", dept: "", store: "" };
    var noFilter = filterHidesProduct(p);
    view.filter = savedF; store.state = savedS;
    return hidden === true && shown === false && noFilter === false;
  });
  t("סינון — מוצר שאין בו החנות המסוננת מזוהה כמוסתר", function () {
    var savedF = view.filter, savedS = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [] };
    var p = { id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false,
              entries: [entryOf("שופרסל", [snap(1, 100, "g", 10)])] };
    view.filter = { q: "", dept: "", store: "רמי לוי" };
    var hidden = filterHidesProduct(p);
    view.filter = { q: "", dept: "", store: "שופרסל" };
    var shown = filterHidesProduct(p);
    view.filter = savedF; store.state = savedS;
    return hidden === true && shown === false;
  });
  t("שמות — לא ניתן ליצור שני מוצרים באותו שם", function () {
    var saved = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "חזה עוף", category: "עוף", defaultUnit: "kg", notes: "", needed: false, entries: [] }] };
    var dup = productNameTaken("חזה עוף");
    var spaced = productNameTaken("  חזה עוף  ");
    var other = productNameTaken("שוקיים");
    store.state = saved;
    return dup === true && spaced === true && other === false;
  });
  t("שמות — הבדל באותיות גדולות/קטנות עדיין נחשב כפול", function () {
    var saved = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "Tuna", category: "", defaultUnit: "g", notes: "", needed: false, entries: [] }] };
    var ok = productNameTaken("tuna") === true && productNameTaken("TUNA") === true;
    store.state = saved;
    return ok;
  });
  t("שמות — מוצר יכול לשמור על שמו שלו בעריכה", function () {
    var saved = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "חזה עוף", category: "עוף", defaultUnit: "kg", notes: "", needed: false, entries: [] }] };
    var ok = productNameTaken("חזה עוף", "a") === false;
    store.state = saved;
    return ok;
  });
  t("מחיר — אפס נדחה ואינו יכול לנצח השוואה", function () {
    return unitPriceIn(snap(1, 100, "g", 0), BASES.g) === null;
  });
  t("חנויות — רשימה מאחדת חנויות בשימוש וחנויות שנוצרו ידנית", function () {
    var saved = store.state;
    store.state = { version: 5, categories: [], stores: ["ויקטורי"], products: [
      { id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false,
        entries: [entryOf("שופרסל", [snap(1, 100, "g", 10)])] }] };
    var names = storeNames(), counts = storeCounts();
    store.state = saved;
    return names.length === 2 && names.indexOf("ויקטורי") > -1 && counts["שופרסל"] === 1 && counts["ויקטורי"] === 0;
  });
  t("חנויות — שינוי שם מעדכן את כל רשומות המחיר", function () {
    var saved = store.state;
    store.state = { version: 5, categories: [], stores: [], products: [
      { id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false,
        entries: [entryOf("רמי לוי", [snap(1, 100, "g", 10)]), entryOf("שופרסל", [snap(1, 100, "g", 12)])] }] };
    store.state.products[0].entries[0].storeName = "רמי לוי";
    /* the rename body, without the dialog */
    store.state.products.forEach(function (p) {
      p.entries.forEach(function (e) { if (storeKey(e.storeName) === "רמי לוי") e.storeName = "רמי-לוי"; });
    });
    var ok = store.state.products[0].entries[0].storeName === "רמי-לוי" && store.state.products[0].entries[1].storeName === "שופרסל";
    store.state = saved;
    return ok;
  });
  t("חנויות — סכמה 5 שומרת חנויות שנוצרו ידנית", function () {
    var out = normalizeState({ version: 5, stores: ["ויקטורי", "ויקטורי", ""], products: [] });
    return out.version === SCHEMA_VERSION && out.stores.length === 1 && out.stores[0] === "ויקטורי";
  });
  t("חנויות — נתוני גרסה 4 משודרגים עם רשימת חנויות ריקה", function () {
    var out = normalizeState({ version: 4, products: [{ name: "מוצר", entries: [entryOf("x", [snap(1, 100, "g", 5)])] }] });
    return out.version === SCHEMA_VERSION && Array.isArray(out.stores) && out.stores.length === 0 && out.products.length === 1;
  });
  t("בסיס — מוצר מומר מאמץ את המידה הראשונה שנמדדת", function () {
    var p = { id: "x", name: "מומר", category: "", defaultUnit: "unit", notes: "", needed: false,
              entries: [entryOf("א", [snap(null, null, null, 20)])] };
    var s = snap(4, 98, "g", 24.90);
    p.entries[0].history = [s];
    adoptBasis(p, s);
    return p.defaultUnit === "g" && entryStatus(p.entries[0], basisOf(p)) === "ok";
  });
  t("בסיס — בסיס מבוסס אינו נחטף על ידי מידה אחרת", function () {
    var established = snap(1, 1, "kg", 30);
    var p = { id: "y", name: "בשר", category: "", defaultUnit: "kg", notes: "", needed: false,
              entries: [entryOf("א", [established])] };
    adoptBasis(p, snap(6, 1, "unit", 12));
    return p.defaultUnit === "kg";
  });
  t("סכמה 6 — מעבר מ-5 מוסיף מחיר רגיל ריק לכל רשומה, לפי מפתחות המקור", function () {
    var v5 = { version: 5, categories: [], stores: [], products: [{ id: "a", name: "x", category: "", defaultUnit: "g", notes: "", needed: false,
      entries: [{ id: "e", storeName: "ש", note: "", history: [{ qty: 4, size: 98, unit: "g", price: 24.9, isSale: true, date: "2026-07-01" }] }] }] };
    var out = normalizeState(v5);
    var h = out.products[0].entries[0].history[0];
    return out.version === 6 && h.regularPrice === null && h.isSale === true && h.price === 24.9;
  });
  t("סכמה 6 — מחיר רגיל נשמר רק אם חיובי", function () {
    var mk = function (r) { return normalizeState({ version: 6, products: [{ name: "x", entries: [{ storeName: "ש", history: [{ qty: 1, size: 100, unit: "g", price: 10, isSale: true, date: "2026-07-01", regularPrice: r }] }] }] }).products[0].entries[0].history[0].regularPrice; };
    return mk(12.5) === 12.5 && mk(0) === null && mk(-3) === null && mk("abc") === null && mk(undefined) === null;
  });
  t("השווה — כמות ריקה נחשבת 1, כך ששתי הצעות עם גודל ומחיר בלבד נותנות תשובה", function () {
    var v = withCalc([{ qty: "", size: 500, unit: "g", price: 8 }, { qty: 2, size: 350, unit: "g", price: 10 }], calcVerdict);
    return v.kind === "ok" && v.best.letter === "B" && near(v.best.up, 10 / 700 * 100);
  });
  t("השווה — מבצע מנצח בפועל, אבל במחיר רגיל השני זול יותר — נאמר", function () {
    var v = withCalc([{ qty: 1, size: 100, unit: "g", price: 8, isSale: true, regular: 12 }, { qty: 1, size: 100, unit: "g", price: 10 }], calcVerdict);
    return v.kind === "ok" && v.best.letter === "A" && v.regularWinner && v.regularWinner.letter === "B";
  });
  t("מחלקות בבדיקה — המלאה ראשונה, וכל השאר אחריה, גם בלי כניסה לחשבון", function () {
    return withData(emptyFamily(), ["דגים", "עוף", "עוף", "שימורים", "בשר", "בשר", "בשר"].map(function (c, i) { return priceOf("t" + i, c); }), function () {
      var all = deptsBySize(); return all.slice(0, 3).join() === "בשר ועוף,דגים,שימורים" && all.length === DEPT_NAMES.length;
    });
  });
  t("מחלקה אחת — הקטגוריות הישנות של המחירים, בלי לשנות את מה ששמור", function () {
    var want = { "כרעיים|עוף": "בשר ועוף", "דניס|בשר ודגים": "דגים", "לברק|בשר ודגים": "דגים", "אנטריקוט|בשר ודגים": "בשר ועוף", "חטיף אסאדו|בשר ודגים": "בשר ועוף", "עצמות|בשר ודגים": "בשר ועוף",
      "כרוב|ירקות ופירות": "ירקות ופירות", "תחתוניות אלוויז|טואלטיקה": "טואלטיקה", "פטריות שמפניון שלמות|שימורים": "שימורים", "משהו|קטגוריה שלי": "אחר", "חלב|": "מוצרי חלב", "סודה|שתייה": "שתייה" };
    var products = Object.keys(want).map(function (k) { return priceOf(k.split("|")[0], k.split("|")[1]); }), before = JSON.stringify(products);
    return withData(emptyFamily(), products, function () { return products.every(function (p) { return deptOfProduct(p) === want[p.name + "|" + p.category]; }) && catalogue().length === products.length && JSON.stringify(products) === before; });
  });
  t("מחלקה אחת — שם חדש או מחיקה אצל המשפחה מופיעים גם במחירים", function () {
    var d = familyOf([]), tuna = priceOf("טונה", "שימורים"), tent = priceOf("אוהל", "טיולים"), ok;
    applyOps(d, addDeptOps(d, "טיולים"));
    return withData(d, [tuna, tent], function () {
      ok = deptOfProduct(tent) === "טיולים";
      applyOps(d, renameDeptOps(d, "שימורים", "קופסאות")); applyOps(d, renameDeptOps(d, "טיולים", "קמפינג"));
      ok = ok && deptOfProduct(tuna) === "קופסאות" && deptOfProduct(tent) === "קמפינג" && firstName(d, "קופסאות") === "שימורים" && firstName(d, "קמפינג") === "טיולים" && firstName(d, "דגים") === "דגים";
      applyOps(d, renameDeptOps(d, "קמפינג", "שטח")); ok = ok && deptOfProduct(tent) === "שטח";
      applyOps(d, deleteDeptOps(d, "שטח")); applyOps(d, deleteDeptOps(d, "קופסאות"));
      return ok && deptOfProduct(tent) === "אחר" && deptOfProduct(tuna) === "אחר" && tuna.category === "שימורים";
    });
  });
  t("כל המוצרים — כל מוצר פעם אחת, מאוחד רק לפי אותו שם, במחלקה של המשפחה", function () {
    var d = familyOf(["חלב", "דג לברק קפוא", "במבה"]); applyOps(d, addOps(d, "b", { name: "חלב", note: "3%" }, "me"));
    applyOps(d, [{ col: "items", id: itemId("a", "במבה"), patch: { cat: "קפואים" } }]);
    return withData(d, [priceOf("חלב ", ""), priceOf("לברק", "בשר ודגים"), priceOf("במבה", "שימורים")], function () {
      var rows = catalogue(), of = function (n) { return rows.filter(function (r) { return r.name.trim() === n; }); };
      return rows.length === 4 && of("חלב").length === 1 && !!of("חלב")[0].p && of("חלב")[0].note === "3%" && !!of("לברק")[0].p && !of("דג לברק קפוא")[0].p && of("במבה")[0].dept === "קפואים";
    });
  });
  t("מחלקה אחת — שינוי ברשימה אחת מגיע לכל הרשימות, והביטול מחזיר", function () {
    var d = familyOf(["חלב"]); applyOps(d, addOps(d, "b", { name: "חלב" }, "me"));
    var x = rowOf(d, itemId("a", "חלב")), was = JSON.stringify(d), ops = editOps(d, x, Object.assign({}, x, { cat: "קפואים" })), back = invertOps(d, ops);
    applyOps(d, ops); var both = d.items[itemId("a", "חלב")].cat === "קפואים" && d.items[itemId("b", "חלב")].cat === "קפואים" && ops.length === 2;
    applyOps(d, back); return both && JSON.stringify(d) === was;
  });
  t("הנחיה לצילום — עם המחלקות של המשפחה, ותשובה עם קטגוריה ישנה מוצאת את שלה", function () {
    var text = pastePrompt(["דגים", "קופסאות"]), r = parseProductPaste('{"name":"פרגית","category":"עוף"}');
    return text.indexOf("דגים, קופסאות") > -1 && text.indexOf("קטגוריה") < 0 && withData(emptyFamily(), [], function () { return deptOfProduct(r.data) === "בשר ועוף"; });
  });
  t("חנות נוכחית — מחוץ ל-state, לא מיוצאת", function () {
    return JSON.stringify(store.state).indexOf("priceTracker.shop") === -1 && typeof currentShop() === "string";
  });
  t("צילום — JSON תקין מ-Claude נקרא במלואו", function () {
    var r = parseProductPaste('{"name":"טונה","category":"שימורים","qty":4,"size":98,"unit":"g","note":"סטארקיסט"}');
    return !r.error && r.data.name === "טונה" && r.data.qty === 4 && r.data.size === 98 && r.data.unit === "g" && r.data.defaultUnit === "g";
  });
  t("צילום — טקסט מסביב ל-JSON או code fence לא מפריע", function () {
    var r = parseProductPaste('בטח! הנה הנתונים:\n```json\n{"name":"חלב","size":1,"qty":1,"unit":"l"}\n```\nבתיאבון');
    return !r.error && r.data.name === "חלב" && r.data.unit === "l" && r.data.defaultUnit === "l";
  });
  t("צילום — אריזה חלקית נזרקת ולא מומצאת", function () {
    var r = parseProductPaste('{"name":"קפה","qty":3}');
    return !r.error && r.data.qty === null && r.data.size === null && r.data.unit === null;
  });
  t("צילום — יחידה לא חוקית נדחית", function () {
    var r = parseProductPaste('{"name":"x","qty":2,"size":5,"unit":"pound"}');
    return !r.error && r.data.unit === null;
  });
  t("צילום — תשובה ללא שם או ללא JSON נדחית", function () {
    return !!parseProductPaste('{"category":"x"}').error && !!parseProductPaste("אין לי מושג").error;
  });
  t("סל — “לכמות זהה” מנצח אריזה קטנה שנראית זולה בקופה", function () {
    var saved = store.state;
    /* חנות א: 4×98 גרם ב-24.90 (יקר ליחידה) · חנות ב: 8×98 גרם ב-40 (זול ליחידה) */
    store.state = { version: 4, categories: [], products: [
      { id: "a", name: "טונה", category: "", defaultUnit: "g", notes: "", needed: true, entries: [
        entryOf("א", [snap(4, 98, "g", 24.90)]), entryOf("ב", [snap(8, 98, "g", 40)])] }
    ] };
    var br = basketRanking();
    store.state = saved;
    /* בקופה א' זולה, אבל לכמות זהה ב' זולה — והדירוג חייב ללכת לפי ההוגן */
    var a = br.list.filter(function (x) { return x.store === "א"; })[0];
    var b = br.list.filter(function (x) { return x.store === "ב"; })[0];
    return br.list[0].store === "ב" && a.packTotal < b.packTotal && b.fairTotal < a.fairTotal;
  });
  t("סל — מוצר ללא נתוני אריזה נספר ולא נכנס להשוואה ההוגנת", function () {
    var saved = store.state;
    store.state = { version: 4, categories: [], products: [
      { id: "a", name: "א", category: "", defaultUnit: "g", notes: "", needed: true, entries: [
        entryOf("ש", [snap(null, null, null, 10)])] }
    ] };
    var b = basketFor("ש");
    store.state = saved;
    return b.unnormalized === 1 && b.fairHave === 0 && near(b.packTotal, 10);
  });
  t("סל — פיצול לשתי חנויות בוחר את הזול לכל מוצר", function () {
    var saved = store.state;
    store.state = { version: 4, categories: [], products: [
      { id: "a", name: "א", category: "", defaultUnit: "g", notes: "", needed: true, entries: [
        entryOf("ש", [snap(1, 100, "g", 10)]), entryOf("ר", [snap(1, 100, "g", 12)])] },
      { id: "b", name: "ב", category: "", defaultUnit: "g", notes: "", needed: true, entries: [
        entryOf("ש", [snap(1, 100, "g", 20)]), entryOf("ר", [snap(1, 100, "g", 6)])] }
    ] };
    var sp = bestSplit();
    store.state = saved;
    return sp && Math.abs(sp.total - 16) < 0.001 && sp.covered === 2;
  });
  t("סכמה — גרסה לא מוכרת נדחית ולא מנחשת", function () {
    return normalizeState({ version: 99, products: [{ name: "מוצר", entries: [] }] }).products.length === 0;
  });
  t("מיזוג — קטגוריות מאוחדות ללא כפילות", function () {
    var base = { version: 3, products: [], categories: ["בשר"] };
    var inc = { version: 3, products: [], categories: ["בשר", "ניקיון"] };
    var m = mergeInto(base, inc);
    return m.categories.length === 2 && m.categories.indexOf("ניקיון") > -1;
  });
  t("מיזוג — אותה חנות ותאריך בגודל אריזה שונה אינה מתמזגת", function () {
    var base = { version: 3, categories: [], products: [{ id: "p", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("א", [snap(1, 100, "g", 10, "2026-01-01")])] }] };
    var inc = { version: 3, categories: [], products: [{ id: "q", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("א", [snap(1, 200, "g", 10, "2026-01-01")])] }] };
    return mergeInto(base, inc).products[0].entries.length === 2;
  });
  t("מגמה — שתי רשומות ללא נתוני אריזה אינן מציגות מגמה", function () {
    return trendOf(entryOf("s", [snap(null, null, null, 10, "2026-01-01"), snap(null, null, null, 20, "2026-02-01")])) === null;
  });
  t("היסטוריה — “הזול ביותר עד היום” מזוהה", function () {
    var e = entryOf("s", [snap(1, 100, "g", 12, "2026-01-01"), snap(1, 100, "g", 10, "2026-02-01"), snap(1, 100, "g", 8, "2026-03-01")]);
    var v = priceVerdict(e, BASES.g);
    return v && v.kind === "low" && v.text === "הזול ביותר עד היום" && near(v.min, 8);
  });
  t("היסטוריה — “היקר ביותר” מזוהה", function () {
    var e = entryOf("s", [snap(1, 100, "g", 8, "2026-01-01"), snap(1, 100, "g", 12, "2026-02-01")]);
    var v = priceVerdict(e, BASES.g);
    return v && v.kind === "high" && v.text === "היקר ביותר עד היום";
  });
  t("היסטוריה — מנורמלת לפי יחידה, לא לפי מחיר אריזה", function () {
    /* אותו מחיר ליחידה בשתי אריזות שונות = אין שינוי */
    var e = entryOf("s", [snap(1, 100, "g", 10, "2026-01-01"), snap(2, 100, "g", 20, "2026-02-01")]);
    var v = priceVerdict(e, BASES.g);
    return v && near(v.min, v.max);
  });
  t("היסטוריה — נקודה בודדת אינה מייצרת מסקנה", function () {
    return priceVerdict(entryOf("s", [snap(1, 100, "g", 10)]), BASES.g) === null;
  });
  t("ביטול — שחזור מחזיר את המצב הקודם במדויק", function () {
    var saved = store.state;
    store.state = normalizeState({ version: 4, categories: [], products: [
      { id: "a", name: "מוצר", category: "", defaultUnit: "g", notes: "", entries: [entryOf("ח", [snap(1, 100, "g", 10)])] }] });
    var before = JSON.stringify(store.state);
    var snapJson = JSON.stringify(store.state);
    store.state.products = []; /* mutation */
    store.state = normalizeState(JSON.parse(snapJson)); /* undo */
    var ok = JSON.stringify(store.state) === before;
    store.state = saved;
    return ok;
  });
  t("מחשבון — טעינה מהמאגר ממלאת כמות, גודל ומחיר", function () {
    var o = { qty: "4", size: "98", unit: "g", price: "24.9" };
    return withCalc([o, { qty: "8", size: "98", unit: "g", price: "40" }], calcVerdict).kind === "ok";
  });
  t("נירמול — רשומה ללא היסטוריה תקינה מושמטת", function () {
    var out = normalizeState({ version: 2, products: [{ name: "מוצר", entries: [{ storeName: "x", history: [{ price: "לא מספר" }] }] }] });
    return out.products[0].entries.length === 0;
  });
  /* ---- 7.1: bugs that shipped ---- */
  function product(id, entries, extra) {
    return Object.assign({ id: id, name: id, category: "", defaultUnit: "g", notes: "", needed: true, entries: entries }, extra || {});
  }
  function withProducts(products, fn) {
    var saved = store.state;
    store.state = { version: SCHEMA_VERSION, categories: [], stores: [], products: products };
    try { return fn(); } finally { store.state = saved; }
  }
  t("סל — חנות שחסר בה מחיר להשוואה אינה מנצחת סל שלם", function () {
    return withProducts([
      product("x", [entryOf("א", [snap(1, 100, "g", 10)]), entryOf("ב", [snap(1, 100, "g", 12)])]),
      product("y", [entryOf("א", [snap(null, null, null, 100)]), entryOf("ב", [snap(1, 100, "g", 20)])])
    ], function () {
      var l = basketRanking().list;
      return l[0].store === "ב" && l[0].complete === true && l[1].complete === false;
    });
  });
  t("פיצול — אריזה קטנה וזולה בקופה אינה מנצחת אריזה גדולה שזולה ליחידה", function () {
    return withProducts([
      product("x", [entryOf("קטנה", [snap(1, 500, "g", 8)]), entryOf("גדולה", [snap(1, 1, "kg", 12)])]),
      product("y", [entryOf("שלישית", [snap(1, 100, "g", 5)])])
    ], function () {
      var s = bestSplit();
      return [s.a, s.b].indexOf("גדולה") > -1 && near(s.total, 11);
    });
  });
  t("פיצול — אינו מוצע כשאינו חוסך לעומת חנות אחת", function () {
    return withProducts([
      product("x", [entryOf("א", [snap(1, 100, "g", 5)]), entryOf("ב", [snap(1, 100, "g", 5)])]),
      product("y", [entryOf("א", [snap(1, 100, "g", 5)]), entryOf("ב", [snap(1, 100, "g", 6)])])
    ], function () { return bestSplit() === null; });
  });
  t("שמירה — כתיבה שנכשלה מדווחת ואינה נראית כהצלחה", function () {
    var real = globalThis.localStorage, failed = store.saveFailed, ok, flagged;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { setItem: function () { throw new Error("full"); }, getItem: function () { return null; } } });
    try { ok = save(); flagged = store.saveFailed; }
    finally { Object.defineProperty(globalThis, "localStorage", { configurable: true, value: real }); store.saveFailed = failed; }
    return ok === false && flagged === true;
  });
  t("לקילו — רק הערה שאומרת במפורש שהמחיר לקילו נספרת", function () {
    var mk = function (note) { var e = entryOf(note, [snap(null, null, null, 60)]); e.note = note; return e; };
    var p = product("בשר", [mk("שוק שלישי · לקילו"), mk("2 ב-120 · רגיל 79.9 לקילו"), mk("4 ב-120")], { defaultUnit: "kg" });
    return withProducts([p], function () {
      var l = perKiloEntries();
      applyPerKilo(l);
      return l.length === 1 && near(unitPriceIn(cur(p.entries[0]), BASES.kg), 60) && entryStatus(p.entries[1], BASES.kg) === "missing";
    });
  });
  t("השוואה — שמירה חוזרת של אותה אריזה באותה חנות מעדכנת ולא מכפילה", function () {
    var e = entryOf("א", [snap(1, 100, "g", 10)]), p = product("x", [e]);
    return matchingEntry(p, "א", snap(1, 100, "g", 9), "") === e && matchingEntry(p, "א", snap(1, 200, "g", 9), "") === null &&
      matchingEntry(p, "ב", snap(1, 100, "g", 9), "") === null && matchingEntry(p, "א", snap(1, 100, "g", 9), "אסם") === null;
  });
  t("השוואה — בלי מותג מעדכנים שורה יחידה גם אם יש לה הערה, ולא מנחשים בין שתיים", function () {
    var mk = function (note) { var e = entryOf("א", [snap(1, 1, "kg", 129)]); e.note = note; return e; };
    var one = mk("לקילו"), now = snap(1, 1, "kg", 200);
    return matchingEntry(product("x", [one]), "א", now, "") === one && matchingEntry(product("x", [mk("טרי"), mk("קפוא")]), "א", now, "") === null;
  });
  t("השוואה — תיקו על המקום הראשון נאמר גם כשיש אריזה שלישית יקרה", function () {
    return withCalc([{ size: 100, unit: "g", price: 5 }, { size: 200, unit: "g", price: 10 }, { size: 100, unit: "g", price: 9 }], calcVerdict).kind === "tie";
  });
  t("השוואה — אריזה ריקה מאמצת את היחידה, אריזה מלאה לא", function () {
    return withCalc([{ size: 1, unit: "g", price: 5 }, { size: "", unit: "g", price: "" }, { size: 5, unit: "g", price: 9 }], function () {
      setOfferUnit(0, "l");
      return compare.offers[1].unit === "l" && compare.offers[2].unit === "g";
    });
  });
  t("מיזוג — חנויות שנוצרו ידנית אינן הולכות לאיבוד", function () {
    return mergeInto({ products: [], stores: ["א"] }, { products: [], stores: ["א", "ב"] }).stores.join() === "א,ב";
  });
  t("בדיקת מחיר — טוב, רגיל ויקר לעומת המחיר הרגיל", function () {
    var p = product("x", [entryOf("א", [snap(1, 100, "g", 10)]), entryOf("ב", [snap(1, 100, "g", 11)]), entryOf("ג", [snap(1, 100, "g", 9)])]);
    var kind = function (up) { return checkPrice(p, up, BASES.g).kind; };
    return kind(8) === "good" && kind(9.4) === "good" && kind(10) === "usual" && kind(10.4) === "usual" && kind(12) === "high";
  });
  t("בדיקת מחיר — מבצע ישן אינו הופך את המחיר הרגיל ליקר", function () {
    var sale = snap(1, 100, "g", 5, "2026-01-01", true); sale.regularPrice = 10;
    var r = checkPrice(product("x", [entryOf("א", [sale])]), 10, BASES.g);
    return r.kind === "usual" && near(r.usual, 10) && r.best.isSale === true;
  });
  t("בדיקת מחיר — אין מסקנה בלי מחיר להשוות אליו", function () {
    return checkPrice(product("x", [entryOf("א", [snap(null, null, null, 20)])]), 5, BASES.g) === null && checkPrice(null, 5, BASES.g) === null;
  });
  t("בדיקת מחיר — אריזה רגילה: קודם מהחנות הזאת, אחר כך מכל חנות", function () {
    var p = product("x", [entryOf("א", [snap(4, 98, "g", 20, "2026-01-01")]), entryOf("ב", [snap(8, 98, "g", 40, "2026-05-01")])]);
    return usualPack(p, "א").qty === 4 && usualPack(p, "ג").qty === 8 && usualPack(product("y", []), "א") === null;
  });
  t("אריזה חדשה — אריזה אחת, גודל 1, ק״ג, מחיר ריק", function () {
    var o = blankOffer();
    return o.qty === "1" && o.size === "1" && o.unit === "kg" && o.price === "";
  });
  t("אריזה חדשה — במוצר שנמדד ביחידות או במ״ל לא מנחשים קילו", function () {
    var kind = function (u) { var o = startOffer(product("y", [], { defaultUnit: u })); return o.unit + o.size; };
    return kind("g") === "kg1" && kind("kg") === "kg1" && kind("l") === "l1" && kind("ml") === "ml" && kind("unit") === "unit";
  });
  t("החלפת יחידה — ה-1 של ברירת המחדל לא הופך לגרם אחד, וגודל שהוקלד נשמר", function () {
    return withCalc([{ size: 1, unit: "kg", price: "" }, { size: 1, unit: "kg", price: "" }, { size: 5, unit: "kg", price: 9 }], function () {
      setOfferUnit(0, "g"); setOfferUnit(2, "g");
      var o = compare.offers;
      return o[0].size === "" && o[1].unit === "g" && o[1].size === "" && o[2].size === "5";
    });
  });
  t("תאריך — מוצג יום/חודש/שנה", function () { return shortDate("2026-07-02") === "02/07/26" && shortDate("") === ""; });
  /* ---------- the family's lists ---------- */
  t("רשימה — אותו מוצר לא נכנס פעמיים, גם ברווחים וברישיות אחרים", function () {
    var d = familyOf(["חלב", "Cola"]);
    return addOps(d, "a", { name: "  חלב " }, "me").length === 0 && addOps(d, "a", { name: "cola" }, "me").length === 0 && addOps(d, "b", { name: "חלב" }, "me").length === 1;
  });
  t("רשימה — לחיצה מורידה מהרשימה, שנייה מחזירה, והרכישה נרשמת ונמחקת", function () {
    var d = familyOf(["חלב"]), id = itemId("a", "חלב"), first = tapOps(rowOf(d, id), "dana", NOW);
    applyOps(d, first);
    var inCart = stageOf(d.items[id], NOW) === "off" && d.items[id].boughtBy === "dana" && d.items[id].times === 1;
    var second = tapOps(rowOf(d, id), "me", NOW + 1000);
    applyOps(d, second);
    return inCart && first[1].col === "purchases" && second[1].del === true && second[1].id === first[1].id && stageOf(d.items[id], NOW) === "need" && d.items[id].times === 0;
  });
  t("רשימה — מה שסומן נשאר למטה גם אחרי יום, וההחזרה אז לא מוחקת את הקנייה", function () {
    var d = familyOf(["חלב"]), id = itemId("a", "חלב");
    applyOps(d, tapOps(rowOf(d, id), "me", NOW));
    var later = NOW + 6 * CART_MS, v = viewOf(d, "a", later), back = tapOps(rowOf(d, id), "dana", later);
    applyOps(d, back);
    return v.off.length === 1 && !v.done && !v.past.length && back.length === 1 && viewOf(d, "a", later).need.length === 1 && d.items[id].by === "dana";
  });
  t("רשימה — ביטול מחזיר רק את מה שהשתנה, ולא דורס שינוי של מישהו אחר", function () {
    var d = familyOf(["חלב", "לחם"]), id = itemId("a", "חלב"), ops = tapOps(rowOf(d, id), "me", NOW), back = invertOps(d, ops);
    applyOps(d, ops);
    d.items[id].note = "3 אחוז"; d.items[itemId("a", "לחם")].qty = 5; /* the other phone, meanwhile */
    applyOps(d, back);
    return d.items[id].boughtAt === 0 && d.items[id].note === "3 אחוז" && d.items[itemId("a", "לחם")].qty === 5;
  });
  t("רשימה — מחיקה משאירה את המוצרים ברשימה הכללית, וביטול מחזיר הכול", function () {
    var d = familyOf(["חלב", "לחם"]), was = JSON.stringify([d.lists.a, itemsIn(d, "a")]), ops = deleteListOps(d, "a"), back = invertOps(d, ops);
    applyOps(d, ops);
    var gone = !d.lists.a && generalItems(d).length === 2 && copiesOf(d, "חלב").length === 1 && !!d.lists.b;
    applyOps(d, back);
    return gone && JSON.stringify([d.lists.a, itemsIn(d, "a")]) === was;
  });
  t("רשימה — סדר הרשימות וסדר המחלקות", function () {
    var d = familyOf(["גזר", "חלב"]);
    applyOps(d, moveListOps(d, "b", "a", false));
    applyOps(d, moveDeptOps(d, "a", "מוצרי חלב", DEPT_NAMES[0], false));
    return d.lists.b.pos < d.lists.a.pos && viewOf(d, "a", NOW).groups[0].dept === "מוצרי חלב" && d.lists.a.depts.length === DEPT_NAMES.length;
  });
  t("רשימה — שינוי שם שומר על הכמות וההערה, ובלי שינוי לא נכתב כלום", function () {
    var d = familyOf(["חלב"]), x = rowOf(d, itemId("a", "חלב")), same = editOps(d, x, x);
    applyOps(d, editOps(d, x, { name: "חלב עיזים", qty: 2, unit: x.unit, note: "קרטון", cat: x.cat }));
    var all = itemsIn(d, "a");
    return same.length === 0 && all.length === 1 && all[0].name === "חלב עיזים" && all[0].qty === 2 && all[0].note === "קרטון" && all[0].id === itemId("a", "חלב עיזים");
  });
  t("רשימה — כמות: חצי קילו בכל לחיצה, לא יורדת לאפס, ״אריזה״ ביחיד", function () {
    return stepQty({ qty: 1, unit: "ק״ג" }, 1) === 1.5 && stepQty({ qty: 0.5, unit: "ק״ג" }, -1) === 0.5 && stepQty({ qty: 1, unit: "יח׳" }, -1) === 1 && amountText({ qty: 1, unit: "אריזות" }) === "1 אריזה";
  });
  t("רשימה — חיפוש: מתחיל ב... קודם, בלי כפילויות עם המחירון", function () {
    var d = familyOf(["חלב"]), r = suggest(d, [product("חלב", [], { category: "חלב" }), product("אורז חלבי", [])], "a", "חל", 8).map(function (x) { return x.name; });
    return r[0] === "חלב" && r.filter(function (n) { return n === "חלב"; }).length === 1 && r.indexOf("אורז חלבי") > 0;
  });
  t("סיום קנייה — מה שהוסר בלי קנייה חוזר לכל המוצרים, ולא נראה כאילו נקנה", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), id = function (n) { return itemId("a", n); };
    d.items[id("גזר")].times = 2; d.items[id("לחם")].note = "פרוס"; d.items[id("לחם")].photo = "ph"; d.items[id("לחם")].thumb = "t";
    ["לחם", "גזר"].forEach(function (n) { applyOps(d, takeOffOps(rowOf(d, id(n)), "me", NOW)); }); applyOps(d, tapOps(rowOf(d, id("חלב")), "me", NOW));
    var before = toAdd(d, [], "a").used.map(function (x) { return x.name; }).sort().join(), was = JSON.stringify(d), ops = finishOps(d, "a", NOW), back = invertOps(d, ops); applyOps(d, ops);
    var past = viewOf(d, "a", NOW).past.map(function (x) { return x.name; }).sort().join(), kept = d.items[itemId("", "לחם")], ok = before === "גזר,חלב" && past === "גזר,חלב" && !d.items[id("לחם")] && kept.note === "פרוס" && kept.photo === "ph";
    applyOps(d, back); return ok && JSON.stringify(Object.keys(d.items).sort()) === JSON.stringify(Object.keys(JSON.parse(was).items).sort()) && d.items[id("לחם")].off === REMOVED;
  });
  t("הסרה מרשימה — הערה ותמונה שהיו רק כאן עוברות לעותק שנשאר", function () {
    var d = familyOf(["חלב"]), a = itemId("a", "חלב"), b = itemId("b", "חלב"); applyOps(d, addOps(d, "b", { name: "חלב" }, "me"));
    Object.assign(d.items[a], { note: "3%", photo: "ph", thumb: "t" });
    applyOps(d, dropOps(d, rowOf(d, a))); return !d.items[a] && d.items[b].note === "3%" && d.items[b].photo === "ph";
  });
  t("נמחקו לאחרונה — מוצר ורשימה חוזרים כמו שהיו, ומה שנוצר בינתיים נשאר", function () {
    var d = familyOf(["חלב", "לחם"]), p = product("חלב", [entryOf("רמי לוי", [{ price: 5 }])]), was = JSON.stringify(d.items), del = deleteProductOps(d, "חלב"), bin = trashOps(d, "product", "חלב", del, [p], "me", NOW);
    applyOps(d, del); var t1 = Object.assign({ id: bin[0].id }, bin[0].set), ops = restoreOps(d, t1), here = [];
    applyOps(d, ops); restorePrices(here, t1); restorePrices(here, t1);
    var same = JSON.stringify(d.items[itemId("a", "חלב")]) === JSON.stringify(JSON.parse(was)[itemId("a", "חלב")]) && here.length === 1 && here[0].entries.length === 1;
    var gone = deleteListOps(d, "a"), t2 = Object.assign({ id: "x" }, trashOps(d, "list", "סופר", gone, [], "me", NOW)[0].set), name = d.lists.a.name;
    applyOps(d, oldListOps(d, "a", NOW)); applyOps(d, gone); var called = listNameOf(d, "a") === name && listNameOf(d, "zz") === "רשימה שנמחקה";
    applyOps(d, restoreOps(d, t2)); d.lists.a.name = "אחר";
    return same && called && restoreOps(d, t2).length === 1 && !trashOps(d, "price", "x", [], [product("x", [])], "me", NOW).length;
  });
  t("נמחקו לאחרונה — אחרי חודש נמחק באמת, עם התמונה, אלא אם מישהו עוד מחזיק בה", function () {
    function bin(id, days, photo) { return { id: id, at: NOW - days * 86400000, docs: [{ col: "items", id: "a~x", set: { photo: photo } }] }; }
    return expiredOps([bin("t1", 31, "p1"), bin("t2", 31, "p2"), bin("t3", 31, "p3"), bin("t4", 5, "p3"), bin("t5", 29, "p5")], ["p2"], NOW).map(function (o) { return o.id; }).join() === "t1,t2,t3,p1";
  });
  t("קניות קודמות — כל הרשימות יחד, גם אחת שנמחקה", function () {
    var d = familyOf(["חלב"]), day = 86400000;
    function buy(list, name, at) { return { list: list, name: name, cat: "אחר", qty: 1, unit: "יח׳", by: "me", at: at }; }
    var r = allShops(d, [buy("a", "חלב", NOW - day), buy("gone", "לחם", NOW), buy("gone", "גזר", NOW), buy("a", "ביצים", NOW - 3 * day)]);
    return r.length === 3 && r[0].list === "gone" && r[0].items.length === 2 && r[1].list === "a";
  });
  t("בלי קליטה — סימון, הוספה וסיום ממתינים; מחיקות ושינויי שם לא", function () {
    var d = familyOf(["חלב", "לחם"]), x = rowOf(d, itemId("a", "חלב")); applyOps(d, addGeneralOps(d, { name: "חלב עמיד" }, "me")); applyOps(d, takeOffOps(rowOf(d, itemId("a", "לחם")), "me", NOW));
    return worksOffline(tapOps(x, "me", NOW)) && worksOffline(addOps(d, "a", { name: "גזר" }, "me")) && worksOffline(finishOps(d, "a", NOW)) && worksOffline(takeOffOps(x, "me", NOW)) &&
      !worksOffline(deleteListOps(d, "a")) && !worksOffline(deleteProductOps(d, "חלב עמיד")) && !worksOffline(newListOps(d, "z", "x", []));
  });
  t("הוספה — קודם מה שהרשימה כבר קנתה, אחר כך כל המוצרים לפי מחלקות", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), a = function (n) { return d.items[itemId("a", n)]; };
    Object.assign(a("לחם"), { boughtAt: 5, times: 1 }); Object.assign(a("גזר"), { boughtAt: 9, times: 4 });
    applyOps(d, addGeneralOps(d, { name: "אקונומיקה", cat: "ניקיון" }, "me"));
    var r = toAdd(d, [product("מלפפון", [], { category: "ירקות ופירות" })], "a"), all = r.groups.reduce(function (n, g) { return n.concat(g.items.map(function (x) { return x.name; })); }, []);
    return r.used.map(function (x) { return x.name; }).join() === "גזר,לחם" && ["חלב", "לחם", "גזר", "אקונומיקה", "מלפפון"].every(function (n) { return all.filter(function (y) { return y === n; }).length === 1; }) && r.groups.every(function (g) { return g.items.length && g.items.every(function (x) { return x.cat === g.dept; }); });
  });
  t("הוספה — משפחה עם הרבה מוצרים רואה רק את שלה, וחדשה גם מוצרים נפוצים", function () {
    var names = []; for (var i = 0; i < 40; i++) names.push("מוצר " + i);
    function count(d) { return toAdd(d, [], "a").groups.reduce(function (n, g) { return n + g.items.length; }, 0); }
    return count(familyOf(names)) === 40 && count(familyOf([])) > 10;
  });
  t("הערה — אחת לכל מוצר בכל הרשימות, ושתי הערות שונות נשמרות יחד", function () {
    var d = familyOf(["חלב", "לחם"]), a = itemId("a", "חלב"), b = itemId("b", "חלב");
    applyOps(d, [{ col: "items", id: a, patch: { note: "תנובה" } }]); applyOps(d, addOps(d, "b", { name: "חלב", cat: "מוצרי חלב" }, "me"));
    var copied = d.items[b].note === "תנובה" && noteOf(d, b) === "תנובה";
    applyOps(d, [{ col: "items", id: b, patch: { note: "3%" } }]);
    var both = noteOf(d, a) === noteOf(d, b) && noteOf(d, a).indexOf("תנובה") > -1 && noteOf(d, a).indexOf("3%") > -1, x = rowOf(d, a);
    var quiet = editOps(d, x, Object.assign({}, x, { note: noteOf(d, a) })).length === 0;
    var ops = editOps(d, x, Object.assign({}, x, { note: "1%" })), back = invertOps(d, ops); applyOps(d, ops);
    var one = d.items[a].note === "1%" && d.items[b].note === "1%"; applyOps(d, back);
    var undone = d.items[a].note === "תנובה" && d.items[b].note === "3%";
    applyOps(d, [{ col: "items", id: b, patch: { note: "תנובה 3%" } }]);
    return copied && both && quiet && one && undone && noteOf(d, a) === "תנובה 3%" && suggest(d, [], "a", "3%", 5)[0].name === "חלב";
  });
  t("רשימה — חיפוש חופשי: מילים בכל סדר, ולפי ההערה", function () {
    var d = familyOf(["קפה טורקי", "קפה שחור", "נייר"]), names = function (q) { return suggest(d, [], "a", q, 12).map(function (x) { return x.name; }); };
    d.items[itemId("a", "נייר")].note = "לולו רך";
    return names("טורקי קפה").join() === "קפה טורקי" && names("לולו נייר").join() === "נייר" && names("רך")[0] === "נייר" && names("קפה תפוז").length === 0;
  });
  t("מחלקה — ניחוש לפי השם, ולפי קטגוריית המחירים כשהיא מוכרת", function () {
    var want = { "אפונה קפואה": "קפואים", "מלפפון": "ירקות ופירות", "מלפפון חמוץ": "שימורים", "פילה טונה בשמן": "שימורים", "סבון כלים": "ניקיון ובית", "סבון גוף": "טואלטיקה", "מרכך כביסה": "כביסה", "חלב 3%": "מוצרי חלב", "דגני בוקר": "אחר", "משהו לא מוכר": "אחר" };
    return Object.keys(want).every(function (n) { return guessDept(n) === want[n]; }) && deptFor("אנטריקוט", "בשר") === "בשר ועוף" && deptFor("משהו", "דגים") === "דגים";
  });
  t("קניות קודמות — לפי יום, החדש קודם, ורק של הרשימה הזאת", function () {
    var d = familyOf([]), buy = function (l, n, at) { return { list: l, name: n, cat: guessDept(n), qty: 1, unit: "יח׳", by: "me", at: at }; }, day = 86400000;
    var s = shopsOf(d, [buy("a", "חלב", NOW - 7 * day), buy("a", "גזר", NOW), buy("a", "לחם", NOW), buy("b", "שמפו", NOW)], "a");
    return s.length === 2 && s[0].items.map(function (x) { return x.name; }).join() === "גזר,לחם" && s[1].items[0].name === "חלב" && s[0].day > s[1].day;
  });
  t("סיום קנייה — העגלה מתרוקנת לקניתם בעבר, מה שלא נקנה נשאר, והביטול מחזיר", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), id = function (n) { return itemId("a", n); }, slow = NOW - 5 * 60000;
    applyOps(d, tapOps(rowOf(d, id("חלב")), "me", NOW - 60000)); applyOps(d, tapOps(rowOf(d, id("לחם")), "dana", NOW));
    var was = JSON.stringify(d), ops = finishOps(d, "a", NOW), back = invertOps(d, ops); applyOps(d, ops);
    var v = viewOf(d, "a", NOW), done = !v.off.length && v.total === 1 && v.need[0].name === "גזר" && v.past.map(function (x) { return x.name; }).join() === "לחם,חלב" && v.past[0].times === 1 && !viewOf(d, "a", slow).off.length;
    applyOps(d, back);
    return done && ops.every(function (o) { return o.col === "items"; }) && JSON.stringify(d) === was && !finishOps(familyOf(["חלב"]), "a", NOW).length;
  });
  t("עגלה — החזרת הכול לרשימה מוחקת גם את הקנייה שנרשמה, והביטול מחזיר", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), id = function (n) { return itemId("a", n); };
    applyOps(d, tapOps(rowOf(d, id("חלב")), "me", NOW)); applyOps(d, tapOps(rowOf(d, id("לחם")), "dana", NOW));
    var was = JSON.stringify(d), ops = returnAllOps(d, "a", "me", NOW), back = invertOps(d, ops); applyOps(d, ops);
    var v = viewOf(d, "a", NOW), ok = v.need.length === 3 && !v.off.length && !v.past.length && ops.filter(function (o) { return o.col === "purchases" && o.del; }).length === 2 && !d.items[id("חלב")].times;
    applyOps(d, back); return ok && JSON.stringify(d) === was && back.filter(function (o) { return o.col === "purchases" && o.set; }).length === 2;
  });
  t("ניקוי הרשימה — הכול יורד בלי להיחשב כקנייה, מה שסומן נשאר סומן, והביטול מחזיר", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), id = function (n) { return itemId("a", n); };
    applyOps(d, tapOps(rowOf(d, id("חלב")), "me", NOW));
    var ops = clearOps(d, "a", "me", NOW), back = invertOps(d, ops); applyOps(d, ops);
    var v = viewOf(d, "a", NOW), ok = !v.need.length && v.off.length === 3 && ops.length === 2 && ops.every(function (o) { return o.col === "items"; }) && d.items[id("חלב")].times === 1 && !d.items[id("לחם")].times && worksOffline(ops);
    applyOps(d, back); v = viewOf(d, "a", NOW);
    if (!ok || v.need.length !== 2 || v.off.length !== 1 || d.items[id("לחם")].boughtAt || d.items[id("לחם")].off) return false;
    applyOps(d, ops); applyOps(d, finishOps(d, "a", NOW));
    return viewOf(d, "a", NOW).past.map(function (x) { return x.name; }).join() === "חלב" && !clearOps(d, "a", "me", NOW).length;
  });
  t("קישור בהערה — רק כתובות אתר, בלי שמות מותג ובלי כתובות שמריצות קוד", function () {
    var a = linkIn("הכחול, https://www.ikea.com/il/he/p/billy-123/?a=1&b=2. שתי יח׳"), b = linkIn("ksp.co.il/web/item/5"), c = linkIn("(www.zap.co.il)");
    return a.url === "https://www.ikea.com/il/he/p/billy-123/?a=1&b=2" && a.site === "ikea.com" && a.rest === "הכחול, שתי יח׳" && b.url === "https://ksp.co.il/web/item/5" && b.rest === "" && c.site === "zap.co.il" && c.rest === "" &&
      ["", null, "S.Pellegrino", "Dr.Oetker", "1.5kg", "5.5 אחוז", "javascript:alert(1)//a.b", "data:text/html,x", "dana@example.com", "https://ikea.com@evil.example/", "http://localhost/x", "ikea.community"].every(function (n) { return linkIn(n) === null; });
  });
  t("כפילות — אותו שם בכתיב אחר הוא אותו מוצר", function () {
    var have = ["חזה עוף", "קוטג׳", "אורז בסמטי", "Coca Cola", "ופל 1.5 ק״ג"];
    return sameName(have, " חזה   עוף ") === "חזה עוף" && sameName(have, "חזה\u00a0עוף\u200f.") === "חזה עוף" && sameName(have, "קוטג'") === "קוטג׳" && sameName(have, "אורז-בסמטי") === "אורז בסמטי" && sameName(have, "COCA cola") === "Coca Cola" &&
      sameName(have, "ופל 1.5 ק''ג") === "ופל 1.5 ק״ג" && !sameName(have, "ופל 15 ק״ג") && !sameName(have, "עוף") && !sameName(have, "") && cleanName(" \u200f . ") === "";
  });
  t("כפילות — שם קרוב מוצע ולא נבחר לבד", function () {
    var have = ["לימון", "מלפפון", "חלב 3%", "פלפל אדום", "עגבניות", "שום", "חלה"];
    return closeNames(have, "לימונים").join() === "לימון" && closeNames(have, "מלפפונים").join() === "מלפפון" && closeNames(have, "מלפפונ").join() === "מלפפון" && closeNames(have, "אדום פלפל").join() === "פלפל אדום" && closeNames(have, "עגבניה").join() === "עגבניות" &&
      ["חלב 1%", "חלב", "שומשום", "פלפל", "עגבניות שרי", "לימון", "ח", ""].every(function (n) { return !closeNames(have, n).length; });
  });
  t("כפילות — הוספה מקובץ גיבוי לא יוצרת מוצר שני, ולא מאבדת מחיר", function () {
    var base = { products: [priced1("חזה עוף", "רמי לוי", 30)], categories: [], stores: [] }, more = priced1("חזה  עוף", "ויקטורי", 28), again = priced1("חזה  עוף", "רמי לוי", 30);
    mergeInto(base, { products: [more], categories: [], stores: [] }); mergeInto(base, { products: [again], categories: [], stores: [] });
    return base.products.length === 1 && base.products[0].entries.map(function (e) { return e.storeName; }).join() === "רמי לוי,ויקטורי";
  });
  t("חדש ברשימה — רק מה שאחרים הוסיפו אחרי הפתיחה", function () {
    var row = function (n, by) { return { id: n, name: n, by: by }; }, a = row("a", "dana"), b = row("b", "dana"), c = row("c", "me"), d = row("d", "dana");
    function on(need, off, sure) { return newsOn("L", need, off || [], "me", sure !== false, 1).map(function (x) { return x.name; }).join(); }
    closeNews();
    var early = on([a], [], false) + on([a, b], [], true), none = on([a, b, c]), one = on([a, b, c, d]);
    var line = newsText(unvisited([d])); visitNews("d");
    var visited = unvisited([d]).length, marked = isNews("d");
    noNews([{ col: "items", id: "d" }]); var ticked = on([a, b, c], [d]), back = on([a, b, c, d]);
    on([a, b]); var again = on([a, b, d]);
    closeNews(); var reopened = on([a, b, d]); closeNews();
    return early === "" && none === "" && one === "d" && line === "נוסף מוצר חדש: d" && !visited && marked && ticked === "" && back === "" && again === "d" && reopened === "";
  });
  /* two phones and the family between them */
  function phones() {
    var d = familyOf([]), list = [0, 1].map(function () { return { products: [], base: {}, gone: {} }; });
    list.forEach(function (ph) {
      ph.settle = function (hold) { return withData(d, ph.products, function () {
        var r = settlePrices(ph.products, d, ph.base, ph.gone, "me", hold); applyOps(d, r.ops); ph.base = agreedPrices(ph.products, d, ph.base); return r; }); };
      ph.price = function (name) { return ph.products.filter(function (p) { return p.name === name; }).map(function (p) { return p.entries.map(function (e) { return e.storeName + e.history.map(function (h) { return h.price; }).join("+"); }).sort().join(); })[0]; };
    });
    return { d: d, a: list[0], b: list[1] };
  }
  function priced1(name, shop, price, date) { return normalizeState({ version: SCHEMA_VERSION, products: [{ name: name, defaultUnit: "kg", entries: [{ storeName: shop, history: [{ qty: 1, size: 1, unit: "kg", price: price, date: date || "2026-12-01" }] }] }] }).products[0]; }
  t("מחירים משותפים — שני טלפונים עם מחירים שונים מגיעים לאותו דבר, בלי לאבד אף מחיר", function () {
    var f = phones(); f.a.products.push(priced1("עגבניות", "רמי לוי", 5), priced1("בננות", "דבאח", 6)); f.b.products.push(priced1("עגבניות", "ויקטורי", 7), priced1("בננות", "דבאח", 8, "2026-12-05"));
    f.a.settle(); f.b.settle(); f.a.settle(); f.b.settle();
    return ["a", "b"].every(function (w) { return f[w].price("עגבניות") === "ויקטורי7,רמי לוי5" && f[w].price("בננות") === "דבאח6+8" && f[w].products.length === 2; }) && !f.a.settle().ops.length && !f.b.settle().ops.length;
  });
  t("מחירים משותפים — שינוי, מחיקה ושם חדש עוברים לטלפון השני", function () {
    var f = phones(); f.a.products.push(priced1("עגבניות", "רמי לוי", 5), priced1("בננות", "דבאח", 6)); f.a.settle(); f.b.settle();
    f.b.products.filter(function (p) { return p.name === "עגבניות"; })[0].entries[0].history.push(Object.assign({}, f.a.products[0].entries[0].history[0], { price: 4, date: "2026-12-10" })); f.b.settle(); f.a.settle();
    var changed = f.a.price("עגבניות") === "רמי לוי5+4", p = f.a.products.filter(function (x) { return x.name === "בננות"; })[0]; f.a.gone[p.entries[0].id] = 1; p.entries = []; f.a.settle(); f.b.settle();
    var gone = f.b.price("בננות") === undefined, x = f.a.products.filter(function (y) { return y.name === "עגבניות"; })[0]; applyOps(f.d, editOps(f.d, rowOf(f.d, itemId("", "עגבניות")), Object.assign(rowOf(f.d, itemId("", "עגבניות")), { name: "עגבניות שרי" }))); x.name = "עגבניות שרי"; f.a.settle(); f.b.settle();
    return changed && gone && f.b.price("עגבניות שרי") === "רמי לוי5+4" && f.b.products.length === 1;
  });
  t("מחירים משותפים — שניהם עדכנו את אותו מחיר בלי חיבור: שני העדכונים נשמרים", function () {
    var f = phones(); f.a.products.push(priced1("עגבניות", "רמי לוי", 5)); f.a.settle(); f.b.settle();
    function add(ph, price, date) { var h = ph.products[0].entries[0].history; h.push(Object.assign({}, h[0], { price: price, date: date })); }
    add(f.a, 6, "2026-12-11"); add(f.b, 7, "2026-12-12"); f.b.settle(); f.a.settle(); f.b.settle();
    return f.a.price("עגבניות") === "רמי לוי5+6+7" && f.b.price("עגבניות") === f.a.price("עגבניות");
  });
  t("מחירים משותפים — טלפון ריק לא מוחק, מחירי הדוגמה לא נכנסים, וביטול פתוח מעכב רק משיכה", function () {
    var f = phones(); f.a.products.push(priced1("עגבניות", "רמי לוי", 5), priced1("חיתולים מידה 3", "ויקטורי", 30)); f.a.settle(); f.b.settle(); f.b.products = []; f.b.settle();
    var back = f.b.price("עגבניות") === "רמי לוי5" && f.a.settle().ops.length === 0;
    f.b.products = migrateV1(JSON.parse(JSON.stringify(SEED_V1))).products; f.b.base = {}; var samples = f.b.products.every(function (p) { return p.entries.every(untouchedSeed); }), r = f.b.settle();
    var clean = !r.ops.length && r.dropped.length > 30 && f.b.products.length === 2 && f.b.price("חיתולים מידה 3") === "ויקטורי30" && sharedPrices(f.d).count === 2;
    f.b.products = [priced1("חלב", "דבאח", 3)]; f.b.base = {}; r = f.b.settle(true);
    return back && samples && clean && r.ops.length === 1 && !r.changed && f.b.products.length === 1 && sharedPrices(f.d).count === 3;
  });
  t("רשימה — הסרה בלי קנייה נשארת למטה, לא נספרת כקנייה, וחוזרת בלחיצה", function () {
    var d = familyOf(["חלב", "לחם"]), id = itemId("a", "חלב"), ops = takeOffOps(rowOf(d, id), "me", NOW); applyOps(d, ops);
    var v = viewOf(d, "a", NOW + 1000), ok = ops.length === 1 && v.off.length === 1 && !v.done && !v.pct && v.total === 1 && !d.items[id].times, back = tapOps(rowOf(d, id), "me", NOW + 1000);
    applyOps(d, back); return ok && back.length === 1 && viewOf(d, "a", NOW).need.length === 2;
  });
  t("רשימה — סימון מגרסה קודמת, בלי השדה החדש, עובר לקניתם בעבר לפי הזמן", function () {
    var d = familyOf(["חלב"]), x = d.items[itemId("a", "חלב")]; x.boughtAt = NOW; delete x.off;
    return stageOf(x, NOW) === "off" && stageOf(x, NOW + CART_MS) === "past";
  });
  t("רשימה כללית — מוצר בלי רשימה נכנס פעם אחת, ונמצא בחיפוש ובכל המוצרים", function () {
    var d = familyOf(["חלב"]); applyOps(d, addGeneralOps(d, { name: "נייר טואלט" }, "me"));
    var again = addGeneralOps(d, { name: "נייר  טואלט" }, "me").length + addGeneralOps(d, { name: "חלב" }, "me").length, id = itemId("a", "נייר טואלט");
    var found = suggest(d, [], "a", "טואלט", 5)[0].name === "נייר טואלט"; applyOps(d, addOps(d, "a", { name: "נייר טואלט" }, "me"));
    return !again && found && d.items[id].boughtAt === 0 && copiesOf(d, "נייר טואלט").length === 2 && withData(d, [], function () { return catalogue().map(function (r) { return r.name; }).join() === "חלב,נייר טואלט"; });
  });
  t("רשימה כללית — מחיקה מרשימה שומרת את המוצר, ומחיקת המוצר מוחקת מכולן", function () {
    var d = familyOf(["חלב", "לחם"]), x = rowOf(d, itemId("a", "חלב")); applyOps(d, [{ col: "items", id: x.id, patch: { note: "3%", cat: "מוצרי חלב" } }]);
    var was = JSON.stringify(d.items[x.id]), ops = dropOps(d, rowOf(d, x.id)), back = invertOps(d, ops); applyOps(d, ops);
    var left = generalItems(d), kept = left.length === 1 && left[0].note === "3%" && itemsIn(d, "a").length === 1; applyOps(d, back);
    var undone = JSON.stringify(d.items[x.id]) === was && !generalItems(d).length;
    applyOps(d, addOps(d, "b", { name: "חלב" }, "me")); applyOps(d, deleteProductOps(d, "חלב"));
    return kept && undone && !copiesOf(d, "חלב").length && copiesOf(d, "לחם").length === 1;
  });
  t("רשימה כללית — שם חדש עובר לכל העותקים, בלי לדרוס מוצר אחר", function () {
    var d = familyOf(["חלב", "לחם"]); applyOps(d, addOps(d, "b", { name: "חלב" }, "me")); applyOps(d, addOps(d, "b", { name: "לחם" }, "me"));
    applyOps(d, deleteListOps(d, "b")); var x = rowOf(d, itemId("a", "חלב")), ops = editOps(d, x, Object.assign({}, x, { name: "חלב עיזים" })), back = invertOps(d, ops), was = JSON.stringify(Object.keys(d.items).sort());
    applyOps(d, ops); var ok = !copiesOf(d, "חלב").length && copiesOf(d, "חלב עיזים").length === 2 && copiesOf(d, "לחם").length === 2;
    applyOps(d, back); return ok && JSON.stringify(Object.keys(d.items).sort()) === was;
  });
  t("ייבוא — קובץ של מוצרים בלבד נכנס בלי רשימה, ולא נוגע במה שיש", function () {
    var d = familyOf(["חלב"]), was = JSON.stringify(d.items), found = readLists(JSON.stringify([{ name: "חלב", category: "אחר" }, { name: "סויה", category: "מזווה", note: "כהה" }, { name: "עגבניות", category: "אחר" }]), "x");
    var ops = importOps(d, found, "me", "g", { "עגבניות": "ירקות ופירות" }); applyOps(d, ops);
    var g = generalItems(d), by = function (n) { return g.filter(function (x) { return x.name === n; })[0]; };
    return found.length === 1 && !found[0].name && g.length === 2 && by("סויה").note === "כהה" && by("סויה").cat === "מזווה" && by("עגבניות").cat === "ירקות ופירות" && Object.keys(d.lists).length === 2 && JSON.stringify({ a: d.items[itemId("a", "חלב")] }) === JSON.stringify({ a: Object.values(JSON.parse(was))[0] });
  });
  t("ייבוא — לימון ולימונים נראים דומים, תפוח ותפוחי אדמה לא", function () {
    return looseKey("לימון") === looseKey("לימונים") && looseKey("בננה") === looseKey("בננות") && looseKey("תפוח") !== looseKey("תפוחי אדמה") && looseKey("שום") !== looseKey("שומשום");
  });
  t("קניות קודמות — החזרת קנייה שלמה מדלגת על מה שברשימה ועל מה שבעגלה עכשיו", function () {
    var d = familyOf(["חלב", "לחם", "גזר"]), id = function (n) { return itemId("a", n); };
    applyOps(d, tapOps(rowOf(d, id("לחם")), "me", NOW)); applyOps(d, tapOps(rowOf(d, id("גזר")), "me", NOW - 2 * CART_MS));
    var ops = addManyOps(d, "a", [{ name: "חלב" }, { name: "לחם" }, { name: "גזר" }, { name: "ביצים", qty: 2 }, { name: "ביצים" }], "me", NOW);
    applyOps(d, ops);
    return ops.length === 2 && d.items[id("לחם")].boughtAt === NOW && d.items[id("גזר")].boughtAt === 0 && d.items[id("ביצים")].qty === 2;
  });
  t("מחלקה שלנו — שתייה מושכת אליה את מה שחיכה באחר, וגם מוצרים חדשים", function () {
    var d = familyOf(["מיץ תפוזים", "אורז", "חלב"]); applyOps(d, addDeptOps(d, "שתייה"));
    applyOps(d, addOps(d, "a", { name: "סודה" }, "me"));
    var cat = function (n) { return d.items[itemId("a", n)].cat; }, order = deptOrder(d, d.lists.a);
    return cat("מיץ תפוזים") === "שתייה" && cat("סודה") === "שתייה" && cat("אורז") === "אחר" && cat("חלב") === "מוצרי חלב" && order[order.length - 1] === "אחר" && order[order.length - 2] === "שתייה" && deptOf(d, "חלבה") === "אחר";
  });
  t("מחלקה שלנו — שם אחר עובר למוצרים ולסדר, ביטול מחזיר, ומחיקה לא מוחקת מוצרים", function () {
    var d = familyOf(["נרות", "לחם"]); applyOps(d, addDeptOps(d, "חגים"));
    applyOps(d, [{ col: "items", id: itemId("a", "נרות"), patch: { cat: "חגים" } }]); applyOps(d, moveDeptOps(d, "a", "חגים", DEPT_NAMES[0], false));
    var ops = renameDeptOps(d, "חגים", "חג"), back = invertOps(d, ops), was = JSON.stringify(d);
    applyOps(d, ops); var renamed = viewOf(d, "a", NOW).groups[0].dept === "חג" && ownDepts(d).join() === "חג";
    applyOps(d, back); if (d.family.home.was === null) delete d.family.home.was; /* a field that was not there comes back empty */
    var undone = JSON.stringify(d) === was;
    applyOps(d, deleteDeptOps(d, "חגים"));
    return renamed && undone && d.items[itemId("a", "נרות")].cat === "ניקיון ובית" && !ownDepts(d).length && deptOrder(d, d.lists.a).indexOf("חגים") < 0;
  });
  t("מחלקה שלנו — יבשים נפרדת ממזווה, ומה שהעברתם ביד נשאר במקומו", function () {
    var d = familyOf(["אורז", "קמח", "קטשופ"]), cat = function (n) { return d.items[itemId("a", n)].cat; };
    applyOps(d, addDeptOps(d, "מזווה")); var together = cat("אורז") === "מזווה" && cat("קטשופ") === "מזווה";
    applyOps(d, [{ col: "items", id: itemId("a", "קמח"), patch: { cat: "אחר" } }]); applyOps(d, addDeptOps(d, "יבשים"));
    return together && cat("אורז") === "יבשים" && cat("קטשופ") === "מזווה" && cat("קמח") === "אחר" && deptOf(d, "פסטה") === "יבשים" && deptOf(d, "קפה") === "מזווה" &&
      ownDeptFor(["יבשים", "חטיפים ומתוקים"], "סוכריות") === "חטיפים ומתוקים" && ownDeptFor(["מזווה ויבשים"], "שמן") === "מזווה ויבשים";
  });
  t("מחלקה מובנית — שינוי שם: סדר, מוצרים, ניחוש, ציור וביטול", function () {
    var d = familyOf(["מלפפון", "חלב", "אורז"]), before = JSON.stringify(d), cat = function (n) { return d.items[itemId("a", n)].cat; };
    d.lists.a.depts = ["מוצרי חלב", "ירקות ופירות"]; before = JSON.stringify(d.items) + JSON.stringify(d.lists);
    var ops = renameDeptOps(d, "ירקות ופירות", "ירק"), back = invertOps(d, ops); applyOps(d, ops);
    var ok = cat("מלפפון") === "ירק" && deptOf(d, "גזר") === "ירק" && deptOf(d, "גזר", "ירקות ופירות") === "ירק" && deptOrder(d, d.lists.a)[1] === "ירק" && deptNames(d)[0] === "ירק" && deptNames(d).indexOf("ירקות ופירות") < 0 &&
      knownDept(d, "ירקות ופירות") === "ירק" && ownDepts(d).indexOf("ירק") > -1 && deptNames(d).length === deptNames(familyOf([])).length && deptsToAdd(d).indexOf("ירקות ופירות") < 0;
    applyOps(d, renameDeptOps(d, "ירק", "ירקות")); ok = ok && deptOf(d, "גזר") === "ירקות" && cat("מלפפון") === "ירקות" && d.family.home.was["ירקות"] === "ירקות ופירות";
    applyOps(d, renameDeptOps(d, "ירקות", "ירקות ופירות")); ok = ok && !ownDepts(d).length && !d.family.home.gone.length && deptOf(d, "גזר") === "ירקות ופירות";
    applyOps(d, ops); applyOps(d, back);
    return ok && JSON.stringify(d.items) + JSON.stringify(d.lists) === before && deptNames(d).join() === deptNames(familyOf([])).join();
  });
  t("מחלקה מובנית — מחיקה: המוצרים עוברים, לא מנחשים אותה, והיא יכולה לחזור", function () {
    var d = familyOf(["מלפפון", "אורז"]), cat = function (n) { return d.items[itemId("a", n)].cat; };
    applyOps(d, deleteDeptOps(d, "ירקות ופירות"));
    var ok = cat("מלפפון") === "אחר" && deptOf(d, "גזר", "ירקות ופירות") === "אחר" && knownDept(d, "ירקות ופירות") === "אחר" && deptNames(d).indexOf("ירקות ופירות") < 0 && suggest(d, [], "a", "גזר", 3)[0].cat === "אחר" && deptsToAdd(d)[0] === "ירקות ופירות";
    var file = readLists(JSON.stringify({ lists: [{ name: "חדשה", items: [{ name: "כרוב", category: "ירקות ופירות" }] }] }), "");
    ok = ok && missingDepts(d, file).join() === "ירקות ופירות";
    applyOps(d, addDeptOps(d, "ירקות ופירות")); ok = ok && cat("מלפפון") === "ירקות ופירות" && deptOf(d, "גזר") === "ירקות ופירות" && !ownDepts(d).length;
    applyOps(d, renameDeptOps(d, "ירקות ופירות", "ירק")); applyOps(d, deleteDeptOps(d, "ירק"));
    ok = ok && deptNames(d).indexOf("ירק") < 0 && deptOf(d, "גזר") === "אחר" && deptsToAdd(d)[0] === "ירקות ופירות";
    applyOps(d, addDeptOps(d, "שתייה")); applyOps(d, renameDeptOps(d, "שתייה", "בקבוקים"));
    return ok && deptOf(d, "קולה") === "בקבוקים" && deptsToAdd(d).indexOf("שתייה") < 0;
  });
  t("everything goes back on the list at once, what came off and what was bought before; undo puts each where it was", function () {
    var d = familyOf(["חלב", "לחם", "גזר", "ביצים"]), l = Object.keys(d.lists)[0], day = 86400000, old = NOW - 9 * day;
    Object.keys(d.items).slice(0, 2).forEach(function (id) { applyOps(d, tapOps(rowOf(d, id), "a", old)); });
    applyOps(d, finishOps(d, l, old)); applyOps(d, takeOffOps(rowOf(d, Object.keys(d.items)[3]), "a", NOW - day));
    var before = JSON.stringify(d), v = viewOf(d, l, NOW), ops = returnAllOps(d, l, "a", NOW, true), back = invertOps(d, ops);
    applyOps(d, ops);
    var after = viewOf(d, l, NOW); applyOps(d, back);
    return v.past.length === 2 && v.off.length === 1 && v.need.length === 1 && returnAllOps(d, l, "a", NOW).length === 1 && after.need.length === 4 && !after.past.length && !after.off.length && ops.every(function (o) { return o.col === "items"; }) && JSON.stringify(d) === before;
  });
  t("what was cleared and finished without buying, or deleted from the list, comes back too, also next to other products; undo works", function () {
    var d = familyOf(["כמון", "פפריקה", "סומק"]), l = Object.keys(d.lists)[0], ids = Object.keys(d.items);
    applyOps(d, editOps(d, rowOf(d, ids[0]), Object.assign(rowOf(d, ids[0]), { qty: 3 })));
    applyOps(d, clearOps(d, l, "a", NOW)); applyOps(d, forgetOps(d, rowOf(d, ids[2]))); applyOps(d, finishOps(d, l, NOW));
    applyOps(d, addOps(d, l, { name: "קינמון" }, "a"));
    var lost = !viewOf(d, l, NOW).off.length && !viewOf(d, l, NOW).past.length && droppedFrom(d, l).length === 3, before = JSON.stringify(d), ops = returnAllOps(d, l, "a", NOW, true), back = invertOps(d, ops);
    applyOps(d, ops);
    var after = viewOf(d, l, NOW).need, qty = d.items[ids[0]].qty, none = droppedFrom(d, l).length === 0 && worksOffline(ops); applyOps(d, back);
    return lost && after.length === 4 && qty === 3 && none && JSON.stringify(d) === before && !worksOffline([{ col: "lists", id: l, patch: { name: "x" } }]);
  });
  t("a department's symbol: picked by the family, kept by a new name and by a backup, gone with the department", function () {
    var d = familyOf(["חלב"]);
    applyOps(d, addDeptOps(d, "תבלינים")); applyOps(d, addDeptOps(d, "דברים"));
    var guessed = deptSymbol(d, "תבלינים") === "spices" && deptSymbol(d, "דברים") === "tag" && deptSymbol(d, "מוצרי חלב") === "dairy" && deptSymbol(d, "אחר") === "bags";
    applyOps(d, deptSymbolOps(d, "דברים", "tools")); applyOps(d, deptSymbolOps(d, "מוצרי חלב", "leaf")); applyOps(d, renameDeptOps(d, "דברים", "עבודה"));
    var kept = deptSymbol(d, "עבודה") === "tools" && !("דברים" in d.family.home.art);
    var file = readListsBackup({ familyLists: JSON.parse(JSON.stringify(listsBackup(d, [], {}, NOW))) }), again = emptyFamily(); applyOps(again, restorePlan(again, file, []).ops);
    applyOps(d, deleteDeptOps(d, "עבודה"));
    return guessed && kept && deptSymbol(again, "עבודה") === "tools" && deptSymbol(again, "מוצרי חלב") === "leaf" && !("עבודה" in d.family.home.art);
  });
  t("a list's drawing: guessed from its name and shop until someone picks one, kept by a backup, no shop's name is overruled", function () {
    var d = emptyFamily(), n = function (name, stores) { return symbolOf({ name: name, stores: stores || [] }); };
    var guessed = n("סופר") === "basket" && n("רשימת סילבסטר") === "party" && n("חנות אסיאתית") === "asian" && n("סופר-פארם") === "care" && n("איקאה מתנות") === "home" && n("KSP") === "tech" && n("דברים", ["איקאה"]) === "home";
    applyOps(d, newListOps(d, "a", "סופר", [], "gift").concat(newListOps(emptyFamily(), "b", "לחם", [])));
    var file = readListsBackup({ familyLists: JSON.parse(JSON.stringify(listsBackup(d, [], {}, NOW))) }), again = emptyFamily(); applyOps(again, restorePlan(again, file, []).ops);
    return guessed && symbolOf(d.lists.a) === "gift" && !("icon" in d.lists.b) && symbolOf(d.lists.b) === "bakery" && again.lists.a.icon === "gift" && !("icon" in again.lists.b) &&
      symbolOf({ name: "סופר", stores: [], icon: "from-a-newer-version" }) === "basket" && SYMBOLS.every(function (x) { return !!symbolArt(x.id); });
  });
  t("גיבוי — הרשימות חוזרות במלואן למשפחה ריקה, והקובץ עדיין נקרא כקובץ מחירים", function () {
    var d = familyOf(["מלפפון", "אורז"]), pic = "data:image/webp;base64,AAAA", b = itemId("b", "קולה");
    applyOps(d, renameDeptOps(d, "ירקות ופירות", "ירק")); applyOps(d, addDeptOps(d, "שתייה")); applyOps(d, addOps(d, "b", { name: "קולה", cat: "שתייה", note: "זירו" }, "me")); applyOps(d, setPhotoOps(rowOf(d, b), "p1", pic, pic));
    var bought = [{ list: "a", name: "אורז", cat: "אחר", qty: 1, unit: "יח׳", by: "me", at: NOW }];
    var file = JSON.parse(JSON.stringify(Object.assign({ version: SCHEMA_VERSION, products: [product("חלב", [["רמי לוי", 5]])] }, { familyLists: listsBackup(d, bought, { p1: pic }, NOW) })));
    var saved = readListsBackup(file), empty = emptyFamily(), plan = restorePlan(empty, saved, []); applyOps(empty, plan.ops);
    var same = Object.keys(d.items).every(function (id) { var x = d.items[id], y = empty.items[id]; return y && ["name", "cat", "qty", "unit", "note", "boughtAt", "times", "photo", "thumb"].every(function (k) { return y[k] === x[k] || !y[k] && !x[k]; }); });
    return !validateImport(JSON.stringify(file)).error && !file.familyLists.emails && JSON.stringify(file).indexOf("emails") < 0 && same && plan.items === 3 && plan.lists.length === 2 && deptNames(empty).join() === deptNames(d).join() &&
      plan.ops.some(function (o) { return o.col === "photos" && o.id === "p1"; }) && plan.ops.some(function (o) { return o.col === "purchases"; }) && restorePlan(empty, saved, bought).ops.length === 0;
  });
  t("גיבוי — מחזיר רק מה שחסר: שינויים חדשים נשארים, ורשימה עם אותו שם לא נוצרת פעמיים", function () {
    var d = familyOf(["חלב", "לחם"]), saved = readListsBackup({ familyLists: JSON.parse(JSON.stringify(listsBackup(d, [], {}, NOW))) });
    var x = rowOf(d, itemId("a", "חלב")); applyOps(d, editOps(d, x, Object.assign({}, x, { qty: 7, note: "חדש" }))); applyOps(d, removeOps(rowOf(d, itemId("a", "לחם")))); applyOps(d, addOps(d, "a", { name: "גזר" }, "me"));
    applyOps(d, deleteListOps(d, "b")); applyOps(d, newListOps(d, "z", "פארם", []));
    var before = JSON.stringify(d), plan = restorePlan(d, saved, []), back = invertOps(d, plan.ops); applyOps(d, plan.ops);
    var ok = plan.items === 1 && !plan.lists.length && d.items[itemId("a", "חלב")].qty === 7 && d.items[itemId("a", "חלב")].note === "חדש" && !!d.items[itemId("a", "לחם")] && !!d.items[itemId("a", "גזר")] && !d.lists.b;
    applyOps(d, back);
    return ok && JSON.stringify(d) === before && readListsBackup({ products: [] }) === null && readListsBackup({ familyLists: { format: 9, lists: {}, items: {} } }) === null;
  });
  t("ייבוא — מחלקות שחסרות נוצרות לבד, וכמות ויחידה נקראות", function () {
    var d = familyOf(["מיץ"]), item = function (n, c, more) { return Object.assign({ name: n, category: c }, more); };
    var found = readLists(JSON.stringify({ lists: [{ name: "חדשה", items: [item("סלמון מעושן", "מעדניה", { quantity: 2, unit: "אריזות" }), item("קולה", "שתייה"), item("חלב", "חלב"), item("נר", "Uncategorized"), item("עוף", "עוף")] }] }), "");
    var missing = missingDepts(d, found).join(), ops = importOps(d, found, "me", "n"), back = invertOps(d, ops), was = JSON.stringify(d.items);
    applyOps(d, ops); var x = d.items[itemId("n0", "סלמון מעושן")], again = importOps(d, found, "me", "m").length;
    var good = missing === "מעדניה,שתייה" && ownDepts(d).join() === missing && x.cat === "מעדניה" && x.qty === 2 && x.unit === "אריזות" && d.items[itemId("a", "מיץ")].cat === "שתייה" && !again;
    applyOps(d, back); return good && !ownDepts(d).length && JSON.stringify(d.items) === was;
  });
  t("נתוני בדיקה — מוצעים בתצוגה המקדימה, ולא בכתובת של המשפחה", function () {
    return !offersDemo("market-vault.vercel.app") && offersDemo("market-vault-git-family-lists-aviente.vercel.app");
  });
  t("תמונה — עוברת עם המוצר לרשימה אחרת ולשם חדש, וביטול ההוספה מחזיר למצב הקודם", function () {
    var d = familyOf(["חלב"]), x = rowOf(d, itemId("a", "חלב")), ops = setPhotoOps(x, "p1", "full", "tiny"), back = invertOps(d, ops);
    applyOps(d, ops); applyOps(d, addOps(d, "b", suggest(d, [], "b", "חלב", 5)[0], "me"));
    var other = d.items[itemId("b", "חלב")], shared = other.photo === "p1" && other.thumb === "tiny" && photosIn(d).join() === "p1";
    applyOps(d, removePhotoOps(rowOf(d, itemId("b", "חלב")))); applyOps(d, editOps(d, rowOf(d, itemId("a", "חלב")), Object.assign({}, rowOf(d, itemId("a", "חלב")), { name: "חלב 3%" })));
    var kept = d.items[itemId("a", "חלב 3%")].photo === "p1";
    return shared && kept && back.some(function (o) { return o.col === "photos" && o.del; }) && back.some(function (o) { return o.col === "items" && !o.patch.photo; });
  });
  t("ייבוא — רשימות מקובץ, עם כמות בסוגריים ומוצרים שכבר נקנו", function () {
    var file = JSON.stringify({ categories: [{ id: "c1", name: "Dairy" }], lists: [{ name: "סופר", items: [{ name: "חלב (2)", categoryId: "c1" }, { name: "לחם", crossedOff: true }] }] });
    var r = readLists(file, "x"), d = familyOf(["חלב"]), ops = importOps(d, r, "me", "n");
    applyOps(d, ops);
    var bread = d.items[itemId("a", "לחם")];
    return r.length === 1 && r[0].items[0].qty === 2 && Object.keys(d.lists).length === 2 && itemsIn(d, "a").length === 2 && stageOf(bread, NOW) === "past" && importOps(d, r, "me", "n").length === 0;
  });
  t("ייבוא — טקסט רגיל, מוצר בכל שורה", function () {
    var r = readLists("תפוחים (3)\n\n- לחם\n", "מיובא");
    return r.length === 1 && r[0].name === "מיובא" && r[0].items.map(function (x) { return x.name + x.qty; }).join() === "תפוחים3,לחם1" && readLists("", "x").length === 0;
  });
  return T;
}
var NOW = 1798100000000;
/* two lists; the names go on the first */
function familyOf(names) {
  var d = emptyFamily();
  applyOps(d, newListOps(d, "a", "סופר", [])); applyOps(d, newListOps(d, "b", "פארם", []));
  names.forEach(function (n) { applyOps(d, addOps(d, "a", { name: n }, "me")); });
  return d;
}
/* run fn as if this were the family's data and these the saved prices */
function withData(d, products, fn) {
  var saved = [family.data, family.status, store.state];
  family.data = d; family.status = Object.keys(d.lists).length ? "ready" : "signedout"; store.state = { version: SCHEMA_VERSION, categories: [], stores: [], products: products };
  try { return fn(); } finally { family.data = saved[0]; family.status = saved[1]; store.state = saved[2]; }
}
function priceOf(name, category) { return { id: "p_" + name, name: name, category: category, defaultUnit: "g", notes: "", needed: false, entries: [] }; }
function rowOf(d, id) { return Object.assign({ id: id }, d.items[id]); }

/* run fn against temporary offers without disturbing the user's inputs */
function withCalc(offers, fn) {
  var saved = [compare.offers, compare.count];
  compare.offers = offers.map(function (o) {
    return { qty: o.qty == null ? "1" : String(o.qty), size: String(o.size), unit: o.unit, price: String(o.price),
      brand: o.brand || "", isSale: !!o.isSale, regular: o.regular == null ? "" : String(o.regular) };
  });
  while (compare.offers.length < 3) compare.offers.push(blankOffer());
  compare.count = offers.length;
  try { return fn(); } finally { compare.offers = saved[0]; compare.count = saved[1]; }
}

export function runSelfTest() {
  var results = selfTests().map(function (spec) {
    try { return { name: spec.name, ok: spec.fn() === true, note: "" }; }
    catch (e) { return { name: spec.name, ok: false, note: String(e && e.message || e) }; }
  });
  return { version: APP_VERSION, total: results.length, failed: results.filter(function (r) { return !r.ok; }).length, results: results };
}
