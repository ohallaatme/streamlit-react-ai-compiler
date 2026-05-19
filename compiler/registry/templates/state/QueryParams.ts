// Template for: st.query_params
// Skill: skill-state
// FSD Layer: shared (react-app/src/shared/lib/)
// React Target: nuqs useQueryState hooks (type-safe URL search param sync)
// The <NuqsAdapter> provider must exist in react-app/src/app/providers.tsx
// (Composer adds it when skill-state.done contains nuqs_required: true).

import {
  useQueryState,
  parseAsString,
  parseAsInteger,
  parseAsFloat,
  parseAsBoolean,
  parseAsArrayOf,
} from 'nuqs';

// Parser selection by inferred Python type:
//   str   → parseAsString
//   int   → parseAsInteger
//   float → parseAsFloat
//   bool  → parseAsBoolean
//   list  → parseAsArrayOf(parseAsString)

// TODO: compiler generates one hook per st.query_params key detected in the source.
// Replace the examples below with the actual param names and types from
// conversion-manifest.json query_params section.

/**
 * usePageQueryParams — composite hook for all URL params on this page.
 *
 * Usage in a component:
 *   const { tab, setTab, page, setPage } = usePageQueryParams();
 */
export function usePageQueryParams() {
  // TODO: replace 'tab' with actual param key from st.query_params["tab"]
  const [tab, setTab] = useQueryState(
    'tab',
    parseAsString.withDefault('overview')
  );

  // TODO: replace 'page' with actual param key from st.query_params["page"]
  const [page, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1)
  );

  // TODO: add additional params here. Examples:
  //
  // Boolean param:
  // const [showAll, setShowAll] = useQueryState('showAll', parseAsBoolean.withDefault(false));
  //
  // Array param (multi-select filters):
  // const [filters, setFilters] = useQueryState('filters', parseAsArrayOf(parseAsString).withDefault([]));
  //
  // Float param:
  // const [threshold, setThreshold] = useQueryState('threshold', parseAsFloat.withDefault(0.5));

  return {
    tab, setTab,
    page, setPage,
    // TODO: add remaining params to the returned object
  };
}
