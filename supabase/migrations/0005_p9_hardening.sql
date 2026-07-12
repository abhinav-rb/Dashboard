-- 0005_p9_hardening.sql
-- P9 security hardening for the §9b database findings. Idempotent; apply in the
-- Supabase SQL editor after 0001–0004.

-- 1) CROSS-TENANT FOREIGN KEYS (HIGH). RLS scopes a child row to its own user_id,
--    but not the OWNER of a referenced parent — a user could point tasks.goal_id /
--    schedule_items.goal_id at another user's goal, or habit_completions.habit_id at
--    another user's habit. These triggers assert same-owner references.

create or replace function public.assert_goal_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.goal_id is not null and not exists (
    select 1 from public.goals g where g.id = new.goal_id and g.user_id = new.user_id
  ) then
    raise exception 'goal_id must belong to the same user';
  end if;
  return new;
end $$;

drop trigger if exists tasks_goal_owner on public.tasks;
create trigger tasks_goal_owner before insert or update on public.tasks
  for each row execute function public.assert_goal_owner();

drop trigger if exists schedule_goal_owner on public.schedule_items;
create trigger schedule_goal_owner before insert or update on public.schedule_items
  for each row execute function public.assert_goal_owner();

create or replace function public.assert_habit_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.habit_id is not null and not exists (
    select 1 from public.habits h where h.id = new.habit_id and h.user_id = new.user_id
  ) then
    raise exception 'habit_id must belong to the same user';
  end if;
  return new;
end $$;

drop trigger if exists habit_completions_owner on public.habit_completions;
create trigger habit_completions_owner before insert or update on public.habit_completions
  for each row execute function public.assert_habit_owner();

-- 2) HABIT-CAP TOCTOU (MED). The count-then-insert cap raced under concurrency.
--    Take a per-user transaction advisory lock so cap checks serialize.
create or replace function public.enforce_habit_cap()
returns trigger language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.habits where user_id = new.user_id and active) >= 5 then
    raise exception 'habit cap reached (max 5 active habits)';
  end if;
  return new;
end $$;

-- 3) goals.appraisal_points is server-authoritative (LOW). Column-scope client
--    UPDATE so a user can edit title/description/status but never inflate points.
revoke update on table public.goals from anon, authenticated;
grant update (title, description, status) on public.goals to authenticated;
