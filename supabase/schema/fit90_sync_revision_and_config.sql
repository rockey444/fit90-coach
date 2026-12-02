-- Cloud writers send an expected revision. Postgres controls revision and time.
revoke insert, update, delete on public.fit90_state from authenticated;
grant insert (user_id, state), update (state) on public.fit90_state to authenticated;
drop policy fit90_delete on public.fit90_state;

create function fit90_private.fit90_advance_revision()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
revoke all on function fit90_private.fit90_advance_revision() from public, anon, authenticated;
create trigger fit90_advance_revision before update on public.fit90_state
for each row execute function fit90_private.fit90_advance_revision();

-- This bucket holds only the browser publishable configuration. The separate
-- fit90-photos bucket stays private and this grants no Data API upload access.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fit90-client-config', 'fit90-client-config', true, 1024, array['application/json']);
