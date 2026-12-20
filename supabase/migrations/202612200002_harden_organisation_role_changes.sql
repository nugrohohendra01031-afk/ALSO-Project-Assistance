-- Prevent organisation admins from promoting users to owner/admin.
drop policy "Organisation admins can add members" on public.organisation_members;
create policy "Organisation owners and admins can add members" on public.organisation_members
for insert to authenticated
with check (
  public.has_organisation_role(organisation_id, array['owner'])
  or (
    public.has_organisation_role(organisation_id, array['admin'])
    and role in ('member', 'guest')
  )
);

drop policy "Organisation admins can change member roles" on public.organisation_members;
create policy "Organisation owners and admins can change member roles" on public.organisation_members
for update to authenticated
using (
  public.has_organisation_role(organisation_id, array['owner'])
  or (
    public.has_organisation_role(organisation_id, array['admin'])
    and role in ('member', 'guest')
  )
)
with check (
  public.has_organisation_role(organisation_id, array['owner'])
  or (
    public.has_organisation_role(organisation_id, array['admin'])
    and role in ('member', 'guest')
  )
);

drop policy "Organisation admins can remove members" on public.organisation_members;
create policy "Organisation owners and admins can remove members" on public.organisation_members
for delete to authenticated
using (
  public.has_organisation_role(organisation_id, array['owner'])
  or (
    public.has_organisation_role(organisation_id, array['admin'])
    and role in ('member', 'guest')
  )
);