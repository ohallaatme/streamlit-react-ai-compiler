// compiler/registry/templates/media/Image.tsx
// Template for: st.image
// Skill: skill-media
// FSD Layer: widgets
// React Target: <img loading="lazy"> for single images; Embla Carousel for image arrays

import { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';

export interface ImageProps {
  src: string | string[];
  caption?: string | string[];
  width?: number;
  useContainerWidth?: boolean;
  outputFormat?: 'auto' | 'PNG' | 'JPEG' | 'GIF'; // compile-time annotation only — no runtime conversion
}

// ---------------------------------------------------------------------------
// Single image
// ---------------------------------------------------------------------------

function SingleImage({
  src,
  caption,
  width,
  useContainerWidth = false,
}: Omit<ImageProps, 'src' | 'caption'> & { src: string; caption?: string }) {
  // TODO: implement from skill-media.md
  // - width prop takes precedence over useContainerWidth for pixel sizing
  // - useContainerWidth=true → className="w-full object-contain"
  // - caption string → <figcaption> centred below image
  return (
    <figure
      className={useContainerWidth ? 'w-full' : undefined}
      style={!useContainerWidth && width ? { width } : undefined}
    >
      <img
        src={src}
        alt={caption ?? ''}
        loading="lazy"
        className={useContainerWidth ? 'w-full object-contain' : 'object-contain'}
      />
      {caption && (
        <figcaption className="mt-1 text-center text-sm text-default-500">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Gallery (Embla Carousel)
// ---------------------------------------------------------------------------

function Gallery({
  srcs,
  captions,
  useContainerWidth = false,
}: {
  srcs: string[];
  captions?: string[];
  useContainerWidth?: boolean;
}) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });
  const [selectedIndex, setSelectedIndex] = useState(0);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on('select', onSelect);
    return () => {
      emblaApi.off('select', onSelect);
    };
  }, [emblaApi, onSelect]);

  // TODO: implement from skill-media.md
  // - Dot navigation below carousel; active dot gets bg-primary class
  // - Each slide: <figure><img loading="lazy" /><figcaption /></figure>
  // - emblaApi.scrollTo(index) on dot click
  return (
    <div className={useContainerWidth ? 'w-full' : undefined}>
      {/* Embla viewport */}
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {srcs.map((src, i) => (
            <div key={i} className="flex-[0_0_100%] min-w-0">
              <figure>
                <img
                  src={src}
                  alt={captions?.[i] ?? `Slide ${i + 1}`}
                  loading="lazy"
                  className="w-full object-contain"
                />
                {captions?.[i] && (
                  <figcaption className="mt-1 text-center text-sm text-default-500">
                    {captions[i]}
                  </figcaption>
                )}
              </figure>
            </div>
          ))}
        </div>
      </div>

      {/* Dot navigation */}
      <div className="mt-3 flex justify-center gap-1.5" role="tablist" aria-label="Gallery navigation">
        {srcs.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === selectedIndex}
            aria-label={`Go to slide ${i + 1}`}
            onClick={() => emblaApi?.scrollTo(i)}
            className={`h-2 w-2 rounded-full transition-colors ${
              i === selectedIndex ? 'bg-primary' : 'bg-default-300'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exported component — runtime branch guard when src type is unknown at compile
// ---------------------------------------------------------------------------

export function Image({ src, caption, width, useContainerWidth = false, outputFormat: _outputFormat }: ImageProps) {
  // outputFormat is compile-time only — intentionally unused at runtime
  if (Array.isArray(src)) {
    return (
      <Gallery
        srcs={src}
        captions={Array.isArray(caption) ? caption : undefined}
        useContainerWidth={useContainerWidth}
      />
    );
  }
  return (
    <SingleImage
      src={src}
      caption={Array.isArray(caption) ? caption[0] : caption}
      width={width}
      useContainerWidth={useContainerWidth}
    />
  );
}
