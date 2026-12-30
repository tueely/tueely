// Turns what's on a page into a picture of it, for where a link can't be: a
// story, a group chat, the shop's window. What draws it is only fetched once
// someone asks for one: see maker.tsx.
import { lazy, Suspense, useState, type ReactNode } from "react";
import type { PictureView } from "../../core/index.js";
import { buttonClass, type ButtonTone } from "../form.js";
import { IconImage } from "../icons.js";

const load = () => import("./maker.js");
const Maker = lazy(load);

export interface PictureButtonProps {
  /** From visitorPicture() or staffPicture() in the page's loader. Nothing is drawn for null. */
  readonly picture: PictureView | null;
  readonly tone?: ButtonTone;
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
  /** In place of "Save as a picture", or the team's "Make a picture". */
  readonly label?: ReactNode;
  /** Only the icon, for one of many on a page: what the picture is of. */
  readonly iconFor?: string;
}

export function PictureButton({ picture, tone = "outline", size = "md", className, label, iconFor }: PictureButtonProps) {
  const [isOpen, setOpen] = useState(false);
  if (!picture) return null;
  const says = picture.words[picture.desk ? "make" : "button"];
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        {...(iconFor === undefined ? {} : { "aria-label": `${says}: ${iconFor}` })}
        onPointerEnter={() => void load()}
        onClick={() => setOpen(true)}
        className={`${buttonClass(tone, size)} ${iconFor === undefined ? "" : "aspect-square px-0!"} ${className ?? ""}`}
      >
        <IconImage className={iconFor === undefined ? "size-[1.15em]" : "size-5"} />
        {iconFor === undefined ? (label ?? says) : null}
      </button>
      {isOpen ? (
        <Suspense fallback={null}>
          <Maker picture={picture} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
