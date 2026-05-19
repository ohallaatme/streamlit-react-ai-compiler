// compiler/registry/templates/chat/ChatMessage.tsx
// Template for: st.chat_message
// Skill: skill-chat
// FSD Layer: widgets
// React Target: Role-based message bubble (user/assistant/avatar)

export interface ChatMessageProps {
  role: 'user' | 'assistant' | string;
  content: string;
  avatar?: string;       // URL (http/https, /, data:) or emoji character
  name?: string;         // Display name rendered above the bubble
  contentType?: 'text' | 'markdown';  // Planner annotation — 'markdown' adds ReactMarkdown wrapper
}

// ---------------------------------------------------------------------------
// Derive a stable pastel background color from an arbitrary role string.
// Used for custom roles (neither 'user' nor 'assistant').
// ---------------------------------------------------------------------------

function roleColorHash(role: string): string {
  // TODO: implement from skill-chat.md
  // - Map role string to a consistent HSL pastel using char code sum
  const hue = role.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360;
  return `hsl(${hue}, 60%, 90%)`;
}

// ---------------------------------------------------------------------------
// Avatar cell
// ---------------------------------------------------------------------------

function Avatar({ avatar, role }: { avatar?: string; role: string }) {
  const isUrl =
    typeof avatar === 'string' &&
    (avatar.startsWith('http') || avatar.startsWith('/') || avatar.startsWith('data:'));

  const fallback = role.length > 0 ? role[0].toUpperCase() : '?';

  return (
    <div
      className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-default-200 overflow-hidden select-none"
      aria-hidden="true"
    >
      {isUrl ? (
        <img src={avatar} alt={role} className="w-full h-full object-cover" />
      ) : avatar ? (
        <span role="img" aria-label={role} className="text-base leading-none">{avatar}</span>
      ) : (
        <span className="text-sm font-medium text-default-600">{fallback}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exported component
// ---------------------------------------------------------------------------

export function ChatMessage({ role, content, avatar, name, contentType = 'text' }: ChatMessageProps) {
  const isUser = role === 'user';

  // Bubble background color
  const bubbleStyle =
    role === 'user'
      ? undefined                               // Tailwind class handles user color
      : role === 'assistant'
      ? undefined                               // Tailwind class handles assistant color
      : { backgroundColor: roleColorHash(role) }; // Custom role → inline style

  const bubbleColorClass =
    role === 'user'
      ? 'bg-primary/10'
      : role === 'assistant'
      ? 'bg-default/10'
      : '';  // overridden by bubbleStyle for custom roles

  // TODO: implement from skill-chat.md
  // - contentType === 'markdown' → wrap content in <ReactMarkdown> with rehype-sanitize
  // - contentType === 'text'     → plain <p> (current implementation)

  return (
    <div
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
      data-role={role}
    >
      <Avatar avatar={avatar} role={role} />

      <div
        className={`max-w-[70%] rounded-2xl px-4 py-2.5 ${
          isUser ? 'rounded-br-none' : 'rounded-bl-none'
        } ${bubbleColorClass}`}
        style={bubbleStyle}
      >
        {name && (
          <p className="text-xs text-default-400 mb-1 font-medium">{name}</p>
        )}
        <p className="text-sm leading-relaxed">{content}</p>
      </div>
    </div>
  );
}
