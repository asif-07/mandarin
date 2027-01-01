/**
 * Pulls the booking reference (PNR) and the flight numbers out of the text of
 * an air ticket, and works out which flight lands in Shanghai and which one
 * leaves. Pure text in, plain values out: the text comes from the PDF itself
 * or from reading a scan.
 *
 * Tickets have no fixed layout, so this is a best guess that the screen shows
 * for confirmation before anything is saved.
 */

export type TicketFlight = { no: string; date: string | null; direction: "in" | "out" | null };
export type TicketRead = { pnr: string | null; flights: TicketFlight[]; arrival: string | null; departure: string | null };

/** Airlines that fly, or connect, between India, the Gulf, South-East Asia and China. Two-character IATA codes. */
const AIRLINES =
  "AI IX 6E UK SG QP MU CZ CA HU 3U ZH MF FM HO 9C SC GS TV KN JD GJ EU PN 8L BK DZ KY G5 NS CX KA HX UO SQ TR MH AK D7 OD TG FD SL WE VN VJ UL EK FZ EY QR WY GF KU SV G9 J9 XY BG BS RA H9 NH JL KE OZ PR 5J GA BI PG TK LH BA AF KL QF";
const CODE = AIRLINES.split(" ")
  .map((c) => c.replace(/[^A-Z0-9]/g, ""))
  .join("|");
/** A flight number: a known airline code and 2 to 4 digits, not part of a longer word or number. */
const FLIGHT = new RegExp(`(?<![A-Z0-9])(${CODE})[ \\t]?-?[ \\t]?(\\d{2,4})(?![0-9A-Z])`, "g");
/**
 * The same for a ticket read from a picture, where the reader mixes up a few
 * look-alikes: "Mu 563" for "MU 563", "MUS64" for "MU564". Needs at least two
 * real digits, so ordinary words do not pass.
 */
const LOOSE_FLIGHT = new RegExp(
  `(?<![A-Za-z0-9])(${AIRLINES.split(" ")
    .flatMap((c) => (/^[A-Z]{2}$/.test(c) ? [c, c[0] + c[1]!.toLowerCase()] : [c]))
    .join("|")})[ \\t]?-?[ \\t]?([0-9OSIlBZ]{2,4})(?![0-9A-Za-z])`,
  "g",
);
const AS_DIGIT: Record<string, string> = { O: "0", S: "5", I: "1", l: "1", B: "8", Z: "2" };
/** Any airline code, when the ticket itself says "Flight". */
const LABELLED_FLIGHT = /flight(?:[ \t]*(?:no\.?|number|#))?[ \t]*[:\-]?[ \t]*([A-Z][A-Z0-9]|[0-9][A-Z])[ \t]?-?[ \t]?(\d{2,4})(?![0-9A-Z])/gi;

const SHANGHAI = /(?<![A-Z])(?:PVG|SHA)(?![A-Z])|shanghai|pudong|hongqiao|上海|浦东|虹桥/gi;
const ELSEWHERE_CODES =
  "DEL BOM COK CCJ TRV CNN MAA BLR HYD CCU AMD GOI PNQ JAI LKO ATQ IXE TRZ CJB HKG SIN KUL BKK DMK CMB DXB AUH SHJ DOH MCT KWI BAH RUH JED DAC KTM CAN PEK PKX KMG CTU TFU SZX XIY CKG HGH NKG WUH XMN TAO DLC SYX HAK CGO CSX TSN MFM TPE ICN NRT HND KIX HAN SGN MNL CGK DPS";
const ELSEWHERE = new RegExp(
  `(?<![A-Z])(?:${ELSEWHERE_CODES.split(" ").join("|")})(?![A-Z])|delhi|mumbai|kochi|cochin|kozhikode|calicut|thiruvananthapuram|trivandrum|kannur|chennai|bengaluru|bangalore|hyderabad|kolkata|ahmedabad|hong kong|singapore|kuala lumpur|bangkok|colombo|dubai|abu dhabi|sharjah|doha|muscat|guangzhou|beijing|kunming|chengdu|shenzhen`,
  "gi",
);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y < 100 ? 2000 + y : y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);

/** The first date written in a stretch of text, as yyyy-mm-dd. Day comes before month in numeric dates, as tickets sold in India print them. */
function firstDate(s: string): string | null {
  const found: { at: number; date: string | null }[] = [];
  let m: RegExpExecArray | null;
  const dayMonth = /(?<!\d)(\d{1,2})[ \-\/.]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-\/.,']*(\d{4}|\d{2})(?!\d)/gi;
  while ((m = dayMonth.exec(s))) found.push({ at: m.index, date: iso(Number(m[3]), MONTHS.indexOf(m[2]!.toLowerCase()) + 1, Number(m[1])) });
  const monthDay = /(?<![a-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ .]*(\d{1,2})(?:st|nd|rd|th)?[ ,]+(\d{4})(?!\d)/gi;
  while ((m = monthDay.exec(s))) found.push({ at: m.index, date: iso(Number(m[3]), MONTHS.indexOf(m[1]!.toLowerCase()) + 1, Number(m[2])) });
  const yearFirst = /(?<!\d)(20\d{2})[\-\/.](\d{1,2})[\-\/.](\d{1,2})(?!\d)/g;
  while ((m = yearFirst.exec(s))) found.push({ at: m.index, date: iso(Number(m[1]), Number(m[2]), Number(m[3])) });
  const dayFirst = /(?<!\d)(\d{1,2})[\-\/.](\d{1,2})[\-\/.](20\d{2})(?!\d)/g;
  while ((m = dayFirst.exec(s))) found.push({ at: m.index, date: iso(Number(m[3]), Number(m[2]), Number(m[1])) });
  return found.filter((f) => f.date).sort((a, b) => a.at - b.at)[0]?.date ?? null;
}

/** Whether a stretch of itinerary goes into Shanghai or out of it: the place named first is where the flight starts. */
function directionOf(s: string): "in" | "out" | null {
  const places: { at: number; shanghai: boolean }[] = [];
  for (const m of s.matchAll(SHANGHAI)) places.push({ at: m.index, shanghai: true });
  for (const m of s.matchAll(ELSEWHERE)) places.push({ at: m.index, shanghai: false });
  places.sort((a, b) => a.at - b.at);
  const first = places[0];
  if (!first) return null;
  const turn = places.find((p) => p.shanghai !== first.shanghai);
  if (!turn) return null;
  return first.shanghai ? "out" : "in";
}

const PNR_LABEL =
  /airline[ \t]*pnr|pnr(?:[ \t]*(?:no\.?|number|code))?|record[ \t]*locator|booking[ \t]*(?:ref(?:erence)?(?:[ \t]*(?:no\.?|number|code))?|code|id|no\.?|number)|confirmation[ \t]*(?:no\.?|number|code)|reservation[ \t]*(?:code|no\.?|number)|订座记录(?:编号)?|记录编号/gi;
const NOT_A_PNR = new Set(["STATUS", "NUMBER", "DETAIL", "DETAILS", "TICKET", "BOOKING", "AIRLINE", "FLIGHT", "CONFIRM", "PASSENG", "SECTOR", "DEPART", "ARRIVE", "RETURN", "ONWARD", "TRAVEL", "CLASS", "ECONOMY", "REFUND", "ISSUED", "AGENCY", "AGENT", "ADULT", "CHILD", "INFANT", "TOTAL", "AMOUNT", "NAMES", "INDIA", "CHINA"]);
const looksLikeDate = (t: string) => /^\d{1,2}[A-Z]{3}(\d{2})?$/.test(t) || /^[A-Z]{3}\d{2,4}$/.test(t);

/** The booking reference: the first reference-shaped word after a label such as "PNR" or "Booking reference". */
function findPnr(text: string): string | null {
  const flightLike = new RegExp(`^(?:${CODE})\\d{2,4}$`);
  let best: { value: string; points: number; at: number } | null = null;
  for (const label of text.matchAll(PNR_LABEL)) {
    const word = label[0].toLowerCase();
    // What the airline calls it counts for more than an agency's own booking number.
    const weight = /airline/.test(word) ? 4 : /pnr|locator|订座|记录/.test(word) ? 3 : /ref|confirmation|reservation/.test(word) ? 2 : 1;
    const after = text.slice(label.index + label[0].length, label.index + label[0].length + 90);
    for (const t of after.matchAll(/(?<![A-Za-z0-9])[A-Z0-9]{5,7}(?![A-Za-z0-9])/g)) {
      const v = t[0];
      if (!/[A-Z]/.test(v) || NOT_A_PNR.has(v) || looksLikeDate(v) || flightLike.test(v)) continue;
      // Six characters is what nearly every airline uses.
      const points = weight * 10 + (v.length === 6 ? 5 : 0) + (/\d/.test(v) ? 1 : 0) - t.index / 100;
      if (!best || points > best.points) best = { value: v, points, at: label.index };
      break;
    }
  }
  return best?.value ?? null;
}

/**
 * Read a ticket's text. `trip` is the group's entry and exit dates, used to
 * tell the flights apart when the ticket does not name the airports clearly.
 * `scanned` says the text was read from a picture, so look-alike letters in a
 * flight number are allowed for.
 */
export function parseTicket(text: string, trip?: { entry: string; exit: string }, scanned = false): TicketRead {
  const hits: { no: string; at: number }[] = [];
  for (const m of text.matchAll(FLIGHT)) hits.push({ no: `${m[1]} ${Number(m[2])}`, at: m.index });
  if (scanned)
    for (const m of text.matchAll(LOOSE_FLIGHT)) {
      if ((m[2]!.match(/\d/g)?.length ?? 0) < 2) continue;
      const digits = m[2]!.replace(/[OSIlBZ]/g, (c) => AS_DIGIT[c]!);
      // A capitalised word before a year ("We 2027") is a sentence, not a flight.
      if (/[a-z]/.test(m[1]!) && /^(19|20)\d\d$/.test(digits)) continue;
      hits.push({ no: `${m[1]!.toUpperCase()} ${Number(digits)}`, at: m.index });
    }
  for (const m of text.matchAll(LABELLED_FLIGHT)) hits.push({ no: `${m[1]!.toUpperCase()} ${Number(m[2])}`, at: m.index + m[0].length - 1 });
  hits.sort((a, b) => a.at - b.at);
  const firstAt = new Map<string, number>();
  for (const h of hits) if (!firstAt.has(h.no)) firstAt.set(h.no, h.at);
  const order = [...firstAt.entries()].sort((a, b) => a[1] - b[1]);
  const flights: TicketFlight[] = order.map(([no, at], i) => {
    // What belongs to this flight runs up to where the next one is first named.
    const end = Math.min(order[i + 1]?.[1] ?? Infinity, at + 420);
    const stretch = text.slice(at, end);
    return { no, date: firstDate(stretch), direction: directionOf(stretch) };
  });

  const ins = flights.filter((f) => f.direction === "in");
  const outs = flights.filter((f) => f.direction === "out");
  let arrival: string | null = ins[ins.length - 1]?.no ?? null;
  let departure: string | null = outs[0]?.no ?? null;
  const dated = flights.filter((f) => f.date);
  if (trip && dated.length) {
    // Arriving means the latest flight on or before the entry date; leaving, the earliest on or after the exit date.
    if (!arrival) arrival = [...dated].reverse().find((f) => f.date! <= trip.entry && f.direction !== "out")?.no ?? null;
    if (!departure) departure = dated.find((f) => f.date! >= trip.exit && f.no !== arrival && f.direction !== "in")?.no ?? null;
  }
  if (!arrival && !departure && flights.length) {
    // Nothing to go by: a there-and-back ticket lists the way out first, the way back second.
    const half = Math.ceil(flights.length / 2);
    arrival = flights[half - 1]!.no;
    departure = flights[half]?.no ?? null;
  } else if (!arrival && flights.length) {
    arrival = flights.find((f) => f.no !== departure && f.direction !== "out")?.no ?? null;
  }
  return { pnr: findPnr(text), flights, arrival, departure };
}
