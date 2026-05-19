---
name: skill-charts-geo
version: 1.0
model: sonnet-4-6
elements: [st.map, st.pydeck_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-geo.json
---

## Purpose

Converts Streamlit `st.map` and `st.pydeck_chart` into React map components backed by `react-map-gl` (MapLibre GL JS) and `deck.gl`. Output consumes the page-level LCAG micro-cube via `useCrossFilter()` — these widgets never fire their own Snowflake queries. The skill is responsible for:

1. **`st.map`** — Auto-detecting `lat`/`lon` columns by name pattern, generating a `react-map-gl` `<Map>` with a `ScatterplotLayer` rendered via `@deck.gl/layers` over a MapLibre base tile layer.
2. **`st.pydeck_chart`** — Parsing the PyDeck JSON configuration extracted from the Python call, mapping known PyDeck layer types to their `deck.gl` equivalents, and assembling a `<DeckGL>` component with the correct `initialViewState`.
3. Calling `gemini_review` when an unknown PyDeck layer type is encountered.

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-geo`. Each entry has one of two shapes:

### st.map entry

```jsonc
{
  "skill": "skill-charts-geo",
  "element": "st.map",
  "sourceFile": "streamlit/locations.py",
  "sourceLine": 55,
  "pageRoute": "/locations",
  "componentName": "StoreLocationMap",
  "props": {
    "data": "lcag.store_locations",   // micro-cube reference
    "latitude": "LAT",                // resolved lat column (auto-detected by Analyzer)
    "longitude": "LON",               // resolved lon column
    "size": "FOOTPRINT_SQM",          // optional numeric — point radius
    "color": "REGION",                // optional categorical — point color group
    "zoom": 4,
    "useContainerWidth": true,
    "height": 500
  },
  "snowflakeColumnTypes": {
    "LAT": "FLOAT",
    "LON": "FLOAT",
    "FOOTPRINT_SQM": "NUMBER(10,2)",
    "REGION": "VARCHAR(64)"
  }
}
```

### st.pydeck_chart entry

```jsonc
{
  "skill": "skill-charts-geo",
  "element": "st.pydeck_chart",
  "sourceFile": "streamlit/heatmap.py",
  "sourceLine": 112,
  "pageRoute": "/heatmap",
  "componentName": "DeliveryHeatmap",
  "props": {
    "data": "lcag.deliveries",
    "height": 500
  },
  "pydeckSpec": {
    "initialViewState": {
      "latitude": 37.76,
      "longitude": -122.4,
      "zoom": 11,
      "pitch": 50
    },
    "layers": [
      {
        "type": "HexagonLayer",
        "id": "hexagon-layer",
        "data": "__lcag__",           // sentinel: use micro-cube data
        "getPosition": ["LON", "LAT"],
        "radius": 200,
        "elevationScale": 4
      }
    ]
  }
}
```

Also read `compiler/registry/by-skill/skill-charts-geo.json` for the shared library import list and template paths.

## Conversion Patterns

### 1. Standard imports

**For st.map (PointMap):**

```typescript
import Map from 'react-map-gl/maplibre';
import { DeckGL } from '@deck.gl/react';
import { ScatterplotLayer } from '@deck.gl/layers';
import { scaleOrdinal, scaleLinear } from '@visx/scale';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
```

**For st.pydeck_chart (DeckGLMap):**

```typescript
import Map from 'react-map-gl/maplibre';
import { DeckGL } from '@deck.gl/react';
import {
  ScatterplotLayer,
  HexagonLayer,
  ArcLayer,
  TextLayer,
  IconLayer,
  HeatmapLayer,
  PathLayer,
  PolygonLayer,
} from '@deck.gl/layers';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useState, useMemo } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
```

### 2. Lat/lon column auto-detection (st.map)

The Analyzer resolves lat/lon columns and writes them into `props.latitude` / `props.longitude`. The converter should trust these values but apply a runtime guard:

```typescript
const LAT_ALIASES = ['lat', 'latitude', 'LAT', 'LATITUDE', 'Lat', 'Latitude'];
const LON_ALIASES = ['lon', 'lng', 'longitude', 'LON', 'LNG', 'LONGITUDE', 'Lon', 'Long', 'Longitude'];

// Runtime guard — use in useEffect to warn if columns missing at runtime
function resolveGeoColumns(
  row: Record<string, unknown>
): { lat: number; lon: number } | null {
  for (const k of LAT_ALIASES) if (k in row) {
    for (const j of LON_ALIASES) if (j in row) return { lat: Number(row[k]), lon: Number(row[j]) };
  }
  return null;
}
```

### 3. st.map component shell (ScatterplotLayer)

```tsx
export function StoreLocationMap() {
  const { data } = useCrossFilter<StoreLocationRow>('lcag.store_locations');
  const latColumn = 'LAT';
  const lonColumn = 'LON';
  const sizeColumn: string | undefined = 'FOOTPRINT_SQM';
  const colorColumn: string | undefined = 'REGION';

  const colorScale = scaleOrdinal({
    domain: [...new Set(data.map((d) => String(d[colorColumn ?? ''])))],
    range: [
      [59, 130, 246], [16, 185, 129], [245, 158, 11],
      [239, 68, 68], [139, 92, 246], [236, 72, 153],
    ] as [number, number, number][],
  });

  const sizeScale = useMemo(() => {
    if (!sizeColumn) return () => 6;
    const values = data.map((d) => Number(d[sizeColumn]));
    return scaleLinear({ domain: [Math.min(...values), Math.max(...values)], range: [4, 20] });
  }, [data, sizeColumn]);

  const layer = new ScatterplotLayer({
    id: 'scatter-layer',
    data,
    getPosition: (d) => [Number(d[lonColumn]), Number(d[latColumn])],
    getRadius: (d) => sizeColumn ? sizeScale(Number(d[sizeColumn])) : 6,
    getFillColor: (d) =>
      colorColumn ? colorScale(String(d[colorColumn])) as [number, number, number] : [59, 130, 246],
    getLineColor: [255, 255, 255],
    lineWidthMinPixels: 1,
    radiusUnits: 'pixels',
    pickable: true,
  });

  return (
    <div className="relative w-full" style={{ height: 500 }}>
      <DeckGL
        initialViewState={{ latitude: 0, longitude: 0, zoom: 4 }}
        controller
        layers={[layer]}
        getTooltip={({ object }) =>
          object
            ? {
                html: `
                  <div class="text-xs">
                    <div>${latColumn}: ${Number((object as Record<string, unknown>)[latColumn]).toFixed(4)}</div>
                    <div>${lonColumn}: ${Number((object as Record<string, unknown>)[lonColumn]).toFixed(4)}</div>
                    ${sizeColumn ? `<div>${sizeColumn}: ${(object as Record<string, unknown>)[sizeColumn]}</div>` : ''}
                    ${colorColumn ? `<div>${colorColumn}: ${(object as Record<string, unknown>)[colorColumn]}</div>` : ''}
                  </div>`,
              }
            : null
        }
      >
        <Map mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json" />
      </DeckGL>
    </div>
  );
}
```

### 4. PyDeck layer type mapping (st.pydeck_chart)

Map each `layer.type` string in the PyDeck spec to the corresponding `deck.gl` class:

```typescript
const PYDECK_TO_DECKGL: Record<string, unknown> = {
  ScatterplotLayer,
  HexagonLayer,
  ArcLayer,
  TextLayer,
  IconLayer,
  HeatmapLayer,
  PathLayer,
  PolygonLayer,
  // GeoJsonLayer, GridLayer, etc. added as needed
};
```

For each layer spec object, instantiate the corresponding class and forward all non-`type`/non-`id`/non-`data` properties as layer config. If `layer.data === '__lcag__'`, substitute the micro-cube data reference:

```typescript
const deckLayers = useMemo(() => {
  return pydeckSpec.layers.map((layerSpec) => {
    const LayerClass = PYDECK_TO_DECKGL[layerSpec.type];
    if (!LayerClass) {
      // Unknown layer — gemini_review is called at build time (see §Gemini Review Trigger)
      console.warn(`Unknown PyDeck layer type: ${layerSpec.type}`);
      return null;
    }
    const { type, data: layerData, getPosition, ...rest } = layerSpec;
    return new (LayerClass as any)({
      id: layerSpec.id ?? `layer-${layerSpec.type}`,
      data: layerData === '__lcag__' ? data : layerData,
      getPosition: Array.isArray(getPosition)
        ? (d: Record<string, unknown>) => [Number(d[getPosition[0]]), Number(d[getPosition[1]])]
        : getPosition,
      pickable: true,
      ...rest,
    });
  }).filter(Boolean);
}, [data, pydeckSpec]);
```

### 5. DeckGLMap component shell

```tsx
export function DeliveryHeatmap() {
  const { data } = useCrossFilter<DeliveriesRow>('lcag.deliveries');
  const [viewState, setViewState] = useState(pydeckSpec.initialViewState);

  const deckLayers = useMemo(() => buildDeckLayers(data, pydeckSpec), [data]);

  return (
    <div className="relative w-full" style={{ height: 500 }}>
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: vs }) => setViewState(vs as typeof viewState)}
        controller
        layers={deckLayers}
      >
        <Map mapStyle="https://basemaps.cartocdn.com/gl/positron-gl-style/style.json" />
      </DeckGL>
    </div>
  );
}
```

### 6. Map tile provider

Always default to the CartoDB Positron style (`https://basemaps.cartocdn.com/gl/positron-gl-style/style.json`) which requires no API key and is MapLibre-compatible. If the Streamlit source uses a Mapbox token (detected as `pdk.settings.mapbox_key` in the PyDeck spec), emit a `VITE_MAPBOX_TOKEN` env var reference and swap the style URL to the Mapbox Streets v12 style.

### 7. Props interface derivation

**PointMap (st.map):**

```typescript
interface PointMapProps {
  data: Record<string, unknown>[];
  latColumn: string;
  lonColumn: string;
  sizeColumn?: string;
  colorColumn?: string;
  zoom?: number;
  height?: number;
}
```

**DeckGLMap (st.pydeck_chart):**

```typescript
interface DeckGLMapProps {
  data: Record<string, unknown>[];
  pydeckSpec: {
    initialViewState: { latitude: number; longitude: number; zoom: number; pitch?: number; bearing?: number };
    layers: PyDeckLayerSpec[];
  };
  height?: number;
}
```

## Output — File Writing

- Write one `.tsx` file per build-plan entry to `react-app/src/widgets/charts/{ComponentName}.tsx`.
  - `st.map` entries use `compiler/registry/templates/charts/PointMap.tsx` as the base template.
  - `st.pydeck_chart` entries use `compiler/registry/templates/charts/DeckGLMap.tsx` as the base template.
- Export each chart from `react-app/src/widgets/charts/index.ts` as a named export.
- File header comment: `// Generated from streamlit/locations.py:55 (st.map) via skill-charts-geo`.

## Hook Signal

On successful completion of all build-plan entries for this skill, write the sentinel file:

```
compiler/orchestrator/signals/skill-charts-geo.done
```

Content: `{ "skill": "skill-charts-geo", "filesWritten": ["..."], "elementCounts": { "st.map": N, "st.pydeck_chart": N }, "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output (and halt this skill's writes) when **any** of:

1. A PyDeck layer `type` string is not present in the `PYDECK_TO_DECKGL` mapping — the unknown layer cannot be converted safely; Gemini decides whether to skip the layer, substitute a `ScatterplotLayer` approximation, or block compilation entirely.
2. `props.latitude` and `props.longitude` are both `null` AND the Analyzer could not auto-detect lat/lon columns — the component would render an empty map with no data points.
3. `pydeckSpec.initialViewState` is missing or has `latitude`/`longitude` both equal to `0` — this often indicates a default/unset view state that would render the map at the wrong location.
4. A PyDeck layer references an external data URL (not `'__lcag__'`) — external fetches bypass the LCAG pattern; Gemini decides whether to route through a TanStack Query hook instead.
5. The element appeared with a `dynamic` flag in the conversion manifest (data shape inferred at runtime).

If `gemini_review` returns `approve`, proceed. If `revise`, halt and write the diagnostic to `compiler/orchestrator/diagnostics/skill-charts-geo.review.md` for the Orchestrator to surface.
