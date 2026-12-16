-- Enterprise GPT document classification metadata.
-- Apply this migration before deploying the upload API changes.
alter table public.documents
  add column if not exists document_name text,
  add column if not exists document_type text not null default 'Other',
  add column if not exists access_level text not null default 'Company',
  add column if not exists effective_date date,
  add column if not exists description text;

create index if not exists documents_department_idx
  on public.documents (department);
