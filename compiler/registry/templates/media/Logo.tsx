// compiler/registry/templates/media/Logo.tsx
// Template for: st.logo
// Skill: skill-media
// FSD Layer: shared  (NOT widgets — always outputs to react-app/src/shared/ui/)
// React Target: Brand logo image placed in the AppLayout header slot by the Composer
//
// NOTE: The Composer (Phase 4) imports this component into AppLayout's header slot.
// Do NOT use this template for in-page image rendering — use media/Image.tsx instead.

export interface LogoProps {
  image: string;                         // URL or base64 data URI of the primary logo
  icon?: string;                         // Optional small icon for collapsed sidebar / favicon
  link?: string;                         // Optional href — wraps logo in an <a> tag
  size?: 'small' | 'medium' | 'large';  // Controls rendered height
  alt?: string;                          // Defaults to "logo"
}

const SIZE_MAP: Record<NonNullable<LogoProps['size']>, string> = {
  small:  'h-6',   // 24 px
  medium: 'h-8',   // 32 px
  large:  'h-12',  // 48 px
};

export function Logo({ image, icon: _icon, link, size = 'medium', alt = 'logo' }: LogoProps) {
  // TODO: implement from skill-media.md
  // - loading="eager" — logo is above fold and must not lazy-load
  // - icon prop: used by Composer for favicon and collapsed-sidebar; not rendered here
  // - link present → wrap in <a>; absent → bare <img>
  // - size → Tailwind height class from SIZE_MAP; width is auto

  const imgElement = (
    <img
      src={image}
      alt={alt}
      loading="eager"
      className={`${SIZE_MAP[size]} w-auto object-contain`}
    />
  );

  if (link) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center"
        aria-label={alt}
      >
        {imgElement}
      </a>
    );
  }

  return <span className="inline-flex items-center">{imgElement}</span>;
}
