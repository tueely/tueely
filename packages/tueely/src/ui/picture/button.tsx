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
}

export function PictureButton({ picture, tone = "outline", size = "md", className, label }: PictureButtonProps) {
  const [isOpen, setOpen] = useState(false);
  if (!picture) return null;
  return (
    <>
      <button type="button" aria-haspopup="dialog" onPointerEnter={() => void load()} onClick={() => setOpen(true)} className={`${buttonClass(tone, size)} ${className ?? ""}`}>
        <IconImage className="size-[1.15em]" />
        {label ?? picture.words[picture.desk ? "make" : "button"]}
      </button>
      {isOpen ? (
        <Suspense fallback={null}>
          <Maker picture={picture} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
