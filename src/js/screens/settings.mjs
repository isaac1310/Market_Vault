/* The family, its departments, bringing lists in, data health, backup, and
   tidying shops. */
import { APP_NAME, APP_VERSION } from "../version.mjs";
import { ageLabel, esc, shortDate, todayISO } from "../format.mjs";
import { SCHEMA_VERSION, mergeInto, normalizeState, validateImport } from "../schema.mjs";
import { KEY_BACKUP, backupOverdue, currentShop, lastExportDate, lsGet, lsSet, markExported, setCurrentShop, store } from "../store.mjs";
import { cleanName, closeNames, sameKey, sameName } from "../names.mjs";
import { applyPerKilo, catalogue, deptOfProduct, incompleteEntries, perKiloEntries, storeCounts, storeExists, storeKey, storeNames, view } from "../catalog.mjs";
import { artOf, copiesOf, deptNames, family, importOps, looseKey, nameKey, members, membersOps, missingDepts, nameOf, readLists } from "../family.mjs";
import { ask, askChoice, change, closeDialog, commit, commitShared, drawing, el, icon, openDialog, openSheet, promptText, render, say, setScreen, titleBar, toast } from "../ui.mjs";
import { OTHER_DEPT } from "../departments.mjs";
import { listsBackup, readListsBackup, restorePlan } from "../backup.mjs";
import { pricesJoined } from "../prices.mjs";
import { familyExtras, pastPurchases } from "../sync.mjs";
import { LOOKS, TEXT_SIZES, lookNow, setLook, setTextSize, textSize } from "../phone.mjs";
import { newShop } from "../pickers.mjs";
import { pricesTrash } from "./products.mjs";
import { openBin } from "./deleted.mjs";
import { startFillQueue } from "../forms.mjs";

export function settingsHead() { return titleBar("הגדרות"); }
/* ---------- the family ---------- */
function familyHtml() {
  if (family.status !== "ready") return '<section class="card"><div><h2>המשפחה</h2><p class="hint">כדי לשתף רשימות קניות נכנסים עם חשבון Google. בדיקת מחירים עובדת גם בלי.</p></div><button type="button" class="btn btn--full btn--primary" data-screen="stores">כניסה לרשימות</button></section>';
  return '<section class="card card--list"><div class="dept"><h2>המשפחה</h2><small>רואים את כל הרשימות</small></div>' + members().map(function (m, i) {
    var mine = m === family.me, inside = '<span class="face' + (i ? "" : " face--first") + '" aria-hidden="true">' + esc(nameOf(m).charAt(0).toUpperCase()) + '</span><span class="item__text">' + esc(nameOf(m)) + (mine ? " (החשבון הזה)" : "") + '<small dir="ltr">' + esc(m) + "</small></span>";
    return mine ? '<div class="item__main">' + inside + "</div>" : '<button type="button" class="item__main" data-act="member" data-m="' + esc(m) + '">' + inside + "</button>";
  }).join("") + '<button type="button" class="item__main is-link" data-act="member-add"><span class="dot dot--add">' + icon("plus") + '</span><span class="item__text">הוספת בן משפחה</span></button>' +
    '<button type="button" class="item__main" data-act="lists-in"><span class="item__text">ייבוא מוצרים<small>מ-OurGroceries, או רשימה שמדביקים</small></span></button></section>';
}
function addMember() {
  promptText("הוספת בן משפחה", "כתובת Gmail, בדיוק כמו בחשבון", "", function (v) {
    return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? "זו לא כתובת מלאה." : members().indexOf(v.toLowerCase()) > -1 ? "הכתובת כבר במשפחה." : null;
  }).then(function (v) { if (v) change("נוסף למשפחה: " + v.toLowerCase(), membersOps(members().concat(v.toLowerCase()))); });
}
function openMember(m) {
  openSheet(nameOf(m), [{ label: "הסרה מהמשפחה", danger: true, run: function () {
    ask("להסיר את " + nameOf(m) + "? הרשימות יישארו אצל כל השאר.", "הסרה", true).then(function (yes) { if (yes) change("הוסר: " + nameOf(m), membersOps(members().filter(function (x) { return x !== m; }))); });
  } }]);
}

/* ---------- lists from OurGroceries ---------- */
var incoming = [];
function openListsIn() { incoming = []; el("listsText").value = ""; el("listsGeneral").checked = false; previewLists(); openDialog(el("listsDlg")); }
function previewLists() {
  var text = el("listsText").value;
  incoming = text.trim() ? readLists(text, "OurGroceries") : [];
  if (el("listsGeneral").checked) incoming.forEach(function (l) { l.name = ""; });
  /* one that looks like another word for a product they have is left for a person to add */
  var have = {}, near = [], asNew = [], names = {}, known = catalogue().map(function (r) { return r.name; }), here = {};
  known.forEach(function (n) { here[sameKey(n)] = 1; });
  incoming.forEach(function (l) { l.items.forEach(function (p) { var k = sameKey(p.name); p.name = names[k] = names[k] || sameName(known, p.name) || cleanName(p.name); }); });
  catalogue().forEach(function (r) { (have[looseKey(r.name)] = have[looseKey(r.name)] || []).push(r.name); });
  incoming.forEach(function (l) {
    if (l.name) { l.items.forEach(function (p) { var c = here[sameKey(p.name)] ? [] : closeNames(known, p.name); if (c.length) asNew.push(p.name + " (יש " + c[0] + ")"); }); return; }
    l.items = l.items.filter(function (p) {
      var like = have[looseKey(p.name)];
      if (!like || like.some(function (n) { return nameKey(n) === nameKey(p.name); })) return true;
      near.push(p.name + " (יש " + like[0] + ")"); return false;
    });
    l.items = l.items.filter(function (p) { return !copiesOf(family.data, p.name).length; });
  });
  var fresh = missingDepts(family.data, incoming), n = incoming.reduce(function (s, l) { return s + l.items.length; }, 0);
  el("listsPreview").innerHTML = incoming.length ? "<h3>" + n + " מוצרים</h3>" + incoming.map(function (l) { return '<div class="row"><span class="row__text">' + (esc(l.name) || "לכל המוצרים, בלי רשימה") + '</span><span class="hint num">' + l.items.length + "</span></div>"; }).join("") +
    (fresh.length ? '<p class="hint">' + (fresh.length === 1 ? "תיווצר גם מחלקה חדשה: " : "ייווצרו גם מחלקות חדשות: ") + esc(fresh.join(", ")) + "</p>" : "") + (near.length ? '<p class="hint" id="listsNear">דומים למוצרים שכבר יש, ולכן לא יתווספו: ' + esc(near.join(", ")) + "</p>" : "") + (asNew.length ? '<p class="hint" id="listsClose">יתווספו כמוצרים חדשים, אף שיש שם דומה: ' + esc(asNew.join(", ")) + "</p>" : "") : text.trim() ? '<p class="err">לא מצאנו כאן רשימות.</p>' : "";
  el("listsApply").disabled = !n;
}
function applyListsIn() {
  var priced = {};
  store.state.products.forEach(function (p) { priced[nameKey(p.name)] = deptOfProduct(p); });
  var general = incoming.every(function (l) { return !l.name; }), ops = importOps(family.data, incoming, family.me, "g" + Date.now().toString(36) + "_", priced);
  closeDialog(el("listsDlg"));
  if (!ops.length) { say("כל המוצרים האלה כבר קיימים."); return; }
  if (change(general ? "המוצרים נוספו" : "הרשימות נוספו", ops)) setScreen(general ? "products" : "stores");
}

/* ---------- this phone's text size, and the family's departments ---------- */
function textSizeHtml() {
  return '<section class="card"><div><h2 id="textTitle">גודל הטקסט</h2><p class="hint">בטלפון הזה, ברשימות ובהגדרות. בבדיקת המחיר הגודל קבוע.</p></div><div class="segs segs--card" role="group" aria-labelledby="textTitle">' + TEXT_SIZES.map(function (t, i) {
    return '<button type="button" id="text_' + t.id + '" data-act="text-size" data-n="' + t.id + '" aria-pressed="' + (textSize() === t.id) + '" style="font-size:' + (14 + i * 2) + 'px">' + t.label + "</button>";
  }).join("") + "</div></section>";
}
function lookHtml() {
  return '<section class="card"><div><h2 id="lookTitle">צבעים</h2><p class="hint">בטלפון הזה בלבד. כל אחד במשפחה בוחר לעצמו.</p></div><div class="segs segs--card segs--looks" role="group" aria-labelledby="lookTitle">' + LOOKS.map(function (l) {
    return '<button type="button" id="look_' + l.id + '" data-act="look" data-n="' + l.id + '" aria-pressed="' + (lookNow() === l.id) + '"><span class="swatch" data-look="' + l.id + '" aria-hidden="true"><i></i><i></i><i></i></span>' + l.label + "</button>";
  }).join("") + "</div></section>";
}
function deptsHtml() {
  var all = deptNames(family.data);
  return '<details class="card" data-keep="depts"' + (expanded.depts ? " open" : "") + "><summary>מחלקות (" + all.length + ')</summary><p class="hint">משותפות לכל המשפחה. לוחצים על מחלקה כדי לשנות שם או סמל, או למחוק.</p><div class="rows" id="deptRows">' + all.map(function (d) {
    var inside = drawing(artOf(d)) + '<span class="row__text">' + esc(d) + "</span>";
    return '<button type="button" class="row" data-act="' + (d === OTHER_DEPT ? "dept-symbol" : "dept-own") + '" data-n="' + esc(d) + '">' + inside + '<small class="row__edit">' + (d === OTHER_DEPT ? "סמל" : "שינוי") + "</small></button>";
  }).join("") + '</div><button type="button" class="btn btn--full" id="deptAdd" data-act="dept-add">הוספה</button></details>';
}

var expanded = {};
export function drawSettings() {
  var missing = incompleteEntries().length, kilo = perKiloEntries().length, last = lastExportDate(), html = familyHtml() + lookHtml() + textSizeHtml();
  if (missing) html += '<section class="card"><div><h2>' + (missing === 1 ? "מחיר אחד לא משתתף בהשוואה" : missing + " מחירים לא משתתפים בהשוואה") + '</h2><p class="hint">חסר להם גודל אריזה, ולכן אי אפשר לדעת מה באמת זול.</p></div>' +
    (kilo ? '<button type="button" class="btn btn--primary btn--full" data-act="per-kilo">' + (kilo === 1 ? "מחיר אחד רשום" : kilo + " מהם רשומים") + " ״לקילו״. להשלים אותם</button>" : "") +
    '<button type="button" class="btn btn--full' + (kilo ? "" : " btn--primary") + '" data-act="fill-queue">השלמה אחד אחד</button></section>';
  html += '<section class="card"><div><h2>גיבוי</h2><p class="hint">' + (pricesJoined() ? "המחירים משותפים למשפחה. עותק בקובץ שומר גם ממחיקה בטעות. " : "המחירים נמצאים רק במכשיר הזה. ") + (family.status === "ready" && family.kind !== "demo" ? "הקובץ שומר גם את הרשימות של המשפחה. " : "") + (last ? "הגיבוי האחרון: " + shortDate(last) + ", " + ageLabel(last) + "." : "עוד לא נשמר גיבוי.") + "</p></div>" +
    '<button type="button" class="btn btn--full' + (backupOverdue() ? " btn--primary" : "") + '" data-act="export">שמירת גיבוי לקובץ</button><button type="button" class="btn btn--full" data-act="import">טעינה מקובץ</button>' +
    (lsGet(KEY_BACKUP) ? '<button type="button" class="btn btn--full" data-act="restore">חזרה למצב שלפני הטעינה האחרונה</button>' : "") + "</section>";
  if (family.status === "ready") html += '<section class="card"><div><h2>נמחקו לאחרונה</h2><p class="hint">מוצרים, רשימות ומחירים שנמחקו ב-30 הימים האחרונים. לחיצה אחת מחזירה.</p></div><button type="button" class="btn btn--full" id="openBin" data-act="deleted-open">מה נמחק</button></section>' + deptsHtml();
  html += manage("shops", "חנויות", storeNames(), storeCounts(), "מחירים", "shop");
  if (family.status === "ready" || family.status === "denied") html += '<button type="button" class="btn btn--full" data-act="family-out">יציאה מהחשבון</button>';
  return html + '<p class="hint">' + (family.kind === "demo" ? "גרסת ניסיון: הרשימות הן נתוני בדיקה ונשמרות רק כאן." : "הרשימות מסתנכרנות בין הטלפונים דרך Google.") + (pricesJoined() ? " גם המחירים משותפים.<br>" : " המחירים נשארים בטלפון הזה.<br>") + "<bdi>" + APP_NAME + '</bdi> <span class="num">' + APP_VERSION + "</span>, מבנה נתונים " + SCHEMA_VERSION + "</p>";
}
function manage(id, title, names, counts, noun, kind) {
  return '<details class="card" data-keep="' + id + '"' + (expanded[id] ? " open" : "") + "><summary>" + title + " (" + names.length + ')</summary><div class="rows">' + names.map(function (n) {
    return '<button type="button" class="row" data-act="' + kind + '-edit" data-n="' + esc(n) + '"><span class="row__text">' + esc(n) + '</span><span class="hint num">' + (counts[n] || 0) + " " + noun + "</span></button>";
  }).join("") + '</div><button type="button" class="btn btn--full" data-act="' + kind + '-add">הוספה</button></details>';
}

/* ---------- shops: rename, merge, delete ---------- */
function moveShop(from, to) {
  store.state.products.forEach(function (p) { p.entries.forEach(function (e) { if (storeKey(e.storeName) === from) e.storeName = to; }); });
  store.state.stores = store.state.stores.filter(function (s) { return s !== from; });
  if (!storeExists(to)) store.state.stores.push(to);
  store.state.stores.sort();
  if (view.filter.store === from) view.filter.store = to;
  if (currentShop() === from) setCurrentShop(to);
}
function editName(name, k) {
  var others = k.names().filter(function (n) { return n !== name; }), items = [
    { label: "שינוי שם", run: function () {
      promptText("שינוי שם", "שם חדש", name, function (v) { return v.toLowerCase() !== name.toLowerCase() && k.exists(v) ? "השם כבר קיים. אפשר למזג במקום." : null; }).then(function (v) {
        if (v && v !== name) commit("השם שונה ל" + v, function () { k.move(name, v); });
      });
    } }];
  if (others.length) items.push({ label: "מיזוג לתוך…", run: function () {
    openSheet("למזג את " + name + " לתוך", others.map(function (to) { return { label: to, run: function () { commit(name + " מוזג לתוך " + to, function () { k.move(name, to); }); } }; }));
  } });
  items.push({ label: "מחיקה", danger: true, run: function () {
    ask(k.warning(name, k.counts()[name] || 0), "מחיקה", true).then(function (yes) { if (yes) commitShared("נמחק: " + name, function () { k.remove(name); }, k.trash(name)); });
  } });
  openSheet(name, items);
}
var SHOPS = { names: storeNames, counts: storeCounts, exists: storeExists, move: moveShop,
  warning: function (n, c) { return "למחוק את " + n + "?" + (c ? " יחד איתה יימחקו גם המחירים שנשמרו בה (" + c + ")" + (pricesJoined() ? ", אצל כל המשפחה." : ".") : ""); },
  trash: function (n) {
    function gone(e) { return storeKey(e.storeName) === n; }
    return pricesTrash("shop", n, store.state.products.filter(function (p) { return p.entries.some(gone); }).map(function (p) { return Object.assign({}, p, { entries: p.entries.filter(gone) }); }));
  },
  remove: function (n) {
    store.state.products.forEach(function (p) { p.entries = p.entries.filter(function (e) { return storeKey(e.storeName) !== n; }); });
    store.state.stores = store.state.stores.filter(function (s) { return s !== n; });
    if (view.filter.store === n) view.filter.store = "";
    if (currentShop() === n) setCurrentShop("");
  } };

/* ---------- backup ---------- */
function saveFile(content) {
  var a = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
  a.href = url; a.download = "famcart-" + todayISO() + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  markExported(); render();
}
var saving = false;
function exportFile() {
  if (saving) return;
  if (family.status !== "ready" || family.kind === "demo") { saveFile(store.state); return; }
  function pricesOnly() { saveFile(store.state); say("בקובץ נשמרו רק המחירים, כי לא הצלחנו לקרוא את כל הרשימות. כדאי לנסות שוב כשיש אינטרנט."); }
  if (!family.online) { pricesOnly(); return; }
  saving = true; toast("מכינים את הגיבוי…", null, 60000);
  familyExtras().then(function (more) {
    saveFile(Object.assign({}, store.state, { familyLists: listsBackup(family.data, more.purchases, more.photos, Date.now()) })); toast("הגיבוי נשמר: מחירים ורשימות");
  }).catch(function () { toast(""); pricesOnly(); }).then(function () { saving = false; });
}
function importFile(file) {
  file.text().then(function (text) {
    var r = validateImport(text), lists = null;
    try { lists = readListsBackup(JSON.parse(text)); } catch (e) { /* validateImport says what is wrong */ }
    if (r.error && !lists) { say("הקובץ לא נטען. " + r.error + " הנתונים הקיימים לא השתנו."); return; }
    if (!lists) { importPrices(r); return; }
    if (r.error) { importLists(lists); return; }
    askChoice("בקובץ יש מחירים וגם רשימות. מה לטעון ממנו?", [
      { label: pricesJoined() ? "את המחירים, לכל המשפחה" : "את המחירים, לטלפון הזה", value: "prices", cls: "btn--primary" }, { label: "את הרשימות, לכל המשפחה", value: "lists" }, { label: "ביטול", value: null }
    ]).then(function (what) { if (what === "prices") importPrices(r); else if (what === "lists") importLists(lists); });
  }, function () { say("לא הצלחנו לקרוא את הקובץ."); });
}
function importPrices(r) {
  askChoice("בקובץ יש " + r.data.products.length + " מוצרים. מה לעשות איתם?" + (pricesJoined() ? " המחירים משותפים, אז השינוי הוא אצל כל המשפחה." : ""), [
    { label: "להוסיף לקיימים", value: "merge", cls: "btn--primary" }, { label: "להחליף את הכל", value: "replace", cls: "btn--danger" }, { label: "ביטול", value: null }
  ]).then(function (mode) {
    if (!mode) return;
    if (!lsSet(KEY_BACKUP, JSON.stringify(store.state))) { say("אין מקום לשמור עותק של המצב הנוכחי, ולכן הקובץ לא נטען."); return; }
    commit("הקובץ נטען", function () { store.state = mode === "replace" ? r.data : mergeInto(store.state, r.data); });
  });
}
/* only what is missing comes back; see backup.mjs */
function importLists(saved) {
  if (family.status !== "ready") { say("כדי להחזיר רשימות נכנסים קודם לחשבון, במסך הקניות."); return; }
  if (!family.online) { say("אין חיבור לאינטרנט, ולכן אי אפשר להחזיר עכשיו רשימות."); return; }
  pastPurchases(1).then(function (bought) {
    var plan = restorePlan(family.data, saved, bought), what = [];
    if (!plan.ops.length) { say("כל מה שבגיבוי כבר נמצא ברשימות."); return; }
    if (plan.lists.length) what.push((plan.lists.length === 1 ? "הרשימה " : plan.lists.length + " רשימות: ") + plan.lists.join(", "));
    if (plan.items) what.push(plan.items === 1 ? "מוצר אחד" : plan.items + " מוצרים");
    if (plan.depts.length) what.push((plan.depts.length === 1 ? "המחלקה " : plan.depts.length + " מחלקות: ") + plan.depts.join(", "));
    if (!what.length) what.push("קניות קודמות שחסרות");
    var from = saved.savedAt ? new Date(saved.savedAt) : null;
    ask((from ? "הגיבוי מ-" + shortDate(from.getFullYear() + "-" + String(from.getMonth() + 1).padStart(2, "0") + "-" + String(from.getDate()).padStart(2, "0")) + ". " : "") + "יחזרו לכל המשפחה: " + what.join("; ") + ". מה שנמחק מאז הגיבוי יחזור, ומה שקיים היום לא ישתנה.", "החזרה").then(function (yes) {
      /* worked out again: someone may have added things meanwhile */
      if (yes && change("הרשימות הוחזרו מהגיבוי", restorePlan(family.data, saved, bought).ops)) render();
    });
  }, function () { say("לא הצלחנו לקרוא את הרשימות של היום, ולכן שום דבר לא השתנה."); });
}
function restore() {
  ask("לחזור למצב שלפני הטעינה האחרונה? השינויים שנעשו מאז יוחלפו" + (pricesJoined() ? ", אצל כל המשפחה." : "."), "חזרה", true).then(function (yes) {
    if (!yes) return;
    var old;
    try { old = normalizeState(JSON.parse(lsGet(KEY_BACKUP))); } catch (e) { say("העותק פגום ואי אפשר לטעון אותו."); return; }
    commit("המצב הקודם שוחזר", function () { store.state = old; });
  });
}

export var settingsActions = {
  "deleted-open": function () { openBin(); setScreen("deleted"); },
  look: function (d) { setLook(d.n); render(); },
  "text-size": function (d) { setTextSize(d.n); render(); },
  "member-add": addMember, member: function (d) { openMember(d.m); }, "lists-in": openListsIn, "lists-file": function () { el("listsFile").click(); },
  "fill-queue": startFillQueue,
  "per-kilo": function () {
    var list = perKiloEntries();
    var names = list.slice(0, 4).map(function (x) { return x.product.name + " ₪" + x.entry.history[x.entry.history.length - 1].price; }).join(", ");
    ask("בהערה של " + list.length + " מחירים כתוב ״לקילו״, למשל: " + names + ". לסמן אותם כמחיר לקילו אחד?", "סימון").then(function (yes) {
      if (yes) commit(list.length + " מחירים הושלמו", function () { applyPerKilo(list); });
    });
  },
  "export": exportFile,
  "import": function () { el("importFile").click(); },
  restore: restore,
  "note-close": function () { store.note = ""; render(); },
  "shop-add": newShop,
  "shop-edit": function (d) { editName(d.n, SHOPS); }
};
export function wireSettings() {
  el("listsText").addEventListener("input", previewLists);
  /* a file of hundreds of lines freezes the phone when the browser pastes it */
  el("listsText").addEventListener("paste", function (ev) {
    var text = ev.clipboardData && ev.clipboardData.getData("text/plain");
    if (!text || this.value) return;
    ev.preventDefault(); this.value = text; previewLists();
  });
  el("listsGeneral").addEventListener("change", previewLists);
  el("listsApply").addEventListener("click", applyListsIn);
  el("listsFile").addEventListener("change", function () {
    if (this.files[0]) this.files[0].text().then(function (t) { el("listsText").value = t; previewLists(); }, function () { say("לא הצלחנו לקרוא את הקובץ."); });
    this.value = "";
  });
  el("importFile").addEventListener("change", function () { if (this.files[0]) importFile(this.files[0]); this.value = ""; });
  document.addEventListener("toggle", function (ev) { if (ev.target.dataset && ev.target.dataset.keep) expanded[ev.target.dataset.keep] = ev.target.open; }, true);
}
