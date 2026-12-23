# Market Vault · השוואת מחירים

A one-handed, offline-first Hebrew (RTL) price checker. Standing at the shelf:
pick the product, type the price, read one word — **מחיר טוב**, **מחיר רגיל** or
**יקר**. Prices are always compared **per unit** (₪ per 100g / kg / L / unit), so
a bigger pack never wins just by looking cheaper at the till.

No framework, no dependencies, no network calls at runtime. Data lives in the
browser's `localStorage` on one device and is never uploaded.

## The home screen — בדיקה

- The shop is remembered until you change it.
- Likely products for that shop are one tap away; choosing one fills in the pack
  it usually comes in, so normally only the price is typed.
- The three categories with the most products sit above them. Tapping one shows
  only its products; "עוד" opens the rest.
- A pack starts as one kilo (1 × 1 ק״ג) with the price empty. A product with a
  recorded pack uses that one; one counted in units or ml starts with no size.
- The number pad and save button sit at the bottom, under the thumb. The phone's
  own keyboard stays closed (`inputmode="none"`).
- The answer compares with the product's **usual** price: the median regular
  price on record. Within 5% is "רגיל"; below is "טוב"; above is "יקר". With
  nothing to compare to, the app says so instead of guessing.
- "השוואה לאריזה נוספת" compares two or three packs with each other.

History, the shopping list and data tidying live on the other tabs.

## Files

| Path | What it is |
|---|---|
| `src/index.html` | Page shell and dialogs |
| `src/styles/` | `fonts.css`, and `app.css`: one design, light and dark |
| `src/js/units, format, schema, seed, store` | Units, text, data format and migrations, localStorage |
| `src/js/catalog, pricing, basket, compare, paste` | The logic. No DOM access |
| `src/js/ui, pickers, forms, screens/` | Drawing, dialogs and the four screens |
| `src/js/selftest.mjs` | The logic suite |
| `assets/` | Icons and the self-hosted IBM Plex Sans Hebrew subsets |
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
| `priceTracker.v2` | Products, prices, categories, shops (schema 6 — a sale snapshot may carry `regularPrice`) |
| `priceTracker.shop` | The shop you are standing in — remembered until you change it |
| `priceTracker.lastExport` | Date of the last saved backup |
| `priceTracker.calc` | The unfinished check: packs and product |
| `priceTracker.v2.backup` | Auto-backup taken before any import |

Current shop and the unfinished check are deliberately **outside** the app state, so
export, import and migration never touch them. v7.0 also wrote `priceTracker.theme`
and `priceTracker.crt`; they are now ignored.

Export and import JSON from the הגדרות screen. That export is the only backup —
the data exists on one device.
