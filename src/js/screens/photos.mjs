/* A product's photo: added in its sheet, small in the list, full on tap. */
import { esc, uid } from "../format.mjs";
import { family, removePhotoOps, setPhotoOps } from "../family.mjs";
import { shrinkPhoto } from "../photo.mjs";
import { fullPhoto } from "../sync.mjs";
import { change, closeDialog, el, icon, openDialog, thumbImg } from "../ui.mjs";

var photoFor = "", busy = false;
function photoItem() { var x = family.data.items[photoFor]; return x ? Object.assign({ id: photoFor }, x) : null; }

/* ---------- in the product's sheet ---------- */
export function openPhotoField(id) { photoFor = id; busy = false; el("iPhotoErr").textContent = ""; drawPhotoField(); }
export function drawPhotoField() {
  var x = photoItem(), pic = x && thumbImg(x.thumb), off = busy || !family.online ? " disabled" : "";
  el("iPhoto").innerHTML = '<div class="photo">' + (pic ? '<button type="button" class="photo__small" data-act="photo-open" data-i="' + esc(photoFor) + '" aria-label="הגדלת התמונה">' + pic + "</button>" : "") +
    '<button type="button" class="btn" data-act="photo-camera"' + off + ">" + icon("camera") + "צילום" + '</button><button type="button" class="btn" data-act="photo-gallery"' + off + ">" + icon("image") + "גלריה</button>" +
    (pic ? '<button type="button" class="icon-btn" data-act="photo-remove"' + off + ' aria-label="הסרת התמונה">' + icon("bin") + "</button>" : "") + "</div>" + (busy ? '<p class="hint" role="status">מקטינים את התמונה…</p>' : "");
}
function photoProblem(text) { return function () { busy = false; el("iPhotoErr").textContent = text; drawPhotoField(); }; }
function takePhoto(file) {
  var id = photoFor;
  busy = true; el("iPhotoErr").textContent = ""; drawPhotoField();
  shrinkPhoto(file).then(function (p) {
    var x = family.data.items[id];
    busy = false;
    if (x) change("", setPhotoOps({ id: id }, uid("p"), p.full, p.thumb), photoProblem("התמונה לא נשמרה. כדאי לנסות שוב."));
    if (photoFor === id) drawPhotoField();
  }, photoProblem("לא הצלחנו לפתוח את התמונה הזאת."));
}

/* ---------- full size ---------- */
function openPhoto(id) {
  var x = family.data.items[id];
  if (!x || !x.photo) return;
  el("photoTitle").textContent = x.name;
  el("photoBody").innerHTML = '<div class="photo__full is-waiting">' + thumbImg(x.thumb) + "</div>";
  openDialog(el("photoDlg"));
  fullPhoto(x.photo).then(function (image) {
    var pic = thumbImg(image);
    if (el("photoTitle").textContent === x.name && pic) el("photoBody").innerHTML = '<div class="photo__full">' + pic.replace('alt=""', 'alt="' + esc(x.name) + '"') + "</div>";
  }).catch(function () { el("photoBody").insertAdjacentHTML("beforeend", '<p class="hint" role="status">התמונה הגדולה לא נטענה. כדאי לנסות שוב כשיש חיבור.</p>'); });
}
export var photoActions = {
  "photo-open": function (d) { openPhoto(d.i); },
  "photo-camera": function () { el("photoCamera").click(); },
  "photo-gallery": function () { el("photoGallery").click(); },
  "photo-remove": function () { var x = photoItem(); closeDialog(el("itemDlg")); if (x) change("הוסרה התמונה: " + x.name, removePhotoOps(x)); }
};
export function wirePhotos() {
  ["photoCamera", "photoGallery"].forEach(function (id) {
    el(id).addEventListener("change", function () { if (this.files[0]) takePhoto(this.files[0]); this.value = ""; });
  });
}
