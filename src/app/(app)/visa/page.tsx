import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { headers } from "next/headers";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { ClearFilters, SearchParamInput, SelectParam } from "@/components/shared/url-filters";
import { ApplyLinkButton } from "@/components/apply/apply-link-button";
import { SegmentedTabs } from "@/components/visa/segmented-tabs";
import { ExportCsvButton } from "@/components/visa/export-csv-button";
import { DossierCard, passengerMissing } from "@/components/visa/dossier-card";
import { createClient } from "@/lib/supabase/server";
import { listApplications, loadSuggestionInputs } from "@/lib/queries/suggestions";
import { suggestForTraveller } from "@/lib/travel/suggestions";
import { PORTAL_STATUSES } from "@/lib/constants";
import { format as formatDf, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Visa applications" };
export const dynamic = "force-dynamic";

const PAGE = 20;
type Search = { status?: string; q?: string; view?: string; month?: string; nat?: string; page?: string };

/** 144-hour transit visa applications: the operations console for everything that came in through the public link. */
export default async function VisaApplicationsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const origin = host ? `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}` : "";
  const [all, inputs] = await Promise.all([listApplications(supabase, { status: sp.status, q: sp.q?.trim(), limit: 300 }), loadSuggestionInputs(supabase)]);

  // Facets from what came back, before the view / month / nationality narrowing.
  const months = [...new Set(all.map((r) => r.travel_start_date.slice(0, 7)))].sort();
  const nationalities = [...new Set(all.map((r) => r.nationality).filter((x): x is string => !!x))].sort();
  let rows = all;
  if (sp.month) rows = rows.filter((r) => r.travel_start_date.startsWith(sp.month!));
  if (sp.nat) rows = rows.filter((r) => r.nationality === sp.nat);
  const withMissing = (r: (typeof rows)[number]) => r.passengers.some((p) => passengerMissing(p, r.kind).length > 0) || r.passengers.length === 0;
  const counts = {
    all: rows.length,
    review: rows.filter((r) => r.status === "submitted").length,
    missing: rows.filter(withMissing).length,
    grouped: rows.filter((r) => r.passengers.length > 0 && r.passengers.every((p) => p.travel_group_id)).length,
  };
  const view = sp.view === "review" || sp.view === "missing" || sp.view === "grouped" ? sp.view : "all";
  if (view === "review") rows = rows.filter((r) => r.status === "submitted");
  else if (view === "missing") rows = rows.filter(withMissing);
  else if (view === "grouped") rows = rows.filter((r) => r.passengers.length > 0 && r.passengers.every((p) => p.travel_group_id));

  const submitted = all.filter((r) => r.status !== "draft");
  const stats = {
    review: all.filter((r) => r.status === "submitted").length,
    reviewToday: all.filter((r) => r.submitted_at && r.submitted_at.slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
    pax: submitted.reduce((n, r) => n + r.passengers.length, 0),
    groups: submitted.length,
    ready: submitted.filter((r) => r.ready).length,
    singles: submitted.filter((r) => (r.pax ?? r.passengers.length) < 2 && r.passengers.some((p) => !p.travel_group_id)).length,
    ungrouped: submitted.filter((r) => r.passengers.some((p) => !p.travel_group_id)).length,
  };

  const page = Math.max(1, Number(sp.page) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const slice = rows.slice((page - 1) * PAGE, page * PAGE);
  const qs = (p: number) => {
    const u = new URLSearchParams();
    Object.entries({ ...sp, page: String(p) }).forEach(([k, v]) => v && u.set(k, v));
    return `/visa?${u.toString()}`;
  };

  const csv = rows.flatMap((r) =>
    (r.passengers.length ? r.passengers : [null]).map((p) => ({
      applicant: r.contact_name,
      phone: r.contact_phone,
      email: r.contact_email,
      entry: r.travel_start_date,
      exit: r.travel_end_date,
      travelling_together: r.pax,
      status: r.status,
      group: r.group_ref,
      passenger: p?.full_name,
      traveller_ref: p?.traveller_ref,
      passport_number: p?.passport_number,
      pan_number: p?.pan_number,
      nationality: p?.nationality ?? r.nationality,
      par: p?.par_answer === "needs_par" ? "we apply" : p?.par_answer === "has_par" ? "has PAR" : "",
      documents: p?.doc_types.join(" "),
      missing: p ? passengerMissing(p, r.kind).join("; ") : "no passengers",
    })),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        className="mb-0"
        title="Visa applications"
        description="144-hour transit applications from the public link."
        actions={
          <>
            <ApplyLinkButton />
            <ExportCsvButton rows={csv} />
          </>
        }
      />

      <StatGrid cols={4}>
        <StatCard label="To review" value={stats.review} hint={stats.reviewToday ? `${stats.reviewToday} came in today` : "submitted, waiting for a check"} tone={stats.review ? "red" : "success"} />
        <StatCard label="Passengers" value={stats.pax} hint={`in ${stats.groups} submitted application${stats.groups === 1 ? "" : "s"}`} tone="ink" />
        <StatCard label="Ready to lodge" value={stats.ready} hint="PAR and hotel in for everyone" tone={stats.ready ? "success" : "neutral"} />
        <StatCard label="Not grouped" value={stats.ungrouped} hint={stats.singles ? `${stats.singles} travelling alone` : "passengers to place in a group"} tone={stats.ungrouped ? "warning" : "success"} />
      </StatGrid>

      {/* Filter hub */}
      <Suspense>
        <div className="space-y-3 rounded-xl border border-mr-line bg-white p-4 shadow-xs">
          <div className="flex flex-col items-stretch justify-between gap-3 lg:flex-row lg:items-center">
            <SearchParamInput placeholder="Search applicant, phone, email" className="lg:max-w-xl lg:flex-1" />
            <SegmentedTabs
              active={view}
              tabs={[
                { value: "all", label: "All applications", count: counts.all },
                { value: "review", label: "Needs review", count: counts.review, tone: "warning" },
                { value: "missing", label: "Missing docs", count: counts.missing, tone: "red" },
                { value: "grouped", label: "Grouped", count: counts.grouped, tone: "success" },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-mr-line/70 pt-3 text-xs">
            <SelectParam name="status" placeholder="Status: all" allLabel="All statuses" options={PORTAL_STATUSES.map((s) => ({ value: s.value, label: s.label }))} />
            <SelectParam name="month" placeholder="Travel: any month" allLabel="Any month" options={months.map((m) => ({ value: m, label: formatDf(parseISO(`${m}-01`), "MMM yyyy") }))} />
            <SelectParam name="nat" placeholder="Nationality: all" allLabel="All nationalities" options={nationalities.map((n) => ({ value: n, label: n }))} />
            <ClearFilters keys={["q", "status", "month", "nat", "view"]} />
            <span className="ml-auto text-mr-muted">
              {rows.length} application{rows.length === 1 ? "" : "s"} · {rows.reduce((n, r) => n + r.passengers.length, 0)} passengers
            </span>
          </div>
        </div>
      </Suspense>

      {/* Dossiers */}
      {slice.length === 0 ? (
        <EmptyState icon={Inbox} title={sp.q || sp.status || sp.month || sp.nat || view !== "all" ? "No applications match these filters." : "No applications yet. Share the link with travellers."} action={!sp.q && !sp.status && view === "all" && <ApplyLinkButton />} />
      ) : (
        <div className="space-y-4">
          {slice.map((r) => {
            const ungrouped = r.passengers.filter((p) => !p.travel_group_id);
            const suggestions = ungrouped.length && r.status !== "draft" ? suggestForTraveller({ id: r.id, full_name: r.contact_name, traveller_ref: r.id, travel_start_date: r.travel_start_date, travel_end_date: r.travel_end_date, application_id: r.id }, inputs.groups, inputs.ungrouped.filter((t) => t.application_id !== r.id)) : [];
            return <DossierCard key={r.id} r={r} suggestions={suggestions} origin={origin} />;
          })}
        </div>
      )}

      {/* Pagination strip */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-mr-line/70 pt-4 text-xs text-mr-body sm:flex-row">
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="size-2 rounded-full bg-mr-success" />
          <span>Passport reader: in the traveller&apos;s browser · PAN read from the card</span>
          <span className="text-mr-line">|</span>
          <span>
            Next trips: {months.length ? months.slice(0, 3).map((m) => formatDf(parseISO(`${m}-01`), "MMM")).join(", ") : "none"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="mr-2 text-mr-muted">
            Showing {rows.length === 0 ? 0 : (page - 1) * PAGE + 1}–{Math.min(page * PAGE, rows.length)} of {rows.length}
          </span>
          <PageLink href={qs(page - 1)} disabled={page <= 1}>
            Previous
          </PageLink>
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1)
            .map((p) => (
              <PageLink key={p} href={qs(p)} active={p === page}>
                {p}
              </PageLink>
            ))}
          <PageLink href={qs(page + 1)} disabled={page >= pages}>
            Next
          </PageLink>
        </div>
      </div>
    </div>
  );
}


function PageLink({ href, children, active, disabled }: { href: string; children: React.ReactNode; active?: boolean; disabled?: boolean }) {
  const cls = cn("rounded px-2.5 py-1 text-xs font-medium", active ? "bg-mr-red text-white" : "border border-mr-line bg-white text-mr-body hover:bg-mr-surface", disabled && "pointer-events-none opacity-40");
  return disabled ? (
    <span className={cls}>{children}</span>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}
