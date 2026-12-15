-- Biology-Proj public usernames.
-- Run this file in the Supabase SQL Editor for your project.
-- Emails and passwords are managed by Supabase Auth and are never copied into this table.

create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null
        check (
            char_length(username) between 3 and 20
            and username ~ '^[A-Za-z0-9_]+$'
        ),
    created_at timestamptz not null default now()
);

-- Usernames are unique regardless of letter casing.
create unique index if not exists profiles_username_case_insensitive_unique
    on public.profiles (lower(username));

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant update (username) on table public.profiles to authenticated;

drop policy if exists "Public usernames can be viewed" on public.profiles;
create policy "Public usernames can be viewed"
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

-- Create a profile automatically whenever an Auth account is registered.
create or replace function public.handle_new_bioproj_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, username)
    values (new.id, new.raw_user_meta_data ->> 'username');
    return new;
end;
$$;

revoke all on function public.handle_new_bioproj_user() from public, anon, authenticated;

drop trigger if exists on_bioproj_auth_user_created on auth.users;
create trigger on_bioproj_auth_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_bioproj_user();
