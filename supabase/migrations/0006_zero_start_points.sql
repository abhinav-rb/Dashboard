-- 0006_zero_start_points.sql
-- New users must start at ZERO rank points. The prototype seeded every profile
-- at 3315 (a demo rank) via the column defaults in 0001; this resets those
-- defaults to 0 so every future signup begins at the bottom of the ladder and
-- earns rank from day one. Idempotent — safe to re-run; only affects rows
-- created AFTER it is applied (existing rows are untouched; reset those by hand
-- if desired — see the account-cleanup SQL in the V1 completion notes).

alter table public.profiles alter column seed_points     set default 0;
alter table public.profiles alter column lifetime_points set default 0;
