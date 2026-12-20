-- ALSO auth and persistent chat readiness.
-- Keep RLS permission helpers callable by policies but outside PostgREST's exposed public schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_organisation_member(uuid) set schema private;
alter function public.has_organisation_role(uuid, text[]) set schema private;
alter function public.is_project_member(uuid) set schema private;
alter function public.has_project_role(uuid, text[]) set schema private;
alter function public.is_project_or_organisation_admin(uuid) set schema private;

create or replace function private.is_organisation_member(target_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members om
    where om.organisation_id = target_organisation_id
      and om.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_organisation_role(target_organisation_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members om
    where om.organisation_id = target_organisation_id
      and om.user_id = (select auth.uid())
      and om.role = any(allowed_roles)
  );
$$;

create or replace function private.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members pm
    where pm.project_id = target_project_id
      and pm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_project_role(target_project_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members pm
    where pm.project_id = target_project_id
      and pm.user_id = (select auth.uid())
      and pm.role = any(allowed_roles)
  );
$$;

create or replace function private.is_project_or_organisation_admin(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = target_project_id
      and (
        private.has_project_role(p.id, array['project_manager'])
        or private.has_organisation_role(p.organisation_id, array['owner', 'admin'])
      )
  );
$$;

revoke all on function private.is_organisation_member(uuid) from public, anon;
revoke all on function private.has_organisation_role(uuid, text[]) from public, anon;
revoke all on function private.is_project_member(uuid) from public, anon;
revoke all on function private.has_project_role(uuid, text[]) from public, anon;
revoke all on function private.is_project_or_organisation_admin(uuid) from public, anon;

grant execute on function private.is_organisation_member(uuid) to authenticated;
grant execute on function private.has_organisation_role(uuid, text[]) to authenticated;
grant execute on function private.is_project_member(uuid) to authenticated;
grant execute on function private.has_project_role(uuid, text[]) to authenticated;
grant execute on function private.is_project_or_organisation_admin(uuid) to authenticated;

-- Give project chat a real channel field while preserving existing message rows.
alter table public.messages
  add column if not exists channel text not null default 'general'
  check (channel in ('general', 'announcements', 'updates', 'questions', 'ideas'));

create index if not exists messages_project_channel_created_idx
  on public.messages(project_id, channel, created_at desc);

-- Enable Postgres Changes for persisted chat messages.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
