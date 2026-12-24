/* The Firebase project the family's lists live in. These values only say which
   project it is, and are meant to be public: what anyone may read or write is
   decided by firestore.rules. Add local: true to use the emulators instead. */
export var FIREBASE = {
  apiKey: "AIzaSyAYHW7fHWRBBWjeWPgqOIUR-7-8p2eMkgM",
  authDomain: "famcart-97a05.firebaseapp.com",
  projectId: "famcart-97a05",
  appId: "1:694526329412:web:2823b57795d1b43e2c3211"
};
/* The test data is for trying a preview out; the family's own address never offers it. */
var LIVE_HOST = "market-vault.vercel.app";
export function offersDemo(host) { return host !== LIVE_HOST; }
export var OFFER_DEMO = typeof location !== "undefined" && offersDemo(location.hostname);
