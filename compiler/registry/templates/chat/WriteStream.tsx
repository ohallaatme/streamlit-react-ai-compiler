// compiler/registry/templates/chat/WriteStream.tsx
// Template for: st.write_stream
// Skill: skill-chat
// FSD Layer: widgets
// React Target: EventSource (SSE) or ReadableStream fetch consumer with blinking cursor
//
// The Planner sets "streamMode": "sse" | "fetch" at Phase 2.
// When streamMode is absent the runtime prop switch below is used.

import { useState, useEffect, useCallback } from 'react';

export interface WriteStreamProps {
  streamUrl: string;                      // API endpoint returning SSE or a streaming response
  streamMode?: 'sse' | 'fetch';          // Planner annotation; defaults to 'sse'
  onComplete?: (fullText: string) => void;
}

// ---------------------------------------------------------------------------
// Blinking cursor shown while the stream is active
// ---------------------------------------------------------------------------

function BlinkingCursor() {
  return (
    <span
      className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5 align-text-bottom"
      aria-hidden="true"
    />
  );
}

// ---------------------------------------------------------------------------
// SSE consumer
// ---------------------------------------------------------------------------

function useSSEStream(streamUrl: string, enabled: boolean, onComplete?: (text: string) => void) {
  const [chunks, setChunks] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    // TODO: implement from skill-chat.md
    // - Check for '[DONE]' sentinel before appending
    // - Close EventSource on onerror to prevent infinite reconnect
    // - Call onComplete with joined chunks when done

    const es = new EventSource(streamUrl);
    setIsStreaming(true);
    setChunks([]);

    es.onmessage = (e) => {
      if (e.data === '[DONE]') {
        setIsStreaming(false);
        onComplete?.(chunks.join(''));
        es.close();
        return;
      }
      setChunks(prev => [...prev, e.data]);
    };

    es.onerror = () => {
      setIsStreaming(false);
      es.close();
    };

    return () => {
      es.close();
      setIsStreaming(false);
    };
  // chunks intentionally excluded from deps to avoid closure-stale onComplete call;
  // onComplete receives the accumulated value via the setter form instead
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl, enabled]);

  return { chunks, isStreaming };
}

// ---------------------------------------------------------------------------
// Fetch streaming consumer
// ---------------------------------------------------------------------------

function useFetchStream(streamUrl: string, enabled: boolean, onComplete?: (text: string) => void) {
  const [chunks, setChunks] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const startStream = useCallback(async () => {
    // TODO: implement from skill-chat.md
    // - Use TextDecoder with { stream: true } for multi-byte character safety
    // - Cancel reader via AbortController on unmount
    setIsStreaming(true);
    setChunks([]);
    const controller = new AbortController();
    const accumulated: string[] = [];

    try {
      const res = await fetch(streamUrl, { signal: controller.signal });
      if (!res.body) throw new Error('Response body is null');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        accumulated.push(chunk);
        setChunks(prev => [...prev, chunk]);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error('[WriteStream] Fetch stream error:', err);
      }
    } finally {
      setIsStreaming(false);
      onComplete?.(accumulated.join(''));
    }

    return () => controller.abort();
  }, [streamUrl, onComplete]);

  useEffect(() => {
    if (!enabled) return;
    const cleanup = startStream();
    return () => { cleanup.then(fn => fn?.()); };
  }, [enabled, startStream]);

  return { chunks, isStreaming };
}

// ---------------------------------------------------------------------------
// Exported component
// ---------------------------------------------------------------------------

export function WriteStream({ streamUrl, streamMode = 'sse', onComplete }: WriteStreamProps) {
  const useStream = streamMode === 'fetch' ? useFetchStream : useSSEStream;
  const { chunks, isStreaming } = useStream(streamUrl, true, onComplete);

  return (
    <div className="whitespace-pre-wrap leading-relaxed text-sm" aria-live="polite" aria-atomic="false">
      {chunks.join('')}
      {isStreaming && <BlinkingCursor />}
    </div>
  );
}
