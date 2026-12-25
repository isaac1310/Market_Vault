/* Where the shared lists come from. Two sources with the same three verbs:
   Firebase, and test data on this device for trying the app out.
   Screens never talk to either: they read `family` and call sendOps(). */
import { FIREBASE } from "./config.mjs";
import { applyOps, emptyFamily, family, photosIn } from "./family.mjs";
import { demoFamily } from "./demo.mjs";
import { lsGet, lsSet } from "./store.mjs";

export var KEY_SIGNED = "familyLists.signedIn"; /* "1" once this phone has signed in, "demo" while it tries the test data */
export var KEY_DEMO = "familyLists.demo";
var SLOW_MS = 6000, BATCH_CHARS = 5e6;

var source = null, cloud = null, demo = null, tell = function () {};
function news(change) { Object.assign(family, change); tell(); }

/* redraw runs after every change, whoever made it */
export function startFamily(redraw) {
  tell = redraw;
  cloud = cloudSource(FIREBASE);
  demo = demoSource();
  var was = lsGet(KEY_SIGNED);
  use(was === "demo" ? "demo" : "firebase");
  ["online", "offline"].forEach(function (e) { window.addEventListener(e, function () { news({ online: isOnline() }); }); });
  if (was) source.open(false);
}
function isOnline() { return family.kind === "demo" || navigator.onLine !== false; }
function use(kind) { source = kind === "demo" ? demo : cloud; family.kind = kind; family.online = isOnline(); }
export function signIn() { use("firebase"); return source.open(true); }
export function openDemo() { use("demo"); return source.open(true); }
export function reconnect() { return source.open(false); }
/* called when the sign-in button is drawn, so the tap itself can open Google's window at once */
export function warmUp() { source.warm(); }
export function leaveFamily() {
  lsSet(KEY_SIGNED, "");
  source.close(); photos = {};
  use("firebase");
  news({ status: "signedout", fresh: false, me: "", slow: false, data: emptyFamily() });
}
/* everything bought since then, for the past shops screen */
export function pastPurchases(since) { return source.past(since); }
/* A full photo, once per opening of the app: each fetch is one of the day's free reads. */
var photos = {};
export function fullPhoto(id) {
  if (photos[id]) return Promise.resolve(photos[id]);
  return source.photo(id).then(function (image) { return image ? photos[id] = image : Promise.reject(new Error("no photo")); });
}
/* What the lists hold beyond the live data, for the backup file: every purchase
   and every full photo. A photo that is gone is left out; no connection fails. */
export function familyExtras() {
  var photo = {};
  return Promise.all([pastPurchases(1)].concat(photosIn(family.data).map(function (id) {
    return fullPhoto(id).then(function (image) { photo[id] = image; }, function (e) { if (e.message !== "no photo") throw e; });
  }))).then(function (all) { return { purchases: all[0], photos: photo }; });
}
/* After a change that let go of a photo, wait until it can no longer be undone,
   then delete the ones no product holds. */
var LOOSE_MS = 9000;
function dropLoosePhotos(before) {
  var loose = before.filter(function (id) { return photosIn(family.data).indexOf(id) < 0; }), from = source;
  if (loose.length) setTimeout(function () {
    if (family.status !== "ready" || source !== from) return;
    var held = photosIn(family.data), gone = loose.filter(function (id) { return held.indexOf(id) < 0; });
    if (gone.length) source.send(gone.map(function (id) { return { col: "photos", id: id, del: true }; }), true).catch(function () {});
  }, LOOSE_MS);
}
/* resolves when the change has reached the others; rejects if it was refused */
export function sendOps(ops) {
  var held = photosIn(family.data);
  ops.forEach(function (o) { if (o.col === "photos" && o.set) photos[o.id] = o.set.image; });
  applyOps(family.data, ops); /* shown at once; a refused change is put back by the source */
  var sent = source.send(ops);
  tell();
  sent.then(function () { dropLoosePhotos(held); }, function () {});
  return sent;
}

/* ---------- test data ---------- */
function demoSource() {
  function read() {
    try { var d = JSON.parse(lsGet(KEY_DEMO)); if (d && !d.purchases) d.purchases = demoFamily(Date.now()).purchases; if (d && !d.photos) d.photos = {}; return d; } catch (e) { return null; }
  }
  function ready() { lsSet(KEY_SIGNED, "demo"); news({ status: "ready", fresh: true, me: "me@example.com", data: read() || demoFamily(Date.now()) }); }
  /* a second tab plays the second phone */
  window.addEventListener("storage", function (ev) { if (ev.key === KEY_DEMO && family.kind === "demo" && family.status === "ready") ready(); });
  return {
    open: function () { ready(); return Promise.resolve(); },
    warm: function () {},
    close: function () {},
    past: function (since) {
      var all = family.data.purchases;
      return Promise.resolve(Object.keys(all).map(function (id) { return all[id]; }).filter(function (p) { return p.at >= since; }));
    },
    photo: function (id) { var p = family.data.photos[id]; return Promise.resolve(p && p.image); },
    send: function (ops, quiet) {
      if (quiet) applyOps(family.data, ops);
      return lsSet(KEY_DEMO, JSON.stringify(family.data)) ? Promise.resolve() : Promise.reject(new Error("storage is full"));
    }
  };
}

/* ---------- Firebase ---------- */
function cloudSource(config) {
  var fb = null, loading = null, auth, db, stops = [], opened = "", waiting = 0, asking = false;
  function loadSdk() {
    if (!loading) loading = import("./firebase.js").then(function (m) {
      var app = m.initializeApp(config);
      fb = m; auth = m.getAuth(app);
      db = m.initializeFirestore(app, { localCache: m.memoryLocalCache() });
      if (config.local) { m.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); m.connectFirestoreEmulator(db, "127.0.0.1", 8080); }
      m.onAuthStateChanged(auth, function (user) { if (user) enter(user); else if (family.status === "loading" && !asking) leaveFamily(); });
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function ref(col, id) { return col === "family" ? fb.doc(db, "families", id) : fb.doc(db, "families", "home", col, id); }
  function stop() { stops.forEach(function (f) { f(); }); stops = []; opened = ""; }
  function failed(e) {
    if (!opened) return; /* signing out ends the listeners with an error of their own */
    stop();
    news({ status: e && e.code === "permission-denied" ? "denied" : "failed" });
  }
  /* The family document is there after the owner's first sign-in; only the owner
     may create it. Everyone else is let in by being on its list of addresses. */
  function enter(user) {
    var me = String(user.email).toLowerCase();
    if (opened === me) return;
    stop(); opened = me; family.fresh = false;
    lsSet(KEY_SIGNED, "1");
    news({ status: "loading", me: me });
    var home = ref("family", "home");
    fb.getDoc(home).then(function (snap) {
      var names = {}; names[me] = String(user.displayName || me.split("@")[0]).split(" ")[0];
      if (!snap.exists()) return fb.setDoc(home, { emails: [me], names: names });
      if (!(snap.data().names || {})[me]) return fb.setDoc(home, { names: names }, { merge: true });
    }).then(function () {
      if (opened !== me) return;
      var got = {}, data = emptyFamily();
      function arrived(what) { got[what] = 1; if (got.family && got.lists && got.items) news({ status: "ready", data: data }); }
      stops.push(fb.onSnapshot(home, function (s) {
        if (!s.exists()) return;
        data.family.home = Object.assign({ emails: [], names: {} }, s.data()); arrived("family");
      }, failed));
      ["lists", "items"].forEach(function (col) {
        stops.push(fb.onSnapshot(fb.collection(db, "families", "home", col), function (s) {
          s.docChanges().forEach(function (c) { if (c.type === "removed") delete data[col][c.doc.id]; else data[col][c.doc.id] = c.doc.data(); });
          if (col === "items" && !s.metadata.fromCache) family.fresh = true;
          arrived(col);
        }, failed));
      });
    }).catch(failed);
  }
  return {
    warm: function () { loadSdk().catch(function () {}); },
    open: function (asked) {
      news({ status: "loading" });
      asking = asked;
      return loadSdk().then(function () {
        if (!asked) { if (auth.currentUser) enter(auth.currentUser); return; }
        var google = new fb.GoogleAuthProvider();
        google.setCustomParameters({ prompt: "select_account" }); /* after "not in the family", let them pick another account */
        return fb.signInWithPopup(auth, google).then(function (r) { asking = false; enter(r.user); });
      }).catch(function (e) {
        asking = false;
        var closed = e && /popup-closed|cancelled-popup|user-cancelled/.test(e.code);
        news({ status: closed ? "signedout" : "failed" });
      });
    },
    close: function () { stop(); if (auth) fb.signOut(auth); },
    past: function (since) {
      return fb.getDocs(fb.query(fb.collection(db, "families", "home", "purchases"), fb.where("at", ">=", since))).then(function (s) { return s.docs.map(function (d) { return d.data(); }); });
    },
    photo: function (id) { return fb.getDoc(ref("photos", id)).then(function (s) { return s.exists() && s.data().image; }); },
    send: function (ops) {
      var parts = [], size = 0;
      ops.forEach(function (o) { /* a batch holds 500 changes and 10 MB: photos fill it first */
        var chars = o.col === "photos" && o.set ? o.set.image.length : 0;
        if (!parts.length || size + chars > BATCH_CHARS || parts[parts.length - 1].length === 400) { parts.push([]); size = 0; }
        parts[parts.length - 1].push(o); size += chars;
      });
      waiting++;
      var timer = setTimeout(function () { news({ slow: true }); }, SLOW_MS);
      function done() { clearTimeout(timer); waiting--; if (!waiting && family.slow) news({ slow: false }); }
      return Promise.all(parts.map(function (part) {
        var batch = fb.writeBatch(db);
        part.forEach(function (o) {
          var r = ref(o.col, o.id);
          if (o.del) batch.delete(r); else if (o.set) batch.set(r, o.set); else if (o.merge) batch.set(r, o.merge, { merge: true }); else batch.update(r, o.patch);
        });
        return batch.commit();
      })).then(done, function (e) { done(); throw e; });
    }
  };
}
