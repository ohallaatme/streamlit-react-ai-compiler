// Template for: st.code
// Skill: skill-text
// FSD Layer: widgets
// React Target: react-syntax-highlighter (Prism) with vscDarkPlus theme

import React from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

// Supported Prism language identifiers
type SupportedLanguage =
  | 'python' | 'sql' | 'json' | 'bash' | 'typescript'
  | 'javascript' | 'yaml' | 'toml' | 'markdown' | 'text';

interface CodeBlockProps {
  // TODO: code from st.code(body) first positional argument
  code: string;
  // TODO: language from st.code(language=...) — defaults to 'python'
  language?: SupportedLanguage;
  // TODO: lineNumbers from st.code(line_numbers=True)
  lineNumbers?: boolean;
  // TODO: wrap from st.code(wrap_lines=True)
  wrapLines?: boolean;
}

export function CodeBlock({
  code,
  language = 'python',
  lineNumbers = false,
  wrapLines = false,
}: CodeBlockProps) {
  return (
    <SyntaxHighlighter
      language={language}
      style={vscDarkPlus}
      showLineNumbers={lineNumbers}
      wrapLines={wrapLines}
      wrapLongLines={wrapLines}
      customStyle={{
        borderRadius: '0.5rem',
        fontSize: '0.8125rem',
        margin: 0,
      }}
    >
      {code}
    </SyntaxHighlighter>
  );
}
