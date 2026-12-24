/* Test data, for trying the lists without an account. */
import { DEPT_NAMES } from "./departments.mjs";
import { emptyFamily, itemId } from "./family.mjs";

export function demoFamily(now) {
  var data = emptyFamily(), me = "me@example.com", other = "dana@example.com";
  data.family.home = { emails: [me, other], names: { "me@example.com": "איציק", "dana@example.com": "דנה" } };
  function list(id, name, stores, need, past) {
    data.lists[id] = { name: name, stores: stores, depts: DEPT_NAMES.slice(), pos: Object.keys(data.lists).length + 1 };
    need.concat(past || []).forEach(function (r, i) {
      var old = i >= need.length, who = i % 2 ? other : me;
      data.items[itemId(id, r[0])] = { list: id, name: r[0], cat: r[1], qty: r[2], unit: r[3], note: r[4] || "", by: who, pos: i + 1,
        boughtAt: old ? now - 6 * 86400000 : 0, boughtBy: old ? who : "", times: old ? 3 : 1 };
    });
  }
  list("super", "סופר", ["רמי לוי", "גן שמואל", "סופרדוש"], [["עגבניות", "ירקות ופירות", 1, "ק״ג"], ["פלפל אדום", "ירקות ופירות", 4, "יח׳"], ["לימון", "ירקות ופירות", 3, "יח׳"],
    ["מלפפונים", "ירקות ופירות", 1, "ק״ג"], ["חזה עוף", "בשר ועוף", 1.5, "ק״ג", "פרוס דק"], ["גבינה צהובה", "מוצרי חלב", 2, "אריזות", "טרה"], ["קוטג׳", "מוצרי חלב", 1, "יח׳", "5 אחוז"],
    ["פילה טונה בשמן", "שימורים", 2, "אריזות"], ["אפונה קפואה", "קפואים", 1, "אריזות"]],
    [["חלב", "מוצרי חלב", 2, "יח׳"], ["ביצים", "מוצרי חלב", 1, "אריזות"], ["חסה", "ירקות ופירות", 1, "יח׳"], ["אבוקדו", "ירקות ופירות", 3, "יח׳"]]);
  list("pharm", "גוד פארם", ["גוד פארם"], [["דאודורנט", "טואלטיקה", 1, "יח׳"], ["מגבוני רצפה", "ניקיון ובית", 2, "אריזות"]], [["מגבונים", "טואלטיקה", 1, "אריזות"]]);
  list("ikea", "איקאה", ["איקאה"], [["קופסאות אחסון", "ניקיון ובית", 3, "יח׳"]]);
  list("ksp", "KSP", ["KSP"], []);
  /* two shops to look back at */
  data.photos = {};
  data.purchases = {};
  [[6, me, [["חלב", "מוצרי חלב", 2, "יח׳"], ["ביצים", "מוצרי חלב", 1, "אריזות"], ["חסה", "ירקות ופירות", 1, "יח׳"], ["אבוקדו", "ירקות ופירות", 3, "יח׳"], ["עגבניות", "ירקות ופירות", 1, "ק״ג"]]],
    [13, other, [["חלב", "מוצרי חלב", 2, "יח׳"], ["לחם", "אחר", 1, "יח׳"], ["חזה עוף", "בשר ועוף", 1, "ק״ג"]]]].forEach(function (shop) {
    shop[2].forEach(function (r, i) {
      data.purchases[itemId("super", r[0]) + "~" + shop[0]] = { list: "super", name: r[0], cat: r[1], qty: r[2], unit: r[3], by: shop[1], at: now - shop[0] * 86400000 + i };
    });
  });
  return data;
}
