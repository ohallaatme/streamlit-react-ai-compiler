// compiler/registry/templates/charts/DeckGLMap.tsx
// Template for: st.pydeck_chart
// Skill: skill-charts-geo
// FSD Layer: widgets
// React Target: deck.gl (multi-layer) + react-map-gl (MapLibre GL)

import Map from 'react-map-gl/maplibre';
import { DeckGL } from '@deck.gl/react';
import type { Layer } from '@deck.gl/core';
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
import { useMemo, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';

// TODO: Replace with the generated row type for the page's LCAG micro-cube
type DataRow = Record<string, unknown>;

// MapLibre-compatible base map — no API key required
// TODO: Swap to Mapbox Streets v12 URL if pydeck_chart.settings.mapbox_key is present
//       in the original Python source; set VITE_MAPBOX_TOKEN env var accordingly
const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

// TODO: Extend this map as additional PyDeck layer types are encountered
// If a layer.type is NOT in this map, skill-charts-geo calls gemini_review before compilation
const PYDECK_TO_DECKGL: Record<string, unknown> = {
  ScatterplotLayer,
  HexagonLayer,
  ArcLayer,
  TextLayer,
  IconLayer,
  HeatmapLayer,
  PathLayer,
  PolygonLayer,
};

// Shape of one layer spec as extracted from the PyDeck JSON by the Analyzer
interface PyDeckLayerSpec {
  type: string;
  id?: string;
  data?: unknown;           // '__lcag__' sentinel → use micro-cube data; otherwise inline array
  getPosition?: [string, string] | string;
  [prop: string]: unknown;
}

interface PyDeckViewState {
  latitude: number;
  longitude: number;
  zoom: number;
  pitch?: number;
  bearing?: number;
}

interface DeckGLMapProps {
  data: DataRow[];     // page LCAG micro-cube data
  pydeckSpec: {
    initialViewState: PyDeckViewState;
    layers: PyDeckLayerSpec[];
  };
  height?: number;
}

// TODO: Build deck.gl Layer instances from a parsed PyDeck spec
// Called inside useMemo — pure function, no hooks
function buildDeckLayers(data: DataRow[], layers: PyDeckLayerSpec[]): Layer[] {
  return layers
    .map((layerSpec, index) => {
      const LayerClass = PYDECK_TO_DECKGL[layerSpec.type] as (new (props: Record<string, unknown>) => Layer) | undefined;

      if (!LayerClass) {
        // TODO: This branch should never be reached at runtime — skill-charts-geo blocks
        //       compilation via gemini_review when an unknown layer type is encountered.
        console.warn(`[DeckGLMap] Unknown PyDeck layer type: "${layerSpec.type}". Layer skipped.`);
        return null;
      }

      const { type, data: layerData, getPosition, ...rest } = layerSpec;

      // TODO: '__lcag__' sentinel — substitute the micro-cube data array
      const resolvedData = layerData === '__lcag__' ? data : (layerData as DataRow[]);

      // TODO: getPosition can be an array of column name strings ['LON', 'LAT']
      //       or a pre-built accessor string — normalize to a function
      const positionAccessor =
        Array.isArray(getPosition)
          ? (d: DataRow) => [Number(d[getPosition[0]]), Number(d[getPosition[1]])] as [number, number]
          : getPosition;

      return new LayerClass({
        id: layerSpec.id ?? `${type}-${index}`,
        data: resolvedData,
        ...(positionAccessor ? { getPosition: positionAccessor } : {}),
        pickable: true,
        ...rest,
      });
    })
    .filter((l): l is Layer => l !== null);
}

export function DeckGLMap({ data, pydeckSpec, height = 500 }: DeckGLMapProps) {
  // TODO: Replace with actual micro-cube key from build-plan props.data
  // const { data } = useCrossFilter<DataRow>('lcag.__replace_with_cube_key__');

  // TODO: 1. Controlled view state — allows the map to be panned/zoomed by the user
  const [viewState, setViewState] = useState<PyDeckViewState>(pydeckSpec.initialViewState);

  // TODO: 2. Build layer instances — recomputes when data or spec changes
  const deckLayers = useMemo(
    () => buildDeckLayers(data, pydeckSpec.layers),
    [data, pydeckSpec.layers]
  );

  return (
    <div className="relative w-full rounded-lg overflow-hidden border border-slate-200" style={{ height }}>
      {/* TODO: 3. DeckGL with controlled viewState + MapLibre base map */}
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: vs }) => setViewState(vs as PyDeckViewState)}
        controller
        layers={deckLayers}
        // TODO: 4. Generic tooltip — shows all pickable data keys
        //          Replace with field-specific tooltip after reviewing layerSpec props
        getTooltip={({ object }) => {
          if (!object) return null;
          const row = object as DataRow;
          const html = Object.entries(row)
            .slice(0, 6) // limit to first 6 fields to avoid overflow
            .map(([k, v]) => `<div><span class="font-medium">${k}:</span> ${String(v)}</div>`)
            .join('');
          return { html: `<div class="text-xs space-y-0.5 p-1">${html}</div>` };
        }}
      >
        {/* TODO: 5. Swap MAP_STYLE if Mapbox token is present (see comment at top of file) */}
        <Map mapStyle={MAP_STYLE} />
      </DeckGL>
    </div>
  );
}
