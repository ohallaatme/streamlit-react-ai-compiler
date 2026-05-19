---
name: skill-media
version: 1.0
model: sonnet-4-6
elements: [st.image, st.logo, st.audio, st.video, st.pdf]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-media.json
---

## Purpose

Convert Streamlit media elements (`st.image`, `st.logo`, `st.audio`, `st.video`, `st.pdf`) into performant, accessible React components. Single images compile to native `<img>` with lazy loading; image lists compile to Embla Carousel galleries. Audio and video compile to HTML5 elements with full prop pass-through, except when a URL is detected as a YouTube or Vimeo embed — those route to `react-player`. PDF files compile to a paginated `react-pdf` viewer with prev/next controls. `st.logo` is special-cased as a shared-layer component placed in the app header slot, not in widgets.

All media elements respect `use_container_width=True` by emitting `className="w-full"`. No media element fires a Snowflake query — all `src` values are static URLs, base64 data URIs, or paths resolved at build time by the Planner.

## Input — Build Plan Section

The Planner produces a `build-plan.json` slice for `skill-media` shaped like:

```json
{
  "skill": "skill-media",
  "components": [
    {
      "id": "product_hero_1",
      "element": "st.image",
      "template": "media/Image.tsx",
      "outputPath": "react-app/src/widgets/ProductHero/ProductHero.tsx",
      "props": {
        "src": ["https://cdn.example.com/img1.jpg", "https://cdn.example.com/img2.jpg"],
        "caption": ["Product A", "Product B"],
        "useContainerWidth": true,
        "outputFormat": "auto"
      }
    },
    {
      "id": "brand_logo_1",
      "element": "st.logo",
      "template": "media/Logo.tsx",
      "outputPath": "react-app/src/shared/ui/BrandLogo/BrandLogo.tsx",
      "props": {
        "image": "https://cdn.example.com/logo.svg",
        "link": "https://example.com",
        "size": "medium"
      }
    },
    {
      "id": "demo_video_1",
      "element": "st.video",
      "template": "media/Video.tsx",
      "outputPath": "react-app/src/widgets/DemoVideo/DemoVideo.tsx",
      "props": {
        "data": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "autoplay": false,
        "loop": false,
        "muted": true,
        "useContainerWidth": true
      }
    },
    {
      "id": "report_pdf_1",
      "element": "st.pdf",
      "template": "media/PdfViewer.tsx",
      "outputPath": "react-app/src/widgets/ReportPdf/ReportPdf.tsx",
      "props": {
        "src": "/reports/annual-report.pdf",
        "width": null,
        "useContainerWidth": true
      }
    }
  ],
  "sharedContext": {
    "lazy": "loading='lazy' on all images",
    "responsive": "use_container_width=True → className='w-full'",
    "gallery": "list of images → Embla Carousel",
    "videoUrl": "YouTube/Vimeo URLs → react-player, local files → HTML5 video"
  }
}
```

## Conversion Patterns

### 1. st.image — single image or Embla gallery

Detect `Array.isArray(src)` at compile time from the build-plan props. If the Planner could not statically determine whether `src` is singular or plural (e.g., it comes from a Python variable), emit the runtime branch guard shown below.

```typescript
import useEmblaCarousel from 'embla-carousel-react';

interface ImageProps {
  src: string | string[];
  caption?: string | string[];
  width?: number;
  useContainerWidth?: boolean;
  outputFormat?: 'auto' | 'PNG' | 'JPEG' | 'GIF';
}

// Single image path:
// <figure className={useContainerWidth ? 'w-full' : undefined} style={width ? { width } : undefined}>
//   <img src={src as string} loading="lazy" className={useContainerWidth ? 'w-full object-contain' : 'object-contain'} />
//   {caption && <figcaption className="text-center text-sm text-default-500 mt-1">{caption as string}</figcaption>}
// </figure>

// Gallery path (Embla Carousel):
// const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });
// Render embla viewport → container → slides
// Render dot navigation below carousel
// Each slide: <figure><img loading="lazy" /><figcaption /></figure>
```

Key rules:
- `outputFormat` is compile-time only — include as a comment for documentation; no runtime conversion is emitted.
- `width` prop takes precedence over `useContainerWidth` for explicit pixel sizing.
- Embla dots use `emblaApi.scrollTo(index)` on click; active dot gets `bg-primary` class.

### 2. st.logo — shared-layer header image

`st.logo` always outputs to `react-app/src/shared/ui/` (not `widgets/`). The Composer wires it into the `AppLayout` header slot automatically.

```typescript
interface LogoProps {
  image: string;          // URL or base64 data URI of the main logo
  icon?: string;          // Optional small icon for collapsed sidebar / favicon
  link?: string;          // Optional href — wraps logo in <a>
  size?: 'small' | 'medium' | 'large';
}

// size → height: small=24px, medium=32px, large=48px
// If link: <a href={link} target="_blank" rel="noopener noreferrer"><img .../></a>
// Else: <img ... />
// Always: loading="eager" (above-fold logo should not lazy-load)
// Always: alt="logo" (overridable)
```

### 3. st.audio — HTML5 audio element

```typescript
interface AudioProps {
  data: string;           // URL or base64 data URI
  format?: string;        // MIME type hint e.g. 'audio/mp3'
  startTime?: number;     // seconds
  sampleRate?: number;    // informational only — not settable on <audio>
  autoplay?: boolean;
  loop?: boolean;
}

// <audio
//   controls
//   autoPlay={autoplay}
//   loop={loop}
//   className="w-full"
//   onCanPlay={startTime ? (e) => { (e.target as HTMLAudioElement).currentTime = startTime; } : undefined}
// >
//   <source src={data} type={format} />
//   Your browser does not support the audio element.
// </audio>
```

Notes:
- `sampleRate` has no HTML5 equivalent — emit as a code comment only.
- Always render `className="w-full"` so the native audio bar fills its container.
- `startTime` is applied via `onCanPlay` since `currentTime` cannot be set before the element is ready.

### 4. st.video — smart routing (react-player vs HTML5)

The Planner annotates each `st.video` component with a `"playerType"` field derived from URL pattern matching at Phase 2:

- `"playerType": "embed"` — YouTube, Vimeo, SoundCloud, Twitch, DailyMotion, or any URL matching `react-player`'s supported list.
- `"playerType": "native"` — local file paths, blob URLs, data URIs, or any non-embed URL.
- `"playerType": "unknown"` — runtime detection required; emit both branches with a URL check.

```typescript
import ReactPlayer from 'react-player';

// Embed branch:
// <div className={useContainerWidth ? 'w-full aspect-video' : undefined} style={!useContainerWidth ? { width, height } : undefined}>
//   <ReactPlayer
//     url={data}
//     controls
//     width="100%"
//     height="100%"
//     playing={autoplay}
//     loop={loop}
//     muted={muted}
//   />
// </div>

// Native branch:
// <video
//   controls
//   autoPlay={autoplay}
//   loop={loop}
//   muted={muted}
//   className={useContainerWidth ? 'w-full' : undefined}
//   style={!useContainerWidth ? { width } : undefined}
// >
//   <source src={data} />
//   Your browser does not support the video element.
// </video>

// Unknown branch (runtime):
// const isEmbed = ReactPlayer.canPlay(data);
// return isEmbed ? <ReactPlayer ... /> : <video ... />;
```

### 5. st.pdf → react-pdf paginated viewer

```typescript
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

// Always set worker at module level:
// pdfjs.GlobalWorkerOptions.workerSrc = new URL(
//   'pdfjs-dist/build/pdf.worker.min.mjs',
//   import.meta.url,
// ).toString();

interface PdfViewerProps {
  src: string;                // URL or base64 data URI
  width?: number;
  useContainerWidth?: boolean;
  initialPage?: number;
}

// State: { numPages: number | null, currentPage: number }
// onDocumentLoadSuccess: ({ numPages }) => setNumPages(numPages)
// Pagination controls: Prev | Page N of M | Next
// width: useContainerWidth → containerRef.current?.offsetWidth ?? undefined
//        explicit width → width prop value
//        neither → undefined (react-pdf uses natural page width)
// Render <Document> + single <Page> for current page number
// Show NextUI Spinner while loading (onDocumentLoadSuccess not yet called)
// Show error message if onDocumentLoadError fires
```

## Output — File Writing

For each component in the build-plan slice:

1. Read the template at `compiler/registry/templates/{template}`.
2. Substitute the component name, interface, and props derived from the build-plan entry.
3. For `st.image` gallery: add Embla import and expand the carousel scaffold.
4. For `st.video` embed: add `react-player` import and remove the native `<video>` branch (or vice versa for native). For `"unknown"`, keep both with the runtime `ReactPlayer.canPlay` guard.
5. Write to `outputPath`. For `st.logo`, the output path is always under `react-app/src/shared/ui/` — reject any Planner path that routes it to `widgets/`.
6. Write a co-located `index.ts` barrel export.
7. Append the component to `compiler/orchestrator/build-plan.json` → `composer_inputs` so the Composer wires it into the page layout.

Never write to `react-app/src/pages/` — page wiring is owned by the Composer (Phase 4).

## Hook Signal

Emit a single newline-delimited JSON record to `compiler/orchestrator/.signals/skill-media.jsonl` after each component completes:

```json
{"skill":"skill-media","component":"product_hero_1","status":"ok","outputPath":"react-app/src/widgets/ProductHero/ProductHero.tsx","element":"st.image","variant":"gallery","ts":"2026-05-18T10:22:14Z"}
```

Include a `"variant"` field where applicable:
- `st.image`: `"single"` or `"gallery"`
- `st.video`: `"embed"`, `"native"`, or `"unknown"`
- All others: omit the field.

The Orchestrator's PostToolUse watcher tails this file to update progress and trigger the Composer once all `skill-media` components report `status:"ok"`.

## Gemini Review Trigger

Request a Gemini secondary review when **any** of the following hold:

- `st.video` variant is `"unknown"` (runtime URL detection is fragile — confirm the guard logic).
- `st.pdf` `src` is a dynamic runtime value (base64 from a Snowflake query result) rather than a static URL — verify the data URI construction.
- `st.image` gallery has more than 20 slides (Embla performance boundary; confirm lazy loading is correct inside carousel viewport).
- Any component imports from outside `shared/` or `widgets/` (possible FSD layer violation).
- `st.logo` output path was not in `shared/ui/` — reject and escalate to Orchestrator.

Gemini review payload: the generated component file + the build-plan slice. Block Phase 4 (Compose) for the affected page until Gemini returns `approved: true`.
