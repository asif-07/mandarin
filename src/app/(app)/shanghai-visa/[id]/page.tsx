import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Check, Image as ImageIcon, Plane, FileText, Hotel, Map, X } from "lucide-react";
import { PackDownload, ReorderButtons } from "@/components/visa/pack-download";
import { PageHeader } from "@/components/shell/page-header";
import { Chip } from "@/components/shared/chip";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { checkVisaPack, loadVisaPackGroup, visaListRows } from "@/lib/visa/shanghai-pack";
import { formatDateRange } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shanghai visa pack" };
export const dynamic = "force-dynamic";

/** Pre-flight check and download of the Shanghai group visa pack for one group. */
export default async function VisaPackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await loadVisaPackGroup(supabase, id, { persist: true });
  if (!data) notFound();
  const checks = checkVisaPack(data);
  const errors = checks.filter((c) => c.level === "error");
  const warns = checks.filter((c) => c.level === "warn");
  const groupChecks = checks.filter((c) => c.scope === "group");
  const rows = visaListRows(data);
  const gdoc = (type: string) => data.groupDocs.find((d) => d.doc_type === type);

  const Cell = ({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) => (
    <span className={cn("inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold", ok ? (warn ? "border-mr-warning/30 bg-mr-warning/10 text-mr-warning" : "border-mr-success/30 bg-mr-success/10 text-mr-success") : "border-mr-red/30 bg-mr-red/10 text-mr-red")}>
      {ok ? <Check className="size-3" /> : <X className="size-3" />} {label}
    </span>
  );

  return (
    <>
      <PageHeader
        title={`Shanghai visa pack · ${data.group.ref}`}
        description={`${formatDateRange(data.group.travel_date, data.group.travel_end_date)} · ${data.travellers.length} applicant${data.travellers.length === 1 ? "" : "s"}${data.group.hotel_name ? ` · ${data.group.hotel_name}` : ""}. Same flight, dates, hotel and itinerary for everyone; files numbered in the order of the applicants list.`}
        actions={
          <>
            <Link href="/shanghai-visa" className={buttonVariants({ variant: "ghost" })}>
              All groups
            </Link>
            <Link href={`/travel?date=${data.group.travel_date}`} className={buttonVariants({ variant: "outline" })}>
              Open group
            </Link>
          </>
        }
      />
      <div className="mb-6">
        <PackDownload groupId={id} blocked={errors.length > 0} />
      </div>

      {/* Verdict */}
      <div className={cn("mb-6 rounded-lg border p-4", errors.length ? "border-mr-red/40 bg-mr-red/5" : warns.length ? "border-mr-warning/40 bg-mr-warning/5" : "border-mr-success/40 bg-mr-success/5")}>
        <p className="font-medium text-mr-ink">
          {errors.length ? `${errors.length} blocking problem${errors.length === 1 ? "" : "s"} to fix before sending` : warns.length ? `Ready, with ${warns.length} point${warns.length === 1 ? "" : "s"} to double-check` : "Ready to send: every file and detail is in place"}
        </p>
        <p className="mt-1 text-xs text-mr-body">The visa team processes exactly what is in the pack and takes no responsibility for wrong information, so check every name, number and date against the passports before downloading.</p>
        {groupChecks.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {groupChecks.map((c, i) => (
              <li key={i} className={cn("flex items-start gap-2", c.level === "error" ? "text-mr-red" : "text-mr-warning")}>
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {c.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Group documents */}
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { type: "flight_ticket", label: "Air ticket (PDF)", icon: <Plane className="size-4" />, hint: "One group ticket, or one per applicant" },
          { type: "hotel_booking", label: "Hotel voucher (PDF)", icon: <Hotel className="size-4" />, hint: "With every applicant's name, as per the list" },
          { type: "itinerary", label: "Itinerary in China", icon: <Map className="size-4" />, hint: "The whole itinerary, day by day" },
        ].map((g) => {
          const d = gdoc(g.type);
          const perPax = g.type !== "itinerary" && data.travellers.length > 0 && data.travellers.every((t) => t.docs.some((x) => x.doc_type === g.type));
          return (
            <div key={g.type} className={cn("rounded-lg border p-3", d || perPax ? "border-mr-success/40" : "border-mr-red/30")}>
              <p className="flex items-center gap-2 text-sm font-medium text-mr-ink">
                {g.icon} {g.label}
              </p>
              <p className="mt-1 text-xs text-mr-body">{d ? `${d.file_name}${d.mime_type === "application/pdf" ? "" : " · converted to PDF"}` : perPax ? "Uploaded per applicant" : "Missing: upload it on the group card (Group documents)"}</p>
              <p className="text-[11px] text-mr-muted">{g.hint}</p>
            </div>
          );
        })}
      </section>

      {/* Applicants */}
      <section className="mb-6 overflow-x-auto rounded-lg border border-mr-line">
        <table className="w-full text-sm">
          <thead className="bg-mr-surface text-left text-[11px] uppercase tracking-wider text-mr-muted">
            <tr>
              <th className="px-3 py-2">No. and file title (arrows change the number)</th>
              <th className="px-3 py-2">Passport</th>
              <th className="px-3 py-2">Photo</th>
              <th className="px-3 py-2">Ticket</th>
              <th className="px-3 py-2">Details</th>
              <th className="px-3 py-2">Checks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-mr-line">
            {data.travellers.map((t) => {
              const own = checks.filter((c) => c.scope === t.id);
              const passport = t.docs.find((d) => d.doc_type === "passport");
              const photo = t.docs.find((d) => d.doc_type === "photo");
              const ticket = t.docs.find((d) => d.doc_type === "flight_ticket") ?? gdoc("flight_ticket");
              return (
                <tr key={t.id} className="align-top">
                  <td className="px-3 py-2">
                    <Link href={`/travel/travellers/${t.id}`} className="font-medium text-mr-ink hover:underline">
                      {t.title}
                    </Link>
                    <p className="font-mono text-[11px] text-mr-muted">{t.traveller_ref}</p>
                    <ReorderButtons groupId={id} travellerId={t.id} first={t.n === 1} last={t.n === data.travellers.length} />
                  </td>
                  <td className="px-3 py-2">
                    <Cell ok={!!passport} label={passport ? (passport.mime_type === "application/pdf" ? "PDF, page 1" : "image → PDF") : "missing"} />
                  </td>
                  <td className="px-3 py-2">
                    <Cell ok={!!photo && photo.mime_type.startsWith("image/")} label={photo ? (photo.mime_type.startsWith("image/") ? "→ JPG 30–80 KB" : "not an image") : "missing"} />
                  </td>
                  <td className="px-3 py-2">
                    <Cell ok={!!ticket} label={ticket ? (t.docs.some((d) => d.doc_type === "flight_ticket") ? "own ticket" : "group ticket") : "missing"} />
                  </td>
                  <td className="px-3 py-2 text-xs text-mr-body">
                    <span className="font-mono">{t.passport_number ?? "no passport no."}</span>
                    {" · "}
                    {t.sex ?? "sex?"} · {t.date_of_birth ?? "DOB?"} · exp {t.passport_expiry ?? "?"}
                    <br />
                    {t.surname ? <span className="uppercase">{t.surname}</span> : <span className="text-mr-red">surname?</span>}, {t.given_name ?? <span className="text-mr-red">given name?</span>}
                    {t.nationality ? ` · ${t.nationality}` : ""}
                  </td>
                  <td className="px-3 py-2">
                    {own.length === 0 ? (
                      <Chip tone="success" icon={<Check />}>
                        OK
                      </Chip>
                    ) : (
                      <ul className="space-y-0.5 text-xs">
                        {own.map((c, i) => (
                          <li key={i} className={c.level === "error" ? "text-mr-red" : "text-mr-warning"}>
                            {c.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Sheet preview */}
      <section className="mb-6">
        <h2 className="micro-label mb-2">Visa applicants list (as it goes into the sheet: no spaces, no punctuation)</h2>
        <div className="overflow-x-auto rounded-lg border border-mr-line">
          <table className="w-full font-mono text-xs">
            <thead className="bg-mr-surface text-left text-mr-muted">
              <tr>
                {(rows[0] ?? []).map((h, i) => (
                  <th key={i} className="px-2 py-1.5 font-semibold">
                    {String(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-mr-line">
              {rows.slice(1).map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={cn("px-2 py-1.5", (c === "" || c === null) && j > 0 && "bg-mr-red/5")}>
                      {c === null || c === undefined || c === "" ? "" : String(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-mr-muted">Columns follow the usual China group visa list. If the visa team&apos;s sample sheet has different columns, send it and the export will be matched to it.</p>
      </section>

      <section className="rounded-lg border border-mr-line bg-mr-surface p-4 text-xs text-mr-body">
        <p className="mb-1 font-medium text-mr-ink">What the ZIP contains</p>
        <ul className="list-inside list-disc space-y-0.5">
          <li>
            <FileText className="mr-1 inline size-3" />1 ppt / “1 PATEL TARUN.pdf” … personal information page only (PDF, first page; back page never included)
          </li>
          <li>
            <ImageIcon className="mr-1 inline size-3" />2 photo / “1 PATEL TARUN.jpg” … white background, 35×45 proportion, JPG 30–80 KB, the passport name in small faded text under the picture
          </li>
          <li>
            <Plane className="mr-1 inline size-3" />3 TKT / “1 PATEL TARUN_Airticket.pdf” … each applicant&apos;s own ticket with their number; a group ticket once, named “{data.group.teamName} TEAM”
          </li>
          <li>
            <Hotel className="mr-1 inline size-3" />4 hotel / each applicant&apos;s own booking with their number; a group voucher once, named “{data.group.teamName} TEAM”
          </li>
          <li>
            <Map className="mr-1 inline size-3" />5 itinerary / the whole itinerary in China
          </li>
          <li>Visa applicants list.xlsx and README.txt with the order and any warnings</li>
          <li>The single PDF holds the same content in the same order: list, then per applicant passport, photo, ticket, voucher; then group files and itinerary</li>
        </ul>
      </section>
    </>
  );
}
