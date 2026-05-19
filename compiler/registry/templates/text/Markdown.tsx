// Template for: st.markdown
// Skill: skill-text
// FSD Layer: widgets
// React Target: ReactMarkdown + remark-gfm (+ rehype-raw when unsafe_allow_html=True)

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
// TODO: import rehypeRaw from 'rehype-raw' — only when unsafe_allow_html=True

interface MarkdownProps {
  // TODO: content from st.markdown(body) first positional argument
  content: string;
  // TODO: unsafeHtml from st.markdown(unsafe_allow_html=True)
  // WARNING: enables raw HTML rendering — reviewed by Gemini (XSS risk)
  unsafeHtml?: boolean;
  className?: string;
}

export function Markdown({ content, unsafeHtml = false, className = '' }: MarkdownProps) {
  // TODO: when unsafeHtml=true, add rehypePlugins={[rehypeRaw]} and import rehype-raw
  // TODO: compiler sets unsafeHtml statically — no runtime toggle needed

  return (
    <div className={`prose prose-sm dark:prose-invert max-w-none ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // rehypePlugins={unsafeHtml ? [rehypeRaw] : []}  // TODO: uncomment when needed
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
