"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { byVisaOrder } from "@/lib/visa/order";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/result";

/** Move an applicant one place up or down in the group's visa list; every file number follows. */
export async function moveVisaApplicant(groupId: string, travellerId: string, dir: -1 | 1): Promise<ActionResult<{ n: number }>> {
  await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.from("travellers").select("id, visa_no, created_at").eq("travel_group_id", groupId).neq("status", "cancelled");
  const list = [...(data ?? [])].sort(byVisaOrder);
  const i = list.findIndex((t) => t.id === travellerId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return fail("Cannot move further");
  [list[i], list[j]] = [list[j]!, list[i]!];
  for (let k = 0; k < list.length; k++) {
    if (list[k]!.visa_no === k + 1) continue;
    const { error } = await supabase.from("travellers").update({ visa_no: k + 1 }).eq("id", list[k]!.id);
    if (error) return fail(errorMessage(error, "Could not reorder"));
  }
  revalidatePath(`/shanghai-visa/${groupId}`);
  revalidatePath("/shanghai-visa");
  return ok({ n: j + 1 });
}
