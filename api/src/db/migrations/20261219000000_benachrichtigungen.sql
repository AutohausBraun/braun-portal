-- Benachrichtigungen im Portal (Glocke). Die E-Mails dazu werden nicht gespeichert.
create table public.bp_notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.bp_employees(id) on delete cascade,
  actor_id uuid references public.bp_employees(id),
  absence_id uuid references public.bp_absences(id) on delete cascade,
  kind text not null check (kind in ('vacation.request', 'vacation.approve', 'vacation.reject', 'vacation.withdraw', 'vacation.cancel')),
  title text not null check (length(title) <= 200),
  body text not null default '' check (length(body) <= 1000),
  link text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index bp_notifications_recipient on public.bp_notifications(recipient_id, id desc);

alter table public.bp_notifications enable row level security;

do $$
declare role_name text;
begin
  -- Die Rollen gibt es nur in Supabase, nicht in der einfachen Test-Datenbank.
  foreach role_name in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('revoke all on public.bp_notifications from %I', role_name);
    end if;
  end loop;
end $$;
