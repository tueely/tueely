// The site's logo. It's drawn for a white page, so on the sign it goes the way
// the owner or the config says: on a white tile, all in white, or as it is.
import type { LogoStyle } from "../core/index.js";

export interface SiteLogoProps {
  readonly src: string;
  /** Empty when the name is written beside it. */
  readonly alt?: string;
  readonly style?: LogoStyle;
  /** What it lies on. `style` is for the sign. On the dark colour, a logo that's shown as it is has a piece of the sign behind it, or a black one couldn't be seen. */
  readonly on?: "page" | "sign" | "dark";
  /** How tall it is, and the widest it gets: "h-9 max-w-44". A tile is as big as that too. */
  readonly className: string;
}

export function SiteLogo({ src, alt = "", style = "tile", on = "page", className }: SiteLogoProps) {
  if (on !== "page" && (style === "tile" || (style === "plain" && on === "dark"))) {
    return (
      <span className={`flex w-fit shrink-0 items-center rounded-[min(var(--radius-control),0.625rem)] p-1 ${style === "tile" ? "bg-white" : "bg-(--page-sign)"} ${className}`}>
        <img src={src} alt={alt} className="h-full w-auto max-w-full object-contain" />
      </span>
    );
  }
  return <img src={src} alt={alt} className={`w-auto shrink-0 object-contain ${on !== "page" && style === "white" ? "brightness-0 invert" : ""} ${className}`} />;
}
