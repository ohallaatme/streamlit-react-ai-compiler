// compiler/registry/templates/chat/ChatInput.tsx
// Template for: st.chat_input
// Skill: skill-chat
// FSD Layer: features  (NOT widgets — owns user-interaction logic)
// React Target: Controlled textarea, Enter-to-submit, Shift+Enter for newline, auto-resize
//
// Output path MUST be under react-app/src/features/ — the converter enforces this.

import { useState, useRef, useCallback, useEffect, type KeyboardEvent } from 'react';

export interface ChatInputProps {
  onSubmit: (message: string) => void;
  placeholder?: string;
  disabled?: boolean;        // True while a streaming response is in flight
  maxRows?: number;          // Auto-resize cap in line count; defaults to 5
  maxChars?: number;         // Optional character limit enforced via maxLength
}

// Approximate line height used for max-height calculation (1.5rem = 24px at base font size)
const LINE_HEIGHT_REM = 1.5;

export function ChatInput({
  onSubmit,
  placeholder = 'Message…',
  disabled = false,
  maxRows = 5,
  maxChars,
}: ChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ---------------------------------------------------------------------------
  // Auto-resize textarea height as content grows, capped at maxRows
  // ---------------------------------------------------------------------------

  const resize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    // TODO: implement from skill-chat.md
    // - Reset to 'auto' first so scrollHeight reflects content height accurately
    // - Apply max-height cap via CSS (already set in className below)
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  // ---------------------------------------------------------------------------
  // Keyboard handler — Enter submits, Shift+Enter inserts newline
  // ---------------------------------------------------------------------------

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const trimmed = value.trim();
        if (trimmed && !disabled) {
          onSubmit(trimmed);
          setValue('');
        }
      }
      // Shift+Enter: allow browser default (inserts newline)
    },
    [value, disabled, onSubmit],
  );

  // ---------------------------------------------------------------------------
  // Form submit handler (send button click)
  // ---------------------------------------------------------------------------

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed && !disabled) {
        onSubmit(trimmed);
        setValue('');
      }
    },
    [value, disabled, onSubmit],
  );

  const maxHeightStyle = { maxHeight: `${maxRows * LINE_HEIGHT_REM}rem` };

  return (
    <div className="flex flex-col gap-1">
      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 rounded-xl border border-default-200 bg-content1 p-2 focus-within:border-primary transition-colors"
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          disabled={disabled}
          placeholder={placeholder}
          maxLength={maxChars}
          aria-label="Chat message input"
          style={maxHeightStyle}
          className="flex-1 resize-none bg-transparent text-sm outline-none py-1.5 px-1 overflow-y-auto leading-[1.5rem] disabled:opacity-50 disabled:cursor-not-allowed"
        />

        {/* Send button */}
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          aria-label="Send message"
          className="flex-shrink-0 rounded-lg p-2 bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:enabled:opacity-90"
        >
          {/* TODO: replace with a proper SendIcon from @heroicons/react/24/solid */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.405Z" />
          </svg>
        </button>
      </form>

      {/* Character counter — only shown when maxChars is set */}
      {maxChars != null && (
        <p
          className={`text-right text-xs ${
            value.length >= maxChars ? 'text-danger' : 'text-default-400'
          }`}
          aria-live="polite"
        >
          {value.length}/{maxChars}
        </p>
      )}
    </div>
  );
}
