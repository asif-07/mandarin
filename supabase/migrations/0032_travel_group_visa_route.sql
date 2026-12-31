-- Groups handled in the Shanghai Visa workspace (created there, or pinned to it).
alter table public.travel_groups add column if not exists visa_route text check (visa_route is null or visa_route in ('shanghai'));
create index if not exists travel_groups_visa_route_idx on public.travel_groups (visa_route) where visa_route is not null;
