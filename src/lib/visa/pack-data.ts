import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths, parseISO } from "date-fns";
import type { Database } from "@/types/database";
import type { Cell } from "@/lib/visa/xlsx";
import { groupRef } from "@/lib/queries/travel";
import { byVisaOrder } from "@/lib/visa/order";

// Read-only half of the Shanghai visa pack: loading, numbering, checks and
// the applicants list. No image or PDF libraries here, so pages can import
// it; the file builders live in shanghai-pack.ts and run only in /api.

/**
 * Shanghai group visa pack, exactly as the visa team asks for it:
 *   1 Passport/      personal information page only, PDF, "1 Sanjay Kumar.pdf"
 *   2 Photo/         white background, JPG, 30–80 KB, "1 Sanjay Kumar.jpg"
 *   3 Air ticket/    PDF, same order
 *   4 Hotel voucher/ PDF, as per the applicants name list
 *   5 Itinerary/     the whole itinerary in China
 *   Visa applicants list.xlsx  filled in the same order, no spaces, no punctuation
 * Every file is numbered in the order of the applicants list.
 */

export type Client = SupabaseClient<Database>;

const SELECT =
  "id, group_ref, reference_prefix, partner_code, source, group_code, travel_date, travel_end_date, label, visa_route, hotel_name, arrival_flight_no, departure_flight_no, ticket_pnr, entry_port, exit_port, group_documents(id, doc_type, file_name, storage_path, mime_type, deleted_at), travellers(id, traveller_ref, full_name, given_name, surname, sex, date_of_birth, nationality, passport_number, passport_expiry, travel_start_date, travel_end_date, status, passport_ocr, visa_no, created_at, traveller_documents(id, doc_type, file_name, storage_path, mime_type, deleted_at))";

export type PackDoc = { id: string; doc_type: string; file_name: string; storage_path: string; mime_type: string };
export type PackTraveller = {
  n: number;
  id: string;
  traveller_ref: string;
  full_name: string;
  given_name: string | null;
  surname: string | null;
  sex: string | null;
  date_of_birth: string | null;
  nationality: string | null;
  passport_number: string | null;
  passport_expiry: string | null;
  /** "1 Sanjay Kumar": the title every file of this applicant carries. */
  title: string;
  docs: PackDoc[];
  mrzNumber: string | null;
  /** The name as the passport scan read it (given names then surname), else from the fields. Printed under the photo. */
  passportName: string;
  /** True when the traveller's own dates differ from the group's (everyone must travel together). */
  datesMismatch: boolean;
};
export type PackData = {
  group: { id: string; ref: string; travel_date: string; travel_end_date: string; hotel_name: string | null; arrival_flight_no: string | null; departure_flight_no: string | null; ticket_pnr: string | null; label: string | null; visa_route: string | null; /** "Shereef": the first applicant, used to name group files ("Shereef team"). */ teamName: string };
  travellers: PackTraveller[];
  groupDocs: PackDoc[];
};
export type Check = { level: "error" | "warn"; scope: "group" | string; text: string };

/** "Sanjay Kumar": letters, digits and single spaces only. */
export function cleanTitleName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
/** "SANJAYKUMAR": the visa list wants no space and no punctuation. */
export function listName(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toUpperCase();
}
function ymd(iso: string | null | undefined): string {
  return iso ? iso.replace(/-/g, "") : "";
}

type GroupRow = NonNullable<Awaited<ReturnType<typeof fetchRow>>>;
async function fetchRow(supabase: Client, groupId: string) {
  const { data } = await supabase.from("travel_groups").select(SELECT).eq("id", groupId).maybeSingle();
  return data;
}

function toPackData(g: GroupRow): PackData {
  const travellers = [...g.travellers]
    .filter((t) => t.status !== "cancelled")
    .sort(byVisaOrder)
    .map((t, i) => {
      const ocr = (t.passport_ocr && typeof t.passport_ocr === "object" ? (t.passport_ocr as { passport_number?: string; given_names?: string; surname?: string }) : null) ?? null;
      const passportName = [ocr?.given_names, ocr?.surname].filter(Boolean).join(" ") || [t.given_name, t.surname].filter(Boolean).join(" ") || t.full_name;
      return {
        n: i + 1,
        id: t.id,
        traveller_ref: t.traveller_ref,
        full_name: t.full_name,
        given_name: t.given_name,
        surname: t.surname,
        sex: t.sex,
        date_of_birth: t.date_of_birth,
        nationality: t.nationality,
        passport_number: t.passport_number,
        passport_expiry: t.passport_expiry,
        title: `${i + 1} ${cleanTitleName([t.surname, t.given_name].filter(Boolean).join(" ") || t.full_name).toUpperCase()}`,
        docs: t.traveller_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
        mrzNumber: ocr?.passport_number ?? null,
        passportName: passportName.toUpperCase(),
        datesMismatch: t.travel_start_date !== g.travel_date || t.travel_end_date !== g.travel_end_date,
      };
    });
  return {
    group: { id: g.id, ref: g.group_ref ?? groupRef(g), travel_date: g.travel_date, travel_end_date: g.travel_end_date, hotel_name: g.hotel_name, arrival_flight_no: g.arrival_flight_no, departure_flight_no: g.departure_flight_no, ticket_pnr: g.ticket_pnr, label: g.label, visa_route: g.visa_route, teamName: travellers[0] ? cleanTitleName(travellers[0].given_name || travellers[0].full_name.split(" ")[0] || travellers[0].full_name).toUpperCase() : "GROUP" },
    travellers,
    groupDocs: g.group_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
  };
}

/** With `persist`, the numbers shown are written back (1..N) so they stay fixed when people are added later. */
export async function loadVisaPackGroup(supabase: Client, groupId: string, opts: { persist?: boolean } = {}): Promise<PackData | null> {
  const g = await fetchRow(supabase, groupId);
  if (!g) return null;
  if (opts.persist) {
    const ordered = [...g.travellers].filter((t) => t.status !== "cancelled").sort(byVisaOrder);
    await Promise.all(ordered.map((t, i) => (t.visa_no === i + 1 ? null : supabase.from("travellers").update({ visa_no: i + 1 }).eq("id", t.id))));
  }
  return toPackData(g);
}

/** Groups of the Shanghai Visa workspace, newest trip first. */
export async function listVisaPackGroups(supabase: Client): Promise<PackData[]> {
  const { data } = await supabase.from("travel_groups").select(SELECT).eq("visa_route", "shanghai").order("travel_date", { ascending: false }).limit(150);
  return (data ?? []).map((g) => toPackData(g as GroupRow));
}

export const isImage = (d: PackDoc) => d.mime_type.startsWith("image/");
export const isPdf = (d: PackDoc) => d.mime_type === "application/pdf";

/** Everything the visa team would send back: missing files, wrong formats, data gaps, mismatches. */
export function checkVisaPack(data: PackData): Check[] {
  const out: Check[] = [];
  const { group, travellers, groupDocs } = data;
  const gdoc = (type: string) => groupDocs.find((d) => d.doc_type === type);
  if (travellers.length < 2) out.push({ level: "error", scope: "group", text: "A group visa needs at least 2 applicants travelling together" });
  if (!gdoc("itinerary")) out.push({ level: "error", scope: "group", text: "Upload the whole itinerary in China as the group's Itinerary document" });
  if (!gdoc("hotel_booking") && !travellers.every((t) => t.docs.some((d) => d.doc_type === "hotel_booking"))) out.push({ level: "error", scope: "group", text: "Upload the hotel voucher (with every applicant's name) as the group's Hotel voucher document, or one per applicant" });
  if (!gdoc("flight_ticket") && !travellers.every((t) => t.docs.some((d) => d.doc_type === "flight_ticket"))) out.push({ level: "error", scope: "group", text: "Upload the air ticket as the group's Flight ticket document, or one per applicant" });
  if (!group.hotel_name) out.push({ level: "warn", scope: "group", text: "No hotel name on the group; the applicants list leaves the hotel column empty" });
  if (!group.arrival_flight_no) out.push({ level: "warn", scope: "group", text: "No arrival flight number on the group; the applicants list leaves the flight column empty" });
  for (const t of travellers) {
    const s = t.id;
    if (t.datesMismatch) out.push({ level: "error", scope: s, text: "Travel dates differ from the group: everyone must enter and exit on the same dates" });
    const passport = t.docs.find((d) => d.doc_type === "passport");
    if (!passport) out.push({ level: "error", scope: s, text: "Passport personal information page missing" });
    else if (!isImage(passport) && !isPdf(passport)) out.push({ level: "error", scope: s, text: `Passport file ${passport.file_name} is neither an image nor a PDF` });
    const photo = t.docs.find((d) => d.doc_type === "photo");
    if (!photo) out.push({ level: "error", scope: s, text: "Passport-size photo missing" });
    else if (!isImage(photo)) out.push({ level: "error", scope: s, text: `Photo ${photo.file_name} must be an image (JPG or PNG), not a PDF` });
    if (!gdoc("flight_ticket") && !t.docs.some((d) => d.doc_type === "flight_ticket")) out.push({ level: "error", scope: s, text: "Air ticket missing" });
    if (!t.given_name && !t.surname) out.push({ level: "error", scope: s, text: "Given name and surname not split (open the traveller and fill them as in the passport)" });
    else if (!t.surname) out.push({ level: "warn", scope: s, text: "Surname empty: the list shows the given name only" });
    if (!t.passport_number) out.push({ level: "error", scope: s, text: "Passport number missing" });
    if (!t.date_of_birth) out.push({ level: "error", scope: s, text: "Date of birth missing" });
    if (!t.sex) out.push({ level: "error", scope: s, text: "Sex missing" });
    if (!t.nationality) out.push({ level: "warn", scope: s, text: "Nationality missing" });
    if (!t.passport_expiry) out.push({ level: "error", scope: s, text: "Passport expiry missing" });
    else {
      const exp = parseISO(t.passport_expiry);
      if (exp < parseISO(group.travel_end_date)) out.push({ level: "error", scope: s, text: `Passport expires ${t.passport_expiry}, before the trip ends` });
      else if (exp < addMonths(parseISO(group.travel_end_date), 6)) out.push({ level: "warn", scope: s, text: `Passport expires ${t.passport_expiry}, less than 6 months after the trip` });
    }
    if (t.mrzNumber && t.passport_number && t.mrzNumber !== t.passport_number) out.push({ level: "warn", scope: s, text: `Passport number ${t.passport_number} differs from the scanned passport (${t.mrzNumber}): check which is right` });
  }
  return out;
}

/** The applicants list, in the same order as the files. Columns follow the usual China group visa list; adjust to the visa team's sample if it differs. */
export function visaListRows(data: PackData): Cell[][] {
  const header = ["No", "Surname", "GivenNames", "Sex", "DateOfBirth", "Nationality", "PassportNo", "PassportExpiry", "EntryDate", "ExitDate", "Flight", "Hotel"];
  const rows = data.travellers.map((t) => [
    t.n,
    listName(t.surname ?? (t.given_name ? "" : t.full_name)),
    listName(t.given_name ?? (t.surname ? "" : "")),
    (t.sex ?? "").toUpperCase(),
    ymd(t.date_of_birth),
    listName(t.nationality),
    listName(t.passport_number),
    ymd(t.passport_expiry),
    ymd(data.group.travel_date),
    ymd(data.group.travel_end_date),
    listName(data.group.arrival_flight_no),
    listName(data.group.hotel_name),
  ]);
  return [header, ...rows];
}

