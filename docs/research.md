# Bay Area Ridge Trail Hiking Tracker — Context Document for Claude Code

**Audience:** principal/SRE-level engineer. Single-user, info-only static site, hosted on Cloudflare Pages. Trail data must originate from the Bay Area Ridge Trail Council (BARTC), not OSM. Prefer ClojureScript long-term; start with the simplest stack that works.

---

## TL;DR

- **Use the BARTC's public ArcGIS Online feature layer** (Council's authoritative GIS, maintained by GreenInfo Network) as the source of trail geometry. The dashboard at `https://ridgetrail.maps.arcgis.com/apps/dashboards/cf3673d959524bd7b25f855ca8beb8ae` is backed by web map item `62f530f9b01943598eb74d15477212bc` (desktop) / `0eeaf1dddfc04c7a9c808c69ffe73879` (mobile), layer key `18cf0873b69-layer-107`. Pull the GeoJSON once at build time and commit it to the repo.
- **Minimal stack: plain `index.html` + Leaflet 1.9 from a CDN + a checked-in `trail.geojson` + a hand-edited `progress.json` mapping `Section_Number → {status: hiked|partial|not_hiked, date, notes}` + a Cloudflare Pages git connection with build command `exit 0`.** This is shippable in one afternoon.
- **ClojureScript path (shadow-cljs + Reagent) is worth doing only after the data-flow problem is solved.** Same artifacts, just a build step. Recommend deferring it until you've actually used the v1 tracker on a hike or two.

---

## 1. Bay Area Ridge Trail data sources

### 1.1 Trail status (as of May 2026)

- **Planned total: 550+ miles** ("a continuous 550+-mile trail"). Per BARTC's own About page and Wikipedia: Wikipedia's Bay Area Ridge Trail article states verbatim "It is planned to extend 550 miles (890 km); As of May 2025, 427 miles (687 km) have been established." The Council's marketing has been using "400+ miles (and growing)" on ridgetrail.org. The 7x7 article from April 2025 cites **413 miles** and Council plans to add **~25 miles in 2025** (about double the historical annual rate).
- **Segment count: 79 dedicated segments**, average length ~5.2 miles, per a Council post by trail-runner Dan Nowell ("the Ridge Trail has 79 trail segments covering 413 miles (based on Ridge Trail Planning Navigator 2.0)"). The Council's interactive dashboard confirms `Section_Number` is an integer key, and segments are tagged with a `Trail_Type` of `Primary` (the contiguous through-route) vs `Restricted`, `Connector`, `Spur`, or `Parallel`.
- **Geography:** 10 counties — Marin, Sonoma, Napa, Solano, Contra Costa, Alameda, Santa Clara, Santa Cruz, San Mateo, San Francisco — circumnavigating the Bay clockwise from the Golden Gate. 80% of dedicated miles are open to bikes and horses.

### 1.2 The official data: ArcGIS Online, hosted by BARTC's `ridgetrail` org

BARTC has no GeoJSON/GPX/KML download button on `ridgetrail.org`. The Trail Maps page only links to per-segment PDFs and an embed of an ArcGIS Dashboards app. **The actual GIS data is published as a hosted feature layer on ArcGIS Online**, in the org `ridgetrail.maps.arcgis.com`, maintained by GreenInfo Network (see `https://www.greeninfo.org/work/project/gis-support-for-500-mile-regional-ridge-trail` — they've been the data steward "for over a decade").

The dashboard configuration JSON, fetchable via the public ArcGIS REST API at
`https://www.arcgis.com/sharing/rest/content/items/cf3673d959524bd7b25f855ca8beb8ae/data?f=pjson`,
exposes the following hooks:

| What | Value |
|---|---|
| Desktop web map item ID | `62f530f9b01943598eb74d15477212bc` |
| Mobile web map item ID | `0eeaf1dddfc04c7a9c808c69ffe73879` |
| Trail layer key (inside web map) | `18cf0873b69-layer-107` |
| Logo asset | `https://ridgetrail.maps.arcgis.com/sharing/rest/content/items/e6ea3c2db94648498b2c5454866a4160/data` |

To resolve the concrete `services{N}.arcgis.com/.../FeatureServer/0` URL, hit:

```
curl 'https://www.arcgis.com/sharing/rest/content/items/62f530f9b01943598eb74d15477212bc/data?f=pjson'
```

The returned web map JSON will contain `operationalLayers[*].url` pointing at the FeatureServer. (The org's services subdomain hash is also discoverable by `curl 'https://ridgetrail.maps.arcgis.com/sharing/rest/portals/self?f=pjson'`.) Once you have the FeatureServer URL, the standard pull-as-GeoJSON pattern is:

```
GET {FeatureServer}/0/query?where=1%3D1&outFields=*&returnGeometry=true&f=geojson
```

This is anonymous-accessible because the dashboard renders without a login.

### 1.3 Confirmed attribute schema

Extracted directly from the Dashboards config — these are the real field names you'll see in the GeoJSON `properties`:

| Field | Type | Notes |
|---|---|---|
| `Section_Number` | integer | Primary key. Filter `is_not_null` is used to exclude utility rows. |
| `Section_Name` | string | Human label, e.g. "Golden Gate Bridge to Tennessee Valley". |
| `Trail_Type` | string | Enum: `Primary`, `Restricted`, `Connector`, `Spur`, `Parallel`. The Council's UI shows red solid lines only for `Primary` and `Restricted`. |
| `County` | string | One of the 9–10 county names. Faceted in the dashboard. |
| `Hike_Miles` | number | Used for the length-range filter (one-way miles). |
| `BRT_Web_Mileage` | number | Display mileage as shown on ridgetrail.org. |
| `BRT_Website` | URL | Deep link to the Council's section page. |
| `AllTrails_Link` | URL | Deep link to AllTrails. |
| `Bike_Permissions` | string | E.g. "Allowed", "Not allowed", "With restrictions". |
| `Horse_Permissions` | string | Same shape. |
| `Dog_Permissions` | string | Same shape. |
| `DedicationYear` | integer | Year the section was officially dedicated (1989 and later). |

This is exactly the metadata you need for a tracker — `Section_Number` is your stable join key for `progress.json`.

### 1.4 Licensing — important caveat

**There is no explicit open-data license on ridgetrail.org or in the ArcGIS item metadata.** The feature layer is publicly queryable (which is operationally permissive), but redistribution rights for the geometry are not formally granted. For a single-user personal site this is low-risk, but you should:

1. Bake the GeoJSON into your repo at build time (cache, don't hot-link, to avoid hammering their service).
2. Attribute the source explicitly: "Trail data © Bay Area Ridge Trail Council / GreenInfo Network, via `ridgetrail.maps.arcgis.com`."
3. Keep the repo private if you're nervous, or email `info@ridgetrail.org` for explicit reuse permission if you ever want to make it public-facing.

### 1.5 Alternative authoritative sources (fallback only)

- **OuterSpatial** has BARTC content at `https://www.outerspatial.com/organizations/bay-area-ridge-trail-council` — read-only, not a data export.
- **County / regional GIS portals** (EBRPD, MROSD, GGNRA, California State Parks) all carry their pieces of the trail under their own permissive open-data licenses, but stitching them together is project-grade work; don't go here unless BARTC asks you to take their data down.
- **OSM** has the trail as the `Bay Area Ridge Trail` relation, but the user has explicitly excluded this option.

### 1.6 Prior art (existing trackers / displays)

- **The Council's own ArcGIS Dashboard** at `ridgetrail.maps.arcgis.com/apps/dashboards/cf3673d959524bd7b25f855ca8beb8ae` (multi-faceted filter UI).
- **AllTrails** — 76 of the segments are listed individually; users can mark each as completed in AllTrails' own system, but the data is locked in their account.
- **fatherandsontoon.com/bay_area_trails.html** — personal site by a hiker who digitized routes in GIS over years; non-canonical but a good visual reference.
- **Dan Nowell's writeup at `ridgetrail.org/every-run-every-trail-a-new-adventure/`** — a runner who completed all 114 segment-routes and rolled his own analysis software. No code published.

No existing app does the specific "color in segments you've personally hiked" thing.

---

## 2. Web mapping library comparison

| Library | Bundle (min+gz, approx) | Render | License | GeoJSON line ergonomics | Style "hiked vs not" | Mobile | Fit for this project |
|---|---|---|---|---|---|---|---|
| **Leaflet 1.9** | ~42 KB JS per the official Leaflet homepage | SVG/Canvas DOM | BSD-2 | `L.geoJSON(data, {style: fn})` with feature→style function | Trivial: branch on `feature.properties.Section_Number ∈ hikedSet` and return `{color, weight, opacity, dashArray}` | Excellent — touch handlers built in | **Best fit.** Per leafletjs.com: "Weighing just about 42 KB of JS, it has all the mapping features most developers ever need." |
| **MapLibre GL JS** | ~220 KB + WebGL | GPU vector | BSD-3 (community fork of Mapbox GL JS pre-license change) | Source/layer split; use data-driven expressions like `["case", ["in", ["get", "Section_Number"], ["literal", [1,4,7]]], "#22c55e", "#94a3b8"]` | Same expression engine — but you have to rebuild layers on state changes, or use `setPaintProperty` | Excellent | Overkill for ~79 LineStrings, but the right answer if you ever want vector basemaps or 3D terrain. |
| **OpenLayers** | ~280 KB | Canvas/WebGL | BSD-2 | Powerful but verbose; `ol/style/Style` per feature | Yes via style function | Good | Industrial-strength GIS — wrong scope here. |
| **Mapbox GL JS** | ~220 KB | GPU vector | Mapbox TOS (non-OSS since v2.0 in Dec 2020 — this is what prompted the MapLibre fork) | Same as MapLibre | Same | Excellent | Avoid: requires Mapbox account, billing risk, and the API used to be OSS. MapLibre is the principled choice. |
| **deck.gl / kepler.gl** | huge | WebGL | MIT | Layer-based, declarative React | Yes | OK | Overkill. Designed for million-point datasets. |
| **Protomaps + PMTiles** | (only relevant for basemap, not data overlay — used with MapLibre) | — | BSD | n/a | n/a | n/a | Useful only if you want zero-cost self-hosted basemap tiles. See §3. |
| **d3-geo** | ~30 KB | SVG | ISC | You write the projection + path | Yes, manually | Mediocre touch UX | Don't. You'll reinvent pan/zoom badly. |

**Recommendation: Leaflet 1.9.x.** For a single-user 79-feature LineString overlay, Leaflet's DOM-rendered SVG is *more* than enough and the API is the most ergonomic for "give me a style function over `feature.properties`".

Sources:
- Leaflet GeoJSON docs: `https://leafletjs.com/examples/geojson/`
- Per Snyk's npm advisor (moving 12-month average): "The npm package leaflet receives a total of 4,508,384 downloads a week. As such, we scored leaflet popularity level to be Key ecosystem project." The performance gap vs WebGL libs becomes significant above a few hundred features on the map — 79 segments is two orders of magnitude under that threshold.
- MapLibre vs Leaflet on jawg.io: "Leaflet: Lightweight and has lower resource consumption, making it perfect for simpler maps."

---

## 3. Tile / basemap providers

For Bay Area terrain (ridges, contour relevance), only a subset are visually appropriate.

| Provider | API key | Free for personal site? | Topo / hillshade? | Attribution | Notes |
|---|---|---|---|---|---|
| **OSM standard raster** (`tile.openstreetmap.org`) | No | Yes for low traffic | No hillshade, no contours | "© OpenStreetMap contributors" | **Tile Usage Policy:** "Heavy or inappropriate use harms others' ability to edit and view the map. We may block access, without notice, if your usage degrades the service." Single-user personal site = fine. Must send a valid `User-Agent` and `Referer`; don't bulk-download. |
| **OpenTopoMap** (`tile.opentopomap.org`, mirrors at `openmaps.fr`) | No | Yes | **Yes — topographic with contours.** Best free terrain look. | "Map data: © OSM contributors, SRTM \| Map style: © OpenTopoMap (CC-BY-SA)" | Same "no heavy use" caveat. Good first basemap. |
| **Stadia Maps** (incl. Stamen Terrain, Outdoors, Alidade Smooth) | Yes (key) | **Yes — free tier explicitly allows personal/non-commercial use** including "development of a proof of concept or a personal site". Exactly 2,500 free credits/month per Stadia Maps' own pricing page. | Yes — **Stamen Terrain** has classic hillshade, "Alidade Outdoors" is hiking-tuned. | "© Stadia Maps © Stamen Design © OpenMapTiles © OpenStreetMap" | **Best fit for Bay Area terrain.** Free tier hard-limits at 429 when exhausted; no billing surprise. |
| **CartoDB / Carto Basemaps** (Positron, Dark Matter, Voyager) | Free `basemaps.cartocdn.com` endpoint | Yes for non-commercial | Clean grayscale, no terrain | "© CARTO © OpenStreetMap contributors" | Great for "neutral" basemap so your trail line pops. |
| **Thunderforest** (Outdoors, Landscape, OpenCycleMap) | Yes (key) | Free "Hobby Project" tier with key | **Yes — Outdoors style is designed for hiking: SAC-graded trails, hillshading, terrain colors.** | "© Thunderforest © OSM contributors" | Use case match is excellent. Hobby tier rate-limited but ample for one user. |
| **MapTiler** | Yes (key) | Free tier (~100k tiles/mo) | Yes — Topo, Outdoor, Satellite styles | "© MapTiler © OSM" | Vector tiles work with MapLibre. Overkill unless you switch to MapLibre. |
| **USGS National Map** | No | **Yes — public domain US government data** | **Yes — USGS Topo is the canonical American topographic map.** | "USGS The National Map" | URL: `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}` (note `{y}/{x}` order). Also `USGSImageryOnly`, `USGSImageryTopo`, `USGSShadedReliefOnly`. **Excellent for Bay Area** — the topo style shows ridgelines clearly, which is the whole point of the Ridge Trail. |
| **Esri World Topo / Imagery** | No (no-key endpoints exist) | Free for non-commercial | Yes | "Sources: Esri, USGS, NOAA, ..." | Decent fallback. Use `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`. |
| **Protomaps self-hosted (PMTiles)** | No (you host the file) | Yes — **zero ongoing cost** | Depends on your style — Protomaps basemaps style supports Hillshade if you compile a relief layer in | "© Protomaps © OpenStreetMap" | Requires MapLibre. PMTiles file for a Bay Area extract is small (<100 MB at z14). Cloudflare Pages doesn't support HTTP Range Requests on static files; either (a) chunk under the 25 MB file limit, or (b) put it in R2 with a Worker — see §7. |
| **Mapbox** | Yes (key) | Free tier (50k loads/mo, then steep) | Yes — Outdoors style | "© Mapbox © OSM" | Avoid: same MapLibre objections, plus a credit card on file. |

**Bay Area recommendation:**
1. **Primary basemap: USGS Topo** — free, no key, public domain, looks great for ridgeline terrain.
2. **Alternate: Stadia Stamen Terrain** — beautiful hillshade for screenshots.
3. **Layer switcher**: trivial in Leaflet with `L.control.layers(baseMaps, overlays)`.

---

## 4. Progress data storage

Constraints: single user, no auth, prefer no backend.

| Option | Verdict |
|---|---|
| **`progress.json` in the repo, edited locally, deployed by git push** | ✅ **Use this.** It's diffable, versioned, idempotent, and aligns with Cloudflare Pages' redeploy-on-push model. The "lag" between hike and seeing it on the map is `git commit && git push` — about 30 seconds. |
| GitHub/GitLab API write from browser with PAT | ❌ Token exposure in static site. Reject. |
| Cloudflare KV / D1 / R2 + Worker | ❌ Counts as a backend; doesn't dramatically simplify anything for one user. |
| `localStorage` only | ❌ Browser-locked, not portable, no history. |
| **`progress.json` source-of-truth + `localStorage` override for unsaved edits** | ✅✅ **Best**, with a small UI: click a segment → toggle status → it goes into `localStorage`. A "Show diff" button prints the JSON you should paste into the repo. Save-to-clipboard, then commit. No auth, no backend, no token. |

**File shape (recommended):**
```json
{
  "schema_version": 1,
  "updated": "2026-05-24",
  "segments": {
    "1":  { "status": "hiked",      "dates": ["2024-03-15"], "notes": "Tennessee Valley loop" },
    "2":  { "status": "partial",    "dates": ["2024-06-02"], "notes": "Stopped at Pantoll" },
    "3":  { "status": "not_hiked" }
  }
}
```
Keys are stringified `Section_Number` integers. `partial` exists because real-world hikes rarely align to BARTC's segment boundaries (see §6).

If the user is using shadow-cljs already, change `progress.json` → `progress.edn` and read it with `cljs.reader/read-string` — keeps the toolchain consistent with their flight-checklist app.

---

## 5. Stack recommendations

### 5.a Minimal starter stack — RECOMMENDED for v1

**Dependencies:** none locally. Leaflet from `unpkg` CDN.

**File tree:**
```
ridge-trail-tracker/
├── README.md
├── index.html                # everything inline; ~80 lines
├── data/
│   ├── trail.geojson         # fetched once from BARTC FeatureServer, committed
│   └── progress.json         # hand-edited, see §4
├── scripts/
│   └── fetch-trail.sh        # curl one-liner; documented below
└── public/
    └── favicon.ico
```

**`scripts/fetch-trail.sh`:**
```bash
#!/usr/bin/env bash
set -euo pipefail
# 1. Resolve the FeatureServer URL by inspecting the web map item
MAP_JSON=$(curl -sf 'https://www.arcgis.com/sharing/rest/content/items/62f530f9b01943598eb74d15477212bc/data?f=pjson')
LAYER_URL=$(echo "$MAP_JSON" | jq -r '.operationalLayers[] | select(.id|test("18cf0873b69-layer-107")) | .url')
echo "Layer: $LAYER_URL"
# 2. Pull everything as GeoJSON
curl -sf "${LAYER_URL}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson" \
  | jq '.' > data/trail.geojson
echo "Wrote data/trail.geojson ($(wc -c < data/trail.geojson) bytes)"
```

**`index.html` (essence):**
```html
<!doctype html><html><head>
<meta charset="utf-8"><title>Ridge Trail Progress</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
        integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<style>html,body,#map{height:100%;margin:0} .legend{background:#fff;padding:6px 8px;font:14px/16px system-ui}</style>
</head><body><div id="map"></div><script>
const map = L.map('map').setView([37.8, -122.3], 9);
L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
  { maxZoom: 16, attribution: 'USGS The National Map' }).addTo(map);

const STYLE = {
  hiked:     { color: '#16a34a', weight: 5, opacity: 0.9 },
  partial:   { color: '#eab308', weight: 5, opacity: 0.9, dashArray: '8 6' },
  not_hiked: { color: '#dc2626', weight: 3, opacity: 0.6 },
  other:     { color: '#94a3b8', weight: 2, opacity: 0.5, dashArray: '4 4' } // connectors, spurs
};

Promise.all([
  fetch('data/trail.geojson').then(r => r.json()),
  fetch('data/progress.json').then(r => r.json()),
]).then(([trail, progress]) => {
  L.geoJSON(trail, {
    style: f => {
      if (f.properties.Trail_Type !== 'Primary' && f.properties.Trail_Type !== 'Restricted')
        return STYLE.other;
      const p = progress.segments[String(f.properties.Section_Number)];
      return STYLE[p?.status || 'not_hiked'];
    },
    onEachFeature: (f, layer) => {
      const p = f.properties;
      const prog = progress.segments[String(p.Section_Number)];
      layer.bindPopup(`
        <b>#${p.Section_Number} ${p.Section_Name}</b><br>
        ${p.County} County · ${p.BRT_Web_Mileage} mi · dedicated ${p.DedicationYear}<br>
        Status: <b>${prog?.status || 'not_hiked'}</b>${prog?.notes ? '<br>' + prog.notes : ''}<br>
        <a href="${p.BRT_Website}" target="_blank">Council page</a> ·
        <a href="${p.AllTrails_Link}" target="_blank">AllTrails</a>
      `);
    }
  }).addTo(map);
});
</script></body></html>
```

**Deploy:**
1. `git init && gh repo create ridge-trail-tracker --private --source=.`
2. Cloudflare Pages → Create Project → Connect to git → pick the repo.
3. Build settings: **Framework preset: None. Build command: `exit 0`. Build output directory: `/` (or `.`).**
4. First push → live at `https://ridge-trail-tracker.pages.dev` in ~30 seconds.

**Honest assessment:** This is the entire project. It's about 100 lines of HTML + a shell script + two data files. You will not get value from adding more machinery until you've used this on a hike and discovered what's missing.

### 5.b ClojureScript upgrade path

**Scaffold:**
```bash
npx create-cljs-project ridge-trail-tracker
cd ridge-trail-tracker
npm install leaflet
# shadow-cljs.edn: add :dependencies [[reagent "1.2.0"]]
```

**`shadow-cljs.edn`:**
```clojure
{:source-paths ["src"]
 :dependencies [[reagent "1.2.0"]]
 :builds
 {:app {:target :browser
        :output-dir "public/js"
        :asset-path "/js"
        :modules {:main {:init-fn ridge.app/init}}
        :release {:compiler-options {:optimizations :advanced}}}}}
```

**JS interop pattern (Leaflet from npm, used directly without a wrapper):**
```clojure
(ns ridge.app
  (:require ["leaflet" :as L]
            [reagent.core :as r]
            [reagent.dom.client :as rdc]
            [cljs.reader :as edn]))

(defonce !map (atom nil))
(defonce !progress (r/atom {}))  ; {section-num {:status :hiked :dates [...] :notes ""}}

(def style-for
  {:hiked     #js {:color "#16a34a" :weight 5 :opacity 0.9}
   :partial   #js {:color "#eab308" :weight 5 :opacity 0.9 :dashArray "8 6"}
   :not_hiked #js {:color "#dc2626" :weight 3 :opacity 0.6}
   :other     #js {:color "#94a3b8" :weight 2 :opacity 0.5 :dashArray "4 4"}})

(defn segment-style [feature]
  (let [props (.-properties feature)
        type  (.-Trail_Type props)
        sec   (.-Section_Number props)
        prog  (get @!progress sec)]
    (cond
      (not (#{"Primary" "Restricted"} type)) (:other style-for)
      :else (style-for (or (:status prog) :not_hiked)))))

(defn init-map! []
  (let [m (.setView (.map L "map") #js [37.8 -122.3] 9)]
    (-> (.tileLayer L "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}"
                    #js {:maxZoom 16 :attribution "USGS The National Map"})
        (.addTo m))
    (reset! !map m)))

(defn load-data! []
  (-> (js/Promise.all #js [(.then (js/fetch "/data/trail.geojson") #(.json %))
                           (.then (js/fetch "/data/progress.edn") #(.text %))])
      (.then (fn [[trail edn-text]]
               (reset! !progress (:segments (edn/read-string edn-text)))
               (-> (.geoJSON L trail #js {:style segment-style
                                          :onEachFeature add-popup!})
                   (.addTo @!map))))))

(defn init [] (init-map!) (load-data!))
```

**Reagent for the side panel** (list of segments with checkboxes):
```clojure
(defn segment-list []
  [:ul.segments
   (for [[num data] (sort-by key @!progress)]
     ^{:key num}
     [:li {:class (name (:status data))}
      [:input {:type "checkbox"
               :checked (= :hiked (:status data))
               :on-change #(swap! !progress assoc-in [num :status]
                                  (if (.. % -target -checked) :hiked :not_hiked))}]
      (str "#" num)])])
```

**Build / deploy:**
- Dev: `npx shadow-cljs watch app`
- Release: `npx shadow-cljs release app`
- Cloudflare Pages build command: `npm install && npx shadow-cljs release app`
- Output directory: `public/` (containing `index.html`, `js/main.js`, `data/*`).

**Honest assessment:** For a 79-line dataset and a single user, the ClojureScript version doesn't make the app *better*; it makes it *yours*. If the user's flight-checklist app already uses shadow-cljs + EDN, the consistency argument is real — but I'd still ship v1 in plain HTML, then port v2 once requirements have stabilized. The Closure compiler `:advanced` optimization step adds ~10 seconds to every deploy.

---

## 6. Segment-by-segment interaction design

### 6.1 Styling hiked vs not-hiked

**Leaflet:** see code in §5.a. The `style` callback receives the GeoJSON feature, you return a `{color, weight, opacity, dashArray}` object. To update styles after toggling state without re-creating the layer:

```js
geoJsonLayer.eachLayer(layer => {
  layer.setStyle(STYLE[progress.segments[layer.feature.properties.Section_Number]?.status || 'not_hiked']);
});
```

**MapLibre:** data-driven expression:
```js
map.setPaintProperty('segments', 'line-color',
  ['match', ['to-string', ['get', 'Section_Number']],
    ...flatten(hikedIds.map(id => [id, '#16a34a'])),
    /* default */ '#dc2626']);
```
or, easier, set a `properties.hiked_state` field on each feature in JS first and use `['get', 'hiked_state']`.

### 6.2 Click-to-popup

Use `onEachFeature: (feature, layer) => layer.bindPopup(html)`. The `Section_Name`, `BRT_Web_Mileage`, `County`, `DedicationYear`, `BRT_Website`, and `AllTrails_Link` fields are all in the BARTC data — render them directly.

### 6.3 Partial-segment problem

BARTC's segments are 5.2 miles on average — many hikes won't align. Options, in order of complexity:

1. **`status: "partial"` with a `notes` string** — pragmatic, what you'll actually use.
2. **Per-segment percentage** (`{ status: "partial", progress: 0.6 }`) — render as a partial line by computing a subline with `@turf/along` and `@turf/line-slice`. Requires Turf.js (~150 KB) or hand-rolled geometry. Only worth it if you find yourself caring.
3. **Recording your own GPX tracks** and computing intersection with the official line — out of scope for v1.

**Recommendation: pick option 1.** Show `partial` as a dashed yellow line; trust your notes.

### 6.4 Side panel with checkbox list

The Council's dashboard already does this — see the "Ridge Trail Sections List" widget in their dashboard JSON. For a tracker, replicate the pattern: scrollable list on the left, map on the right, clicking a list item zooms the map (`map.fitBounds(layer.getBounds())` + `layer.openPopup()`). The Reagent code in §5.b shows the structure.

---

## 7. Deployment specifics — Cloudflare Pages

### 7.1 Setup

- **Git-connected** is the right default. Cloudflare Pages rebuilds on every push to your default branch and gives preview deploys for PRs.
- Free plan: **500 builds/month, unlimited bandwidth, unlimited requests, unlimited sites, 100 custom domains per project.** You will never hit any of these limits.
- **Note:** Cloudflare's April 8, 2025 blog post *"Your frontend, backend, and database — now in one Cloudflare Worker"* (blog.cloudflare.com/full-stack-development-on-cloudflare-workers/) states: *"Cloudflare Pages will continue to be supported, but, going forward, all of our investment, optimizations, and feature work will be dedicated to improving Workers."* Pages still works fine — for a personal static site, prefer Pages until you hit a wall. Migration path is straightforward (`wrangler pages` → `wrangler deploy` with `assets` binding).

### 7.2 Build commands

| Stack | Build command | Output dir |
|---|---|---|
| Plain HTML (§5.a) | `exit 0` (per Cloudflare's own docs for static HTML deploys) | `/` |
| shadow-cljs (§5.b) | `npm ci && npx shadow-cljs release app` | `public` |
| With trail data refetch | `./scripts/fetch-trail.sh && npx shadow-cljs release app` — but better to commit the GeoJSON and refresh it manually a few times a year |

### 7.3 Custom domain

Cloudflare Pages → Project → Custom domains → add `ridge.example.com`. If your domain's DNS is already on Cloudflare, the CNAME is auto-provisioned and SSL is automatic. If not, you'll be asked to change nameservers or add a CNAME — same as any modern host.

### 7.4 GeoJSON / large-file gotchas

- **Cloudflare Pages does not support HTTP Range Requests on static assets.** This matters only for PMTiles self-hosting; doesn't affect regular GeoJSON.
- **25 MB per-file limit** on Cloudflare Pages. A FeatureServer pull of the entire Ridge Trail GeoJSON is well under 5 MB even with full geometry, so you're fine.
- For larger files (PMTiles, big GeoJSON), move them to **Cloudflare R2** and front with a tiny Worker (10 lines for range-request passthrough). Out of scope here.
- Cache headers: Pages defaults are sensible. If you do start fetching `trail.geojson` from a CDN at runtime, gzip cuts it ~6×.

---

## 8. Recommendation

**Ship 5.a today.** Open `index.html`, drop in the Leaflet snippet from §5.a, run `scripts/fetch-trail.sh`, hand-write `data/progress.json` with the 5 segments you've actually hiked, `git push`, point Cloudflare Pages at the repo, done. Total time: 1–2 hours, most of it spent figuring out which segments are which.

**Migrate to 5.b** (shadow-cljs/Reagent) once you have ≥ 1 of:
- The plain HTML version is hitting a wall (state management gets messy because you've added: trip planner, multi-day route assembly, GPX import, elevation profile).
- You want to share code with the flight-checklist app.
- You have a free Sunday and want to.

**Do not** start with anything more complex than 5.a. The cost of the wrong abstraction is much higher than the cost of rewriting 100 lines of HTML.

---

## 9. Caveats

- The exact `services{N}.arcgis.com/.../FeatureServer/0` URL for the BARTC trail layer was not directly retrieved during research; the discovery path via web map item `62f530f9b01943598eb74d15477212bc` and layer key `18cf0873b69-layer-107` is documented above and one curl call resolves it. If the Council reorganizes their AGOL org, this lookup re-runs identically.
- **Licensing of the BARTC data is unspecified, not "open."** Treat it as "permitted for personal use with attribution," not redistributable. For a private/personal site this is the typical implicit norm for public ArcGIS layers but it is not a formal grant. Contact `info@ridgetrail.org` if you ever want to publish derivatives.
- Mileage figures are inconsistent across sources: Wikipedia says 427 mi (May 2025), the Council's homepage says "400+", 7x7 (April 2025) says 413 mi from Dan Nowell, BARTC's About page says "over 400 miles … 80% of which is open to bikes and horses". Trust the `BRT_Web_Mileage` field on individual segments and sum them — that's the source of truth.
- Cloudflare Pages is in maintenance mode as of April 2025; new sites should still use it but be aware of the eventual migration to Workers with Static Assets.
- All URLs and item IDs verified in this research session (May 2026).