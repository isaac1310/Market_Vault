/* The product, price and paste forms, and the queue that fills in missing packs. */
import { UNITS, cur, isMeasured } from "./units.mjs";
import { esc, num, shortDate, todayISO, uid } from "./format.mjs";
import { currentShop, store } from "./store.mjs";
import { filterHidesProduct, incompleteEntries, productNameTaken, view } from "./catalog.mjs";
import { adoptBasis } from "./pricing.mjs";
import { PASTE_PROMPT, parseProductPaste } from "./paste.mjs";
import { closeDialog, commit, el, openDialog, render, say } from "./ui.mjs";

/* ---------- product ---------- */
var editing = null;
export function openProduct(p) {
  editing = p || null;
  el("productDlgTitle").textContent = p ? "עריכת מוצר" : "מוצר חדש";
  el("pName").value = p ? p.name : "";
  el("pCat").value = p ? p.category : view.filter.cat;
  el("pUnit").value = p ? p.defaultUnit : "g";
  el("pNotes").value = p ? p.notes : "";
  el("pErr").textContent = "";
  openDialog(el("productDlg"));
  el("pName").focus();
}
function submitProduct(ev) {
  ev.preventDefault();
  var name = el("pName").value.trim();
  var problem = !name ? "צריך למלא שם מוצר." : productNameTaken(name, editing && editing.id) ? "כבר יש מוצר בשם הזה." : "";
  el("pErr").textContent = problem;
  if (problem) { el("pName").focus(); return; }
  var data = { name: name, category: el("pCat").value.trim(), defaultUnit: el("pUnit").value, notes: el("pNotes").value.trim() };
  var p = editing;
  closeDialog(el("productDlg"));
  commit(p ? "המוצר עודכן" : "", function () {
    if (p) Object.assign(p, data);
    else { p = Object.assign({ id: uid("p"), migratedFrom: null, needed: false, entries: [] }, data); store.state.products.unshift(p); }
    /* follow a product that moved out of the current filter; a vanished card reads as a lost edit */
    if (filterHidesProduct(p)) { view.filter.cat = ""; view.filter.store = ""; }
  });
  if (!editing) openEntry("add", p);
}

/* ---------- price ---------- */
var ctx = null, queue = null;
export function openEntry(mode, product, entry) {
  ctx = { mode: mode, product: product, entry: entry || null };
  var s = entry ? cur(entry) : null, fresh = mode === "update";
  el("entryDlgTitle").textContent = queue ? "השלמה " + (queue.idx + 1) + " מתוך " + queue.items.length
    : mode === "add" ? "מחיר חדש" : fresh ? "עדכון מחיר" : "עריכת מחיר";
  el("eContext").textContent = product.name + (queue && entry && entry.note ? " · " + entry.note : "") + (fresh ? " · המחיר הקודם ₪" + s.price.toFixed(2) + ", " + shortDate(s.date) : "");
  el("eStore").value = entry ? entry.storeName : currentShop();
  el("eSize").value = s && s.size != null ? s.size : "";
  el("eQty").value = s && s.qty != null ? s.qty : "";
  el("eUnit").value = s && s.unit ? s.unit : product.defaultUnit;
  el("ePrice").value = s && !fresh ? s.price : "";
  el("eSale").checked = !!(s && !fresh && s.isSale);
  el("eRegular").value = s && !fresh && s.regularPrice != null ? s.regularPrice : "";
  el("eRegWrap").hidden = !el("eSale").checked;
  el("eDate").value = s && !fresh ? s.date : todayISO();
  el("eNote").value = entry ? entry.note : "";
  el("eErr").textContent = "";
  el("eSkip").hidden = !queue;
  el("ePerKilo").hidden = !!(s && isMeasured(s));
  openDialog(el("entryDlg"), function () { queue = null; });
  el(queue ? "eSize" : fresh || el("eStore").value ? "ePrice" : "eStore").focus();
}
function readEntry() {
  function optional(id) { var v = el(id).value.trim(); return v === "" ? null : num(v); }
  function bad(v) { return v !== null && !(v > 0); }
  var shop = el("eStore").value.trim(), price = num(el("ePrice").value), qty = optional("eQty"), size = optional("eSize"), unit = el("eUnit").value;
  if (!shop) return { error: "צריך למלא שם חנות.", at: "eStore" };
  if (!(price > 0)) return { error: "צריך מחיר גדול מאפס.", at: "ePrice" };
  if (bad(size)) return { error: "גודל האריזה צריך להיות מספר גדול מאפס.", at: "eSize" };
  if (bad(qty)) return { error: "מספר האריזות צריך להיות גדול מאפס.", at: "eQty" };
  if (size !== null && qty === null) qty = 1;               /* one pack unless told otherwise */
  if (qty !== null && size === null && unit === "unit") size = 1; /* "6 units" is complete on its own */
  if (qty !== null && size === null) return { error: "חסר גודל אריזה.", at: "eSize" };
  if (!el("eDate").value) return { error: "צריך תאריך.", at: "eDate" };
  var isSale = el("eSale").checked, regular = isSale ? optional("eRegular") : null;
  if (bad(regular)) return { error: "המחיר הרגיל צריך להיות מספר גדול מאפס.", at: "eRegular" };
  return { shop: shop, note: el("eNote").value.trim(),
    snap: { qty: qty, size: size, unit: qty === null ? null : unit, price: price, isSale: isSale, date: el("eDate").value, regularPrice: regular } };
}
function submitEntry(ev) {
  ev.preventDefault();
  var r = readEntry();
  el("eErr").textContent = r.error || "";
  if (r.error) { el(r.at).focus(); return; }
  closeDialog(el("entryDlg"));
  commit(queue ? "" : "המחיר נשמר", function () {
    var e = ctx.entry;
    if (ctx.mode === "add") ctx.product.entries.push({ id: uid("e"), storeName: r.shop, note: r.note, migratedFrom: null, history: [r.snap] });
    else {
      e.storeName = r.shop; e.note = r.note;
      if (ctx.mode === "update") e.history.push(r.snap); else e.history[e.history.length - 1] = r.snap;
    }
    adoptBasis(ctx.product, r.snap);
  });
  if (queue) advance();
}
export function startFillQueue() {
  var items = incompleteEntries();
  if (!items.length) return;
  queue = { items: items, idx: -1 };
  advance();
}
function advance() {
  queue.idx++;
  var it = queue.items[queue.idx];
  if (it) { openEntry("edit", it.product, it.entry); return; }
  queue = null; closeDialog(el("entryDlg")); render();
  say("זהו, עברנו על כל המחירים.");
}

/* ---------- paste from Claude ---------- */
export function openPaste() {
  el("pastePrompt").value = PASTE_PROMPT;
  el("pasteIn").value = ""; el("pasteErr").textContent = ""; el("pastePreview").innerHTML = "";
  el("copyPrompt").textContent = "העתקת ההנחיה";
  openDialog(el("pasteDlg"));
}
function copyPrompt() {
  function report(ok) { el("copyPrompt").textContent = ok ? "ההנחיה הועתקה" : "ההעתקה נכשלה. אפשר לסמן ולהעתיק ידנית"; }
  function legacy() { el("pastePrompt").select(); try { report(document.execCommand("copy")); } catch (e) { report(false); } }
  if (navigator.clipboard) navigator.clipboard.writeText(PASTE_PROMPT).then(function () { report(true); }, legacy); else legacy();
}
function previewPaste() {
  var text = el("pasteIn").value, r = parseProductPaste(text), d = r.data;
  el("pasteErr").textContent = r.error && text.trim() ? r.error : "";
  el("pastePreview").innerHTML = !d ? "" : '<div class="rows"><div class="row"><span>מוצר</span><b>' + esc(d.name) + '</b></div><div class="row"><span>קטגוריה</span><b>' + esc(d.category || "ללא") +
    '</b></div><div class="row"><span>אריזה</span><b>' + (d.qty ? esc(d.qty + " × " + d.size + " " + UNITS[d.unit].label) : "לא זוהתה, אפשר למלא בהמשך") + "</b></div></div>";
}
function applyPaste() {
  var r = parseProductPaste(el("pasteIn").value), d = r.data;
  if (!d) { el("pasteErr").textContent = r.error; return; }
  var key = d.name.toLowerCase();
  var p = store.state.products.filter(function (x) { return x.name.trim().toLowerCase() === key; })[0];
  closeDialog(el("pasteDlg"));
  if (!p) {
    p = { id: uid("p"), name: d.name, category: d.category, defaultUnit: d.defaultUnit, notes: "", migratedFrom: null, needed: false, entries: [] };
    commit("", function () { store.state.products.unshift(p); });
  }
  openEntry("add", p);
  if (d.qty) { el("eQty").value = d.qty; el("eSize").value = d.size; el("eUnit").value = d.unit; }
  el("eNote").value = d.note;
}

export function wireForms() {
  el("eUnit").innerHTML = Object.keys(UNITS).map(function (u) { return '<option value="' + u + '">' + UNITS[u].label + "</option>"; }).join("");
  el("productForm").addEventListener("submit", submitProduct);
  el("entryForm").addEventListener("submit", submitEntry);
  el("eSkip").addEventListener("click", function () { advance(); });
  el("eSale").addEventListener("change", function () { el("eRegWrap").hidden = !el("eSale").checked; });
  el("ePerKilo").addEventListener("click", function () { el("eSize").value = 1; el("eQty").value = 1; el("eUnit").value = "kg"; el("ePrice").focus(); });
  el("copyPrompt").addEventListener("click", copyPrompt);
  el("pasteIn").addEventListener("input", previewPaste);
  el("pasteApply").addEventListener("click", applyPaste);
}
