/** Role helpers safe to import from client components (no server-only deps). */
export function isAdmin(profile: { role: string } | null | undefined): boolean {
  return profile?.role === "admin";
}

/** Amounts, balances, receipts and billing figures are hidden from sales logins flagged hide_money. */
export function canSeeMoney(profile: { hide_money?: boolean | null } | null | undefined): boolean {
  return !profile?.hide_money;
}
