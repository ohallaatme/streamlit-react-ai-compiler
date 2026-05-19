// compiler/registry/templates/data/JsonView.tsx
// Template for: st.json
// Skill: skill-data
// FSD Layer: widgets
// React Target: react-json-view (collapsible tree)

import ReactJson, { type ThemeKeys } from 'react-json-view';

export interface JsonViewProps {
  src: unknown;
  expanded?: boolean | number;
  theme?: ThemeKeys;
  name?: string | false;
  displayDataTypes?: boolean;
  enableClipboard?: boolean;
  collapseStringsAfterLength?: number;
}

export function JsonView({
  src,
  expanded = 1,
  theme = 'rjv-default',
  name = false,
  displayDataTypes = false,
  enableClipboard = true,
  collapseStringsAfterLength = 100,
}: JsonViewProps) {
  const collapsed =
    expanded === true ? false : expanded === false ? true : (expanded as number);

  // TODO: implement from skill-data.md
  // - Streamlit `expanded=True` → collapsed=false (show all)
  // - Streamlit `expanded=False` → collapsed=true (root only)
  // - Streamlit `expanded=N` (int) → collapsed=N (depth)
  return (
    <div className="rounded bg-content1 p-3">
      <ReactJson
        src={(src ?? {}) as object}
        name={name}
        theme={theme}
        collapsed={collapsed}
        displayDataTypes={displayDataTypes}
        enableClipboard={enableClipboard}
        collapseStringsAfterLength={collapseStringsAfterLength}
        style={{ background: 'transparent', fontSize: 13 }}
      />
    </div>
  );
}
