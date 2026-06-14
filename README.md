# Bay Area Ridge Trail — Progress Tracker (POC)

A single-page demo of progress along the Bay Area Ridge Trail. Pure HTML +
Leaflet, no build step, deployable to any static host.

## Run it

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Files

- `index.html` — the whole app (Leaflet from CDN; sidebar + map).
- `data/trail.geojson` — official BARTC route, fetched from their public ArcGIS
  Online feature layer. 113 features (79 Primary + 3 Restricted + connectors/
  spurs/parallels). Regenerate with `scripts/fetch-trail.sh`.
- `data/progress.json` — **mocked** progress data. Keys are stringified
  `Section_Number`s. Status is `hiked` | `partial` | `not_hiked`. Edit by hand.
- `scripts/fetch-trail.sh` — refresh trail data from BARTC's ArcGIS layer.

## Mock data design

The mocked completed sections are chosen to form geographically coherent
clusters, so the map tells a believable story rather than looking like a random
scatter:

1. **Marin north-bound push (#1–9, partial #10):** a contiguous chain starting
   at the Golden Gate Bridge through the Marin Headlands, Mt Tam, Bolinas
   Ridge, Sam P. Taylor SP, White Hill, Loma Alta, Lucas Valley OSP, and
   turning back partway through Indian Tree OSP.
2. **Sonoma weekend (#14–18):** Helen Putnam → Petaluma → Jack London SP →
   North Sonoma Mtn → Annadel. A contiguous Sonoma County run.
3. **East Bay ridges (#47–49, partial #50):** Tilden → Redwood → Anthony
   Chabot, with EBMUD/Cull Canyon only partly done.
4. **Closing the SF loop (#78–83):** Sweeney Ridge → Skyline College/Milagra
   → Mussel Rock → Lake Merced → Stern Grove → Presidio (which physically
   abuts segment #1 at the Golden Gate Bridge).
5. **One scattered partial:** Sierra Azul (#66), the typical "did the western
   half from Lexington Reservoir" story.

Color coding on the map:
- 🟢 green solid — Hiked
- 🟡 yellow dashed — Partial
- 🔴 red — Not yet hiked (Primary/Restricted segments)
- ⚪ gray dashed — Connector / Spur / Parallel (not part of the through-route)

## Attribution

Trail data © Bay Area Ridge Trail Council / GreenInfo Network, via
`ridgetrail.maps.arcgis.com`. Basemap: USGS The National Map (public domain).
