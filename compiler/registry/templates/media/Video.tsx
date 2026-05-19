// compiler/registry/templates/media/Video.tsx
// Template for: st.video
// Skill: skill-media
// FSD Layer: widgets
// React Target: react-player for YouTube/Vimeo embeds; HTML5 <video> for local/blob/data URIs
//
// The Planner annotates "playerType": "embed" | "native" | "unknown" at Phase 2.
// - embed   → emit only the ReactPlayer branch
// - native  → emit only the HTML5 <video> branch
// - unknown → emit both with a ReactPlayer.canPlay() runtime guard (this template)

import ReactPlayer from 'react-player';

export interface VideoProps {
  data: string;                         // URL, local path, blob URL, or data URI
  playerType?: 'embed' | 'native' | 'unknown'; // Planner annotation; defaults to runtime detection
  width?: number;
  height?: number;
  useContainerWidth?: boolean;
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  subtitles?: string;                   // URL to a .vtt track file (optional)
}

export function Video({
  data,
  playerType = 'unknown',
  width,
  height,
  useContainerWidth = false,
  autoplay = false,
  loop = false,
  muted = false,
  subtitles,
}: VideoProps) {
  // TODO: implement from skill-media.md
  // - embed:   render ReactPlayer inside an aspect-video wrapper
  // - native:  render HTML5 <video controls> with optional <track> for subtitles
  // - unknown: runtime ReactPlayer.canPlay(data) check, then branch accordingly

  const isEmbed = playerType === 'embed' || (playerType === 'unknown' && ReactPlayer.canPlay(data));

  const containerStyle = !useContainerWidth && (width || height)
    ? { width: width ?? 'auto', height: height ?? 'auto' }
    : undefined;

  if (isEmbed) {
    return (
      // aspect-video = 16:9 — standard video aspect ratio; overridden by explicit height
      <div
        className={useContainerWidth ? 'w-full aspect-video' : undefined}
        style={containerStyle}
      >
        <ReactPlayer
          url={data}
          controls
          width="100%"
          height="100%"
          playing={autoplay}
          loop={loop}
          muted={muted}
          // react-player config — additional platform-specific options can be added here
          config={{
            youtube: { playerVars: { modestbranding: 1 } },
          }}
        />
      </div>
    );
  }

  // Native HTML5 video path
  return (
    <video
      controls
      autoPlay={autoplay}
      loop={loop}
      muted={muted}
      playsInline
      className={useContainerWidth ? 'w-full' : undefined}
      style={containerStyle}
    >
      <source src={data} />
      {subtitles && (
        <track
          kind="subtitles"
          src={subtitles}
          srcLang="en"
          label="English"
          default
        />
      )}
      Your browser does not support the video element.
    </video>
  );
}
