import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  action,
}: {
  icon: LucideIcon;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#b8c3d2] bg-white/60 px-6 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-xl bg-mr-ink">
        <Icon className="size-5 text-white" />
      </div>
      <p className="mt-4 max-w-[60ch] text-[15px] text-mr-body">{title}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
