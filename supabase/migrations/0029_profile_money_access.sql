-- Sales logins that must not see amounts or payments: the UI hides invoice
-- totals, balances, receipts and billing figures for profiles with hide_money.
alter table public.profiles add column if not exists hide_money boolean not null default false;
