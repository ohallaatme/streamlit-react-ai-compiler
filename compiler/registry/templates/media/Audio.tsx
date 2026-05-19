// compiler/registry/templates/media/Audio.tsx
// Template for: st.audio
// Skill: skill-media
// FSD Layer: widgets
// React Target: HTML5 <audio controls> with startTime support and MIME type hint

import { useRef, useEffect } from 'react';

export interface AudioProps {
  data: string;        // URL or base64 data URI (e.g. "data:audio/mp3;base64,...")
  format?: string;     // MIME type hint passed to <source type="..."> e.g. 'audio/mp3', 'audio/wav'
  startTime?: number;  // Seek position in seconds applied once the element is ready to play
  autoplay?: boolean;
  loop?: boolean;
  // sampleRate is a Streamlit display annotation — has no HTML5 equivalent, emitted as comment only
  // sampleRate?: number;
}

export function Audio({ data, format, startTime, autoplay = false, loop = false }: AudioProps) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    // Apply startTime once the audio element has loaded enough metadata to accept currentTime seeks.
    // onCanPlay in JSX would also work, but the ref approach avoids re-render on the callback.
    const el = audioRef.current;
    if (!el || startTime == null) return;

    const handleCanPlay = () => {
      el.currentTime = startTime;
    };

    // TODO: implement from skill-media.md
    // - If startTime is set, seek on 'canplay' rather than 'loadedmetadata' for better
    //   cross-browser compatibility (Safari may not support seeking at loadedmetadata).
    el.addEventListener('canplay', handleCanPlay, { once: true });
    return () => el.removeEventListener('canplay', handleCanPlay);
  }, [startTime]);

  return (
    // className="w-full" fills the container — native audio bar is always full-width per skill spec
    <audio
      ref={audioRef}
      controls
      autoPlay={autoplay}
      loop={loop}
      className="w-full"
    >
      {/*
        Provide the MIME type as a hint to the browser for faster codec selection.
        Falls back gracefully when format is omitted.
      */}
      <source src={data} type={format} />
      Your browser does not support the audio element.
    </audio>
  );
}
