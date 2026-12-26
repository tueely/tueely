// What an order adds up to: at checkout and on the order's own page.
export interface TotalRow {
  readonly label: string;
  readonly value: string;
  /** The total itself, set apart from what it's made of. */
  readonly strong?: boolean;
}

export function TotalsList({ rows, className }: { readonly rows: readonly TotalRow[]; readonly className?: string }) {
  return (
    <dl className={`type-figures grid gap-1.5 text-[0.9375rem] ${className ?? ""}`}>
      {rows.map((row) => (
        <div key={row.label} className={`flex items-baseline justify-between gap-6 ${row.strong ? "mt-2 border-t-2 border-foreground pt-3 text-xl font-bold" : "text-muted-foreground"}`}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
