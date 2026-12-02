create schema if not exists fit90_private;
revoke all on schema fit90_private from public, anon, authenticated;
create table fit90_private.project_notes (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 body text not null,
 created_at timestamptz not null default now()
);
alter table fit90_private.project_notes enable row level security;
revoke all on fit90_private.project_notes from public, anon, authenticated;
create table public.fit90_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 state jsonb not null check (jsonb_typeof(state) = 'object'),
 revision bigint not null default 1 check (revision > 0),
 updated_at timestamptz not null default now()
);
alter table public.fit90_state enable row level security;
revoke all on public.fit90_state from public, anon, authenticated;
grant select, insert, update, delete on public.fit90_state to authenticated;
create policy fit90_select on public.fit90_state for select to authenticated using ((select auth.uid()) = user_id);
create policy fit90_insert on public.fit90_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy fit90_update on public.fit90_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy fit90_delete on public.fit90_state for delete to authenticated using ((select auth.uid()) = user_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('fit90-photos','fit90-photos',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy fit90_photo_select on storage.objects for select to authenticated using (bucket_id='fit90-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fit90_photo_insert on storage.objects for insert to authenticated with check (bucket_id='fit90-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fit90_photo_update on storage.objects for update to authenticated using (bucket_id='fit90-photos' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='fit90-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fit90_photo_delete on storage.objects for delete to authenticated using (bucket_id='fit90-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);