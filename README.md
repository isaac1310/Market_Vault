# famCart · קניות ומחירים

(Called Market Vault until v7; the repo and the storage keys keep that name.)

A one-handed, offline-first Hebrew (RTL) price checker. Standing at the shelf:
pick the product, type the price, read one word — **מחיר טוב**, **מחיר רגיל** or
**יקר**. Prices are always compared **per unit** (₪ per 100g / kg / L / unit), so
a bigger pack never wins just by looking cheaper at the till.

It also holds the family's shared shopping lists: everyone sees a change at once.

No framework and no build dependencies. Prices live in the browser's
`localStorage`, and once a phone has shared them, on the family's products too.
The lists live in Firebase (Firestore, Google sign-in); nothing of it loads until
someone opens the lists, and the price check works without an account.

The app opens on the family's lists.

While the lists load, a cart rolls: a full opening screen when the app starts
(five seconds at most, so the price check is always reachable), and a small one
inside a page. Both stand still when the phone has animations turned off.

## The price check — בדיקה

- The shop is remembered until you change it.
- Likely products for that shop are one tap away; choosing one fills in the pack
  it usually comes in, so normally only the price is typed.
- The three departments with the most products sit above them. Tapping one shows
  only its products; "עוד" opens the rest.
- A pack starts as one kilo (1 × 1 ק״ג) with the price empty. A product with a
  recorded pack uses that one; one counted in units or ml starts with no size.
- The number pad and save button sit at the bottom, under the thumb. The phone's
  own keyboard stays closed (`inputmode="none"`).
- The answer compares with the product's **usual** price: the median regular
  price on record. Within 5% is "רגיל"; below is "טוב"; above is "יקר". With
  nothing to compare to, the app says so instead of guessing.
- "השוואה לאריזה נוספת" compares two or three packs with each other.

History, the family's lists and data tidying live on the other tabs.

## The family's lists — קניות, the first page

- Two halves: **רשימות** (shared) and **כל המוצרים** (every product, with this phone's prices).
- One list screen, no shopping mode: a tap marks a product as bought, a swipe
  takes it off without buying it. Both wait at the bottom of the list, under
  "ירדו מהרשימה", where one tap puts them back. The "ירדו" button beside the add
  button opens the same products under the thumb, last one first. Nothing moves
  by itself: "סיום קנייה" clears them to "קניתם בעבר" for everyone and leaves the
  rest on the list. "קניות קודמות", beside the
  search on top of a list, shows past shops by date and puts back a product or a
  whole shop.
- The products belong to the family, not to a list: כל המוצרים, the search and the
  price check use the same ones. A product on no list has `list: ""` (or the id of
  a deleted list). Deleting one for good is in כל המוצרים, and typing a
  name there that is not known offers it as a new one.
- Saved prices are shared too: each sits on its product in the general list, as a
  field `price_<id>`. Every phone keeps a full copy, so saving works with no
  connection, and `src/js/prices.mjs` settles the two copies. A phone that has
  prices from before asks once before it shares them. Both phones' prices are
  kept, and only a deletion someone made removes one.
- The search on top of a list finds any product the family knows, by any words of
  its name or by its note, and one tap adds it; Enter adds what was typed.
- A new list is one tap on a shop, or a name for anything else. The bin beside
  "עריכה" deletes a list for everyone: it asks first, its products stay in כל המוצרים, and undo brings it all back. Notes belong to
  the product, so every list shows the same one.
- Every list has a drawing. The app guesses it from the name or the shop, and a tap on
  another one, when making or editing the list, sets it for the whole family
  (`symbols.mjs`; the ids are saved, so they never change). A department takes any of the
  same symbols, from its band on the list, the edit screen or the settings.
- The add screen shows what this list had before, then all the products by
  department, so nothing has to be looked up elsewhere. It stays open: tap or type
  one product after another, and go back when done.
- A family can add, rename and delete departments, the built-in ones too (all but
  "אחר"), from a list's edit screen or the settings, and add one from a product's
  sheet. The ready-made ones (deli, bread, drinks, pantry,
  snacks) take their products out of "אחר" by themselves, and an import makes the
  departments its file names.
- A product can have a photo, from its sheet. The phone shrinks it first; the list
  shows a tiny one that travels with the product, and the full one is read only
  when someone opens it.
- Lists with nothing to buy stand last. The screen stays on while a list is open.
- One tap takes a product down to "ירדו מהרשימה": on the product when it was
  bought, on its cross when it was not. One tap there brings it back.
- "החזרת הכול", beside the search, puts everything back in one tap: what came off the
  list, what was bought before, and what the list let go. A product that was cleared and
  never bought, or deleted from the list, goes back to being one of all the products; the
  list keeps its name (`dropped`, the last 100), so it can still come back. Below, each product still has its own tap.
- "ניקוי הרשימה", there too, takes all of them off at once, the same way as
  the cross: nothing is deleted or counted as bought.
- What someone else adds while a list is open is marked "חדש", and a line on top
  goes to it. The mark goes when the product is bought or the list is opened again.
  Each phone works it out by itself; nothing of it is saved (`news.mjs`).
- A web address in a note becomes a link of its own under the product, which opens
  the site and marks nothing (`linkIn` in `format.mjs`; only http and https).
- A product is never made twice. The same name, whatever its spaces, quote marks,
  hyphens or letter case, is the product already there. A close one (לימונים, when
  there is לימון) is shown, and the person decides (`names.mjs`).
- Swipe a product either way to remove it, tap its pencil (or its quantity) to edit
  it or change its department, which then changes in every list that has it. Dragging moves whole departments (and whole lists), never
  single products: hold the handle for a moment, and they fold to their names. A
  quick touch or a scroll over a handle moves nothing.
- Undo writes the opposite of its own change only, so it never overwrites what
  someone else did in the meantime. An item's id is made from its name, so two
  phones adding the same product at once add it once.
- No connection: the lists open from the phone's own copy, also after the app was
  closed. Ticking, adding, editing and finishing a shop go on and are sent when
  the connection is back (`worksOffline` in `family.mjs`). Deleting for good,
  lists and departments wait for a connection, and say so.
- A product with saved prices shows the cheapest shop under its name, or this
  shop's price in a shop's own list. After a tick, "מחיר" opens the price form.
- A product that was only taken off, never bought, does not count as bought when
  a shop is finished.
- Past shops can be opened for all the lists together, deleted ones included.

### Recently deleted — נמחקו לאחרונה

In הגדרות. Products, lists, prices and shops the family deleted can be put back
for 30 days. Each deletion leaves one document beside the photos (`trash.mjs`),
read only when someone opens the screen, so no rule had to change.

### All products — כל המוצרים

- Every product the lists know and every product with a price on this phone, each
  once, by department. Only the same name makes the two one line.
- A product without a price opens the price form in one tap. It joins the phone's
  prices when that first price is saved, not before.
- A new name or department there reaches the lists too, with one undo for both.

### Departments and prices

There is one kind of grouping, מחלקה. Prices still carry the `category` they were
saved with, and an update never rewrites it: `deptOfProduct` (in `catalog.mjs`)
works out the department each time it is shown, first from the family's lists,
then from the saved category and the name. So older versions, old backups and
phones that are not signed in all keep working. A renamed department is saved
with prices under its first name, which `was` turns into today's name.

### Firebase

`src/js/config.mjs` names the project. The values are public by design; access
is decided by `firestore.rules`, which is pasted by hand into the console with
`OWNER_EMAIL` replaced. The web addresses the app runs on must be listed under
Authentication → Settings → Authorized domains.

Everything sits under one document, `families/home` (`emails`, `names`, `depts`,
the departments the family added, `gone`, the built-in ones it took out,
`was`, the first name of each renamed one, and `oldLists`, the names of deleted
lists, for their past shops), in
`lists`, `items`, `purchases` and `photos`. `purchases` is written on every tick, one a day
for each product, and read only when someone opens קניות קודמות (three months
back), so it costs nothing day to day.

Firestore keeps its own copy on the phone (IndexedDB), with the changes not sent
yet. Signing out, or being taken out of the family, deletes that copy.

`assets/firebase-sync.js` is the vendored SDK (firebase 13.5.1). Give it a new name
whenever its exports change: an old service worker serves the old file by name. To rebuild it, bundle
this with `esbuild --bundle --minify --format=esm --target=chrome100`:

```js
export { initializeApp } from "firebase/app";
export { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator } from "firebase/auth";
export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence, collection, doc, getDoc, getDocFromCache, getDocsFromServer, query, where, setDoc, onSnapshot, writeBatch, connectFirestoreEmulator } from "firebase/firestore";
```

The basket comparison across shops (`basketRanking`, `bestSplit`) has no screen
since v8; the logic and its checks are kept for a later version.

## Files

| Path | What it is |
|---|---|
| `src/index.html` | Page shell and dialogs |
| `src/styles/` | `fonts.css`, `app.css` (the design, and the looks that are colours only), `looks.css` (the two looks with their own lettering) |
| `src/js/units, format, schema, seed, store` | Units, text, data format and migrations, localStorage |
| `src/js/catalog, pricing, basket, compare, paste` | The logic. No DOM access |
| `src/js/family, departments, backup` | The lists: data, changes, undo, search, import, departments, and their part of the backup file. No DOM, no network |
| `src/js/sync, config, demo` | Where the lists come from: Firebase, or test data on the device |
| `src/js/names` | Is a typed name a product the family already has, or close to one |
| `src/js/trash` | What was deleted lately, and putting it back. No DOM, no network |
| `src/js/prices` | The shared prices: comparing this phone with the family |
| `src/js/phone, loader, photo` | Text size, colours and keeping the screen on; the moving cart; shrinking photos |
| `src/js/ui, gestures, pickers, forms, bag, screens/` | Drawing, dialogs, swipe and drag, and the screens |
| `firestore.rules` | Who may read and write the lists |
| `src/js/selftest.mjs` | The logic suite |
| `assets/` | Icons, the self-hosted fonts (Rubik, and Frank Ruhl Libre, Assistant and Playpen Sans Hebrew for two looks; subsets, with their licences), and the vendored Firebase SDK |
| `build.mjs` | Runs the suite, joins the modules, writes `deploy/` and `vault-mart.html` |
| `tests/` | `run.mjs` runs the suite in Node; the test plans are the human pass |
| `docs/`, `ENHANCEMENT-PLAN.md`, `UI-TEST-PLAN.md` | History: reviews and plans for v7.0 and earlier |

`deploy/` and `vault-mart.html` are generated, git-ignored and never committed.

The build joins modules into one function, so top-level names must be unique
across `src/js/`, imports cannot be renamed, and import cycles are refused. It
stops with a clear message if any of these is broken.

## Building, testing, deploying

```bash
node tests/run.mjs   # logic suite only
node build.mjs       # suite + build → deploy/ and vault-mart.html
git push             # Vercel builds and deploys
```

A failing check fails the build, so it cannot be deployed. In a browser, run
`__selftest()` in the console.

## Versioning

`APP_VERSION` (in `src/js/version.mjs`) and `SCHEMA_VERSION` are different numbers.

- **major** — the data schema changed (there is a migration)
- **minor** — new features
- **patch** — fixes

Both are shown at the bottom of הגדרות.

## Data

`localStorage` keys, all device-local:

| Key | Contents |
|---|---|
| `priceTracker.v2` | Products, prices, shops, and the category saved with each product (schema 6 — a sale snapshot may carry `regularPrice`) |
| `priceTracker.shop` | The shop you are standing in — remembered until you change it |
| `priceTracker.lastExport` | Date of the last saved backup |
| `priceTracker.calc` | The unfinished check: packs and product |
| `priceTracker.v2.backup` | Auto-backup taken before any import |
| `familyLists.signedIn` | `1` once signed in, `demo` while trying the test data |
| `familyLists.lastScreen` | Where to open next time |
| `familyLists.demo` | The test data |
| `familyLists.textSize` | `normal`, `large` or `larger` |
| `familyLists.last` | The list the plus in כל המוצרים adds to |
| `familyPrices.joined`, `.base`, `.gone` | This phone shares its prices; what both sides last agreed on; prices deleted here that the family still has |
| `familyPrices.before`, `.dropped` | Copies: everything as it was before sharing, and prices removed here because someone deleted them |

Current shop and the unfinished check are deliberately **outside** the app state, so
export, import and migration never touch them. v7.0 also wrote `priceTracker.theme`
and `priceTracker.crt`; they are now ignored.

Export and import JSON from the הגדרות screen. That export is the only backup —
the data exists on one device.


For someone signed in, the file also holds the family's lists (`familyLists`:
lists, products, purchases, photos and departments, without who is in the
family). Loading them brings back only what is missing, for the whole family,
after showing what that is; nothing that is there now changes. Older price files
load as before, and older versions read the prices from a new file.