-- Biology-Proj account profiles.
-- Run this script in your Supabase project's SQL Editor.
-- Supabase Auth stores email/password credentials; this table stores public usernames only.

create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null unique
        check (username ~ '^[a-z0-9_]{3,20}$'),
    created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant update (username) on table public.profiles to authenticated;

drop policy if exists "Public usernames are viewable" on public.profiles;
create policy "Public usernames are viewable"
    on public.profiles
    for select
    to anon, authenticated
    using (true);

drop policy if exists "Users can update their own username" on public.profiles;
create policy "Users can update their own username"
    on public.profiles
    for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

create or replace function public.handle_new_bioproj_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    requested_username text;
begin
    requested_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));

    if requested_username = '' then
        requested_username := 'explorer_' || substr(replace(new.id::text, '-', ''), 1, 8);
    end if;

    insert into public.profiles (id, username)
    values (new.id, requested_username);

    return new;
end;
$$;

revoke all on function public.handle_new_bioproj_user() from public, anon, authenticated;

drop trigger if exists on_bioproj_user_created on auth.users;
create trigger on_bioproj_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_bioproj_user();
