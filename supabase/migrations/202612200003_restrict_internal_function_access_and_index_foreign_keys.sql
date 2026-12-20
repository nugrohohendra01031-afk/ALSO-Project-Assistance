-- Trigger functions are internal implementation details, not RPC endpoints.
revoke all on function public.add_organisation_owner() from public, anon, authenticated;
revoke all on function public.add_project_creator() from public, anon, authenticated;
revoke all on function public.create_mention_notification() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- RLS helper functions are callable by signed-in users only; anonymous callers
-- must not be able to probe organisation or project membership.
revoke all on function public.is_organisation_member(uuid) from public, anon;
revoke all on function public.has_organisation_role(uuid, text[]) from public, anon;
revoke all on function public.is_project_member(uuid) from public, anon;
revoke all on function public.has_project_role(uuid, text[]) from public, anon;
revoke all on function public.is_project_or_organisation_admin(uuid) from public, anon;

grant execute on function public.is_organisation_member(uuid) to authenticated;
grant execute on function public.has_organisation_role(uuid, text[]) to authenticated;
grant execute on function public.is_project_member(uuid) to authenticated;
grant execute on function public.has_project_role(uuid, text[]) to authenticated;
grant execute on function public.is_project_or_organisation_admin(uuid) to authenticated;

-- Cover foreign keys used in joins and referential actions.
create index messages_sender_idx on public.messages(sender_id);
create index notifications_message_idx on public.notifications(message_id);
create index notifications_project_idx on public.notifications(project_id);
create index organisations_created_by_idx on public.organisations(created_by);
create index projects_created_by_idx on public.projects(created_by);
create index projects_organisation_idx on public.projects(organisation_id);