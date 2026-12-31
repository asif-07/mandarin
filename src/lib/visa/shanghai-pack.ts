import JSZip from "jszip";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Browser } from "puppeteer-core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addMonths, parseISO } from "date-fns";
import type { Database } from "@/types/database";
import { BUCKETS } from "@/lib/constants";
import { imageToPdfPage } from "@/lib/pdf/travel-pack";
import { loadTemplateAssets } from "@/lib/pdf/assets";
import { FONT_STACK } from "@/lib/pdf/fonts";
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
  /** The name as the passport scan read it (given names then surname), else from the fields. Printed under the photo. */
  passportName: string;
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

type GroupRow = NonNullable<Awaited<ReturnType<typeof fetchRow>>>;
async function fetchRow(supabase: Client, groupId: string) {
  const { data } = await supabase.from("travel_groups").select(SELECT).eq("id", groupId).maybeSingle();
  return data;
}

function toPackData(g: GroupRow): PackData {
  const travellers = [...g.travellers]
    .filter((t) => t.status !== "cancelled")
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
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
        title: `${i + 1} ${cleanTitleName(t.full_name)}`,
        docs: t.traveller_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
        mrzNumber: ocr?.passport_number ?? null,
        passportName: passportName.toUpperCase(),
        datesMismatch: t.travel_start_date !== g.travel_date || t.travel_end_date !== g.travel_end_date,
      };
    });
  return {
    group: { id: g.id, ref: g.group_ref ?? groupRef(g), travel_date: g.travel_date, travel_end_date: g.travel_end_date, hotel_name: g.hotel_name, arrival_flight_no: g.arrival_flight_no, departure_flight_no: g.departure_flight_no, label: g.label },
    travellers,
    groupDocs: g.group_documents.filter((d) => !d.deleted_at).map((d) => ({ id: d.id, doc_type: d.doc_type, file_name: d.file_name, storage_path: d.storage_path, mime_type: d.mime_type })),
  };
}

export async function loadVisaPackGroup(supabase: Client, groupId: string): Promise<PackData | null> {
  const g = await fetchRow(supabase, groupId);
  return g ? toPackData(g) : null;
}

/** Own groups still to travel (or back within the last 30 days), each with its pack data, soonest first. */
export async function listVisaPackGroups(supabase: Client, opts: { from: string } ): Promise<PackData[]> {
  const { data } = await supabase.from("travel_groups").select(SELECT).eq("source", "internal").gte("travel_end_date", opts.from).order("travel_date").limit(120);
  return (data ?? []).map((g) => toPackData(g as GroupRow));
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

/** Where the air ticket and the hotel voucher come from: one file per applicant, or one group file. */
export type PackOptions = { ticket: "per_applicant" | "group"; hotel: "per_applicant" | "group" };
export const DEFAULT_OPTIONS: PackOptions = { ticket: "per_applicant", hotel: "group" };

/**
 * White background, 35×45 mm proportions, JPG between 30 and 80 KB, with
 * the applicant's passport name under the picture in small faded text.
 * The card is laid out in the browser (real fonts, like the invoice PDFs)
 * and screenshotted; resolution and quality are stepped until the file
 * lands in the size window.
 */
export async function toVisaPhoto(bytes: Uint8Array, caption: string, browser: Browser): Promise<{ jpeg: Buffer; size: number; inRange: boolean }> {
  const base = await sharp(bytes).rotate().flatten({ background: "#ffffff" }).resize(826, 1062, { fit: "cover", position: "attention" }).png().toBuffer();
  const assets = await loadTemplateAssets();
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${assets.fontCss}
  html,body{margin:0;background:#fff}
  #card{width:413px;background:#fff;font-family:${FONT_STACK}}
  #card img{display:block;width:413px;height:531px}
  #cap{height:34px;line-height:34px;text-align:center;font-size:13px;letter-spacing:0.04em;color:#8a8a8a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px}
  </style></head><body><div id="card"><img src="data:image/png;base64,${base.toString("base64")}"><div id="cap">${caption.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</div></div></body></html>`;
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const card = await page.$("#card");
    if (!card) throw new Error("photo card did not render");
    let last: Buffer | null = null;
    for (const scale of [1, 1.5, 2, 2.4]) {
      await page.setViewport({ width: 413, height: 565, deviceScaleFactor: scale });
      let candidate: Buffer | null = null;
      for (const quality of [100, 95, 92, 88, 84, 80, 75, 70, 65, 60, 55, 50, 45, 40]) {
        const shot = Buffer.from(await card.screenshot({ type: "jpeg", quality }));
        candidate = shot;
        if (shot.byteLength <= PHOTO_MAX) break;
      }
      last = candidate;
      if (!candidate) continue;
      if (candidate.byteLength >= PHOTO_MIN && candidate.byteLength <= PHOTO_MAX) return { jpeg: candidate, size: candidate.byteLength, inRange: true };
      if (candidate.byteLength > PHOTO_MAX) break;
    }
    return { jpeg: last!, size: last!.byteLength, inRange: false };
  } finally {
    await page.close().catch(() => undefined);
  }
}

/** Everything converted and named, ready to be packed as a ZIP or merged into one PDF. */
export type PackAssets = {
  root: string;
  options: PackOptions;
  applicants: { t: PackTraveller; passportPdf: Uint8Array | null; photoJpg: Buffer | null; ticketPdf: Uint8Array | null; hotelPdf: Uint8Array | null }[];
  groupTicketPdf: Uint8Array | null;
  groupHotelPdf: Uint8Array | null;
  itineraryPdf: Uint8Array | null;
  warnings: string[];
};

export async function collectAssets(supabase: Client, data: PackData, options: PackOptions, browser: Browser): Promise<PackAssets> {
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
  const groupTicketPdf = groupTicket ? await toPdf(groupTicket[0], groupTicket[1]) : null;
  const groupHotelPdf = groupHotel ? await toPdf(groupHotel[0], groupHotel[1]) : null;
  const itineraryPdf = itinerary ? await toPdf(itinerary[0], itinerary[1]) : null;
  if (!itineraryPdf) warnings.push("Itinerary missing");

  const applicants: PackAssets["applicants"] = [];
  for (const t of data.travellers) {
    let passportPdf: Uint8Array | null = null;
    const passport = await fetchDoc(t.docs.find((d) => d.doc_type === "passport"), `${t.title} passport`);
    if (passport) {
      try {
        passportPdf = await toSinglePagePdf(passport[0], passport[1]);
      } catch (e) {
        warnings.push(`${t.title}: passport could not be converted to PDF (${e instanceof Error ? e.message : "error"})`);
      }
    } else warnings.push(`${t.title}: passport missing`);

    let photoJpg: Buffer | null = null;
    const photo = await fetchDoc(t.docs.find((d) => d.doc_type === "photo"), `${t.title} photo`);
    if (photo && isImage(photo[0])) {
      try {
        const { jpeg, size, inRange } = await toVisaPhoto(photo[1], t.passportName, browser);
        photoJpg = jpeg;
        if (!inRange) warnings.push(`${t.title}: photo is ${Math.round(size / 1024)} KB, outside 30–80 KB; replace it with a sharper or plainer photo`);
      } catch (e) {
        warnings.push(`${t.title}: photo could not be converted (${e instanceof Error ? e.message : "error"})`);
      }
    } else if (photo) warnings.push(`${t.title}: photo is not an image file, not included`);
    else warnings.push(`${t.title}: photo missing`);

    // Per applicant: the applicant's own ticket, else the group ticket copied under their number. Group mode: own tickets only.
    let ticketPdf: Uint8Array | null = null;
    const ownTicket = await fetchDoc(t.docs.find((d) => d.doc_type === "flight_ticket"), `${t.title} air ticket`);
    if (ownTicket) ticketPdf = await toPdf(ownTicket[0], ownTicket[1]);
    else if (options.ticket === "per_applicant") {
      if (groupTicketPdf) ticketPdf = groupTicketPdf;
      else warnings.push(`${t.title}: air ticket missing`);
    }
    let hotelPdf: Uint8Array | null = null;
    const ownHotel = await fetchDoc(t.docs.find((d) => d.doc_type === "hotel_booking"), `${t.title} hotel`);
    if (ownHotel) hotelPdf = await toPdf(ownHotel[0], ownHotel[1]);
    else if (options.hotel === "per_applicant") {
      if (groupHotelPdf) hotelPdf = groupHotelPdf;
      else warnings.push(`${t.title}: hotel voucher missing`);
    }
    applicants.push({ t, passportPdf, photoJpg, ticketPdf, hotelPdf });
  }
  if (options.ticket === "group" && !groupTicketPdf && !applicants.every((a) => a.ticketPdf)) warnings.push("Group air ticket missing");
  if (options.hotel === "group" && !groupHotelPdf && !applicants.every((a) => a.hotelPdf)) warnings.push("Group hotel voucher missing");
  return { root: `${data.group.ref} Shanghai visa pack`, options, applicants, groupTicketPdf, groupHotelPdf, itineraryPdf, warnings };
}

function readme(data: PackData, assets: PackAssets): string {
  return [
    `${data.group.ref} · Shanghai group visa pack · ${data.travellers.length} applicants`,
    `Entry ${data.group.travel_date} · exit ${data.group.travel_end_date}${data.group.hotel_name ? ` · hotel ${data.group.hotel_name}` : ""}${data.group.arrival_flight_no ? ` · flight ${data.group.arrival_flight_no}` : ""}`,
    `Air ticket: ${assets.options.ticket === "group" ? "one group file" : "one per applicant"} · Hotel voucher: ${assets.options.hotel === "group" ? "one group file" : "one per applicant"}`,
    "",
    "Order of applicants (same order in every folder and in the list):",
    ...data.travellers.map((t) => `  ${t.title}`),
    "",
    assets.warnings.length ? "Warnings:" : "No warnings.",
    ...assets.warnings.map((w) => `  - ${w}`),
  ].join("\n");
}

export type BuiltPack = { bytes: Uint8Array; fileName: string; warnings: string[] };

/** The ZIP with numbered folders. */
export async function buildVisaPackZip(data: PackData, assets: PackAssets): Promise<BuiltPack> {
  const zip = new JSZip();
  const { root } = assets;
  for (const a of assets.applicants) {
    if (a.passportPdf) zip.file(`${root}/1 Passport/${a.t.title}.pdf`, a.passportPdf);
    if (a.photoJpg) zip.file(`${root}/2 Photo/${a.t.title}.jpg`, a.photoJpg);
    if (a.ticketPdf) zip.file(`${root}/3 Air ticket/${a.t.title}.pdf`, a.ticketPdf);
    if (a.hotelPdf) zip.file(`${root}/4 Hotel voucher/${a.t.title}.pdf`, a.hotelPdf);
  }
  if (assets.options.ticket === "group" && assets.groupTicketPdf) zip.file(`${root}/3 Air ticket/Group air ticket.pdf`, assets.groupTicketPdf);
  if (assets.options.hotel === "group" && assets.groupHotelPdf) zip.file(`${root}/4 Hotel voucher/Hotel voucher - all applicants.pdf`, assets.groupHotelPdf);
  if (assets.itineraryPdf) zip.file(`${root}/5 Itinerary/Itinerary in China.pdf`, assets.itineraryPdf);
  zip.file(`${root}/Visa applicants list.xlsx`, await buildXlsx("Applicants", visaListRows(data), [5, 18, 22, 5, 13, 13, 14, 15, 11, 11, 10, 24]));
  zip.file(`${root}/README.txt`, readme(data, assets));
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return { bytes, fileName: `${data.group.ref}-Shanghai-visa-pack.zip`, warnings: assets.warnings };
}

const A4: [number, number] = [595.28, 841.89];

/**
 * Everything in one PDF, in the visa list order: the applicants list first,
 * then per applicant passport page, photo (with the name) and, per
 * applicant, ticket and hotel voucher; then the group ticket, the group
 * hotel voucher and the itinerary. Section labels sit in the page margin.
 */
export async function buildVisaPackPdf(data: PackData, assets: PackAssets): Promise<BuiltPack> {
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const mono = await out.embedFont(StandardFonts.Courier);
  const grey = rgb(0.45, 0.45, 0.45);
  const ink = rgb(0.1, 0.1, 0.1);

  // 1. Applicants list
  const rows = visaListRows(data);
  let page = out.addPage(A4);
  let y = A4[1] - 50;
  page.drawText(`${data.group.ref} · Shanghai group visa · applicants list`, { x: 40, y, size: 13, font: bold, color: ink });
  y -= 18;
  page.drawText(`Entry ${data.group.travel_date}  Exit ${data.group.travel_end_date}  ${data.travellers.length} applicants${data.group.hotel_name ? `  Hotel ${data.group.hotel_name}` : ""}${data.group.arrival_flight_no ? `  Flight ${data.group.arrival_flight_no}` : ""}`, { x: 40, y, size: 9, font, color: grey });
  y -= 24;
  const cols = [28, 90, 100, 26, 62, 62, 70, 62];
  const headers = ["No", "Surname", "GivenNames", "Sex", "DOB", "Nationality", "PassportNo", "Expiry"];
  const drawRow = (cells: (string | number)[], f = mono, size = 7.5) => {
    let x = 40;
    cells.forEach((c, i) => {
      page.drawText(String(c ?? ""), { x, y, size, font: f, color: ink, maxWidth: cols[i]! - 4 });
      x += cols[i]!;
    });
    y -= 13;
  };
  drawRow(headers, bold, 7.5);
  for (const r of rows.slice(1)) {
    if (y < 60) {
      page = out.addPage(A4);
      y = A4[1] - 50;
      drawRow(headers, bold, 7.5);
    }
    drawRow(r.slice(0, 8).map((c) => (c === null || c === undefined ? "" : c)) as (string | number)[]);
  }
  y -= 10;
  page.drawText("Files in the same order: passport data page, photo, air ticket, hotel voucher per applicant; then group documents and the itinerary.", { x: 40, y, size: 8, font, color: grey, maxWidth: 515 });

  const label = (p: ReturnType<typeof out.addPage>, text: string) => p.drawText(text, { x: 40, y: p.getHeight() - 24, size: 8, font, color: grey });
  const appendPdf = async (bytes: Uint8Array, text: string) => {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p, i) => {
      out.addPage(p);
      label(p, i === 0 ? text : `${text} (continued)`);
    });
  };

  // 2. Per applicant
  for (const a of assets.applicants) {
    const who = `${a.t.title}`;
    if (a.passportPdf) await appendPdf(a.passportPdf, `${who} · Passport`);
    if (a.photoJpg) {
      const img = await out.embedJpg(a.photoJpg);
      const p = out.addPage(A4);
      const w = 413 * 0.6;
      const h = (img.height / img.width) * w;
      p.drawImage(img, { x: (A4[0] - w) / 2, y: A4[1] - 120 - h, width: w, height: h });
      p.drawText(a.t.passportName, { x: 40, y: A4[1] - 140 - h, size: 10, font, color: grey, maxWidth: 515 });
      label(p, `${who} · Photo (JPG ${Math.round(a.photoJpg.byteLength / 1024)} KB in the ZIP)`);
    }
    if (a.ticketPdf) await appendPdf(a.ticketPdf, `${who} · Air ticket`);
    if (a.hotelPdf) await appendPdf(a.hotelPdf, `${who} · Hotel voucher`);
  }
  // 3. Group documents
  if (assets.options.ticket === "group" && assets.groupTicketPdf) await appendPdf(assets.groupTicketPdf, "Group air ticket");
  if (assets.options.hotel === "group" && assets.groupHotelPdf) await appendPdf(assets.groupHotelPdf, "Hotel voucher · all applicants");
  if (assets.itineraryPdf) await appendPdf(assets.itineraryPdf, "Itinerary in China");

  out.setTitle(`${data.group.ref} - Shanghai group visa pack`);
  out.setAuthor("Mandarin Roots");
  out.setCreator("Mandarin Roots operations platform");
  return { bytes: await out.save(), fileName: `${data.group.ref}-Shanghai-visa-pack.pdf`, warnings: assets.warnings };
}
