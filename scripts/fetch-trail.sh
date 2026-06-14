#!/usr/bin/env bash
# Re-fetch the Bay Area Ridge Trail official route from BARTC's ArcGIS Online
# feature layer. Run periodically (a few times a year).
set -euo pipefail

WEBMAP_ITEM="62f530f9b01943598eb74d15477212bc"
LAYER_KEY="18cf0873b69-layer-107"

cd "$(dirname "$0")/.."

echo "Resolving FeatureServer URL from web map ${WEBMAP_ITEM}..."
LAYER_URL=$(curl -sf "https://www.arcgis.com/sharing/rest/content/items/${WEBMAP_ITEM}/data?f=pjson" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print([l['url'] for l in d['operationalLayers'] if l['id']=='${LAYER_KEY}'][0])")
echo "  -> ${LAYER_URL}"

echo "Pulling GeoJSON..."
curl -sf "${LAYER_URL}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson" \
  -o data/trail.geojson

echo "Wrote data/trail.geojson ($(wc -c < data/trail.geojson) bytes)"
