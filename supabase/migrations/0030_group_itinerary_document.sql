-- Whole itinerary in China as a group-level document (the Shanghai visa pack needs it).
alter table public.group_documents drop constraint if exists group_documents_doc_type_check;
alter table public.group_documents add constraint group_documents_doc_type_check
  check (doc_type in ('flight_ticket', 'hotel_booking', 'itinerary', 'other'));
