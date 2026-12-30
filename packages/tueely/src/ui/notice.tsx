// A message in a box: something saved, something wrong, something to know.
import type { ReactNode } from "react";
import { curlyApostrophes } from "../core/index.js";
import { IconDone, IconInfo, IconWarning } from "./icons.js";

export interface NoticeProps {
  readonly tone?: "info" | "success" | "danger";
  readonly children: ReactNode;
  readonly className?: string;
}

export function Notice({ tone = "info", children, className }: NoticeProps) {
  const tones = {
    info: { box: "border-border bg-muted", icon: "text-muted-foreground", Icon: IconInfo },
    success: { box: "border-success/30 bg-success/8", icon: "text-success", Icon: IconDone },
    danger: { box: "border-danger/30 bg-danger/8", icon: "text-danger", Icon: IconWarning },
  };
  const { box, icon, Icon } = tones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-[min(var(--radius-card),1rem)] border px-4 py-3 text-[0.9375rem] leading-relaxed text-foreground ${box} ${className ?? ""}`}
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${icon}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export interface BadgeProps {
  readonly tone?: "neutral" | "primary" | "accent" | "success" | "danger";
  readonly children: ReactNode;
  readonly className?: string;
}

/** A small label: "Sold out", "New", an order's status. */
export function Badge({ tone = "neutral", children, className }: BadgeProps) {
  const tones = {
    neutral: "bg-muted text-muted-foreground",
    primary: "bg-primary text-primary-foreground",
    accent: "bg-accent text-accent-foreground",
    success: "bg-success/12 text-success",
    danger: "bg-danger/10 text-danger",
  };
  return (
    <span className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-[min(var(--radius-control),0.375rem)] px-2 py-0.5 text-xs font-semibold leading-5 ${tones[tone]} ${className ?? ""}`}>
      {children}
    </span>
  );
}

export interface AnnouncementProps {
  /** The owner's notice, from getSiteData's announcement. Nothing shows when it's null. */
  readonly text: string | null;
  readonly className?: string;
}

/** The owner's notice across the top of the site. */
export function Announcement({ text, className }: AnnouncementProps) {
  if (!text) return null;
  return (
    <div role="status" className={`bg-ink px-5 py-2.5 text-center text-sm font-medium leading-snug text-ink-foreground ${className ?? ""}`}>
      {curlyApostrophes(text)}
    </div>
  );
}
