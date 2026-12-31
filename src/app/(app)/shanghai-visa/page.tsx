import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Check, FolderArchive, Stamp } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/shell/empty-state";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { Chip } from "@/components/shared/chip";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { checkVisaPack, listVisaPackGroups } from "@/lib/visa/shanghai-pack";
import { formatDateRange, todayISO, toISODate } from "@/lib/format";
import { parseISO, subDays } from "date-fns";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shanghai Visa" };
export const dynamic = "force-dynamic";

/** Every own group with how ready its Shanghai visa pack is; one click to the checklist and download. */
export default async function ShanghaiVisaPage() {
  const supabase = await createClient();
  const today = todayISO();
  const groups = await listVisaPackGroups(supabase, { from: toISODate(subDays(parseISO(today), 30)) });
  const rows = groups.map((data) => {
    const checks = checkVisaPack(data);
    const errors = checks.filter((c) => c.level === "error").length;
    const warns = checks.filter((c) => c.level === "warn").length;
    const has = (type: string) => !!data.groupDocs.find((d) => d.doc_type === type);
    return { data, errors, warns, ready: errors === 0, docs: { ticket: has("flight_ticket") || (data.travellers.length > 0 && data.travellers.every((t) => t.docs.some((d) => d.doc_type === "flight_ticket"))), hotel: has("hotel_booking") || (data.travellers.length > 0 && data.travellers.every((t) => t.docs.some((d) => d.doc_type === "hotel_booking"))), itinerary: has("itinerary") } };
  });
  const upcoming = rows.filter((r) => r.data.group.travel_end_date >= today);
  const stats = { groups: upcoming.length, ready: upcoming.filter((r) => r.ready).length, blocked: upcoming.filter((r) => !r.ready).length, pax: upcoming.reduce((n, r) => n + r.data.travellers.length, 0) };

  return (
    <>
      <PageHeader title="Shanghai Visa" description="Group visa packs for entry through Shanghai, built the way the visa team asks: numbered passport, photo, air ticket, hotel voucher and itinerary files in the applicants-list order, plus the list itself. Open a group to check and download." />

      <StatGrid cols={4} className="mb-6">
        <StatCard label="Groups to travel" value={stats.groups} hint={`${stats.pax} applicants`} tone="ink" />
        <StatCard label="Pack ready" value={stats.ready} hint="every file and detail in place" tone={stats.ready ? "success" : "neutral"} />
        <StatCard label="Needs work" value={stats.blocked} hint="blocking problems before sending" tone={stats.blocked ? "red" : "success"} />
        <StatCard label="Visa team rules" value="PDF · JPG" hint="passport page PDF · photo JPG 30–80 KB · tickets and vouchers PDF" tone="neutral" />
      </StatGrid>

      <div className="mb-6 rounded-lg border border-mr-line bg-mr-surface p-4 text-xs text-mr-body">
        <p className="mb-1 font-medium text-mr-ink">What the visa team requires</p>
        <ul className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
          <li>Applicants travel on the same flight, date, hotel and itinerary</li>
          <li>Passport scan: personal information page only, PDF (no front or back page)</li>
          <li>Photo: white background, JPG, 30–80 KB, titled with the number and name</li>
          <li>Air ticket in PDF; hotel voucher as per the applicants name list, PDF</li>
          <li>Whole itinerary in China</li>
          <li>Folders per document type, files in the same order as the visa list: “1 Sanjay Kumar”, “2 Shiv Bachan”</li>
          <li>Applicants sheet: no space, no punctuation</li>
          <li>They process exactly what is sent and take no responsibility for wrong information: check everything first</li>
        </ul>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Stamp} title="No own groups to travel. Create a group under Travel → Groups and add the applicants." />
      ) : (
        <ul className="space-y-3">
          {rows.map(({ data, errors, warns, ready, docs }) => (
            <li key={data.group.id} className={cn("flex flex-col gap-3 rounded-lg border bg-white p-4 md:flex-row md:items-center md:justify-between", ready ? "border-mr-success/40" : "border-mr-line")}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/shanghai-visa/${data.group.id}`} className="font-mono text-sm font-semibold text-mr-ink hover:underline">
                    {data.group.ref}
                  </Link>
                  <span className="tnum text-sm text-mr-body">{formatDateRange(data.group.travel_date, data.group.travel_end_date)}</span>
                  <span className="text-sm text-mr-body">{data.travellers.length} applicant{data.travellers.length === 1 ? "" : "s"}</span>
                  {data.group.label && <span className="text-xs text-mr-muted">{data.group.label}</span>}
                  {data.group.travel_end_date < today && <Chip tone="muted">travelled</Chip>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {[
                    ["Air ticket", docs.ticket],
                    ["Hotel voucher", docs.hotel],
                    ["Itinerary", docs.itinerary],
                  ].map(([label, ok]) => (
                    <span key={String(label)} className={cn("inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold", ok ? "border-mr-success/30 bg-mr-success/10 text-mr-success" : "border-mr-red/30 bg-mr-red/10 text-mr-red")}>
                      {ok ? <Check className="size-3" /> : <AlertTriangle className="size-3" />} {label}
                    </span>
                  ))}
                  {data.group.hotel_name && <span className="text-mr-muted">· {data.group.hotel_name}</span>}
                  {data.group.arrival_flight_no && <span className="text-mr-muted">· {data.group.arrival_flight_no}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ready ? <Chip tone="success" icon={<Check />}>{warns ? `Ready · ${warns} to double-check` : "Ready to send"}</Chip> : <Chip tone="red" icon={<AlertTriangle />}>{errors} blocking problem{errors === 1 ? "" : "s"}</Chip>}
                <Link href={`/shanghai-visa/${data.group.id}`} className={buttonVariants({ size: "sm", variant: ready ? "default" : "outline" })}>
                  <FolderArchive /> {ready ? "Check & download" : "Open checklist"}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
