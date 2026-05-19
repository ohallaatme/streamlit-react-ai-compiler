---
name: skill-chat
version: 1.0
model: sonnet-4-6
elements: [st.write_stream, st.chat_message, st.chat_input, st.status]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-chat.json
---

## Purpose

Convert Streamlit chat and streaming elements (`st.write_stream`, `st.chat_message`, `st.chat_input`, `st.status`) into a cohesive React chat interface. Streaming text compiles to an EventSource / ReadableStream consumer with a blinking cursor and incremental append. Chat messages compile to role-based bubbles (user right-aligned, assistant left-aligned, custom roles color-derived from a string hash). Chat input compiles to a controlled textarea with Enter-to-submit / Shift+Enter-for-newline keyboard handling and auto-resize. Status containers compile to collapsible cards that show a spinner while running and collapse to a summary on completion.

`st.chat_input` is the only element in this skill that targets the `features` FSD layer (it owns user-interaction logic). All others target `widgets`.

**No chat element reads from the LCAG micro-cube.** Chat elements are stateful streaming UI — they hold their own local state in `useState` / `useReducer` and communicate via callback props or a Zustand chat slice. Do not wire them to TanStack Query.

## Input — Build Plan Section

The Planner produces a `build-plan.json` slice for `skill-chat` shaped like:

```json
{
  "skill": "skill-chat",
  "components": [
    {
      "id": "assistant_stream_1",
      "element": "st.write_stream",
      "template": "chat/WriteStream.tsx",
      "outputPath": "react-app/src/widgets/AssistantStream/AssistantStream.tsx",
      "props": {
        "streamUrl": "/api/chat/stream",
        "streamMode": "sse",
        "onComplete": "handleStreamComplete"
      }
    },
    {
      "id": "chat_message_1",
      "element": "st.chat_message",
      "template": "chat/ChatMessage.tsx",
      "outputPath": "react-app/src/widgets/ChatMessage/ChatMessage.tsx",
      "props": {
        "role": "assistant",
        "avatar": null,
        "name": "Assistant"
      }
    },
    {
      "id": "chat_input_1",
      "element": "st.chat_input",
      "template": "chat/ChatInput.tsx",
      "outputPath": "react-app/src/features/ChatInput/ChatInput.tsx",
      "props": {
        "placeholder": "Ask a question...",
        "maxChars": null,
        "disabled": false
      }
    },
    {
      "id": "thinking_status_1",
      "element": "st.status",
      "template": "chat/StatusCard.tsx",
      "outputPath": "react-app/src/widgets/ThinkingStatus/ThinkingStatus.tsx",
      "props": {
        "label": "Thinking...",
        "expanded": true
      }
    }
  ],
  "sharedContext": {
    "streaming": "EventSource for SSE / ReadableStream for fetch streaming",
    "roles": "user→right-align+user-color, assistant→left-align+assistant-color",
    "sendKey": "Enter to submit, Shift+Enter for newline"
  }
}
```

## Conversion Patterns

### 1. st.write_stream — incremental streaming text

The Planner annotates each `write_stream` with `"streamMode": "sse" | "fetch"` based on the Python backend type. Emit the corresponding consumer:

**SSE mode (`streamMode: "sse"`):**
```typescript
// const [chunks, setChunks] = useState<string[]>([]);
// const [isStreaming, setIsStreaming] = useState(false);
//
// useEffect(() => {
//   const es = new EventSource(streamUrl);
//   setIsStreaming(true);
//   es.onmessage = (e) => {
//     if (e.data === '[DONE]') {
//       setIsStreaming(false);
//       onComplete?.(chunks.join(''));
//       es.close();
//       return;
//     }
//     setChunks(prev => [...prev, e.data]);
//   };
//   es.onerror = () => { setIsStreaming(false); es.close(); };
//   return () => es.close();
// }, [streamUrl]);
```

**Fetch stream mode (`streamMode: "fetch"`):**
```typescript
// async function startStream() {
//   setIsStreaming(true);
//   const res = await fetch(streamUrl);
//   const reader = res.body!.getReader();
//   const decoder = new TextDecoder();
//   while (true) {
//     const { done, value } = await reader.read();
//     if (done) break;
//     setChunks(prev => [...prev, decoder.decode(value, { stream: true })]);
//   }
//   setIsStreaming(false);
//   onComplete?.(chunks.join(''));
// }
```

**Render:**
```typescript
interface WriteStreamProps {
  streamUrl: string;
  streamMode?: 'sse' | 'fetch';
  onComplete?: (fullText: string) => void;
}

// <div className="whitespace-pre-wrap leading-relaxed">
//   {chunks.join('')}
//   {isStreaming && <BlinkingCursor />}
// </div>

// BlinkingCursor: <span className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5" aria-hidden="true" />
```

Key rules:
- `[DONE]` sentinel is the SSE stream termination signal by convention — always check for it before appending.
- On unmount, always close the EventSource or cancel the reader to prevent state updates on unmounted components.
- `chunks` is an array (not a single concatenated string) to avoid O(n²) string concatenation during streaming.

### 2. st.chat_message — role-based message bubble

```typescript
interface ChatMessageProps {
  role: 'user' | 'assistant' | string;
  content: string;
  avatar?: string;      // URL or emoji character
  name?: string;        // Display name shown above bubble
}

// isUser = role === 'user'
// avatarFallback = role[0].toUpperCase()
// bubbleColor: role === 'user' → 'bg-primary/10', role === 'assistant' → 'bg-default/10',
//              custom role → bg derived from roleColorHash(role) (see below)

// function roleColorHash(role: string): string {
//   const hue = role.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360;
//   return `hsl(${hue}, 60%, 90%)`;  // pastel, always readable
// }

// Layout:
// <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
//   <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-default-200 overflow-hidden">
//     {avatar url: <img src={avatar} alt={role} className="w-full h-full object-cover" />}
//     {avatar emoji: <span role="img" aria-label={role}>{avatar}</span>}
//     {no avatar: <span className="text-sm font-medium">{avatarFallback}</span>}
//   </div>
//   <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 ${isUser ? 'rounded-br-none' : 'rounded-bl-none'}`}
//        style={{ backgroundColor: bubbleColor }}>
//     {name && <p className="text-xs text-default-400 mb-1">{name}</p>}
//     <p className="text-sm leading-relaxed">{content}</p>
//   </div>
// </div>
```

Key rules:
- `content` may contain Markdown — if the build-plan `props.contentType` is `"markdown"`, wrap `content` in `<ReactMarkdown>` (import from `react-markdown`).
- Avatar is a URL if it starts with `http`, `https`, `/`, or `data:`; otherwise treat as an emoji character.
- Never hardcode colors — use Tailwind utility classes or CSS custom properties so the theme is swappable.

### 3. st.chat_input — controlled textarea with keyboard handling

`st.chat_input` targets the `features` FSD layer. Output path must be under `react-app/src/features/`, never `widgets/`.

```typescript
interface ChatInputProps {
  onSubmit: (message: string) => void;
  placeholder?: string;
  disabled?: boolean;
  maxRows?: number;      // default 5 — auto-resize cap
  maxChars?: number;     // optional character limit
}

// State: { value: string }
//
// Auto-resize: textareaRef.current.style.height = 'auto'; textareaRef.current.style.height = scrollHeight + 'px';
// Cap at maxRows * lineHeight using a CSS max-height + overflow-y: auto.
//
// onKeyDown handler:
//   if (e.key === 'Enter' && !e.shiftKey) {
//     e.preventDefault();
//     if (value.trim()) { onSubmit(value.trim()); setValue(''); }
//   }
//   // Shift+Enter: no preventDefault, browser inserts newline naturally
//
// Layout:
// <form onSubmit={handleSubmit} className="flex items-end gap-2 p-2 border border-default-200 rounded-xl bg-content1">
//   <textarea
//     ref={textareaRef}
//     value={value}
//     onChange={...}
//     onKeyDown={...}
//     rows={1}
//     disabled={disabled}
//     placeholder={placeholder}
//     className="flex-1 resize-none bg-transparent text-sm outline-none py-1.5 px-1 max-h-[calc(5*1.5rem)] overflow-y-auto"
//   />
//   <button type="submit" disabled={disabled || !value.trim()} aria-label="Send message"
//           className="flex-shrink-0 rounded-lg p-2 bg-primary text-white disabled:opacity-40">
//     <SendIcon className="w-4 h-4" />
//   </button>
// </form>
//
// {maxChars && <p className="text-xs text-default-400 text-right mt-1">{value.length}/{maxChars}</p>}
```

Key rules:
- `disabled` must propagate to both the textarea and the submit button — it is `true` while a stream response is in flight.
- Character limit (`maxChars`) is enforced via `maxLength` on the textarea; the counter is informational.
- Use `useCallback` for `handleSubmit` and `onKeyDown` to avoid re-renders if this component is inside a large message list.

### 4. st.status — collapsible streaming status card

```typescript
import { Spinner } from '@nextui-org/react';

interface StatusCardProps {
  label: string;
  state: 'running' | 'complete' | 'error';
  children?: React.ReactNode;   // sub-step content rendered inside card body
  expanded?: boolean;            // initial expansion state
  errorMessage?: string;
}

// Local state: { isOpen: boolean } — initialised from `expanded` prop
//
// running:
//   header: <Spinner size="sm" /> + label
//   body: children (visible)
//   border: border-default-300
//
// complete:
//   header: <CheckCircleIcon /> (Heroicons, text-success) + label (strikethrough optional)
//   body: collapsed (isOpen toggled by clicking header)
//   border: border-success/30
//
// error:
//   header: <XCircleIcon /> (Heroicons, text-danger) + label
//   body: errorMessage displayed
//   border: border-danger/30
//
// Layout:
// <div className={`rounded-xl border p-3 text-sm transition-colors ${borderClass}`}>
//   <button
//     onClick={() => state !== 'running' && setIsOpen(o => !o)}
//     className="flex w-full items-center gap-2 text-left"
//     aria-expanded={isOpen}
//   >
//     {icon}
//     <span className="flex-1 font-medium">{label}</span>
//     {state !== 'running' && <ChevronIcon isOpen={isOpen} />}
//   </button>
//   {isOpen && <div className="mt-2 pl-6 text-default-500">{children ?? errorMessage}</div>}
// </div>
```

Key rules:
- Header button is non-interactive (`pointer-events-none` or `disabled`) while `state === 'running'` — toggling a live status is confusing UX.
- `children` accepts arbitrary React nodes so nested `<StatusCard>` components can represent sub-steps (e.g., Streamlit's `st.status` context manager nesting).
- Animate open/close with Framer Motion `AnimatePresence` + `motion.div` height animation for the body — do not use CSS `display: none` (breaks animation).
- Do not use Zustand for this component's `isOpen` state — it is fully local UI state.

## Output — File Writing

For each component in the build-plan slice:

1. Read the template at `compiler/registry/templates/{template}`.
2. Substitute the component name, interface, and props from the build-plan entry.
3. For `st.write_stream`: emit only the relevant stream consumer branch (`sse` or `fetch`) unless `streamMode` is absent — in that case emit both with a runtime prop switch.
4. For `st.chat_message`: add `react-markdown` import and `<ReactMarkdown>` wrapper when `props.contentType === "markdown"`.
5. Write to `outputPath`. Enforce FSD layer: `st.chat_input` → `features/`; all others → `widgets/`. Reject any Planner path that violates this and escalate to Orchestrator.
6. Write a co-located `index.ts` barrel export.
7. Append each component to `compiler/orchestrator/build-plan.json` → `composer_inputs`.

Never write to `react-app/src/pages/` — page wiring is owned by the Composer (Phase 4).

## Hook Signal

Emit a single newline-delimited JSON record to `compiler/orchestrator/.signals/skill-chat.jsonl` after each component completes:

```json
{"skill":"skill-chat","component":"assistant_stream_1","status":"ok","outputPath":"react-app/src/widgets/AssistantStream/AssistantStream.tsx","element":"st.write_stream","streamMode":"sse","ts":"2026-05-18T10:22:14Z"}
```

Include a `"streamMode"` field for `st.write_stream` components; omit for all others.

The Orchestrator's PostToolUse watcher tails this file to update progress and trigger the Composer once all `skill-chat` components report `status:"ok"`.

## Gemini Review Trigger

Request a Gemini secondary review when **any** of the following hold:

- `st.write_stream` `streamMode` is absent or `"unknown"` — stream consumer selection is non-deterministic.
- `st.chat_message` `content` is user-supplied (risk of XSS if rendered as raw HTML; confirm `react-markdown` is used and `rehype-sanitize` is applied).
- `st.chat_input` `maxChars` is `null` and the backend has no server-side length cap — potential prompt injection surface.
- `st.status` nests more than 3 levels deep (Framer Motion AnimatePresence stacking may cause z-index / animation conflicts).
- Any component imports from outside `shared/`, `widgets/`, or `features/` (FSD layer violation).
- `st.chat_input` output path is not under `react-app/src/features/` — reject and escalate to Orchestrator.

Gemini review payload: the generated component file + the build-plan slice. Block Phase 4 (Compose) for the affected page until Gemini returns `approved: true`.
