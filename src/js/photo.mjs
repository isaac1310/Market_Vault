/* A camera picture made small enough for the free database: one to look at, and a
   tiny one for the list. Drawing it anew also drops what the camera wrote into
   the file, such as where it was taken. */
var FULL_PX = 1000, FULL_CHARS = 180000, THUMB_PX = 112;

function draw(img, w, h, sx, sy, sw, sh) {
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); /* a see-through picture gets white, not black */
  g.imageSmoothingQuality = "high";
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return c;
}
/* WebP where the browser can write it, else JPEG */
function encode(canvas, quality) {
  var url = canvas.toDataURL("image/webp", quality);
  return url.indexOf("data:image/webp") === 0 ? url : canvas.toDataURL("image/jpeg", quality);
}
function readPicture(file) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("not a picture")); };
    img.src = url;
  });
}
export function shrinkPhoto(file) {
  return readPicture(file).then(function (img) {
    var w = img.naturalWidth, h = img.naturalHeight, by = Math.min(1, FULL_PX / Math.max(w, h)), side = Math.min(w, h);
    if (!side) throw new Error("not a picture");
    var canvas = draw(img, Math.max(1, Math.round(w * by)), Math.max(1, Math.round(h * by)), 0, 0, w, h), quality = 0.75, full = encode(canvas, quality);
    while (full.length > FULL_CHARS && quality > 0.3) full = encode(canvas, quality -= 0.15);
    return { full: full, thumb: encode(draw(img, THUMB_PX, THUMB_PX, (w - side) / 2, (h - side) / 2, side, side), 0.6) };
  });
}
