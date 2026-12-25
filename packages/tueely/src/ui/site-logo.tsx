// The site's logo. It's drawn for a white page, so on the brand colour it goes
// the way the owner or the config says: on a white tile, all in white, or as it is.
import type { LogoStyle } from "../core/index.js";

export interface SiteLogoProps {
  readonly src: string;
  /** Empty when the name is written beside it. */
  readonly alt?: string;
  readonly style?: LogoStyle;
  /** It's on the brand colour, where `style` counts. */
  readonly onBrand?: boolean;
  /** How tall it is, and the widest it gets: "h-9 max-w-44". A tile is as big as that too. */
  readonly className: string;
}

export function SiteLogo({ src, alt = "", style = "tile", onBrand = false, className }: SiteLogoProps) {
  if (onBrand && style === "tile") {
    return (
      <span className={`flex w-fit shrink-0 items-center rounded-[min(var(--radius-control),0.625rem)] bg-white p-1 ${className}`}>
        <img src={src} alt={alt} className="h-full w-auto max-w-full object-contain" />
      </span>
    );
  }
  return <img src={src} alt={alt} className={`w-auto shrink-0 object-contain ${onBrand && style === "white" ? "brightness-0 invert" : ""} ${className}`} />;
}
