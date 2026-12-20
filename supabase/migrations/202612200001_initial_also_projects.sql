-- ALSO Projects: initial Supabase foundation
-- Scope: identity, organisations, project access, persistent project chat,
-- mentions and notifications. No frontend credentials or service-role keys belong here.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organisation_members (
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'guest')),
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 200),
  description text not null default '',
  industry_template text not null default 'Custom Project',
  location text not null default '',
  status text not null default 'New' check (status in ('New', 'Planning', 'In progress', 'On hold', 'Completed', 'Archived')),
  progress numeric(5,2) not null default 0 check (progress between 0 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('project_manager', 'coordinator', 'member', 'reviewer', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 10000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create index messages_project_created_idx on public.messages(project_id, created_at desc);
create index project_members_user_idx on public.project_members(user_id, project_id);
create index organisation_members_user_idx on public.organisation_members(user_id, organisation_id);

create table public.message_mentions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  mentioned_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (message_id, mentioned_user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  type text not null check (type in ('mention', 'message', 'project_update', 'task_assignment', 'document_review')),
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
create index message_mentions_user_idx on public.message_mentions(mentioned_user_id, message_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger organisations_set_updated_at before update on public.organisations
for each row execute function public.set_updated_at();
create trigger projects_set_updated_at before update on public.projects
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_organisation_member(target_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members om
    where om.organisation_id = target_organisation_id and om.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_organisation_role(target_organisation_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members om
    where om.organisation_id = target_organisation_id
      and om.user_id = (select auth.uid())
      and om.role = any(allowed_roles)
  );
$$;

create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = target_project_id and pm.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_project_role(target_project_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = target_project_id
      and pm.user_id = (select auth.uid())
      and pm.role = any(allowed_roles)
  );
$$;

create or replace function public.is_project_or_organisation_admin(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = target_project_id
      and (
        public.has_project_role(p.id, array['project_manager'])
        or public.has_organisation_role(p.organisation_id, array['owner', 'admin'])
      )
  );
$$;

create or replace function public.add_organisation_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.organisation_members (organisation_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger organisations_add_owner
after insert on public.organisations
for each row execute function public.add_organisation_owner();

create or replace function public.add_project_creator()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.project_members (project_id, user_id, role)
  values (new.id, new.created_by, 'project_manager');
  return new;
end;
$$;

create trigger projects_add_creator
after insert on public.projects
for each row execute function public.add_project_creator();

create or replace function public.create_mention_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  message_project_id uuid;
  message_sender_id uuid;
  message_body text;
  sender_name text;
begin
  select m.project_id, m.sender_id, m.body
    into message_project_id, message_sender_id, message_body
  from public.messages m
  where m.id = new.message_id;

  if message_sender_id is null or message_sender_id = new.mentioned_user_id then
    return new;
  end if;

  select p.display_name into sender_name
  from public.profiles p where p.id = message_sender_id;

  insert into public.notifications (recipient_id, project_id, message_id, type, title, body)
  values (
    new.mentioned_user_id,
    message_project_id,
    new.message_id,
    'mention',
    coalesce(nullif(sender_name, ''), 'A project member') || ' mentioned you',
    left(message_body, 500)
  );
  return new;
end;
$$;

create trigger message_mentions_notify
after insert on public.message_mentions
for each row execute function public.create_mention_notification();

alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_mentions enable row level security;
alter table public.notifications enable row level security;

create policy "Profiles visible to self and project colleagues"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1
    from public.project_members mine
    join public.project_members theirs on theirs.project_id = mine.project_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
  )
);

create policy "Users update their own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Organisation members can view their organisation"
on public.organisations for select to authenticated
using (public.is_organisation_member(id));

create policy "Authenticated users can create an organisation for themselves"
on public.organisations for insert to authenticated
with check (created_by = (select auth.uid()));

create policy "Organisation admins can update their organisation"
on public.organisations for update to authenticated
using (public.has_organisation_role(id, array['owner', 'admin']))
with check (public.has_organisation_role(id, array['owner', 'admin']));

create policy "Organisation members can view membership"
on public.organisation_members for select to authenticated
using (public.is_organisation_member(organisation_id));

create policy "Organisation admins can add members"
on public.organisation_members for insert to authenticated
with check (public.has_organisation_role(organisation_id, array['owner', 'admin']));

create policy "Organisation admins can change member roles"
on public.organisation_members for update to authenticated
using (public.has_organisation_role(organisation_id, array['owner', 'admin']))
with check (public.has_organisation_role(organisation_id, array['owner', 'admin']));

create policy "Organisation admins can remove members"
on public.organisation_members for delete to authenticated
using (public.has_organisation_role(organisation_id, array['owner', 'admin']));

create policy "Project members and organisation admins can view projects"
on public.projects for select to authenticated
using (
  public.is_project_member(id)
  or public.has_organisation_role(organisation_id, array['owner', 'admin'])
);

create policy "Organisation admins can create projects"
on public.projects for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_organisation_role(organisation_id, array['owner', 'admin'])
);

create policy "Project managers and organisation admins can update projects"
on public.projects for update to authenticated
using (public.is_project_or_organisation_admin(id))
with check (public.is_project_or_organisation_admin(id));

create policy "Project managers and organisation admins can delete projects"
on public.projects for delete to authenticated
using (public.is_project_or_organisation_admin(id));

create policy "Project members can view project membership"
on public.project_members for select to authenticated
using (
  public.is_project_member(project_id)
  or public.is_project_or_organisation_admin(project_id)
);

create policy "Project or organisation admins can add project members"
on public.project_members for insert to authenticated
with check (
  public.is_project_or_organisation_admin(project_id)
  and exists (
    select 1
    from public.projects p
    join public.organisation_members om on om.organisation_id = p.organisation_id
    where p.id = project_id and om.user_id = project_members.user_id
  )
);

create policy "Project or organisation admins can update project members"
on public.project_members for update to authenticated
using (public.is_project_or_organisation_admin(project_id))
with check (
  public.is_project_or_organisation_admin(project_id)
  and exists (
    select 1
    from public.projects p
    join public.organisation_members om on om.organisation_id = p.organisation_id
    where p.id = project_id and om.user_id = project_members.user_id
  )
);

create policy "Project or organisation admins can remove project members"
on public.project_members for delete to authenticated
using (public.is_project_or_organisation_admin(project_id));

create policy "Project members can view messages"
on public.messages for select to authenticated
using (public.is_project_member(project_id) or public.is_project_or_organisation_admin(project_id));

create policy "Project members can send messages as themselves"
on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and (public.is_project_member(project_id) or public.is_project_or_organisation_admin(project_id))
);

create policy "Authors can edit their own messages"
on public.messages for update to authenticated
using (sender_id = (select auth.uid()) and (public.is_project_member(project_id) or public.is_project_or_organisation_admin(project_id)))
with check (
  sender_id = (select auth.uid())
  and (public.is_project_member(project_id) or public.is_project_or_organisation_admin(project_id))
);

create policy "Project members can view message mentions"
on public.message_mentions for select to authenticated
using (
  exists (
    select 1 from public.messages m
    where m.id = message_id
      and (public.is_project_member(m.project_id) or public.is_project_or_organisation_admin(m.project_id))
  )
);

create policy "Message authors can create mentions for project members"
on public.message_mentions for insert to authenticated
with check (
  exists (
    select 1 from public.messages m
    where m.id = message_id
      and m.sender_id = (select auth.uid())
      and (
        public.is_project_member(m.project_id)
        or public.is_project_or_organisation_admin(m.project_id)
      )
  )
  and exists (
    select 1 from public.project_members pm
    where pm.project_id = (select m.project_id from public.messages m where m.id = message_id)
      and pm.user_id = mentioned_user_id
  )
);

create policy "Recipients can view their notifications"
on public.notifications for select to authenticated
using (recipient_id = (select auth.uid()));

create policy "Recipients can mark their notifications read"
on public.notifications for update to authenticated
using (recipient_id = (select auth.uid()))
with check (recipient_id = (select auth.uid()));

-- Client access is intentionally limited to authenticated roles. Never expose
-- a service-role key in browser code.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.organisations,
  public.organisation_members,
  public.projects,
  public.project_members,
  public.messages,
  public.message_mentions,
  public.notifications
to authenticated;
