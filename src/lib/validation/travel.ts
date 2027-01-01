import { z } from "zod";
import { isValidPhoneNumber } from "libphonenumber-js";
import { ACCEPTED_UPLOAD_TYPES, DOC_TYPES, GROUP_DOC_TYPES, MAX_UPLOAD_BYTES, PACKAGE_TIERS, TRAVELLER_STATUSES, TRANSIT_LOCATIONS, tierHasHotel, tierHasTransit, tierNeedsStars } from "@/lib/constants";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const optionalDate = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a full date");

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const optionalUuid = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => !v || z.string().uuid().safeParse(v).success, "Invalid reference");

const referencePrefix = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,12}$/, "Letters and digits only, e.g. MR144")
  .optional()
  .nullable()
  .transform((v) => (v ? v : "MR144"));

const port = z.string().trim().min(1, "Required for the group visa").max(120);

/** Optional partner code (the client we compile for); "" / "none" means our own client. */
export const partnerCode = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v && v !== "none" ? v.trim().toUpperCase() : null))
  .refine((v) => v === null || /^[A-Z0-9]{2,12}$/.test(v), "Partner code: 2–12 letters or digits");

/** 3 / 4 / 5 star hotel class; "" or null from a select means unset. */
export const hotelStars = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)))
  .refine((v) => v === null || v === 3 || v === 4 || v === 5, "Choose 3, 4 or 5 star");

/** Optional transit location; "" / null from a select means unset. */
export const transitLocation = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || (TRANSIT_LOCATIONS as readonly string[]).includes(v), "Choose a transit location from the list");

/** Keep hotel name / stars / transit location only when the package has them. */
export function hotelFields(v: { package_tier: string | null; hotel_name?: string | null; hotel_stars?: number | null; transit_location?: string | null }) {
  return {
    hotel_name: tierHasHotel(v.package_tier) ? (v.hotel_name ?? null) : null,
    hotel_stars: tierNeedsStars(v.package_tier) ? (v.hotel_stars ?? null) : null,
    transit_location: tierHasTransit(v.package_tier) ? (v.transit_location ?? null) : null,
  };
}


const packageTier = z
  .enum(PACKAGE_TIERS.map((t) => t.value) as [string, ...string[]])
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

/** Quick traveller rows entered inside the group dialog. */
export const quickTravellerSchema = z.object({
  full_name: z.string().trim().min(1, "Name is required").max(200),
  passport_number: z
    .string()
    .trim()
    .toUpperCase()
    .max(30)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => !v || isValidPhoneNumber(v), "Enter a valid phone number with country code"),
  nationality: optionalText,
});
export type QuickTravellerInput = z.input<typeof quickTravellerSchema>;

export const groupSchema = z
  .object({
    travel_date: dateStr,
    travel_end_date: dateStr,
    group_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^G\d{2}$/, "Use the format G01"),
    reference_prefix: referencePrefix,
    entry_port: port,
    exit_port: port,
    package_tier: packageTier,
    hotel_name: optionalText,
    hotel_stars: hotelStars,
    transit_location: transitLocation,
    partner_code: partnerCode,
    label: optionalText,
    guide_name: optionalText,
    notes: optionalText,
  })
  .refine((v) => v.travel_end_date >= v.travel_date, {
    message: "End date must be on or after the start date",
    path: ["travel_end_date"],
  })
  .refine((v) => !tierNeedsStars(v.package_tier) || !!v.hotel_stars, { message: "Choose 3, 4 or 5 star", path: ["hotel_stars"] })
  .transform((v) => ({ ...v, ...hotelFields(v) }));
export type GroupInput = z.input<typeof groupSchema>;
export type GroupValues = z.output<typeof groupSchema>;

export const bulkGroupSchema = z
  .object({
    travel_date: dateStr,
    travel_end_date: dateStr,
    count: z.coerce.number().int().min(1).max(30),
    reference_prefix: referencePrefix,
    entry_port: port,
    exit_port: port,
    package_tier: packageTier,
    hotel_name: optionalText,
    hotel_stars: hotelStars,
    transit_location: transitLocation,
    label: optionalText,
    guide_name: optionalText,
  })
  .refine((v) => v.travel_end_date >= v.travel_date, {
    message: "End date must be on or after the start date",
    path: ["travel_end_date"],
  })
  .refine((v) => !tierNeedsStars(v.package_tier) || !!v.hotel_stars, { message: "Choose 3, 4 or 5 star", path: ["hotel_stars"] })
  .transform((v) => ({ ...v, ...hotelFields(v) }));
export type BulkGroupInput = z.input<typeof bulkGroupSchema>;

export const travellerSchema = z
  .object({
    full_name: z.string().trim().min(1, "Name is required").max(200),
    phone: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || isValidPhoneNumber(v), "Enter a valid phone number with country code"),
    email: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email"),
    passport_number: z
      .string()
      .trim()
      .toUpperCase()
      .max(30)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    nationality: optionalText,
    travel_start_date: dateStr,
    travel_end_date: dateStr,
    travel_group_id: optionalUuid,
    visa_reference: optionalText,
    status: z.enum(TRAVELLER_STATUSES.map((s) => s.value) as [string, ...string[]]).default("documents_pending"),
    package_tier: z
      .enum(PACKAGE_TIERS.map((t) => t.value) as [string, ...string[]])
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    hotel_name: optionalText,
    hotel_stars: hotelStars,
    transit_location: transitLocation,
    notes: optionalText,
    lead_id: optionalUuid,
    invoice_id: optionalUuid,
    customer_id: optionalUuid,
    // Identity details (filled by the customer portal's passport OCR, editable here)
    address: optionalText,
    pan_number: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .nullable()
      .transform((v) => (v ? v : null))
      .refine((v) => !v || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), "PAN looks like ABCDE1234F"),
    date_of_birth: optionalDate,
    sex: z
      .union([z.string(), z.null()])
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || v === "M" || v === "F" || v === "X", "Choose M, F or X"),
    passport_expiry: optionalDate,
  })
  .refine((v) => v.travel_end_date >= v.travel_start_date, {
    message: "End date must be on or after the start date",
    path: ["travel_end_date"],
  })
  .refine((v) => !tierNeedsStars(v.package_tier) || !!v.hotel_stars, { message: "Choose 3, 4 or 5 star", path: ["hotel_stars"] })
  .transform((v) => ({ ...v, ...hotelFields(v) }));
export type TravellerInput = z.input<typeof travellerSchema>;
export type TravellerValues = z.output<typeof travellerSchema>;

export const ACCEPTED_MIME = Object.keys(ACCEPTED_UPLOAD_TYPES);
export const ACCEPTED_EXT = Object.values(ACCEPTED_UPLOAD_TYPES).flat();

export const registerDocumentSchema = z.object({
  doc_type: z.enum(DOC_TYPES.map((d) => d.value) as [string, ...string[]]),
  file_name: z.string().trim().min(1).max(255),
  storage_path: z.string().min(1).max(500),
  mime_type: z.enum(ACCEPTED_MIME as [string, ...string[]], { error: "Unsupported file type" }),
  file_size: z.number().int().min(1).max(MAX_UPLOAD_BYTES, "File is larger than 15 MB"),
});
export type RegisterDocumentInput = z.input<typeof registerDocumentSchema>;
/** A file for the whole group. Its kinds are not the per-traveller ones: the itinerary exists only here. */
export const registerGroupDocumentSchema = registerDocumentSchema.extend({
  doc_type: z.enum(GROUP_DOC_TYPES.map((d) => d.value) as [string, ...string[]], { error: "This kind of file cannot be a group file" }),
});

/** Client-side pre-check so users get an immediate, clear error. */
export function checkUploadFile(file: File): { ok: true; mime: string } | { ok: false; error: string } {
  const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
  let mime = file.type;
  if (!ACCEPTED_MIME.includes(mime)) {
    // Browsers often report an empty type for HEIC; infer from the extension.
    const inferred = Object.entries(ACCEPTED_UPLOAD_TYPES).find(([, exts]) => exts.includes(ext))?.[0];
    if (!inferred) return { ok: false, error: `${file.name}: only PDF, JPG, PNG or HEIC files are accepted` };
    mime = inferred;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `${file.name}: larger than 15 MB (${(file.size / 1024 / 1024).toFixed(1)} MB)` };
  }
  return { ok: true, mime };
}

/** Guess the document slot from the filename ("passport.jpg", "PAR-scan.pdf", "hotel booking.pdf"). */
export function guessDocType(fileName: string): string | null {
  const name = fileName.toLowerCase();
  for (const d of DOC_TYPES) {
    if (d.keywords.some((k) => name.includes(k))) return d.value;
  }
  return null;
}
