/* The moving cart shown while the lists are on their way: a full opening screen
   when the app starts, and a small one inside a page. The family hops in once
   (opening only), then the cart rolls. styles/app.css holds the movement. */
var CART = '<defs><clipPath id="loaderClip"><path d="M0 0H512V202H0Z"/></clipPath></defs><g class="body"><g clip-path="url(#loaderClip)"><g class="h1"><g class="p1"><circle cx="214" cy="112" r="26"/><path d="M176.3 260V183.5a37.7 37.7 0 0 1 75.4 0V260Z"/></g></g><g class="h3"><g class="p3"><circle cx="350" cy="112" r="26"/><path d="M312.3 260V183.5a37.7 37.7 0 0 1 75.4 0V260Z"/></g></g><g class="h2"><g class="p2"><circle cx="282" cy="148" r="19" class="loader__child"/><path d="M254.4 260V200.2a27.6 27.6 0 0 1 55.1 0V260Z" class="loader__child"/></g></g></g><path d="M108 152h26a18 18 0 0 1 17.6 14.200L186 330" class="loader__frame" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/><path d="M160 214h232a16 16 0 0 1 15.6 19.600l-20 88a24 24 0 0 1-23.4 18.400H187Z" class="loader__basket" stroke-width="8" stroke-linejoin="round"/><g transform="translate(284 276) scale(38)"><path class="ht loader__light" d="M0 .92C-.35 .62-1.02 .2-1.02-.36-1.02-.72-.76-.92-.5-.92-.26-.92-.08-.78 0-.58.08-.78.26-.92.5-.92.76-.92 1.02-.72 1.02-.36 1.02.2.35.62 0 .92Z"/></g></g><g class="rd"><path class="road" d="M96 422H424" stroke-opacity=".45" stroke-width="9" stroke-linecap="round" stroke-dasharray="44 36"/></g><g class="wh"><circle cx="222" cy="384" r="23"/><circle cx="222" cy="373" r="5.5" class="loader__light"/></g><g class="wh"><circle cx="346" cy="384" r="23"/><circle cx="346" cy="373" r="5.5" class="loader__light"/></g>';
var FADE_MS = 200, LONGEST_MS = 5000;

function loaderArt(cls) { return '<svg class="loader ' + cls + '" aria-hidden="true" viewBox="66 56 380 380">' + CART + "</svg>"; }
/* it waits a moment before it shows, so a quick load does not flicker */
export function pageLoader(text) { return '<div class="empty loading" role="status">' + loaderArt("") + "<p>" + text + "</p></div>"; }

/* Covers the app until closeOpening(). Never longer than LONGEST_MS: with no
   connection the price check underneath must stay reachable. */
export function showOpening(name) {
  var d = document.createElement("div");
  d.id = "opening"; d.setAttribute("role", "status");
  d.innerHTML = loaderArt("loader--hop") + '<b dir="ltr">' + name + "</b><p>רגע, מסדרים את העגלה</p>";
  document.body.appendChild(d);
  setTimeout(closeOpening, LONGEST_MS);
}
export function closeOpening() {
  var d = document.getElementById("opening");
  if (!d || d.className) return;
  d.className = "is-leaving";
  setTimeout(function () { d.remove(); }, FADE_MS);
}
