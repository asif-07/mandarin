-- Fixed position of an applicant in the group's visa list (1 = lead). Assigned in the order people were added; never alphabetical.
alter table public.travellers add column if not exists visa_no integer;
