// compiler/registry/templates/charts/PointMap.tsx
// Template for: st.map
// Skill: skill-charts-geo
// FSD Layer: widgets
// React Target: react-map-gl (MapLibre GL) + deck.gl ScatterplotLayer

import Map from 'react-map-gl/maplibre';
import { DeckGL } from '@deck.gl/react';
import { ScatterplotLayer } from '@deck.gl/layers';
import { scaleLinear, scaleOrdinal } from '@visx/scale';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';

// TODO: Replace with the generated row type for the page's LCAG micro-cube
type DataRow = Record<string, unknown>;

// TODO: Replace with resolved column names from build-plan props.latitude / props.longitude
// Analyzer resolves these via lat/lon alias detection:
// LAT aliases: lat, latitude, LAT, LATITUDE, Lat, Latitude
// LON aliases: lon, lng, longitude, LON, LNG, LONGITUDE, Lon, Long, Longitude
const DEFAULT_LAT_COLUMN = 'LAT';
const DEFAULT_LON_COLUMN = 'LON';

// MapLibre-compatible base map requiring no API key
const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

interface PointMapProps {
  data: DataRow[];
  latColumn?: string;     // resolved lat column name (auto-detected by Analyzer)
  lonColumn?: string;     // resolved lon column name (auto-detected by Analyzer)
  sizeColumn?: string;    // optional numeric — maps to point radius via scaleLinear [4, 20]
  colorColumn?: string;   // optional categorical — maps to fill color via ordinal scale
  zoom?: number;
  height?: number;
}

// TODO: Color palette as [R, G, B] tuples for deck.gl getFillColor
const COLOR_PALETTE: [number, number, number][] = [
  [59, 130, 246],   // blue-500
  [16, 185, 129],   // emerald-500
  [245, 158, 11],   // amber-500
  [239, 68, 68],    // red-500
  [139, 92, 246],   // violet-500
  [236, 72, 153],   // pink-500
  [20, 184, 166],   // teal-500
  [249, 115, 22],   // orange-500
];

export function PointMap({
  data,
  latColumn = DEFAULT_LAT_COLUMN,
  lonColumn = DEFAULT_LON_COLUMN,
  sizeColumn,
  colorColumn,
  zoom = 4,
  height = 500,
}: PointMapProps) {
  // TODO: Replace with actual micro-cube key from build-plan props.data
  // const { data } = useCrossFilter<DataRow>('lcag.__replace_with_cube_key__');

  // TODO: 1. Derive initial view state from data centroid (mean lat/lon)
  const initialViewState = useMemo(() => {
    if (!data.length) return { latitude: 0, longitude: 0, zoom };
    const latSum = data.reduce((s, d) => s + Number(d[latColumn]), 0);
    const lonSum = data.reduce((s, d) => s + Number(d[lonColumn]), 0);
    return { latitude: latSum / data.length, longitude: lonSum / data.length, zoom };
  }, [data, latColumn, lonColumn, zoom]);

  // TODO: 2. Size scale — maps sizeColumn domain to radius [4, 20] in pixels
  const sizeScale = useMemo(() => {
    if (!sizeColumn) return () => 6;
    const values = data.map((d) => Number(d[sizeColumn]));
    return scaleLinear({ domain: [Math.min(...values), Math.max(...values)], range: [4, 20] });
  }, [data, sizeColumn]);

  // TODO: 3. Color scale — ordinal mapping from category to deck.gl [R, G, B] tuple
  const colorGroups = useMemo(
    () => colorColumn ? [...new Set(data.map((d) => String(d[colorColumn])))] : [],
    [data, colorColumn]
  );
  const colorScaleIndex = useMemo(
    () => Object.fromEntries(colorGroups.map((g, i) => [g, i % COLOR_PALETTE.length])),
    [colorGroups]
  );

  // TODO: 4. Build ScatterplotLayer — substitute actual column accessors
  const layer = useMemo(
    () =>
      new ScatterplotLayer<DataRow>({
        id: 'point-map-scatter',
        data,
        getPosition: (d) => [Number(d[lonColumn]), Number(d[latColumn])],
        getRadius: (d) => sizeColumn ? sizeScale(Number(d[sizeColumn])) : 6,
        getFillColor: (d) =>
          colorColumn
            ? COLOR_PALETTE[colorScaleIndex[String(d[colorColumn])] ?? 0]
            : [59, 130, 246],
        getLineColor: [255, 255, 255],
        lineWidthMinPixels: 1,
        radiusUnits: 'pixels',
        pickable: true,
        updateTriggers: {
          getRadius: [sizeColumn, data],
          getFillColor: [colorColumn, data],
        },
      }),
    [data, latColumn, lonColumn, sizeColumn, colorColumn, sizeScale, colorScaleIndex]
  );

  return (
    <div className="relative w-full rounded-lg overflow-hidden border border-slate-200" style={{ height }}>
      {/* TODO: 5. DeckGL wraps the MapLibre base map and handles layer rendering */}
      <DeckGL
        initialViewState={initialViewState}
        controller
        layers={[layer]}
        // TODO: 6. Tooltip — show lat, lon, and optional size/color columns
        getTooltip={({ object }) => {
          if (!object) return null;
          const row = object as DataRow;
          const lines: string[] = [
            `${latColumn}: ${Number(row[latColumn]).toFixed(5)}`,
            `${lonColumn}: ${Number(row[lonColumn]).toFixed(5)}`,
            ...(sizeColumn ? [`${sizeColumn}: ${Number(row[sizeColumn]).toLocaleString()}`] : []),
            ...(colorColumn ? [`${colorColumn}: ${String(row[colorColumn])}`] : []),
          ];
          return { html: `<div class="text-xs space-y-0.5">${lines.map((l) => `<div>${l}</div>`).join('')}</div>` };
        }}
      >
        {/* TODO: 7. Swap MAP_STYLE to Mapbox Streets v12 if VITE_MAPBOX_TOKEN is set */}
        <Map mapStyle={MAP_STYLE} />
      </DeckGL>

      {/* TODO: 8. Color legend — render when colorColumn is set */}
      {colorColumn && colorGroups.length > 0 && (
        <div className="absolute bottom-8 left-2 bg-white/90 backdrop-blur-sm rounded border border-slate-200 p-2 text-xs space-y-1">
          {colorGroups.slice(0, 8).map((group, i) => {
            const [r, g, b] = COLOR_PALETTE[i % COLOR_PALETTE.length];
            return (
              <div key={group} className="flex items-center gap-1.5">
                <span
                  className="inline-block w-3 h-3 rounded-full flex-shrink-0"
                  style={{ background: `rgb(${r},${g},${b})` }}
                />
                <span className="text-slate-700">{group}</span>
              </div>
            );
          })}
          {colorGroups.length > 8 && (
            <div className="text-slate-500">+{colorGroups.length - 8} more</div>
          )}
        </div>
      )}
    </div>
  );
}
