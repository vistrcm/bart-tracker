# Bay Area Ridge Trail — Progress Tracker

A single-page map of progress along the Bay Area Ridge Trail. Pure HTML +
Leaflet, no build step, deployable to any static host. Progress data is read
**live** from a private Google Sheet on each page load.

## Run it

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## How it works

- **Trail geometry** is a static, committed `data/trail.geojson` (the official
  BARTC route — see Attribution).
- **Progress** (hiked/partial status, miles, dates, notes) lives in a **private
  Google Sheet**. The page fetches it at runtime as JSON from a Google Apps
  Script web app, so editing the sheet updates the map on the next reload — no
  rebuild, no commit. The sheet itself is never shared; only the web app
  endpoint is public, and it runs **read-only**.

```
Google Sheet (private)
   │  read-only, web app runs as the deployer
   ▼
Apps Script web app  /exec  ──fetch JSON──▶  index.html (Leaflet map)
```

If the endpoint is unreachable, the map still renders the trail with every
section shown as not-yet-hiked (progress is best-effort; see the fetch in
`index.html`).

## Files

- `index.html` — the whole frontend (Leaflet from CDN; sidebar + map).
- `data/trail.geojson` — official BARTC route from their public ArcGIS Online
  feature layer. 113 features (Primary, Restricted, plus connectors/spurs/
  parallels). Regenerate with `scripts/fetch-trail.sh`.
- `apps-script/` — the Google Apps Script web app, managed with `clasp`:
  - `Code.gs` — `doGet` reads the private sheet via the Sheets advanced service
    (read-only scope) and returns
    `{ segments: { "<#>": { status, miles_completed, dates, notes } } }`.
  - `appsscript.json` — manifest: web app `executeAs: USER_DEPLOYING` +
    `access: ANYONE_ANONYMOUS`, scope `spreadsheets.readonly`.
- `data/progress.json` — **not used by the app.** A stale snapshot of the old
  hand-edited format, kept only as a reference/sample. Live data comes from the
  sheet.
- `scripts/fetch-trail.sh` — refresh `trail.geojson` from BARTC's ArcGIS layer.

## Known limitation: duplicate section numbers

BARTC's `Section_Number` is **not unique** — `#32` and `#63` each cover two
distinct Primary segments (e.g. `#32` = McGary Road *and* Lynch Canyon). The map
zooms correctly because it keys on the unique `OBJECTID`, but progress is joined
on `Section_Number`, so marking one half of `#32`/`#63` marks both. The sheet has
no column to distinguish them today, so this is left as a documented quirk.

## Color coding

- 🟢 green solid — Hiked
- 🟡 yellow dashed — Partial
- 🔴 red — Not yet hiked (Primary/Restricted segments)
- ⚪ gray dashed — Connector / Spur / Parallel (not part of the through-route)

## Attribution

Trail data © Bay Area Ridge Trail Council / GreenInfo Network, via
`ridgetrail.maps.arcgis.com`. Basemap: USGS The National Map (public domain).
