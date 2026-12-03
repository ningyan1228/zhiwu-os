begin;
-- Keep all correspondence in the existing private mailbox table.
alter table public.emails
  add column if not exists source_mailbox text,
  add column if not exists sent_verified_at timestamptz;
alter table public.email_sync
  add column if not exists mail_activity jsonb not null default '{}'::jsonb;
commit;
notify pgrst,'reload schema';
