/* Where the shared lists come from. Two sources with the same three verbs:
   Firebase, and test data on this device for trying the app out.
   Screens never talk to either: they read `family` and call sendOps().
   Firebase keeps its own copy of the lists on the phone, and the changes that
   have not gone out yet: with no reception the lists open, the everyday changes
   go on (worksOffline in family.mjs), and all of it goes out later, also after
   the app was closed. */
import { FIREBASE } from "./config.mjs";
import { applyOps, emptyFamily, family, photosIn } from "./family.mjs";
import { demoFamily } from "./demo.mjs";
import { photosInTrash } from "./trash.mjs";
import { noNews } from "./news.mjs";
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
  news({ status: "signedout", fresh: false, me: "", slow: false, waiting: false, data: emptyFamily() });
}
/* everything bought since then, for the past shops screen */
export function pastPurchases(since) { return source.past(since); }
/* A full photo, once per opening of the app: each fetch is one of the day's free reads. */
var photos = {};
export function fullPhoto(id) {
  if (photos[id]) return Promise.resolve(photos[id]);
  return source.photo(id).then(function (image) { return image ? photos[id] = image : Promise.reject(new Error("no photo")); });
}
/* what was deleted lately, and quiet writes about it */
export function trashNow() { return source.trash(); }
export function sendQuiet(ops) { source.send(ops, true).catch(function () {}); }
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
function dropLoosePhotos(before, ops) {
  var binned = photosInTrash(ops.filter(function (o) { return o.set && o.set.trash; }).map(function (o) { return o.set; })); /* they come back with their product */
  var loose = before.filter(function (id) { return photosIn(family.data).indexOf(id) < 0 && binned.indexOf(id) < 0; }), from = source;
  if (loose.length) setTimeout(function () {
    if (family.status !== "ready" || source !== from) return;
    var held = photosIn(family.data), gone = loose.filter(function (id) { return held.indexOf(id) < 0; });
    if (gone.length) source.send(gone.map(function (id) { return { col: "photos", id: id, del: true }; }), true).catch(function () {});
  }, LOOSE_MS);
}
/* resolves when the change has reached the others; rejects if it was refused */
export function sendOps(ops) {
  var held = photosIn(family.data);
  ops.forEach(function (o) { if (o.col === "photos" && o.set && o.set.image) photos[o.id] = o.set.image; });
  noNews(ops);
  applyOps(family.data, ops); /* shown at once; a refused change is put back by the source */
  var sent = source.send(ops);
  tell();
  sent.then(function () { dropLoosePhotos(held, ops); }, function () {});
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
    trash: function () { var all = family.data.photos; return Promise.resolve(Object.keys(all).filter(function (id) { return all[id].trash; }).map(function (id) { return Object.assign({ id: id }, all[id]); })); },
    photo: function (id) { var p = family.data.photos[id]; return Promise.resolve(p && p.image); },
    send: function (ops, quiet) {
      if (quiet) applyOps(family.data, ops);
      return lsSet(KEY_DEMO, JSON.stringify(family.data)) ? Promise.resolve() : Promise.reject(new Error("storage is full"));
    }
  };
}

/* ---------- Firebase ---------- */
function cloudSource(config) {
  var fb = null, app = null, loading = null, auth, db = null, stops = [], opened = "", asking = false, closing = Promise.resolve(), slowTimer = null, unsent = {};
  function loadSdk() {
    if (!loading) loading = import("./firebase-sync.js").then(function (m) {
      app = m.initializeApp(config);
      fb = m; auth = m.getAuth(app);
      if (config.local) m.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      m.onAuthStateChanged(auth, function (user) { if (user) enter(user); else if (family.status === "loading" && !asking) leaveFamily(); });
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function openDb() {
    if (db) return;
    db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    if (config.local) fb.connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  /* whoever leaves the family leaves none of its lists on the phone */
  function wipe() {
    var old = db;
    if (!old) return;
    db = null;
    closing = fb.terminate(old).then(function () { return fb.clearIndexedDbPersistence(old); }).catch(function () { /* open in another tab, which still needs it */ });
  }
  function ref(col, id) { return col === "family" ? fb.doc(db, "families", id) : fb.doc(db, "families", "home", col, id); }
  function stop() { stops.forEach(function (f) { f(); }); stops = []; opened = ""; unsent = {}; clearTimeout(slowTimer); slowTimer = null; }
  function failed(e) {
    if (!opened) return; /* signing out ends the listeners with an error of their own */
    var denied = e && e.code === "permission-denied";
    stop();
    if (denied) wipe();
    news({ status: denied ? "denied" : "failed", waiting: false, slow: false });
  }
  /* changes on their way; the message comes only when they are held up */
  function noteUnsent(what, is) {
    unsent[what] = is;
    var any = Object.keys(unsent).some(function (k) { return unsent[k]; });
    family.waiting = any;
    if (any && !slowTimer) slowTimer = setTimeout(function () { news({ slow: true }); }, SLOW_MS);
    if (!any) { clearTimeout(slowTimer); slowTimer = null; if (family.slow) news({ slow: false }); }
  }
  /* The family document is there after the owner's first sign-in; only the owner
     may create it. Everyone else is let in by being on its list of addresses.
     A phone that was in before opens with what it kept, and asks nobody first. */
  function enter(user) {
    var me = String(user.email).toLowerCase(), names = {};
    if (opened === me) return;
    stop(); opened = me; family.fresh = false;
    lsSet(KEY_SIGNED, "1");
    news({ status: "loading", me: me });
    names[me] = String(user.displayName || me.split("@")[0]).split(" ")[0];
    closing.then(function () {
      if (opened !== me) return;
      openDb();
      return fb.getDocFromCache(ref("family", "home")).then(function (s) { return s.exists() && (s.data().emails || []).indexOf(me) > -1; }, function () { return false; }).then(function (known) {
        if (opened !== me) return;
        if (known) { listen(me); return; }
        var home = ref("family", "home");
        return fb.getDoc(home).then(function (snap) {
          if (!snap.exists()) return fb.setDoc(home, { emails: [me], names: names });
          if (!(snap.data().names || {})[me]) return fb.setDoc(home, { names: names }, { merge: true });
        }).then(function () { if (opened === me) listen(me); });
      });
    }).catch(failed);
  }
  function listen(me) {
    var got = {}, data = emptyFamily(), all = { includeMetadataChanges: true }; /* they tell when the server has answered, and what has not gone out */
    function arrived(what, changed) { var first = !got[what]; got[what] = 1; if ((first || changed) && got.family && got.lists && got.items) news({ status: "ready", data: data }); }
    stops.push(fb.onSnapshot(ref("family", "home"), all, function (s) {
      if (opened !== me || !s.exists()) return;
      var next = Object.assign({ emails: [], names: {} }, s.data()), changed = JSON.stringify(next) !== JSON.stringify(data.family.home);
      data.family.home = next; noteUnsent("family", s.metadata.hasPendingWrites); arrived("family", changed);
    }, failed));
    ["lists", "items"].forEach(function (col) {
      stops.push(fb.onSnapshot(fb.collection(db, "families", "home", col), all, function (s) {
        if (opened !== me) return;
        var changes = s.docChanges(), answered = col === "items" && !s.metadata.fromCache && !family.fresh;
        changes.forEach(function (c) { if (c.type === "removed") delete data[col][c.doc.id]; else data[col][c.doc.id] = c.doc.data(); });
        if (answered) family.fresh = true;
        noteUnsent(col, s.metadata.hasPendingWrites);
        arrived(col, changes.length || answered);
      }, failed));
    });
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
    close: function () { stop(); wipe(); if (auth) fb.signOut(auth); },
    past: function (since) {
      return fb.getDocsFromServer(fb.query(fb.collection(db, "families", "home", "purchases"), fb.where("at", ">=", since))).then(function (s) { return s.docs.map(function (d) { return d.data(); }); });
    },
    trash: function () {
      return fb.getDocsFromServer(fb.query(fb.collection(db, "families", "home", "photos"), fb.where("at", ">", 0))).then(function (s) { return s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); });
    },
    photo: function (id) { return fb.getDoc(ref("photos", id)).then(function (s) { return s.exists() && s.data().image; }); },
    send: function (ops) {
      var parts = [], size = 0;
      ops.forEach(function (o) { /* a batch holds 500 changes and 10 MB: photos fill it first */
        var chars = o.col !== "photos" || !o.set ? 0 : o.set.image ? o.set.image.length : JSON.stringify(o.set).length;
        if (!parts.length || size + chars > BATCH_CHARS || parts[parts.length - 1].length === 400) { parts.push([]); size = 0; }
        parts[parts.length - 1].push(o); size += chars;
      });
      return Promise.all(parts.map(function (part) {
        var batch = fb.writeBatch(db);
        part.forEach(function (o) {
          var r = ref(o.col, o.id);
          if (o.del) batch.delete(r); else if (o.set) {
            /* a product in the general list may hold prices this phone has not seen yet */
            if (o.col === "items" && o.id.charAt(0) === "~") batch.set(r, o.set, { merge: true }); else batch.set(r, o.set);
          } else if (o.merge) batch.set(r, o.merge, { merge: true }); else batch.update(r, o.patch);
        });
        return batch.commit();
      }));
    }
  };
}
