/* Is it a product the family already has? No DOM, no network.
   The same name, however it was typed, is the same product. A name that is only
   close is shown to the person, who decides: a wrong guess would mix up prices. */
import { looseKey, nameKey } from "./family.mjs";

/* asked for every product on every letter typed, so each answer is worked out once */
var sameKeys = new Map(), closeKeys = new Map();
function kept(all, name, make) {
  if (!all.has(name)) { if (all.size > 5000) all.clear(); all.set(name, make()); }
  return all.get(name);
}
/* what a keyboard, a paste or a file adds without anyone seeing it */
export function cleanName(name) {
  return String(name || "").replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, "").replace(/''|׳׳/g, "״").replace(/[\s.,;:!]+$/, "").trim().replace(/\s+/g, " ");
}
/* the ids are made with nameKey and must stay as they are, so this one is only for comparing */
export function sameKey(name) { return kept(sameKeys, name, function () { return nameKey(cleanName(name).replace(/\s*[-־–—]\s*/g, " ")); }); }
export function sameName(names, typed) {
  var k = nameKey(typed), s = sameKey(typed);
  return s && (names.filter(function (n) { return nameKey(n) === k; })[0] || names.filter(function (n) { return sameKey(n) === s; })[0]) || "";
}
/* one letter more, less, different, or two that changed places */
function oneApart(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0, x = a.length, y = b.length;
  while (i < x && i < y && a[i] === b[i]) i++;
  while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y--; }
  return x - i <= 1 && y - i <= 1 || x - i === 2 && y - i === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
}
function closeKey(name) { return kept(closeKeys, name, function () { return looseKey(sameKey(name).replace(/[׳״]/g, "")).split(" ").sort().join(" "); }); }
function digits(s) { return s.replace(/\D+/g, " ").trim(); }
/* singular and plural, another order of the words, a slip of the finger; never another number */
export function closeNames(names, typed) {
  var s = sameKey(typed), k = closeKey(typed);
  if (k.length < 2) return [];
  return names.filter(function (n) {
    var c = closeKey(n);
    return sameKey(n) !== s && digits(c) === digits(k) && (c === k || Math.min(c.length, k.length) > 4 && oneApart(c, k));
  }).sort(function (a, b) { return (closeKey(b) === k) - (closeKey(a) === k); });
}
export function closeText(names) { return "כבר יש " + names.join(" ו-") + ". אם זה מוצר אחר, לחיצה נוספת תיצור אותו."; }
