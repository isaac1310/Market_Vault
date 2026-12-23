/* Text, money, dates and number parsing. */
import { UNITS, isMeasured } from "./units.mjs";

export function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
export function money(n) { return "₪" + Number(n).toFixed(2); }
/* unit prices under a shekel get a third digit, when it says something */
export function moneyU(n) { return "₪" + (n < 1 ? Number(n).toFixed(3).replace(/0$/, "") : Number(n).toFixed(2)); }
export function todayISO() { var d = new Date(), p = function (x) { return String(x).padStart(2, "0"); }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
export var uidN = 0;
export function uid(p) { uidN++; return (p || "id") + "_" + Date.now().toString(36) + "_" + uidN; }
/* ---------- price age ----------
   Dates read as "אתמול" / "לפני חודש" rather than 2026-07-02 — easier to judge
   at a glance. No stale flagging: with most rows older than a few weeks, a
   badge on nearly every row carried no information. */
export function ageDays(dateStr, today) {
  if (!dateStr) return null;
  var a = new Date(dateStr + "T00:00:00"), b = new Date((today || todayISO()) + "T00:00:00");
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}
export function ageLabel(dateStr, today) {
  var d = ageDays(dateStr, today);
  if (d == null) return "";
  if (d <= 0) return "היום";
  if (d === 1) return "אתמול";
  if (d < 14) return "לפני " + d + " ימים";
  if (d < 60) { var w = Math.round(d / 7); return w >= 4 ? "לפני חודש" : "לפני " + w + " שבועות"; }
  var m = Math.round(d / 30);
  return m >= 12 ? "לפני שנה ויותר" : "לפני " + m + " חודשים";
}

export function packLabel(snap) {
  if (!isMeasured(snap)) return "ללא נתוני אריזה";
  var u = UNITS[snap.unit].label;
  return (snap.qty === 1 ? "" : snap.qty + " × ") + trimNum(snap.size) + " " + u;
}
export function trimNum(n) { return String(Math.round(Number(n) * 1000) / 1000); }
export function num(v) { var n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : NaN; }

/* 2026-07-02 → 02/07/26, for display only; stored dates stay ISO */
export function shortDate(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? m[3] + "/" + m[2] + "/" + m[1].slice(2) : "";
}
