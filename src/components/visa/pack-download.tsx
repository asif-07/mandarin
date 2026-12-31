"use client";

import { useState } from "react";
import { FileText, FolderArchive } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Air ticket and hotel voucher mode, then the ZIP or the single-PDF download. */
export function PackDownload({ groupId, blocked }: { groupId: string; blocked: boolean }) {
  const [ticket, setTicket] = useState<"per_applicant" | "group">("per_applicant");
  const [hotel, setHotel] = useState<"per_applicant" | "group">("group");
  const qs = (format: "zip" | "pdf") => `/api/groups/${groupId}/visa-pack?format=${format}&ticket=${ticket}&hotel=${hotel}${blocked ? "&force=1" : ""}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-mr-line bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="vp_ticket">Air ticket</Label>
        <Select value={ticket} onValueChange={(v) => setTicket(v as typeof ticket)}>
          <SelectTrigger id="vp_ticket" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="per_applicant">One per applicant (numbered)</SelectItem>
            <SelectItem value="group">Single group ticket file</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="vp_hotel">Hotel voucher</Label>
        <Select value={hotel} onValueChange={(v) => setHotel(v as typeof hotel)}>
          <SelectTrigger id="vp_hotel" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="group">Group voucher (all names)</SelectItem>
            <SelectItem value="per_applicant">One booking per applicant</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-wrap gap-2 sm:ml-auto">
        <a href={qs("pdf")} className={buttonVariants({ variant: blocked ? "outline" : "default" })} title={blocked ? "Downloads with the problems unresolved" : "Everything in one PDF, in the list order"}>
          <FileText /> {blocked ? "Single PDF anyway" : "Download single PDF"}
        </a>
        <a href={qs("zip")} className={buttonVariants({ variant: "outline" })} title={blocked ? "Downloads with the problems unresolved" : "Numbered folders and the applicants sheet"}>
          <FolderArchive /> {blocked ? "ZIP anyway" : "Download ZIP (folders)"}
        </a>
      </div>
      <p className={cn("basis-full text-[11px] text-mr-muted")}>Per applicant: each applicant gets their own ticket or booking, or a numbered copy of the group file. Group: one file for everyone. The single PDF follows the same order: list, then each applicant&apos;s passport, photo with name, ticket and voucher, then the group files and the itinerary.</p>
    </div>
  );
}
