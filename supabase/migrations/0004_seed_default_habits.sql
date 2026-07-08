-- 0004_seed_default_habits.sql
-- Give every new user 5 starter habits (the prototype's defaults) so HOME isn't
-- empty on first sign-in. Idempotent (create or replace); re-running is safe and
-- only affects NEW signups. Apply via the dashboard SQL Editor.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));

  insert into public.habits (user_id, name, position) values
    (new.id, 'Write once a day', 0),
    (new.id, 'Draw once a day', 1),
    (new.id, 'Learn something new', 2),
    (new.id, 'Read 20 pages', 3),
    (new.id, 'Meditate 10 minutes', 4);

  return new;
end;
$$;
