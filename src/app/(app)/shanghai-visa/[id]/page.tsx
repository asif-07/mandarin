import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Workspace, type WsDoc } from "@/components/shanghai/workspace";
import { createClient } from "@/lib/supabase/server";
import { checkVisaPack, loadVisaPackGroup, visaListRows, type PackDoc } from "@/lib/visa/pack-data";
import { BUCKETS } from "@/lib/constants";

export const metadata: Metadata = { title: "Shanghai Visa group" };
export const dynamic = "force-dynamic";

/** One group's workspace: applicants, documents, checks and the download, on one screen. */
export default async function ShanghaiGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await loadVisaPackGroup(supabase, id, { persist: true });
  if (!data) notFound();
  const checks = checkVisaPack(data);

  const all = [...data.groupDocs, ...data.travellers.flatMap((t) => t.docs)];
  const { data: signed } = all.length ? await supabase.storage.from(BUCKETS.travellerDocuments).createSignedUrls(all.map((d) => d.storage_path), 3600) : { data: [] as { path: string | null; signedUrl: string }[] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const toDoc = (d: PackDoc): WsDoc => ({ id: d.id, type: d.doc_type, name: d.file_name, image: d.mime_type.startsWith("image/"), url: urls.get(d.storage_path) ?? null });

  return (
    <Workspace
      group={{ id: data.group.id, ref: data.group.ref, label: data.group.label, teamName: data.group.teamName, travel_date: data.group.travel_date, travel_end_date: data.group.travel_end_date, hotel_name: data.group.hotel_name, arrival_flight_no: data.group.arrival_flight_no, departure_flight_no: data.group.departure_flight_no, ticket_pnr: data.group.ticket_pnr, pinned: data.group.visa_route === "shanghai" }}
      applicants={data.travellers.map((t) => ({
        id: t.id,
        n: t.n,
        title: t.title,
        ref: t.traveller_ref,
        given_name: t.given_name ?? "",
        surname: t.surname ?? "",
        sex: t.sex ?? "",
        date_of_birth: t.date_of_birth ?? "",
        nationality: t.nationality ?? "",
        passport_number: t.passport_number ?? "",
        passport_expiry: t.passport_expiry ?? "",
        docs: t.docs.map(toDoc),
        issues: checks.filter((c) => c.scope === t.id).map((c) => ({ level: c.level, text: c.text })),
      }))}
      groupDocs={data.groupDocs.map(toDoc)}
      groupIssues={checks.filter((c) => c.scope === "group").map((c) => ({ level: c.level, text: c.text }))}
      sheet={visaListRows(data).map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))))}
    />
  );
}
