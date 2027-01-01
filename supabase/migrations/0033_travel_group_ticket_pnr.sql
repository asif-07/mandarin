-- The booking reference (PNR) of the group's air ticket, typed or read from the ticket in the Shanghai Visa workspace.
alter table public.travel_groups add column if not exists ticket_pnr text;
