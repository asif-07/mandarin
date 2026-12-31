"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, FileText, FolderArchive } from "lucide-react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { moveVisaApplicant } from "@/lib/actions/visa-pack";

/** The ZIP download (folders with the PDFs and photos inside); the single PDF stays as a secondary option. */
export function PackDownload({ groupId, blocked }: { groupId: string; blocked: boolean }) {
  const qs = (format: "zip" | "pdf") => `/api/groups/${groupId}/visa-pack?format=${format}${blocked ? "&force=1" : ""}`;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-mr-line bg-white p-4">
      <a href={qs("zip")} className={buttonVariants({ variant: blocked ? "outline" : "default" })} title="Folders: 1 ppt, 2 photo, 3 TKT, 4 hotel, 5 itinerary, plus the applicants list">
        <FolderArchive /> {blocked ? "Download ZIP anyway" : "Download ZIP"}
      </a>
      <a href={qs("pdf")} className={buttonVariants({ variant: "ghost", size: "sm" })} title="Everything in one PDF, same order">
        <FileText /> Single PDF
      </a>
      <p className="basis-full text-[11px] text-mr-muted">Each applicant keeps the same number in every folder. A group ticket or group hotel voucher is not numbered: it is named after the first applicant, for example “SHEREEF TEAM”. File names are in capitals, surname first, as in the visa team&apos;s sample.</p>
    </div>
  );
}

/** Up / down arrows that change an applicant's number in the visa list. */
export function ReorderButtons({ groupId, travellerId, first, last }: { groupId: string; travellerId: string; first: boolean; last: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const move = (dir: -1 | 1) =>
    start(async () => {
      const res = await moveVisaApplicant(groupId, travellerId, dir);
      if (!res.ok) return void toast.error(res.error);
      router.refresh();
    });
  const cls = "inline-flex size-6 items-center justify-center rounded border border-mr-line text-mr-body hover:bg-mr-surface disabled:opacity-30";
  return (
    <span className="mt-1 inline-flex gap-1">
      <button type="button" className={cls} disabled={pending || first} onClick={() => move(-1)} aria-label="Move up in the visa list">
        <ArrowUp className="size-3" />
      </button>
      <button type="button" className={cls} disabled={pending || last} onClick={() => move(1)} aria-label="Move down in the visa list">
        <ArrowDown className="size-3" />
      </button>
    </span>
  );
}
