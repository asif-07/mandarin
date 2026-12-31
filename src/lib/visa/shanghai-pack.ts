import JSZip from "jszip";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths, parseISO } from "date-fns";
import type { Database } from "@/types/database";
import { BUCKETS } from "@/lib/constants";
import { imageToPdfPage } from "@/lib/pdf/travel-pack";
import { buildXlsx, type Cell } from "@/lib/visa/xlsx";
import { groupRef } from "@/lib/queries/travel";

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

type Client = SupabaseClient<Database>;

const SELECT =
  "id, group_ref, reference_prefix, partner_code, source, group_code, travel_date, travel_end_date, label, hotel_name, arrival_flight_no, departure_flight_no, entry_port, exit_port, group_documents(id, doc_type, file_name, storage_path, mime_type, deleted_at), travellers(id, traveller_ref, full_name, given_name, surname, sex, date_of_birth, nationality, passport_number, passport_expiry, travel_start_date, travel_end_date, status, passport_ocr, traveller_documents(id, doc_type, file_name, storage_path, mime_type, deleted_at))";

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
  /** True when the traveller's own dates differ from the group's (everyone must travel together). */
  datesMismatch: boolean;
};
export type PackData = {
  group: { id: string; ref: string; travel_date: string; travel_end_date: string; hotel_name: string | null; arrival_flight_no: string | null; departure_flight_no: string | null; label: string | null };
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

export async function loadVisaPackGroup(supabase: Client, groupId: string): Promise<PackData | null> {
  const { data: g } = await supabase.from("travel_groups").select(SELECT).eq("id", groupId).maybeSingle();
  if (!g) return null;
  const travellers = [...g.travellers]
    .filter((t) => t.status !== "cancelled")
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .map((t, i) => {
      const ocr = (t.passport_ocr && typeof t.passport_ocr === "object" ? (t.passport_ocr as { passport_number?: string }) : null) ?? null;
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
        title: `${i + 1} ${cleanTitleName(t.full_name)}`,
        docs: t.traveller_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
        mrzNumber: ocr?.passport_number ?? null,
        datesMismatch: t.travel_start_date !== g.travel_date || t.travel_end_date !== g.travel_end_date,
      };
    });
  return {
    group: { id: g.id, ref: g.group_ref ?? groupRef(g), travel_date: g.travel_date, travel_end_date: g.travel_end_date, hotel_name: g.hotel_name, arrival_flight_no: g.arrival_flight_no, departure_flight_no: g.departure_flight_no, label: g.label },
    travellers,
    groupDocs: g.group_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
  };
}

const isImage = (d: PackDoc) => d.mime_type.startsWith("image/");
const isPdf = (d: PackDoc) => d.mime_type === "application/pdf";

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

async function download(supabase: Client, path: string): Promise<Uint8Array | null> {
  const { data, error } = await supabase.storage.from(BUCKETS.travellerDocuments).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/** Personal information page only: an image becomes a one-page PDF; a PDF keeps its first page. */
async function toSinglePagePdf(doc: PackDoc, bytes: Uint8Array): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  if (doc.mime_type === "application/pdf") {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const [page] = await out.copyPages(src, [0]);
    out.addPage(page!);
  } else {
    await imageToPdfPage(out, bytes);
  }
  out.setProducer("pdf-lib");
  return out.save();
}

async function toPdf(doc: PackDoc, bytes: Uint8Array): Promise<Uint8Array> {
  if (doc.mime_type === "application/pdf") return bytes;
  const out = await PDFDocument.create();
  await imageToPdfPage(out, bytes);
  return out.save();
}

export const PHOTO_MIN = 30 * 1024;
export const PHOTO_MAX = 80 * 1024;

/** White background, 35×45 mm proportions, JPG between 30 and 80 KB. */
export async function toVisaPhoto(bytes: Uint8Array): Promise<{ jpeg: Buffer; size: number; inRange: boolean }> {
  const sizes: [number, number][] = [
    [413, 531],
    [600, 771],
    [826, 1062],
    [1000, 1286],
  ];
  let last: Buffer | null = null;
  for (const [w, h] of sizes) {
    const base = sharp(bytes).rotate().flatten({ background: "#ffffff" }).resize(w, h, { fit: "cover", position: "attention" });
    // Highest quality that fits under 80 KB at this size …
    let candidate: Buffer | null = null;
    for (const q of [100, 95, 92, 88, 84, 80, 75, 70, 65, 60, 55, 50, 45, 40]) {
      const jpeg = await base.clone().jpeg({ quality: q, chromaSubsampling: "4:4:4" }).toBuffer();
      candidate = jpeg;
      if (jpeg.byteLength <= PHOTO_MAX) break;
    }
    last = candidate;
    if (!candidate) continue;
    if (candidate.byteLength >= PHOTO_MIN && candidate.byteLength <= PHOTO_MAX) return { jpeg: candidate, size: candidate.byteLength, inRange: true };
    // … too small even at quality 100: a plain photo needs more pixels, try the next size up.
    if (candidate.byteLength > PHOTO_MAX) break;
  }
  return { jpeg: last!, size: last!.byteLength, inRange: false };
}

export type BuiltPack = { bytes: Uint8Array; fileName: string; warnings: string[] };

/** Build the ZIP. Call checkVisaPack first; errors there mean files will be missing here. */
export async function buildVisaPackZip(supabase: Client, data: PackData): Promise<BuiltPack> {
  const zip = new JSZip();
  const root = `${data.group.ref} Shanghai visa pack`;
  const warnings: string[] = [];
  const gdoc = (type: string) => data.groupDocs.find((d) => d.doc_type === type);
  const fetchDoc = async (d: PackDoc | undefined, what: string): Promise<[PackDoc, Uint8Array] | null> => {
    if (!d) return null;
    const bytes = await download(supabase, d.storage_path);
    if (!bytes) {
      warnings.push(`${what}: ${d.file_name} could not be read from storage`);
      return null;
    }
    return [d, bytes];
  };

  const groupTicket = await fetchDoc(gdoc("flight_ticket"), "Group air ticket");
  const groupHotel = await fetchDoc(gdoc("hotel_booking"), "Hotel voucher");
  const itinerary = await fetchDoc(gdoc("itinerary"), "Itinerary");

  for (const t of data.travellers) {
    const passport = await fetchDoc(t.docs.find((d) => d.doc_type === "passport"), `${t.title} passport`);
    if (passport) {
      try {
        zip.file(`${root}/1 Passport/${t.title}.pdf`, await toSinglePagePdf(passport[0], passport[1]));
      } catch (e) {
        warnings.push(`${t.title}: passport could not be converted to PDF (${e instanceof Error ? e.message : "error"})`);
      }
    } else warnings.push(`${t.title}: passport missing`);

    const photo = await fetchDoc(t.docs.find((d) => d.doc_type === "photo"), `${t.title} photo`);
    if (photo && isImage(photo[0])) {
      try {
        const { jpeg, size, inRange } = await toVisaPhoto(photo[1]);
        zip.file(`${root}/2 Photo/${t.title}.jpg`, jpeg);
        if (!inRange) warnings.push(`${t.title}: photo is ${Math.round(size / 1024)} KB, outside 30–80 KB; replace it with a sharper or plainer photo`);
      } catch (e) {
        warnings.push(`${t.title}: photo could not be converted (${e instanceof Error ? e.message : "error"})`);
      }
    } else if (photo) warnings.push(`${t.title}: photo is not an image file, not included`);
    else warnings.push(`${t.title}: photo missing`);

    const ownTicket = await fetchDoc(t.docs.find((d) => d.doc_type === "flight_ticket"), `${t.title} air ticket`);
    const ticket = ownTicket ?? groupTicket;
    if (ticket) zip.file(`${root}/3 Air ticket/${t.title}.pdf`, await toPdf(ticket[0], ticket[1]));
    else warnings.push(`${t.title}: air ticket missing`);

    const ownHotel = await fetchDoc(t.docs.find((d) => d.doc_type === "hotel_booking"), `${t.title} hotel`);
    if (ownHotel) zip.file(`${root}/4 Hotel voucher/${t.title}.pdf`, await toPdf(ownHotel[0], ownHotel[1]));
  }
  if (groupHotel) zip.file(`${root}/4 Hotel voucher/Hotel voucher - all applicants.pdf`, await toPdf(groupHotel[0], groupHotel[1]));
  else if (!data.travellers.every((t) => t.docs.some((d) => d.doc_type === "hotel_booking"))) warnings.push("Hotel voucher missing");
  if (itinerary) zip.file(`${root}/5 Itinerary/Itinerary in China.pdf`, await toPdf(itinerary[0], itinerary[1]));
  else warnings.push("Itinerary missing");

  zip.file(`${root}/Visa applicants list.xlsx`, await buildXlsx("Applicants", visaListRows(data), [5, 18, 22, 5, 13, 13, 14, 15, 11, 11, 10, 24]));
  const readme = [
    `${data.group.ref} · Shanghai group visa pack · ${data.travellers.length} applicants`,
    `Entry ${data.group.travel_date} · exit ${data.group.travel_end_date}${data.group.hotel_name ? ` · hotel ${data.group.hotel_name}` : ""}${data.group.arrival_flight_no ? ` · flight ${data.group.arrival_flight_no}` : ""}`,
    "",
    "Order of applicants (same order in every folder and in the list):",
    ...data.travellers.map((t) => `  ${t.title}`),
    "",
    warnings.length ? "Warnings:" : "No warnings.",
    ...warnings.map((w) => `  - ${w}`),
  ].join("\n");
  zip.file(`${root}/README.txt`, readme);
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return { bytes, fileName: `${data.group.ref}-Shanghai-visa-pack.zip`, warnings };
}
