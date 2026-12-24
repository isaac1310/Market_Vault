/* Add from a photo: the prompt for Claude, and a tolerant reader for its answer. */
import { UNITS } from "./units.mjs";

export function pastePrompt(depts) {
  return "קרא את המוצר בתמונה והחזר JSON בלבד, בלי טקסט נוסף, במבנה הזה:\n" +
  '{"name":"שם המוצר","category":"מחלקה","qty":1,"size":98,"unit":"g","note":"מותג/פרטים"}\n' +
  "category חייב להיות אחת מהמחלקות: " + depts.join(", ") + ".\n" +
  'unit חייב להיות אחד מ: g, kg, ml, l, unit. qty = מספר האריזות במארז, size = הגודל של אריזה אחת. אל תנחש מחיר.';
}

/* Accepts the JSON Claude returns, tolerating stray prose or code fences. */
export function parseProductPaste(text) {
  if (!text || !text.trim()) return { error: "אין מה להדביק." };
  var raw = String(text).replace(/```[a-z]*/gi, "").trim();
  var start = raw.indexOf("{"), end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return { error: "לא נמצא JSON בתשובה." };
  var obj;
  try { obj = JSON.parse(raw.slice(start, end + 1)); }
  catch (e) { return { error: "ה-JSON אינו תקין." }; }
  if (!obj || typeof obj !== "object") return { error: "מבנה לא מוכר." };

  var name = String(obj.name || "").trim();
  if (!name) return { error: "חסר שם מוצר." };

  var unit = UNITS[obj.unit] ? obj.unit : null;
  var qty = Number(obj.qty), size = Number(obj.size);
  qty = isFinite(qty) && qty > 0 ? qty : null;
  size = isFinite(size) && size > 0 ? size : null;
  if (qty === null || size === null || !unit) { qty = null; size = null; unit = null; }

  return {
    data: {
      name: name,
      category: String(obj.category || "").trim(),
      note: String(obj.note || "").trim(),
      qty: qty, size: size, unit: unit,
      defaultUnit: unit === "kg" ? "kg" : unit === "l" ? "l" : unit || "unit"
    }
  };
}
