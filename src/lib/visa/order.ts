/** Visa list order: the fixed number first, then the order people were added. Never alphabetical. */
export function byVisaOrder(a: { visa_no: number | null; created_at: string | null; id: string }, b: { visa_no: number | null; created_at: string | null; id: string }): number {
  if (a.visa_no !== null && b.visa_no !== null && a.visa_no !== b.visa_no) return a.visa_no - b.visa_no;
  if ((a.visa_no === null) !== (b.visa_no === null)) return a.visa_no === null ? 1 : -1;
  return (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id);
}
