import JSZip from "jszip";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Browser } from "puppeteer-core";
import { BUCKETS } from "@/lib/constants";
import { imageToPdfPage } from "@/lib/pdf/travel-pack";
import { loadTemplateAssets } from "@/lib/pdf/assets";
import { FONT_STACK } from "@/lib/pdf/fonts";
import { buildXlsx } from "@/lib/visa/xlsx";
import { isImage, visaListRows, type Client, type PackData, type PackDoc, type PackTraveller } from "@/lib/visa/pack-data";

// File builders for the Shanghai visa pack (ZIP and single PDF). Uses sharp,
// pdf-lib and headless Chromium: import only from /api routes and scripts.
export * from "@/lib/visa/pack-data";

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
  applicants: { t: PackTraveller; passportPdf: Uint8Array | null; photoJpg: Buffer | null; ticketPdf: Uint8Array | null; hotelPdf: Uint8Array | null }[];
  groupTicketPdf: Uint8Array | null;
  groupHotelPdf: Uint8Array | null;
  itineraryPdf: Uint8Array | null;
  warnings: string[];
};

export async function collectAssets(supabase: Client, data: PackData, browser: Browser): Promise<PackAssets> {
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

    // An applicant's own ticket or booking is numbered like their passport; a group file is added once, unnumbered.
    const ownTicket = await fetchDoc(t.docs.find((d) => d.doc_type === "flight_ticket"), `${t.title} air ticket`);
    const ticketPdf = ownTicket ? await toPdf(ownTicket[0], ownTicket[1]) : null;
    if (!ticketPdf && !groupTicketPdf) warnings.push(`${t.title}: air ticket missing`);
    const ownHotel = await fetchDoc(t.docs.find((d) => d.doc_type === "hotel_booking"), `${t.title} hotel`);
    const hotelPdf = ownHotel ? await toPdf(ownHotel[0], ownHotel[1]) : null;
    if (!hotelPdf && !groupHotelPdf) warnings.push(`${t.title}: hotel booking missing`);
    applicants.push({ t, passportPdf, photoJpg, ticketPdf, hotelPdf });
  }
  return { root: `${data.group.ref} Shanghai visa pack`, applicants, groupTicketPdf, groupHotelPdf, itineraryPdf, warnings };
}

function readme(data: PackData, assets: PackAssets): string {
  return [
    `${data.group.ref} · Shanghai group visa pack · ${data.travellers.length} applicants`,
    `Entry ${data.group.travel_date} · exit ${data.group.travel_end_date}${data.group.hotel_name ? ` · hotel ${data.group.hotel_name}` : ""}${data.group.arrival_flight_no ? ` · flight ${data.group.arrival_flight_no}` : ""}`,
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
  // Folder and file names follow the visa team's own sample: ppt, photo, TKT; "1 PATEL TARUN", "1 PATEL TARUN_Airticket".
  for (const a of assets.applicants) {
    if (a.passportPdf) zip.file(`${root}/1 ppt/${a.t.title}.pdf`, a.passportPdf);
    if (a.photoJpg) zip.file(`${root}/2 photo/${a.t.title}.jpg`, a.photoJpg);
    if (a.ticketPdf) zip.file(`${root}/3 TKT/${a.t.title}_Airticket.pdf`, a.ticketPdf);
    if (a.hotelPdf) zip.file(`${root}/4 hotel/${a.t.title}_Hotel.pdf`, a.hotelPdf);
  }
  // Group files are not numbered: they carry the first applicant's name, "SHEREEF TEAM".
  const team = `${data.group.teamName} TEAM`;
  if (assets.groupTicketPdf) zip.file(`${root}/3 TKT/${team}_Airticket.pdf`, assets.groupTicketPdf);
  if (assets.groupHotelPdf) zip.file(`${root}/4 hotel/${team}_Hotel.pdf`, assets.groupHotelPdf);
  if (assets.itineraryPdf) zip.file(`${root}/5 itinerary/${team}_Itinerary.pdf`, assets.itineraryPdf);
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
  if (assets.groupTicketPdf) await appendPdf(assets.groupTicketPdf, `${data.group.teamName} TEAM · Air ticket`);
  if (assets.groupHotelPdf) await appendPdf(assets.groupHotelPdf, `${data.group.teamName} TEAM · Hotel booking`);
  if (assets.itineraryPdf) await appendPdf(assets.itineraryPdf, "Itinerary in China");

  out.setTitle(`${data.group.ref} - Shanghai group visa pack`);
  out.setAuthor("Mandarin Roots");
  out.setCreator("Mandarin Roots operations platform");
  return { bytes: await out.save(), fileName: `${data.group.ref}-Shanghai-visa-pack.pdf`, warnings: assets.warnings };
}
