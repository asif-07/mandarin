import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Check, FolderDown, ScanLine, TriangleAlert, Users } from "lucide-react";
import { NewGroup } from "@/components/shanghai/new-group";
import { createClient } from "@/lib/supabase/server";
import { checkVisaPack, listVisaPackGroups, type PackData } from "@/lib/visa/pack-data";
import { formatDateRange, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Shanghai Visa" };
export const dynamic = "force-dynamic";

/** How much of a group's pack is in: passport, photo, ticket, hotel per applicant, plus the itinerary. */
function progress(d: PackData) {
  const n = d.travellers.length;
  const g = (t: string) => d.groupDocs.some((x) => x.doc_type === t);
  const per = (t: string, group = false) => (n === 0 ? 0 : d.travellers.filter((a) => a.docs.some((x) => x.doc_type === t) || (group && g(t))).length / n);
  return [per("passport"), per("photo"), per("flight_ticket", true), per("hotel_booking", true), g("itinerary") ? 1 : 0];
}

/** Home of the Shanghai Visa workspace: start a group, or open one. Everything else happens inside the group. */
export default async function ShanghaiVisaHome() {
  const supabase = await createClient();
  const today = todayISO();
  const groups = await listVisaPackGroups(supabase);
  const rows = groups.map((d) => ({ d, errors: checkVisaPack(d).filter((c) => c.level === "error").length, seg: progress(d) }));
  const live = rows.filter((r) => r.d.group.travel_end_date >= today);
  const past = rows.filter((r) => r.d.group.travel_end_date < today);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3">
        <p className="sv-eyebrow">Group visa · entry through Shanghai</p>
        <h1 className="sv-h1">Shanghai Visa</h1>
        <p className="sv-sub">Start a group, drop the passports, fill the slots, download the ZIP. The pack comes out the way the visa team wants it: numbered files in list order, PDF passports, 30–80 KB photos.</p>
      </header>

      <section aria-label="Start a group" className="space-y-2">
        <NewGroup today={today} />
      </section>

      {rows.length === 0 ? (
        <section className="grid gap-3 md:grid-cols-3">
          {[
            { n: "1", icon: <Users />, t: "Start a group", s: "Entry and exit date, flight and hotel. Everyone in the group travels together." },
            { n: "2", icon: <ScanLine />, t: "Drop the passports", s: "Each passport becomes a numbered applicant. Name, number and dates are read from the scan." },
            { n: "3", icon: <FolderDown />, t: "Download the ZIP", s: "Folders for passports, photos, tickets, hotel and itinerary, plus the applicants list." },
          ].map((s, i) => (
            <div key={s.n} className="sv-card sv-ticket" style={{ ["--i" as string]: i }}>
              <div className="flex items-center justify-between">
                <span className="sv-num sv-num--dim">{s.n}</span>
                <span className="text-[var(--sv-mute)] [&>svg]:size-5">{s.icon}</span>
              </div>
              <p className="sv-h2 mt-3">{s.t}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--sv-ink-2)]">{s.s}</p>
            </div>
          ))}
        </section>
      ) : (
        <>
          <GroupGrid title="Open groups" rows={live} empty="No group still to travel. Start one above." />
          {past.length > 0 && <GroupGrid title="Travelled" rows={past} dim />}
        </>
      )}
    </div>
  );
}

function GroupGrid({ title, rows, empty, dim }: { title: string; rows: { d: PackData; errors: number; seg: number[] }[]; empty?: string; dim?: boolean }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <h2 className="sv-h2">{title}</h2>
        <span className="sv-meta">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--sv-mute)]">{empty}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ d, errors, seg }, i) => {
            const n = d.travellers.length;
            const name = d.group.label || (n ? `${d.group.teamName} team` : "New group");
            return (
              <Link key={d.group.id} href={`/shanghai-visa/${d.group.id}`} className="sv-card sv-ticket" style={{ ["--i" as string]: i, opacity: dim ? 0.75 : 1 }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="sv-meta truncate">{d.group.ref}</p>
                    <p className="mt-1 truncate text-xl font-extrabold uppercase tracking-tight">{name}</p>
                  </div>
                  <ArrowUpRight className="size-5 shrink-0 text-[var(--sv-mute)]" />
                </div>
                <p className="mt-2 text-sm text-[var(--sv-ink-2)]">
                  {formatDateRange(d.group.travel_date, d.group.travel_end_date)}
                  {d.group.arrival_flight_no ? ` · ${d.group.arrival_flight_no}` : ""}
                  {d.group.hotel_name ? ` · ${d.group.hotel_name}` : ""}
                </p>
                <div className="sv-seg mt-4" aria-hidden>
                  {seg.map((v, k) => (
                    <span key={k} className={v >= 1 ? "on" : v > 0 ? "part" : ""} />
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-5 gap-[3px] sv-meta" style={{ fontSize: 9.5 }}>
                  {["PPT", "PHOTO", "TKT", "HOTEL", "PLAN"].map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="sv-pill">
                    <Users /> {n} applicant{n === 1 ? "" : "s"}
                  </span>
                  {n === 0 ? (
                    <span className="sv-pill sv-pill--warn">Add passports</span>
                  ) : errors === 0 ? (
                    <span className="sv-pill sv-pill--ok">
                      <Check /> Ready to send
                    </span>
                  ) : (
                    <span className="sv-pill sv-pill--bad">
                      <TriangleAlert /> {errors} to fix
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
