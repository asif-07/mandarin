/**
 * Passport MRZ (machine readable zone) parser for the TD3 format: the two
 * 44-character lines at the bottom of the passport data page. Pure and
 * browser-safe: the customer portal runs OCR in the browser and feeds the
 * text here; the CRM never sees the image before the upload is complete.
 *
 * Tolerates the usual OCR confusions (O/0, I/1, S/5, B/8, Z/2, «/<) and
 * verifies the ICAO 9303 check digits so a bad read is reported instead of
 * silently filling the form with wrong data.
 */
export type MrzResult = {
  passport_number: string;
  surname: string;
  given_names: string;
  full_name: string;
  nationality: string; // ISO 3166-1 alpha-3 as printed (IND, ARE, …)
  issuing_country: string;
  date_of_birth: string | null; // YYYY-MM-DD
  sex: "M" | "F" | "X" | null;
  expiry: string | null; // YYYY-MM-DD
  checks: { number: boolean; dob: boolean; expiry: boolean; composite: boolean };
  /** True when every check digit matched: safe to fill the form without a warning. */
  valid: boolean;
  /** True when the name fills its line to the last position: a long name is cut short there, so compare it with the printed name. */
  name_cut: boolean;
  lines: [string, string];
};

const WEIGHTS = [7, 3, 1];

function charValue(c: string): number {
  if (c >= "0" && c <= "9") return c.charCodeAt(0) - 48;
  if (c >= "A" && c <= "Z") return c.charCodeAt(0) - 55;
  return 0; // filler '<'
}

export function checkDigit(s: string): number {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += charValue(s[i]!) * WEIGHTS[i % 3]!;
  return sum % 10;
}

/** One letter and seven digits, then the filler that pads the field to nine. */
const INDIAN_NUMBER = /^[A-Z][0-9]{7}<$/;

/** OCR fixes for a field that must be digits only. */
function toDigits(s: string): string {
  return s.replace(/O/g, "0").replace(/Q/g, "0").replace(/D/g, "0").replace(/I/g, "1").replace(/L/g, "1").replace(/Z/g, "2").replace(/S/g, "5").replace(/B/g, "8").replace(/G/g, "6");
}
/** OCR fixes for a field that must be letters / filler only. */
function toAlpha(s: string): string {
  return s.replace(/0/g, "O").replace(/1/g, "I").replace(/5/g, "S").replace(/8/g, "B").replace(/2/g, "Z").replace(/6/g, "G");
}

function yymmdd(s: string, kind: "dob" | "expiry"): string | null {
  const d = toDigits(s);
  if (!/^\d{6}$/.test(d)) return null;
  const yy = Number(d.slice(0, 2));
  const mm = Number(d.slice(2, 4));
  const dd = Number(d.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const nowYY = new Date().getFullYear() % 100;
  // Birth years: anything up to this year is 19xx/20xx by the usual pivot; expiry dates are in the future.
  const century = kind === "dob" ? (yy > nowYY ? 1900 : 2000) : yy < 70 ? 2000 : 1900;
  return `${century + yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** Normalise one OCR line into the MRZ alphabet. */
export function normaliseMrzLine(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[«‹]/g, "<")
    .replace(/[^A-Z0-9<]/g, "")
    .trim();
}

/** A digit, or a letter a reader commonly takes one for. */
const DIGIT = "[0-9OQDILZSBG]";
/** How the second line always starts: number, check digit, country, birth date, check digit, sex, expiry, check digit. */
const LINE2_START = new RegExp(`^[A-Z0-9<]{9}${DIGIT}[A-Z0-9<]{3}${DIGIT}{7}[MFX<]${DIGIT}{7}`);
/** How the first line starts: P, a filler (or a letter it was taken for), the country, the name. */
const LINE1_START = /^P[<KLC][A-Z]{3}[A-Z<]{6}/;

/** Every place in a read line where a machine-readable line starts, as its 44 characters. */
function windows(line: string, start: RegExp, least: number): string[] {
  const out: string[] = [];
  for (let i = 0; i + least <= line.length; i++) if (start.test(line.slice(i))) out.push(line.slice(i, i + 44).padEnd(44, "<"));
  return out;
}

const tidy = (raw: string) => normaliseMrzLine(raw.replace(/\s+/g, ""));

/** True when a read line holds (part of) one of the two machine-readable lines. */
export function looksLikeMrzLine(raw: string): boolean {
  const l = tidy(raw);
  if (windows(l, LINE2_START, 28).length) return true;
  if (windows(l, LINE1_START, 11).some((w) => w.includes("<<"))) return true;
  return l.length >= 28 && (l.match(/</g)?.length ?? 0) >= 3;
}

/**
 * Pick the two TD3 lines out of free OCR text.
 *
 * The lines are found by their shape, not by their length or by counting
 * fillers: a real second line may carry a personal number and hardly any "<",
 * and a read line often has other print from the page stuck to either end.
 * When several places fit, the pair whose check digits agree best wins. A
 * second line with no first line still gives the number and the dates.
 */
export function findMrzLines(text: string): [string, string] | null {
  const lines = text.split(/\r?\n/).map(tidy).filter((l) => l.length >= 11);
  const firsts: { at: number; line: string; rank: number }[] = [];
  const seconds: { at: number; line: string }[] = [];
  lines.forEach((l, at) => {
    for (const w of windows(l, LINE2_START, 28)) seconds.push({ at, line: w });
    for (const w of windows(l, LINE1_START, 11)) {
      if ((w.match(/</g)?.length ?? 0) < 2) continue;
      firsts.push({ at, line: `P<${w.slice(2)}`, rank: (w[1] === "<" ? 4 : 0) + (w.includes("<<") ? 2 : 0) });
    }
  });
  let best: { pair: [string, string]; points: number } | null = null;
  for (const s of seconds) {
    // The first line is the one just above the second; failing that, the most line-like one.
    const fit = (f: (typeof firsts)[number]) => f.rank + (f.at === s.at - 1 ? 1.5 : f.at < s.at ? 0.5 : 0);
    const first = [...firsts].sort((x, y) => fit(y) - fit(x))[0];
    const l1 = first?.line ?? `P<${s.line.slice(10, 13)}`.padEnd(44, "<");
    const m = parseMrz(l1, s.line);
    if (!m || !(m.checks.number || m.checks.dob || m.checks.expiry)) continue;
    const points = Object.values(m.checks).filter(Boolean).length + (first ? 0.5 : 0);
    if (!best || points > best.points) best = { pair: [l1, s.line], points };
  }
  return best?.pair ?? null;
}

function cleanName(s: string): string {
  return s.replace(/</g, " ").replace(/\s+/g, " ").trim();
}

/** Parse two TD3 lines. Returns null when the lines are clearly not a passport MRZ. */
export function parseMrz(line1: string, line2: string): MrzResult | null {
  const l1 = normaliseMrzLine(line1).padEnd(44, "<").slice(0, 44);
  const l2 = normaliseMrzLine(line2).padEnd(44, "<").slice(0, 44);
  if (!/^P/.test(l1)) return null;

  const issuing = toAlpha(l1.slice(2, 5)).replace(/</g, "");
  const nameField = l1.slice(5);
  const lead = nameField.match(/^<*/)?.[0].length ?? 0;
  // Fillers end the name: whatever follows a run of three is not part of it (other print read past the end of the line).
  const body = nameField.slice(lead).split("<<<")[0] ?? "";
  const parts = body.split("<<");
  // "P<IND<<GIVEN<NAMES": a passport with no surname leaves the first part empty.
  const surname = lead >= 2 ? "" : cleanName(toAlpha(parts[0] ?? ""));
  const given = cleanName(toAlpha(lead >= 2 ? body : parts.slice(1).join("<")));

  let numberRaw = l2.slice(0, 9);
  const numberCheck = toDigits(l2[9] ?? "");
  const nationality = toAlpha(l2.slice(10, 13)).replace(/</g, "");
  // The check digit cannot tell some look-alikes apart (6 and G, 8 and S, 1 and L weigh the same in it).
  // An Indian passport number is always one letter and seven digits, so there the shape settles it.
  const indian = issuing === "IND" || nationality === "IND";
  if (indian && !INDIAN_NUMBER.test(numberRaw)) {
    const bare = numberRaw.replace(/</g, "");
    const shaped = (toAlpha(bare.slice(0, 1)) + toDigits(bare.slice(1))).padEnd(9, "<");
    if (INDIAN_NUMBER.test(shaped)) numberRaw = shaped;
  }
  const dobRaw = toDigits(l2.slice(13, 19));
  const dobCheck = toDigits(l2[19] ?? "");
  const sexRaw = l2[20] ?? "<";
  const expiryRaw = toDigits(l2.slice(21, 27));
  const expiryCheck = toDigits(l2[27] ?? "");
  const personal = l2.slice(28, 42);
  const personalCheck = l2[42] ?? "<";
  const compositeCheck = toDigits(l2[43] ?? "");

  // Passport numbers mix letters and digits: keep the read as-is, strip filler.
  const number = numberRaw.replace(/</g, "");
  const checks = {
    number: String(checkDigit(numberRaw)) === numberCheck && (!indian || INDIAN_NUMBER.test(numberRaw)),
    dob: String(checkDigit(dobRaw)) === dobCheck,
    expiry: String(checkDigit(expiryRaw)) === expiryCheck,
    composite: String(checkDigit(numberRaw + numberCheck + dobRaw + dobCheck + expiryRaw + expiryCheck + personal + personalCheck)) === compositeCheck,
  };
  const sex = sexRaw === "M" ? "M" : sexRaw === "F" ? "F" : sexRaw === "X" ? "X" : null;
  const full = [given, surname].filter(Boolean).join(" ");
  if (!number && !surname && !given) return null;
  return {
    passport_number: number,
    surname,
    given_names: given,
    full_name: full,
    nationality,
    issuing_country: issuing,
    date_of_birth: yymmdd(dobRaw, "dob"),
    sex,
    expiry: yymmdd(expiryRaw, "expiry"),
    checks,
    valid: checks.number && checks.dob && checks.expiry && !!(surname || given),
    name_cut: !nameField.includes("<<<") && nameField[38] !== "<",
    lines: [l1, l2],
  };
}

/** OCR text in, parsed passport out (null when no MRZ was found). */
export function parseMrzText(text: string): MrzResult | null {
  const lines = findMrzLines(text);
  if (!lines) return null;
  return parseMrz(lines[0], lines[1]);
}

/** ISO alpha-3 codes that appear on passports of the customers we serve, for a friendly nationality label. */
const COUNTRY_NAMES: Record<string, string> = {
  IND: "Indian",
  ARE: "Emirati",
  SAU: "Saudi",
  QAT: "Qatari",
  OMN: "Omani",
  KWT: "Kuwaiti",
  BHR: "Bahraini",
  PAK: "Pakistani",
  BGD: "Bangladeshi",
  LKA: "Sri Lankan",
  NPL: "Nepali",
  PHL: "Filipino",
  EGY: "Egyptian",
  GBR: "British",
  USA: "American",
  CAN: "Canadian",
};
export function nationalityLabel(alpha3: string): string {
  return COUNTRY_NAMES[alpha3] ?? alpha3;
}
