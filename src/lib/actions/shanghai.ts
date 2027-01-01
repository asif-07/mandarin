"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/result";
import type { Database, Json } from "@/types/database";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHANGHAI_PORT = "Shanghai Pudong International Airport (PVG)";
const clean = (v: string | null | undefined, max = 200) => (v ?? "").trim().slice(0, max) || null;

function revalidate(groupId?: string) {
  revalidatePath("/shanghai-visa");
  if (groupId) revalidatePath(`/shanghai-visa/${groupId}`);
  revalidatePath("/travel");
}

export type ShanghaiGroupInput = { label?: string | null; travel_date: string; travel_end_date: string; hotel_name?: string | null; arrival_flight_no?: string | null; departure_flight_no?: string | null; ticket_pnr?: string | null };

/** Create a group straight from the Shanghai Visa workspace. */
export async function createShanghaiGroup(input: ShanghaiGroupInput): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  if (!DATE.test(input.travel_date) || !DATE.test(input.travel_end_date)) return fail("Choose the entry and exit dates");
  if (input.travel_end_date < input.travel_date) return fail("The exit date must be on or after the entry date");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_travel_group", {
    p: { travel_date: input.travel_date, travel_end_date: input.travel_end_date, reference_prefix: "SHA", label: clean(input.label), hotel_name: clean(input.hotel_name), entry_port: SHANGHAI_PORT, exit_port: SHANGHAI_PORT, notes: "Shanghai group visa" },
  });
  const row = data as { id?: string } | null;
  if (error || !row?.id) return fail(errorMessage(error, "Could not create the group"));
  const { error: updErr } = await supabase.from("travel_groups").update({ visa_route: "shanghai", arrival_flight_no: clean(input.arrival_flight_no, 40), departure_flight_no: clean(input.departure_flight_no, 40) }).eq("id", row.id);
  if (updErr) return fail(errorMessage(updErr, "The group was created but could not be marked for Shanghai"));
  revalidate(row.id);
  return ok({ id: row.id });
}

/** Trip details of a group; a date change moves every applicant with it (everyone travels together). */
export async function updateShanghaiGroup(id: string, input: ShanghaiGroupInput): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  if (!DATE.test(input.travel_date) || !DATE.test(input.travel_end_date)) return fail("Choose the entry and exit dates");
  if (input.travel_end_date < input.travel_date) return fail("The exit date must be on or after the entry date");
  const supabase = await createClient();
  const { error } = await supabase
    .from("travel_groups")
    .update({
      label: clean(input.label),
      travel_date: input.travel_date,
      travel_end_date: input.travel_end_date,
      hotel_name: clean(input.hotel_name),
      arrival_flight_no: clean(input.arrival_flight_no, 40),
      departure_flight_no: clean(input.departure_flight_no, 40),
      // Left as it is when the caller does not send one.
      ...(input.ticket_pnr === undefined ? {} : { ticket_pnr: clean(input.ticket_pnr, 40)?.toUpperCase() ?? null }),
    })
    .eq("id", id);
  if (error) return fail(errorMessage(error, "Could not save the trip details"));
  await supabase.from("travellers").update({ travel_start_date: input.travel_date, travel_end_date: input.travel_end_date }).eq("travel_group_id", id);
  revalidate(id);
  return ok({ id });
}

/** Show an existing group in the Shanghai Visa list (or take it off the list). */
export async function pinShanghaiGroup(id: string, pinned = true): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("travel_groups").update({ visa_route: pinned ? "shanghai" : null }).eq("id", id);
  if (error) return fail(errorMessage(error, "Could not update"));
  revalidate(id);
  return ok({ id });
}

export type ApplicantDetails = { given_name: string; surname: string; sex: string; date_of_birth: string; nationality: string; passport_number: string; passport_expiry: string };

function applicantPatch(d: ApplicantDetails): Database["public"]["Tables"]["travellers"]["Update"] | string {
  const given = clean(d.given_name, 120);
  const surname = clean(d.surname, 120);
  if (!given && !surname) return "Enter the name as in the passport";
  const sex = clean(d.sex, 1)?.toUpperCase() ?? null;
  if (sex && !["M", "F", "X"].includes(sex)) return "Sex must be M, F or X";
  for (const [label, v] of [["Date of birth", d.date_of_birth], ["Passport expiry", d.passport_expiry]] as const) if (v && !DATE.test(v)) return `${label}: use a full date`;
  const number = clean(d.passport_number, 30)?.toUpperCase().replace(/\s+/g, "") ?? null;
  return { given_name: given, surname, full_name: [given, surname].filter(Boolean).join(" "), sex, date_of_birth: d.date_of_birth || null, nationality: clean(d.nationality, 60), passport_number: number, passport_expiry: d.passport_expiry || null };
}

/**
 * Keep a short record of a passport scan that could not be read (what the
 * reader saw on each try), so the cause can be found without asking for the
 * file again. Never replaces the record of a successful read.
 */
export async function noteShanghaiScanUnread(groupId: string, travellerId: string, trace: string[]): Promise<ActionResult<null>> {
  await requireProfile();
  const supabase = await createClient();
  const { data: row } = await supabase.from("travellers").select("passport_ocr").eq("id", travellerId).eq("travel_group_id", groupId).maybeSingle();
  if (!row) return fail("Applicant not found");
  const had = row.passport_ocr as { passport_number?: unknown } | null;
  if (had && typeof had === "object" && had.passport_number) return ok(null);
  const lines = trace.slice(0, 16).map((l) => String(l).slice(0, 220));
  const { error } = await supabase.from("travellers").update({ passport_ocr: { unread_at: new Date().toISOString(), trace: lines } as Json }).eq("id", travellerId).eq("travel_group_id", groupId);
  if (error) return fail(errorMessage(error, "Could not save"));
  return ok(null);
}

/** Add an applicant at the end of the group's visa list (the number is fixed from then on). */
export async function addShanghaiApplicant(groupId: string, details: ApplicantDetails, passportOcr?: Record<string, unknown> | null): Promise<ActionResult<{ id: string; n: number }>> {
  await requireProfile();
  const patch = applicantPatch(details);
  if (typeof patch === "string") return fail(patch);
  const supabase = await createClient();
  const { data: g } = await supabase.from("travel_groups").select("id, travel_date, travel_end_date").eq("id", groupId).maybeSingle();
  if (!g) return fail("Group not found");
  const { data: id, error } = await supabase.rpc("create_traveller", {
    p_year: Number(g.travel_date.slice(0, 4)),
    p_traveller: { full_name: patch.full_name, passport_number: patch.passport_number, nationality: patch.nationality, travel_start_date: g.travel_date, travel_end_date: g.travel_end_date, travel_group_id: g.id, status: "documents_pending", date_of_birth: patch.date_of_birth, sex: patch.sex, passport_expiry: patch.passport_expiry, notes: "Shanghai group visa" } as Json,
  });
  if (error || !id) return fail(errorMessage(error, "Could not add the applicant"));
  const { count } = await supabase.from("travellers").select("id", { count: "exact", head: true }).eq("travel_group_id", groupId).neq("status", "cancelled");
  const n = count ?? 1;
  await supabase.from("travellers").update({ given_name: patch.given_name, surname: patch.surname, visa_no: n, ...(passportOcr ? { passport_ocr: passportOcr as Json } : {}) }).eq("id", id);
  revalidate(groupId);
  return ok({ id, n });
}

export async function updateShanghaiApplicant(groupId: string, travellerId: string, details: ApplicantDetails, passportOcr?: Record<string, unknown> | null): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  const patch = applicantPatch(details);
  if (typeof patch === "string") return fail(patch);
  const supabase = await createClient();
  const { error } = await supabase.from("travellers").update({ ...patch, ...(passportOcr ? { passport_ocr: passportOcr as Json } : {}) }).eq("id", travellerId).eq("travel_group_id", groupId);
  if (error) return fail(errorMessage(error, "Could not save"));
  revalidate(groupId);
  return ok({ id: travellerId });
}

/** Take an applicant out of the group. The traveller record and files are kept; the others close ranks. */
export async function removeShanghaiApplicant(groupId: string, travellerId: string): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.from("travellers").update({ travel_group_id: null, visa_no: null }).eq("id", travellerId).eq("travel_group_id", groupId);
  if (error) return fail(errorMessage(error, "Could not remove"));
  revalidate(groupId);
  return ok({ id: travellerId });
}

/**
 * Delete an applicant for good: the traveller record and its document rows
 * go (the files stay in private storage, as everywhere else in the platform).
 * Someone who applied through the customer portal is not deleted from here,
 * because their application would be left without its traveller; they can be
 * taken out of the group instead.
 */
export async function deleteShanghaiApplicant(groupId: string, travellerId: string): Promise<ActionResult<{ id: string }>> {
  await requireProfile();
  const supabase = await createClient();
  const { data: t } = await supabase.from("travellers").select("id, portal_application_id").eq("id", travellerId).eq("travel_group_id", groupId).maybeSingle();
  if (!t) return fail("Applicant not found in this group");
  if (t.portal_application_id) return fail("This applicant came in through a customer application. Take them out of the group instead of deleting them.");
  const { error } = await supabase.from("travellers").delete().eq("id", travellerId).eq("travel_group_id", groupId);
  if (error) return fail(error.code === "23503" ? "This applicant is used elsewhere in the platform (an invoice or a booking). Take them out of the group instead." : errorMessage(error, "Could not delete the applicant"));
  revalidate(groupId);
  return ok({ id: travellerId });
}

/**
 * Delete a group from the Shanghai Visa workspace. A group that money or a
 * partner's or customer's request hangs on is refused (take it off the list
 * instead). With `withApplicants` the applicants added here are deleted too;
 * otherwise, and always for those who came through the customer portal, they
 * are kept as travellers without a group. The group's own files (group
 * ticket, hotel voucher, itinerary) go with it.
 */
export async function deleteShanghaiGroup(id: string, withApplicants: boolean): Promise<ActionResult<{ id: string; deleted: number; kept: number }>> {
  await requireProfile();
  const supabase = await createClient();
  const { data: g } = await supabase.from("travel_groups").select("id").eq("id", id).maybeSingle();
  if (!g) return fail("Group not found");
  const used = await Promise.all([
    supabase.from("invoices").select("id", { count: "exact", head: true }).eq("travel_group_id", id),
    supabase.from("deals").select("id", { count: "exact", head: true }).eq("travel_group_id", id),
    supabase.from("expenses").select("id", { count: "exact", head: true }).eq("travel_group_id", id),
    supabase.from("arrival_requests").select("id", { count: "exact", head: true }).eq("group_id", id),
    supabase.from("portal_applications").select("id", { count: "exact", head: true }).eq("travel_group_id", id),
  ]);
  const failed = used.find((u) => u.error);
  if (failed?.error) return fail(errorMessage(failed.error, "Could not check what this group is used for"));
  const linked = ["an invoice", "a deal", "an expense", "an arrival request", "a customer application"].filter((_, i) => (used[i]?.count ?? 0) > 0);
  if (linked.length) return fail(`This group has ${linked.join(", ")} linked to it, so it cannot be deleted here. Take it off the Shanghai Visa list instead.`);

  const { data: people, error: peopleErr } = await supabase.from("travellers").select("id, portal_application_id").eq("travel_group_id", id);
  if (peopleErr) return fail(errorMessage(peopleErr, "Could not read the applicants"));
  const removable = withApplicants ? (people ?? []).filter((p) => !p.portal_application_id).map((p) => p.id) : [];
  let deleted = 0;
  for (const pid of removable) {
    // One at a time: someone used elsewhere is kept, and the rest still go.
    const { error } = await supabase.from("travellers").delete().eq("id", pid).eq("travel_group_id", id);
    if (!error) deleted++;
  }
  const { error: freeErr } = await supabase.from("travellers").update({ travel_group_id: null, visa_no: null }).eq("travel_group_id", id);
  if (freeErr) return fail(errorMessage(freeErr, "Could not take the applicants out of the group"));
  const { error } = await supabase.from("travel_groups").delete().eq("id", id);
  if (error) return fail(errorMessage(error, "Could not delete the group"));
  revalidate();
  return ok({ id, deleted, kept: (people?.length ?? 0) - deleted });
}
