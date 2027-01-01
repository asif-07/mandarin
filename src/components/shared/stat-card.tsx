import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatTone = "ink" | "red" | "success" | "warning" | "neutral";

const VALUE: Record<StatTone, string> = {
  ink: "text-mr-ink",
  red: "text-mr-red",
  success: "text-mr-success",
  warning: "text-mr-warning",
  neutral: "text-mr-body",
};

/**
 * One figure in the summary strip: the number, then its label and a short
 * hint. The number's colour carries the meaning (red = needs action, amber =
 * pending, green = clear). Pass `href` to make the cell a link.
 */
export function StatCard({ label, value, hint, tone = "ink", href, className }: { label: string; value: ReactNode; hint?: ReactNode; tone?: StatTone; href?: string; icon?: ReactNode; className?: string }) {
  const body = (
    <>
      <span className={cn("tnum shrink-0 font-heading text-[22px] font-extrabold leading-none tracking-[-0.03em]", VALUE[tone])}>{value}</span>
      <span className="min-w-0">
        <span className="micro-label block truncate">{label}</span>
        {hint && <span className="block truncate text-xs leading-tight text-mr-muted">{hint}</span>}
      </span>
    </>
  );
  const base = cn("flex min-w-0 items-center gap-3 border-b border-r border-mr-line px-4 py-2.5", className);
  return href ? (
    <Link href={href} className={cn(base, "transition-colors hover:bg-mr-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-mr-ink")}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

/** The summary strip: one slim card of figures, 2 across on phones, 3 on tablets, up to `cols` on wide screens. */
export function StatGrid({ children, cols = 4, className }: { children: ReactNode; cols?: 3 | 4 | 5 | 6; className?: string }) {
  const wide = { 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5", 6: "xl:grid-cols-6" }[cols];
  return (
    <div className={cn("overflow-hidden rounded-xl border border-mr-line bg-white shadow-card", className)}>
      <div className={cn("-mb-px -mr-px grid grid-cols-2 sm:grid-cols-3", wide)}>{children}</div>
    </div>
  );
}
