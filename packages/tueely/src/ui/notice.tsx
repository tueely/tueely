// A message in a box: something saved, something wrong, something to know.
import type { ReactNode } from "react";

export interface NoticeProps {
  readonly tone?: "info" | "success" | "danger";
  readonly children: ReactNode;
  readonly className?: string;
}

export function Notice({ tone = "info", children, className }: NoticeProps) {
  const tones = {
    info: "border-border bg-muted text-foreground",
    success: "border-success/30 bg-success/10 text-foreground",
    danger: "border-danger/30 bg-danger/10 text-foreground",
  };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]} ${className ?? ""}`}>
      {children}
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
    success: "bg-success text-success-foreground",
    danger: "bg-danger text-danger-foreground",
  };
  return <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className ?? ""}`}>{children}</span>;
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
    <div role="status" className={`bg-primary px-6 py-2 text-center text-sm font-medium text-primary-foreground ${className ?? ""}`}>
      {text}
    </div>
  );
}
