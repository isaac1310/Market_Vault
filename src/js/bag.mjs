/* The two pictures drawn with the palette: the family shopping bag, and the
   app's own mark (the icon without its square). */
import { LOOK_ART } from "./lookart.mjs";
import { lookNow } from "./phone.mjs";

export function bagArt(cls) {
  var own = cls === "bag--hero" && LOOK_ART[lookNow()];
  if (own) return '<svg class="bag bag--hero drawn" aria-hidden="true" viewBox="0 0 180 140" stroke-linecap="round" stroke-linejoin="round">' + own + "</svg>";
  return '<svg class="bag ' + cls + '" aria-hidden="true" viewBox="0 0 180 140"><path d="M12 133h156"/><g transform="rotate(16 122 50)"><rect x="110" y="6" width="25" height="84" rx="12.5" class="bag__bread"/><path d="M116 24l12-6M116 40l12-6M116 56l12-6"/></g><path d="M58 70V34l6-13h16l6 13v36z" class="bag__paper"/><path d="M64 21v-8h16v8M58 34h28M58 48h28"/><path d="M100 72C97 52 98 34 104 18M100 50c-8-3-11-10-10-17 7 2 11 8 10 17zM102 34c7-2 11-8 11-16-8 1-12 8-11 16z" class="bag__leaf"/><path d="M44 66h98l-7 67H51z" class="bag__paper"/><path d="M44 66l8 9 8-9 8 9 8-9 8 9 9-9 8 9 8-9 8 9 8-9 8 9 9-9"/><path d="M93 116s-14-8.5-14-18.5a8 8 0 0 1 14-5.2 8 8 0 0 1 14 5.2c0 10-14 18.5-14 18.5z" class="bag__heart"/><path d="M27 110c-3.5-3-12-1.5-12 8.5 0 8 5 14.5 9 14.5 1.5 0 2-.8 3-.8s1.5.8 3 .8c4 0 9-6.5 9-14.5 0-10-8.5-11.5-12-8.5z" class="bag__heart"/><path d="M27 109c0-4 1.5-7 5-9"/><path d="M149 133c-5 0-8-3.5-8-8.5 0-5.5 3.5-12.5 8-12.5s8 7 8 12.5c0 5-3 8.5-8 8.5z" class="bag__paper"/></svg>';
}
export function brandMark() {
  return '<svg class="mark" aria-hidden="true" viewBox="80 70 344 344"><circle cx="214" cy="112" r="26"/><path d="M176.3 200v-16.5a37.7 37.7 0 0 1 75.4 0V200Z"/><circle cx="350" cy="112" r="26"/><path d="M312.3 200v-16.5a37.7 37.7 0 0 1 75.4 0V200Z"/><circle cx="282" cy="148" r="19" class="mark__child"/><path d="M254.4 200a27.6 27.6 0 0 1 55.1 0Z" class="mark__child"/><path d="M108 152h26a18 18 0 0 1 17.6 14.2L186 330" class="mark__cart"/><path d="M160 214h232a16 16 0 0 1 15.6 19.6l-20 88a24 24 0 0 1-23.4 18.4H187Z"/><circle cx="222" cy="384" r="23"/><circle cx="346" cy="384" r="23"/><path transform="translate(284 276) scale(38)" d="M0 .92C-.35 .62-1.02 .2-1.02-.36-1.02-.72-.76-.92-.5-.92-.26-.92-.08-.78 0-.58.08-.78.26-.92.5-.92.76-.92 1.02-.72 1.02-.36 1.02.2.35.62 0 .92Z" class="mark__heart"/></svg>';
}
