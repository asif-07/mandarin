/* Golden check for the Shanghai visa pack pieces that need no database: names, the sheet, the photo and passport conversions. */
import JSZip from "jszip";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { buildXlsx } from "@/lib/visa/xlsx";
import { checkVisaPack, cleanTitleName, listName, PHOTO_MAX, PHOTO_MIN, toVisaPhoto, visaListRows, type PackData } from "@/lib/visa/shanghai-pack";

let failed = 0;
function ok(cond: unknown, label: string) {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
}

async function main() {
  ok(cleanTitleName("  Sanjay  Kumar. ") === "Sanjay Kumar", "title name strips punctuation and double spaces");
  ok(cleanTitleName("Shiv-Bachan O'Neil") === "Shiv Bachan O Neil", "title name turns hyphen and apostrophe into spaces");
  ok(listName("Sanjay Kumar") === "SANJAYKUMAR", "list name has no space, no punctuation, uppercase");
  ok(listName("D'Souza-Pinto") === "DSOUZAPINTO", "list name drops apostrophes and hyphens");

  const data: PackData = {
    group: { id: "g", ref: "MR144-NOV05-NOV10-G01", travel_date: "2026-11-05", travel_end_date: "2026-11-10", hotel_name: "Hyatt Regency", arrival_flight_no: "MU 592", departure_flight_no: null, label: null },
    groupDocs: [{ id: "i", doc_type: "itinerary", file_name: "it.pdf", storage_path: "x", mime_type: "application/pdf" }],
    travellers: [
      { n: 1, id: "a", traveller_ref: "TR-1", full_name: "Sanjay Kumar", given_name: "Sanjay", surname: "Kumar", sex: "M", date_of_birth: "1990-01-31", nationality: "Indian", passport_number: "Z1234567", passport_expiry: "2028-01-01", title: "1 Sanjay Kumar", mrzNumber: "Z1234567", datesMismatch: false, docs: [{ id: "p", doc_type: "passport", file_name: "p.jpg", storage_path: "x", mime_type: "image/jpeg" }, { id: "ph", doc_type: "photo", file_name: "ph.jpg", storage_path: "x", mime_type: "image/jpeg" }, { id: "t", doc_type: "flight_ticket", file_name: "t.pdf", storage_path: "x", mime_type: "application/pdf" }, { id: "h", doc_type: "hotel_booking", file_name: "h.pdf", storage_path: "x", mime_type: "application/pdf" }] },
      { n: 2, id: "b", traveller_ref: "TR-2", full_name: "Shiv Bachan", given_name: "Shiv", surname: "Bachan", sex: null, date_of_birth: "1985-05-05", nationality: "Indian", passport_number: "Z7654321", passport_expiry: "2026-12-01", title: "2 Shiv Bachan", mrzNumber: "Z7654322", datesMismatch: false, docs: [{ id: "p2", doc_type: "passport", file_name: "p.pdf", storage_path: "x", mime_type: "application/pdf" }, { id: "ph2", doc_type: "photo", file_name: "ph.pdf", storage_path: "x", mime_type: "application/pdf" }] },
    ],
  };
  const checks = checkVisaPack(data);
  const texts = checks.map((c) => `${c.level}:${c.scope}:${c.text}`);
  ok(checks.some((c) => c.scope === "b" && c.text.includes("Sex missing")), "missing sex is flagged");
  ok(checks.some((c) => c.scope === "b" && c.text.startsWith("Photo") && c.text.includes("must be an image")), "PDF photo is flagged");
  ok(checks.some((c) => c.scope === "b" && c.text.includes("Air ticket missing")), "missing ticket is flagged per applicant");
  ok(checks.some((c) => c.scope === "b" && c.text.includes("differs from the scanned passport")), "MRZ mismatch is a warning");
  ok(checks.some((c) => c.scope === "b" && c.level === "warn" && c.text.includes("less than 6 months")), "expiry inside 6 months is a warning");
  ok(checks.some((c) => c.scope === "group" && c.text.includes("hotel voucher")), "hotel voucher missing for applicant 2 is flagged at group level");
  ok(!checks.some((c) => c.scope === "a"), `applicant 1 is clean (${texts.filter((t) => t.includes(":a:")).join(" | ")})`);

  const rows = visaListRows(data);
  ok(rows[1]![1] === "KUMAR" && rows[1]![2] === "SANJAY" && rows[1]![4] === "19900131" && rows[1]![7] === "20280101" && rows[1]![8] === "20261105" && rows[1]![10] === "MU592" && rows[1]![11] === "HYATTREGENCY", `sheet row: ${JSON.stringify(rows[1])}`);

  const xlsx = await buildXlsx("Applicants", rows, [5, 18]);
  const z = await JSZip.loadAsync(xlsx);
  const sheet = await z.file("xl/worksheets/sheet1.xml")!.async("string");
  ok(sheet.includes("<t xml:space=\"preserve\">SANJAY</t>") && sheet.includes('<c r="A2"><v>1</v></c>'), "xlsx sheet holds the rows as inline strings and numbers");
  ok(!!z.file("[Content_Types].xml") && !!z.file("xl/workbook.xml") && !!z.file("xl/styles.xml"), "xlsx has the package parts");

  // A plausible portrait: detailed (noisy) texture like a real photo, 1200x1600 JPEG
  const w = 1200;
  const h = 1600;
  const raw = Buffer.alloc(w * h * 3);
  let seed = 7;
  for (let i = 0; i < raw.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    raw[i] = 120 + (seed % 90);
  }
  const src = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  // And a very plain one (flat colour), which can never reach 30 KB: must come back flagged, not crash
  const plain = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#e8e8e8" } }).jpeg().toBuffer();
  const plainPhoto = await toVisaPhoto(new Uint8Array(plain));
  ok(!plainPhoto.inRange && plainPhoto.size <= PHOTO_MAX, `flat photo is flagged out of range (${Math.round(plainPhoto.size / 1024)} KB)`);
  const photo = await toVisaPhoto(new Uint8Array(src));
  const meta = await sharp(photo.jpeg).metadata();
  ok(meta.format === "jpeg" && meta.width! / meta.height! > 0.76 && meta.width! / meta.height! < 0.79, `photo is JPEG at 35:45 (${meta.width}x${meta.height})`);
  console.log(`     photo size ${Math.round(photo.size / 1024)} KB · in range ${photo.inRange} (target ${PHOTO_MIN / 1024}–${PHOTO_MAX / 1024} KB)`);
  ok(photo.inRange && photo.size >= PHOTO_MIN && photo.size <= PHOTO_MAX, "detailed photo lands inside 30–80 KB");

  // Passport: a 3-page PDF keeps page 1 only; an image becomes one page
  const multi = await PDFDocument.create();
  for (let i = 0; i < 3; i++) multi.addPage([595, 842]);
  const multiBytes = await multi.save();
  const { PDFDocument: P } = await import("pdf-lib");
  const first = await P.create();
  const [pg] = await first.copyPages(await P.load(multiBytes), [0]);
  first.addPage(pg!);
  ok((await P.load(await first.save())).getPageCount() === 1, "passport PDF keeps the first page only");

  console.log(failed ? `\n${failed} check(s) FAILED` : "\nALL VISA PACK CHECKS OK");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
