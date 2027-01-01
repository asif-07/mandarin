"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, CircleAlert, Eye, FileText, FolderDown, Loader2, Pin, ScanLine, Trash2, TriangleAlert, Upload, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { deleteDocument, deleteGroupDocument, registerDocument, registerGroupDocument } from "@/lib/actions/documents";
import { addShanghaiApplicant, deleteShanghaiApplicant, deleteShanghaiGroup, noteShanghaiScanUnread, pinShanghaiGroup, removeShanghaiApplicant, updateShanghaiApplicant, updateShanghaiGroup, type ApplicantDetails } from "@/lib/actions/shanghai";
import { moveVisaApplicant } from "@/lib/actions/visa-pack";
import { canReadLocally, fetchStoredImage, readDocumentText, readPassportMrz } from "@/components/apply/passport-ocr";
import { parseTicket, type TicketRead } from "@/lib/visa/ticket";
import { nationalityLabel, type MrzResult } from "@/lib/apply/mrz";
import { checkUploadFile } from "@/lib/validation/travel";
import { BUCKETS } from "@/lib/constants";
import { formatDate } from "@/lib/format";

export type WsDoc = { id: string; type: string; name: string; image: boolean; url: string | null };
export type WsIssue = { level: "error" | "warn"; text: string };
export type WsApplicant = ApplicantDetails & { id: string; n: number; title: string; ref: string; docs: WsDoc[]; issues: WsIssue[] };
export type WsGroup = { id: string; ref: string; label: string | null; teamName: string; travel_date: string; travel_end_date: string; hotel_name: string | null; arrival_flight_no: string | null; departure_flight_no: string | null; ticket_pnr: string | null; pinned: boolean };

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.heic,.heif";
const SLOTS = [
  { type: "passport", label: "PPT", hint: "Passport page", what: "passport" },
  { type: "photo", label: "Photo", hint: "White background", what: "photo" },
  { type: "flight_ticket", label: "TKT", hint: "Air ticket", what: "air ticket" },
  { type: "hotel_booking", label: "Hotel", hint: "Booking", what: "hotel booking" },
] as const;
const GROUP_SLOTS = [
  { type: "flight_ticket", label: "Group TKT", hint: "One ticket for all", what: "group ticket" },
  { type: "hotel_booking", label: "Group hotel", hint: "Voucher with all names", what: "group hotel voucher" },
  { type: "itinerary", label: "Itinerary", hint: "Whole plan in China", what: "itinerary" },
] as const;

/** Upload a file to the private bucket and return what the register actions need. */
async function putFile(prefix: string, type: string, file: File) {
  const chk = checkUploadFile(file);
  if (!chk.ok) throw new Error(chk.error);
  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
  const path = `${prefix}/${type}/${crypto.randomUUID()}-${safe}`;
  const { error } = await createClient().storage.from(BUCKETS.travellerDocuments).upload(path, file, { contentType: chk.mime, upsert: false });
  if (error) throw new Error(error.message);
  return { doc_type: type, file_name: file.name, storage_path: path, mime_type: chk.mime, file_size: file.size };
}

function fromMrz(m: MrzResult): ApplicantDetails {
  return { given_name: m.given_names, surname: m.surname, sex: m.sex ?? "", date_of_birth: m.date_of_birth ?? "", nationality: m.nationality ? nationalityLabel(m.nationality) : "", passport_number: m.passport_number, passport_expiry: m.expiry ?? "" };
}
const BLANK: ApplicantDetails = { given_name: "", surname: "", sex: "", date_of_birth: "", nationality: "", passport_number: "", passport_expiry: "" };
/** A name to start from when the scan could not be read. Machine file names (ids, hashes) give nothing useful. */
const nameFromFile = (n: string) => {
  const stem = n.replace(/\.[^.]+$/, "");
  if (/[0-9a-f]{8}-[0-9a-f]{4}-|[0-9a-f]{16,}/i.test(stem)) return "Applicant";
  const words = stem.replace(/passport|ppt|scan|copy|img|image|whatsapp|document|\d+/gi, " ").replace(/[_\-.()]+/g, " ").replace(/\s+/g, " ").trim();
  return /[a-z]{3,}/i.test(words) ? words : "Applicant";
};
// Not the surname: some passports have none.
const KEY_FIELDS = ["passport_number", "date_of_birth", "passport_expiry", "sex"] as const;
/** A row whose passport is on file but whose details are still missing: worth reading the scan. */
const canFillFromScan = (a: WsApplicant) => KEY_FIELDS.some((k) => !a[k]) && !!a.docs.find((d) => d.type === "passport")?.url;

/** The whole group on one screen: trip bar, applicant manifest with document slots, group files, checks and the download. */
export function Workspace({ group, applicants, groupDocs, groupIssues, sheet }: { group: WsGroup; applicants: WsApplicant[]; groupDocs: WsDoc[]; groupIssues: WsIssue[]; sheet: string[][] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [queue, setQueue] = useState<{ name: string; state: "wait" | "work" | "done" | "fail"; note: string }[]>([]);
  const [running, setRunning] = useState(false);
  const [reading, setReading] = useState(false);
  /** What the reader is doing right now, shown on the button so a wait is never a bare spinner. */
  const [readStep, setReadStep] = useState("");
  /** The delete-group dialog: closed, open, or working on one of its two choices. */
  const [deleting, setDeleting] = useState<null | "ask" | "all" | "group">(null);
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState({ given: "", surname: "" });
  const [, startTransition] = useTransition();

  const errors = [...groupIssues, ...applicants.flatMap((a) => a.issues)].filter((i) => i.level === "error").length;
  const warns = [...groupIssues, ...applicants.flatMap((a) => a.issues)].filter((i) => i.level === "warn").length;
  const gdoc = (type: string) => groupDocs.find((d) => d.type === type);
  const title = group.label || (applicants.length ? `${group.teamName} team` : "New group");
  const mark = (key: string, on: boolean) => setBusy((b) => ({ ...b, [key]: on }));
  const refresh = () => startTransition(() => router.refresh());
  const unread = applicants.filter(canFillFromScan);

  async function uploadFor(a: WsApplicant, type: string, file: File) {
    const key = `${a.id}:${type}`;
    mark(key, true);
    try {
      const res = await registerDocument(a.id, await putFile(a.id, type, file));
      if (!res.ok) throw new Error(res.error);
      // A passport on a row with gaps: read it and fill only what is empty.
      if (type === "passport" && canReadLocally(file) && (!a.passport_number || !a.date_of_birth || !a.passport_expiry || !a.sex)) {
        const m = await readPassportMrz(file).catch(() => null);
        if (m) {
          const read = fromMrz(m);
          const merged = Object.fromEntries((Object.keys(BLANK) as (keyof ApplicantDetails)[]).map((k) => [k, a[k] || read[k]])) as ApplicantDetails;
          const upd = await updateShanghaiApplicant(group.id, a.id, merged, { ...m, read_at: new Date().toISOString() });
          if (upd.ok) toast.success(`${a.title}: details read from the passport`);
        } else toast.message(`${a.title}: passport saved. The details could not be read, type them in.`);
      }
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      mark(key, false);
    }
  }

  /** Read the passport already on file and fill the row from it. What the passport says wins over what is in the row. */
  async function fillFromScan(a: WsApplicant, onStep: (label: string) => void): Promise<"filled" | "check" | "cut" | "unread" | "failed"> {
    const doc = a.docs.find((d) => d.type === "passport");
    if (!doc?.url) return "unread";
    onStep("Opening the scan");
    const trace: string[] = [];
    const m = await readPassportMrz(await fetchStoredImage(doc.url), onStep, trace);
    if (!m) {
      // Keep what the reader saw, so a scan that will not read can be looked into without asking for the file again.
      await noteShanghaiScanUnread(group.id, a.id, trace).catch(() => null);
      return "unread";
    }
    const read = fromMrz(m);
    const merged = Object.fromEntries((Object.keys(BLANK) as (keyof ApplicantDetails)[]).map((k) => [k, read[k] || a[k]])) as ApplicantDetails;
    const upd = await updateShanghaiApplicant(group.id, a.id, merged, { ...m, read_at: new Date().toISOString() });
    if (!upd.ok) throw new Error(upd.error);
    return !m.valid ? "check" : m.name_cut ? "cut" : "filled";
  }

  async function readRows(rows: WsApplicant[]) {
    if (!rows.length || reading) return;
    setReading(true);
    const tally = { filled: 0, check: 0, cut: 0, unread: 0, failed: 0 };
    let lastError = "";
    for (const [i, a] of rows.entries()) {
      const count = rows.length > 1 ? `${i + 1} of ${rows.length} · ` : "";
      mark(`${a.id}:read`, true);
      setReadStep(`${count}Opening the scan`);
      try {
        tally[await fillFromScan(a, (label) => setReadStep(`${count}${label}`))]++;
      } catch (e) {
        tally.failed++;
        lastError = e instanceof Error ? e.message : "unknown error";
      } finally {
        mark(`${a.id}:read`, false);
      }
    }
    setReading(false);
    setReadStep("");
    refresh();
    const done = tally.filled + tally.check + tally.cut;
    if (tally.cut) toast.message(`${tally.cut === 1 ? "One long name is" : `${tally.cut} long names are`} cut short in the passport’s machine lines. Compare the name with the one printed on the passport and complete it.`);
    if (done) toast.success(`${done} passport${done === 1 ? "" : "s"} read and filled in${tally.check ? `. Check ${tally.check === done ? "the details" : `${tally.check} of them`}: the scan was not fully clear` : ""}`);
    if (tally.unread) toast.message(`${tally.unread} passport${tally.unread === 1 ? "" : "s"} could not be read: the two lines of letters and “<<<” at the bottom of the photo page were not found. Type the details, or replace the scan with a clearer one.`);
    if (tally.failed) toast.error(`Reading failed for ${tally.failed}: ${lastError}`);
  }

  async function uploadGroup(type: string, file: File) {
    const key = `group:${type}`;
    mark(key, true);
    try {
      const res = await registerGroupDocument(group.id, await putFile(`_groups/${group.id}`, type, file));
      if (!res.ok) throw new Error(res.error);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      mark(key, false);
    }
  }

  /** Every dropped passport becomes the next numbered applicant; the scan fills in the details. */
  async function addFromPassports(files: File[]) {
    if (!files.length || running) return;
    setRunning(true);
    setQueue(files.map((f) => ({ name: f.name, state: "wait", note: "" })));
    const setQ = (i: number, patch: Partial<(typeof queue)[number]>) => setQueue((q) => q.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const known = new Map(applicants.filter((a) => a.passport_number).map((a) => [a.passport_number, a.id]));
    for (let i = 0; i < files.length; i++) {
      const f = files[i]!;
      try {
        if (!checkUploadFile(f).ok) throw new Error("Only PDF, JPG, PNG or HEIC up to 15 MB");
        setQ(i, { state: "work", note: "Reading the passport" });
        const trace: string[] = [];
        const m = canReadLocally(f)
          ? await readPassportMrz(f, (label) => setQ(i, { note: label }), trace).catch((e) => {
              trace.push(`error: ${e instanceof Error ? e.message : String(e)}`);
              return null;
            })
          : null;
        let id = m?.passport_number ? known.get(m.passport_number) : undefined;
        if (!id) {
          setQ(i, { note: "Adding the applicant" });
          const res = await addShanghaiApplicant(group.id, m ? fromMrz(m) : { ...BLANK, given_name: nameFromFile(f.name) }, m ? { ...m, read_at: new Date().toISOString() } : trace.length ? { unread_at: new Date().toISOString(), trace: trace.slice(0, 16).map((l) => l.slice(0, 220)) } : null);
          if (!res.ok) throw new Error(res.error);
          id = res.data.id;
          if (m?.passport_number) known.set(m.passport_number, id);
        }
        setQ(i, { note: "Saving the scan" });
        const reg = await registerDocument(id, await putFile(id, "passport", f));
        if (!reg.ok) throw new Error(reg.error);
        setQ(i, { state: "done", note: m ? `${m.surname} ${m.given_names}${!m.valid ? " · check the details" : m.name_cut ? " · long name, complete it from the passport" : ""}` : "Added · could not be read, type the details" });
      } catch (e) {
        setQ(i, { state: "fail", note: e instanceof Error ? e.message : "Failed" });
      }
    }
    setRunning(false);
    refresh();
  }

  /** Delete one uploaded file. The details already read from it stay in the row. */
  async function removeFile(doc: WsDoc, what: string, groupFile = false) {
    if (!confirm(`Delete the ${what}?\n\n${doc.name}\n\nIt is taken out of this group and out of the download. Details already filled in are kept.`)) return;
    const key = `del:${doc.id}`;
    mark(key, true);
    const res = groupFile ? await deleteGroupDocument(doc.id) : await deleteDocument(doc.id);
    mark(key, false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`The ${what} was deleted`);
    refresh();
  }

  async function removeGroup(withApplicants: boolean) {
    setDeleting(withApplicants ? "all" : "group");
    const res = await deleteShanghaiGroup(group.id, withApplicants).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : "Could not delete the group" }));
    if (!res.ok) {
      setDeleting("ask");
      return void toast.error(res.error);
    }
    // A full page load: the group no longer exists, so nothing of this screen should linger.
    window.location.assign("/shanghai-visa");
  }

  // The tickets the flight details can be read from: the group's ticket, or else each applicant's own.
  const tickets = (gdoc("flight_ticket") ? [gdoc("flight_ticket")!] : applicants.flatMap((a) => a.docs.filter((d) => d.type === "flight_ticket"))).filter((d) => d.url);

  async function addByName(e: React.FormEvent) {
    e.preventDefault();
    if (!adding.given.trim() && !adding.surname.trim()) return;
    const res = await addShanghaiApplicant(group.id, { ...BLANK, given_name: adding.given, surname: adding.surname });
    if (!res.ok) return void toast.error(res.error);
    setAdding({ given: "", surname: "" });
    setOpen(res.data.id);
    refresh();
  }

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/shanghai-visa" className="sv-btn sv-btn--ghost sv-btn--sm">
          <ArrowLeft /> All groups
        </Link>
        <div className="flex items-center gap-2">
          <span className="sv-meta">{group.ref}</span>
          {!group.pinned && (
            <button type="button" className="sv-btn sv-btn--sm" onClick={async () => ((await pinShanghaiGroup(group.id)).ok ? refresh() : toast.error("Could not add"))}>
              <Pin /> Add to Shanghai Visa list
            </button>
          )}
          <button type="button" className="sv-btn sv-btn--sm sv-btn--ghost sv-btn--danger" onClick={() => setDeleting("ask")}>
            <Trash2 /> Delete group
          </button>
        </div>
      </div>

      {deleting && (
        <div className="sv-modal" role="dialog" aria-modal="true" aria-labelledby="sv-del-title" onKeyDown={(e) => e.key === "Escape" && deleting === "ask" && setDeleting(null)}>
          <div className="sv-modal-card">
            <h2 id="sv-del-title" className="sv-h2">Delete {title}?</h2>
            <p className="mt-2 text-sm text-[var(--sv-ink-2)]">
              The group {group.ref} is removed, with its group ticket, hotel voucher and itinerary. This cannot be undone.
              {applicants.length > 0 && ` It has ${applicants.length} applicant${applicants.length === 1 ? "" : "s"}: choose what happens to them.`}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {applicants.length > 0 && (
                <button type="button" className="sv-btn sv-btn--bad" disabled={deleting !== "ask"} onClick={() => void removeGroup(true)}>
                  {deleting === "all" ? <Loader2 className="sv-spin" /> : <Trash2 />} Delete the group and its {applicants.length} applicant{applicants.length === 1 ? "" : "s"}
                </button>
              )}
              <button type="button" className={`sv-btn ${applicants.length ? "" : "sv-btn--bad"}`} disabled={deleting !== "ask"} onClick={() => void removeGroup(false)}>
                {deleting === "group" ? <Loader2 className="sv-spin" /> : <Trash2 />} {applicants.length ? "Delete the group only, keep the applicants as travellers" : "Delete the group"}
              </button>
              <button type="button" className="sv-btn sv-btn--ghost" disabled={deleting !== "ask"} autoFocus onClick={() => setDeleting(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Trip */}
          <TripBar key={`${group.travel_date}${group.travel_end_date}${group.label}${group.hotel_name}${group.arrival_flight_no}${group.departure_flight_no}${group.ticket_pnr}`} group={group} title={title} tickets={tickets} onSaved={refresh} />

          {/* Add applicants */}
          <section className="space-y-3">
            <label
              className={`sv-drop ${over ? "is-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                void addFromPassports(Array.from(e.dataTransfer.files));
              }}
            >
              <input type="file" multiple accept={ACCEPT} className="sr-only" disabled={running} onChange={(e) => e.target.files && void addFromPassports(Array.from(e.target.files))} />
              <span className="sv-drop-icon">{running ? <Loader2 className="sv-spin" /> : <ScanLine />}</span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold">{running ? "Reading passports…" : "Drop passports here to add applicants"}</span>
                <span className="block text-sm text-[var(--sv-ink-2)]">Each passport becomes the next number. Name, passport number, dates and sex are read from the scan, photo or PDF. The first read loads the reader once.</span>
              </span>
            </label>
            {queue.length > 0 && (
              <ul className="sv-card divide-y divide-[var(--sv-line-2)] px-4 py-1 text-sm">
                {queue.map((q, i) => (
                  <li key={i} className="flex items-center gap-3 py-2">
                    {q.state === "done" ? <Check className="size-4 text-[var(--sv-ok)]" /> : q.state === "fail" ? <X className="size-4 text-[var(--sv-bad)]" /> : <Loader2 className={`size-4 text-[var(--sv-mute)] ${q.state === "work" ? "sv-spin" : ""}`} />}
                    <span className="min-w-0 flex-1 truncate">{q.name}</span>
                    <span className={`sv-meta ${q.state === "fail" ? "!text-[var(--sv-bad)]" : ""}`}>{q.note}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Manifest */}
          <section className="sv-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sv-line)] px-[18px] py-3">
              <div className="flex items-baseline gap-3">
                <h2 className="sv-h2">Applicants</h2>
                <span className="sv-meta">{applicants.length} · numbers are fixed, use the arrows to change them</span>
              </div>
              {unread.length > 0 && (
                <button type="button" className="sv-btn sv-btn--sm sv-btn--ink" disabled={reading || running} onClick={() => void readRows(unread)}>
                  {reading ? <Loader2 className="sv-spin" /> : <ScanLine />} {reading ? readStep || "Reading…" : `Read ${unread.length} passport${unread.length === 1 ? "" : "s"}`}
                </button>
              )}
            </div>
            {applicants.length === 0 ? (
              <p className="px-[18px] py-10 text-center text-sm text-[var(--sv-mute)]">No applicants yet. Drop the passports above, or add one by name below.</p>
            ) : (
              <ul>
                {applicants.map((a, i) => (
                  <li key={a.id} className="sv-row" style={{ ["--i" as string]: i }}>
                    <div className="flex flex-col items-start gap-1">
                      <span className="sv-num">{a.n}</span>
                      <span className="flex gap-1">
                        <button type="button" className="sv-btn sv-btn--icon sv-btn--ghost" disabled={a.n === 1} aria-label={`Move ${a.title} up`} onClick={async () => ((await moveVisaApplicant(group.id, a.id, -1)).ok ? refresh() : null)}>
                          <ArrowUp />
                        </button>
                        <button type="button" className="sv-btn sv-btn--icon sv-btn--ghost" disabled={a.n === applicants.length} aria-label={`Move ${a.title} down`} onClick={async () => ((await moveVisaApplicant(group.id, a.id, 1)).ok ? refresh() : null)}>
                          <ArrowDown />
                        </button>
                      </span>
                    </div>
                    <div className="min-w-0">
                      <button type="button" className="group flex w-full items-center gap-2 text-left" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id}>
                        <span className="sv-name">{a.title.replace(/^\d+\s/, "")}</span>
                        <ChevronDown className={`size-4 shrink-0 text-[var(--sv-mute)] transition-transform ${open === a.id ? "rotate-180" : ""}`} />
                      </button>
                      <p className="sv-meta mt-0.5">
                        {a.passport_number || "no passport no."} · {a.sex || "sex?"} · {a.date_of_birth ? formatDate(a.date_of_birth) : "DOB?"} · exp {a.passport_expiry ? formatDate(a.passport_expiry) : "?"}
                        {a.nationality ? ` · ${a.nationality}` : ""}
                      </p>
                      {a.issues.length === 0 ? (
                        <span className="sv-pill sv-pill--ok mt-2">
                          <Check /> Complete
                        </span>
                      ) : (
                        <ul className="mt-1.5 space-y-0.5">
                          {a.issues.map((x, k) => (
                            <li key={k} className={`sv-issue ${x.level === "error" ? "sv-issue--bad" : "sv-issue--warn"}`}>
                              {x.text}
                            </li>
                          ))}
                        </ul>
                      )}
                      {canFillFromScan(a) && (
                        <button type="button" className="sv-btn sv-btn--sm mt-2" disabled={reading || running} onClick={() => void readRows([a])}>
                          {busy[`${a.id}:read`] ? <Loader2 className="sv-spin" /> : <ScanLine />} {busy[`${a.id}:read`] ? readStep.replace(/^\d+ of \d+ · /, "") || "Reading the passport…" : "Fill from the passport"}
                        </button>
                      )}
                    </div>
                    <div className="sv-tiles">
                      {SLOTS.map((s) => (
                        <Tile key={s.type} label={s.label} hint={s.hint} doc={a.docs.find((d) => d.type === s.type)} covered={(s.type === "flight_ticket" || s.type === "hotel_booking") && !!gdoc(s.type)} required={s.type === "passport" || s.type === "photo"} busy={!!busy[`${a.id}:${s.type}`] || !!busy[`del:${a.docs.find((d) => d.type === s.type)?.id}`]} onFile={(f) => void uploadFor(a, s.type, f)} onDelete={(doc) => void removeFile(doc, `${s.what} of ${a.title.replace(/^\d+\s/, "")}`)} />
                      ))}
                    </div>
                    {open === a.id && <Editor groupId={group.id} a={a} onDone={() => (setOpen(null), refresh())} onRemoved={refresh} />}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addByName} className="flex flex-wrap items-end gap-2 border-t border-[var(--sv-line)] bg-[var(--sv-bg)]/60 px-[18px] py-3">
              <label className="sv-field flex-1">
                <span className="sv-label">Surname</span>
                <input className="sv-input" value={adding.surname} onChange={(e) => setAdding({ ...adding, surname: e.target.value })} />
              </label>
              <label className="sv-field flex-1">
                <span className="sv-label">Given names</span>
                <input className="sv-input" value={adding.given} onChange={(e) => setAdding({ ...adding, given: e.target.value })} />
              </label>
              <button type="submit" className="sv-btn" disabled={!adding.given.trim() && !adding.surname.trim()}>
                <UserPlus /> Add by name
              </button>
            </form>
          </section>

          {/* Group files */}
          <section className="sv-card p-[18px]">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="sv-h2">Group files</h2>
              <span className="sv-meta">not numbered · saved as “{group.teamName} TEAM”</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pb-4 sm:max-w-md">
              {GROUP_SLOTS.map((s) => (
                <Tile key={s.type} label={s.label} hint={s.hint} doc={gdoc(s.type)} required={s.type === "itinerary"} busy={!!busy[`group:${s.type}`] || !!busy[`del:${gdoc(s.type)?.id}`]} onFile={(f) => void uploadGroup(s.type, f)} onDelete={(doc) => void removeFile(doc, s.what, true)} />
              ))}
            </div>
            <p className="mt-3 text-sm text-[var(--sv-ink-2)]">A group ticket or group hotel voucher covers everyone who has no file of their own. The itinerary is always one file for the group.</p>
          </section>
        </div>

        {/* Rail */}
        <aside className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <div className="sv-card p-[18px]">
            <p className="sv-eyebrow">Pack status</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="sv-num" style={{ color: errors ? "var(--sv-bad)" : "var(--sv-ok)" }}>
                {errors}
              </span>
              <span className="text-[15px] font-bold">{errors === 0 ? "nothing blocking" : `thing${errors === 1 ? "" : "s"} to fix`}</span>
            </p>
            {warns > 0 && <p className="sv-issue sv-issue--warn mt-1">{warns} to double-check</p>}
            {groupIssues.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-[var(--sv-line-2)] pt-3">
                {groupIssues.map((x, k) => (
                  <li key={k} className={`sv-issue flex gap-2 ${x.level === "error" ? "sv-issue--bad" : "sv-issue--warn"}`}>
                    {x.level === "error" ? <CircleAlert className="mt-0.5 size-3.5 shrink-0" /> : <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />} {x.text}
                  </li>
                ))}
              </ul>
            )}
            <a href={`/api/groups/${group.id}/visa-pack?format=zip${errors ? "&force=1" : ""}`} className={`sv-btn mt-4 w-full ${errors ? "sv-btn--ink" : "sv-btn--primary"}`} aria-disabled={applicants.length === 0}>
              <FolderDown /> {errors ? "Download ZIP anyway" : "Download ZIP"}
            </a>
            <a href={`/api/groups/${group.id}/visa-pack?format=pdf${errors ? "&force=1" : ""}`} className="sv-btn sv-btn--ghost sv-btn--sm mt-2 w-full" aria-disabled={applicants.length === 0}>
              <FileText /> Single PDF
            </a>
            <p className="mt-3 text-xs leading-relaxed text-[var(--sv-mute)]">1 ppt · 2 photo · 3 TKT · 4 hotel · 5 itinerary, plus the applicants list. Same number for a person in every folder.</p>
          </div>

          <details className="sv-card p-[18px]">
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span className="sv-h2">Applicants list</span>
              <ChevronDown className="size-4 text-[var(--sv-mute)]" />
            </summary>
            <p className="mt-1 text-xs text-[var(--sv-mute)]">As it goes into the sheet: capitals, no spaces, no punctuation.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="sv-table">
                <thead>
                  <tr>
                    {(sheet[0] ?? []).map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheet.slice(1).map((r, i) => (
                    <tr key={i}>
                      {r.map((c, j) => (
                        <td key={j} className={c === "" && j > 0 && j < 8 ? "gap" : ""}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <details className="sv-card p-[18px]">
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span className="sv-h2">Visa team rules</span>
              <ChevronDown className="size-4 text-[var(--sv-mute)]" />
            </summary>
            <ul className="mt-3 list-disc space-y-1 pl-4 text-sm leading-relaxed text-[var(--sv-ink-2)]">
              <li>Same flight, date, hotel and itinerary for everyone</li>
              <li>Passport: personal information page only, PDF</li>
              <li>Photo: white background, JPG, 30–80 KB</li>
              <li>Air ticket and hotel voucher in PDF</li>
              <li>Whole itinerary in China</li>
              <li>Files in the same order as the list</li>
              <li>They process what is sent: check every name, number and date</li>
            </ul>
          </details>
        </aside>
      </div>
    </div>
  );
}

/** Trip details, saved when a field loses focus. */
function TripBar({ group, title, tickets, onSaved }: { group: WsGroup; title: string; tickets: WsDoc[]; onSaved: () => void }) {
  const [v, setV] = useState({
    label: group.label ?? "",
    travel_date: group.travel_date,
    travel_end_date: group.travel_end_date,
    arrival_flight_no: group.arrival_flight_no ?? "",
    departure_flight_no: group.departure_flight_no ?? "",
    ticket_pnr: group.ticket_pnr ?? "",
    hotel_name: group.hotel_name ?? "",
  });
  const saved = useRef(JSON.stringify(v));
  const [saving, setSaving] = useState(false);
  /** Reading the ticket: the step shown on the button, then what was found, waiting to be confirmed. */
  const [step, setStep] = useState("");
  const [found, setFound] = useState<TicketRead | null>(null);
  const [pick, setPick] = useState<{ arrival: string | null; departure: string | null }>({ arrival: null, departure: null });
  async function save(next = v) {
    const s = JSON.stringify(next);
    if (s === saved.current) return;
    setSaving(true);
    const res = await updateShanghaiGroup(group.id, next);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    saved.current = s;
    onSaved();
  }
  async function readTicket() {
    if (!tickets.length || step) return;
    setFound(null);
    setStep("Opening the ticket");
    try {
      const pnrs: string[] = [];
      let best: TicketRead | null = null;
      const list = tickets.slice(0, 6);
      for (const [i, doc] of list.entries()) {
        const count = list.length > 1 ? `Ticket ${i + 1} of ${list.length} · ` : "";
        const { text, scanned } = await readDocumentText(await fetchStoredImage(doc.url!), (label) => setStep(`${count}${label}`));
        const r = parseTicket(text, { entry: v.travel_date, exit: v.travel_end_date }, scanned);
        if (r.pnr && !pnrs.includes(r.pnr)) pnrs.push(r.pnr);
        // The flights come from the first ticket that shows any: the group flies together.
        if (!best?.flights.length && r.flights.length) best = r;
      }
      const all: TicketRead = { pnr: pnrs.join(", ") || null, flights: best?.flights ?? [], arrival: best?.arrival ?? null, departure: best?.departure ?? null };
      if (!all.pnr && !all.flights.length) return void toast.message("No PNR or flight number was found on the ticket. Type them in, or upload a clearer copy.");
      setPick({ arrival: all.arrival, departure: all.departure });
      setFound(all);
    } catch (e) {
      toast.error(`The ticket could not be read: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setStep("");
    }
  }
  function applyFound() {
    if (!found) return;
    const next = { ...v, arrival_flight_no: pick.arrival ?? v.arrival_flight_no, departure_flight_no: pick.departure ?? v.departure_flight_no, ticket_pnr: found.pnr ?? v.ticket_pnr };
    setV(next);
    setFound(null);
    void save(next);
  }
  const field = (k: keyof typeof v, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="sv-field">
      <span className="sv-label">{label}</span>
      <input className="sv-input" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} onBlur={() => void save()} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} {...props} />
    </label>
  );
  const choice = (which: "arrival" | "departure", label: string) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="sv-label w-[116px] shrink-0">{label}</span>
      {found!.flights.map((f) => (
        <button key={f.no} type="button" className={`sv-chip ${pick[which] === f.no ? "is-on" : ""}`} aria-pressed={pick[which] === f.no} onClick={() => setPick({ ...pick, [which]: pick[which] === f.no ? null : f.no })}>
          {f.no}
          {f.date ? <span className="sv-chip-note">{formatDate(f.date)}</span> : null}
        </button>
      ))}
    </div>
  );
  return (
    <section className="sv-card p-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="sv-eyebrow">Shanghai group visa</p>
          <h1 className="sv-h1 mt-1 uppercase">{title}</h1>
        </div>
        <span className="sv-meta flex items-center gap-1.5">{saving ? <Loader2 className="sv-spin size-3.5" /> : <Check className="size-3.5 text-[var(--sv-ok)]" />} {saving ? "Saving" : "Saved"}</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 [&>label:first-child]:col-span-2 lg:[&>label:first-child]:col-span-1">
        {field("label", "Group name", { placeholder: `${group.teamName} team` })}
        {field("travel_date", "Entry date", { type: "date" })}
        {field("travel_end_date", "Exit date", { type: "date", min: v.travel_date })}
        {field("hotel_name", "Hotel", { placeholder: "Hotel name" })}
        {field("arrival_flight_no", "Arrival flight", { placeholder: "MU 564" })}
        {field("departure_flight_no", "Return flight", { placeholder: "MU 563" })}
        {field("ticket_pnr", "PNR", { placeholder: "Booking reference", autoCapitalize: "characters" })}
        <div className="sv-field col-span-2 lg:col-span-1">
          <span className="sv-label">From the ticket</span>
          <button type="button" className="sv-btn w-full justify-center" disabled={!tickets.length || !!step} onClick={() => void readTicket()} title={tickets.length ? "Read the PNR and flight numbers from the uploaded ticket" : "Upload the air ticket first"}>
            {step ? <Loader2 className="sv-spin" /> : <ScanLine />} <span className="truncate">{step || (tickets.length ? "Read PNR and flights" : "Upload a ticket first")}</span>
          </button>
        </div>
      </div>
      {found && (
        <div className="sv-found mt-3" role="status">
          <p className="text-sm font-bold">Found on the ticket. Check it, then use it.</p>
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="sv-label w-[116px] shrink-0">PNR</span>
              <span className="font-mono text-sm font-bold">{found.pnr ?? "not found"}</span>
            </div>
            {found.flights.length > 0 ? (
              <>
                {choice("arrival", "Arrival flight")}
                {choice("departure", "Return flight")}
              </>
            ) : (
              <p className="text-sm text-[var(--sv-ink-2)]">No flight number was found.</p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="sv-btn sv-btn--sm sv-btn--ink" onClick={applyFound}>
              <Check /> Use these
            </button>
            <button type="button" className="sv-btn sv-btn--sm sv-btn--ghost" onClick={() => setFound(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
function Tile({ label, hint, doc, covered = false, required = false, busy, onFile, onDelete }: { label: string; hint: string; doc?: WsDoc; covered?: boolean; required?: boolean; busy: boolean; onFile: (f: File) => void; onDelete?: (doc: WsDoc) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const state = doc ? "is-filled" : covered ? "is-covered" : required ? "is-missing" : "";
  const drop = {
    onDragOver: (e: React.DragEvent) => (e.preventDefault(), e.stopPropagation(), setOver(true)),
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(false);
      if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
    },
  };
  return (
    <div className="relative">
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} onChange={(e) => (e.target.files?.[0] && onFile(e.target.files[0]), (e.target.value = ""))} />
      <button type="button" className={`sv-tile ${state} ${over ? "is-over" : ""} ${doc?.image && doc.url ? "has-thumb" : ""}`} onClick={() => (doc?.url ? window.open(doc.url, "_blank", "noopener") : input.current?.click())} title={doc ? `${doc.name} · click to view` : covered ? "Covered by the group file. Click to add this person's own." : `Upload: ${hint}`} {...drop}>
        {busy ? (
          <Loader2 className="sv-spin" />
        ) : doc ? (
          <>
            {doc.image && doc.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={doc.url} alt="" />
            ) : (
              <Eye />
            )}
            <span className="sv-tile-stamp">
              <Check />
            </span>
          </>
        ) : covered ? (
          <Check />
        ) : (
          <Upload />
        )}
        <span className="sv-tile-label">{label}</span>
        {!busy && !doc && <span className="sv-tile-hint">{covered ? "team file" : hint}</span>}
      </button>
      {doc && !busy && onDelete && (
        <button type="button" className="sv-tile-x" aria-label={`Delete this ${label} file`} title="Delete this file" onClick={() => onDelete(doc)}>
          <X />
        </button>
      )}
      {doc && !busy && (
        <button type="button" className="sv-meta absolute -bottom-4 left-0 right-0 text-center underline decoration-dotted hover:text-[var(--sv-ink)]" style={{ fontSize: 10 }} onClick={() => input.current?.click()}>
          replace
        </button>
      )}
    </div>
  );
}

/** Inline details editor for one applicant. */
function Editor({ groupId, a, onDone, onRemoved }: { groupId: string; a: WsApplicant; onDone: () => void; onRemoved: () => void }) {
  const [d, setD] = useState<ApplicantDetails>({ given_name: a.given_name, surname: a.surname, sex: a.sex, date_of_birth: a.date_of_birth, nationality: a.nationality, passport_number: a.passport_number, passport_expiry: a.passport_expiry });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof ApplicantDetails, val: string) => setD((x) => ({ ...x, [k]: val }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateShanghaiApplicant(groupId, a.id, d);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    onDone();
  }
  async function remove() {
    if (!confirm(`Take ${a.title} out of this group? Their record and files are kept.`)) return;
    const res = await removeShanghaiApplicant(groupId, a.id);
    if (!res.ok) return void toast.error(res.error);
    onRemoved();
  }
  async function destroy() {
    if (!confirm(`Delete ${a.title} for good?\n\nThe applicant, their details and their uploaded files are removed. This cannot be undone.`)) return;
    const res = await deleteShanghaiApplicant(groupId, a.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`${a.title.replace(/^\d+\s/, "")} was deleted`);
    onRemoved();
  }
  const f = (k: keyof ApplicantDetails, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="sv-field">
      <span className="sv-label">{label}</span>
      <input className="sv-input" value={d[k]} onChange={(e) => set(k, e.target.value)} {...props} />
    </label>
  );
  return (
    <form onSubmit={save} className="col-span-full mt-6 grid gap-3 rounded-xl border border-[var(--sv-line)] bg-[var(--sv-bg)]/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
      {f("surname", "Surname")}
      {f("given_name", "Given names")}
      {f("passport_number", "Passport no.", { style: { textTransform: "uppercase" } })}
      {f("nationality", "Nationality")}
      {f("date_of_birth", "Date of birth", { type: "date" })}
      {f("passport_expiry", "Passport expiry", { type: "date" })}
      <label className="sv-field">
        <span className="sv-label">Sex</span>
        <select className="sv-input" value={d.sex} onChange={(e) => set("sex", e.target.value)}>
          <option value="">—</option>
          <option value="M">M</option>
          <option value="F">F</option>
          <option value="X">X</option>
        </select>
      </label>
      <div className="flex flex-wrap items-end justify-end gap-2">
        <button type="button" className="sv-btn sv-btn--ghost sv-btn--sm sv-btn--danger" onClick={destroy}>
          <Trash2 /> Delete applicant
        </button>
        <button type="button" className="sv-btn sv-btn--ghost sv-btn--sm" onClick={remove}>
          Take out of group
        </button>
        <button type="submit" className="sv-btn sv-btn--ink" disabled={saving}>
          {saving ? <Loader2 className="sv-spin" /> : <Check />} Save
        </button>
      </div>
    </form>
  );
}
