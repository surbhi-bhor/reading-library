-- Book recommendations from visitors. Run once in the Supabase SQL editor.
--
-- The site writes here with the public anon key; the weekly extract reads
-- here with the service-role key (a GitHub secret). Visitors can only add a
-- row to the table: they cannot read, change or delete it. The site reads the
-- live_recommendations view below on every visit, so a book shows at once.
-- There is no approval step: a book shows once it checks out as a real Open
-- Library work, with the visitor's name and note (dropped if they contain a
-- link). Deleting a row takes it off the site on the next page load. The
-- approved column is left over from an earlier design and is unused.

create table if not exists public.recommendations (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    title text not null check (char_length(title) between 1 and 300),
    author text check (char_length(author) <= 200),
    -- Open Library work key (/works/OL...W) and cover id, from the search on the site.
    ol_key text check (ol_key ~ '^/works/OL[0-9]+W$'),
    cover_id integer check (cover_id > 0),
    recommended_by text check (char_length(recommended_by) <= 60),
    note text check (char_length(note) <= 500),
    approved boolean not null default false
);

alter table public.recommendations enable row level security;

-- Anyone may recommend, but never pre-approve their own row.
drop policy if exists "visitors can recommend" on public.recommendations;
create policy "visitors can recommend" on public.recommendations
    for insert to anon
    with check (approved = false);

-- No select, update or delete policy for anon: rows are write-only from the site.
grant insert on public.recommendations to anon;
revoke select, update, delete on public.recommendations from anon;

-- Spam limit: at most 20 new recommendations an hour, from everyone together.
-- Past that the form asks the visitor to try again later. It runs with its
-- owner's rights because visitors cannot read the table to count rows. The lock
-- makes inserts queue, so many sent at once cannot slip past the count.
create or replace function public.limit_recommendations() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform pg_catalog.pg_advisory_xact_lock(20261230);
    new.created_at := pg_catalog.now(); -- a visitor cannot backdate a row to dodge the count
    if (select count(*) from public.recommendations
        where created_at > pg_catalog.now() - interval '1 hour') >= 20 then
        raise exception 'Too many recommendations, try again later';
    end if;
    return new;
end $$;
revoke all on function public.limit_recommendations() from public, anon, authenticated;

drop trigger if exists limit_recommendations on public.recommendations;
create trigger limit_recommendations before insert on public.recommendations
    for each row execute function public.limit_recommendations();

-- What the shelf shows between weekly builds: one row per book, folded the same
-- way as dbt's pub_recommendations, with the link rule of extract/recommendations.py.
-- The visitor's own title, author and cover are left out: the site takes those
-- from Open Library. The view runs with its owner's rights on purpose (Supabase's
-- advisor flags this), so visitors can read these five columns and nothing else.
create or replace view public.live_recommendations as
with recs as (
    select
        id::text as rec_id,
        created_at,
        ol_key,
        case when recommended_by !~* '(https?://|www\.|\.(com|net|org|io|ru|xyz)\y)'
            then nullif(btrim(regexp_replace(recommended_by, '\s+', ' ', 'g')), '') end as recommended_by,
        case when note !~* '(https?://|www\.|\.(com|net|org|io|ru|xyz)\y)'
            then nullif(btrim(regexp_replace(note, '\s+', ' ', 'g')), '') end as note
    from public.recommendations
    where ol_key is not null
),

words as (
    select distinct on (ol_key) ol_key, recommended_by, note
    from recs
    where recommended_by is not null or note is not null
    order by ol_key, created_at, rec_id
)

select
    min(r.rec_id) as rec_id,
    r.ol_key,
    w.recommended_by,
    w.note,
    (max(r.created_at) at time zone 'utc')::date as recommended_on
from recs as r
left join words as w using (ol_key)
group by r.ol_key, w.recommended_by, w.note;

-- Supabase grants everything on new views by default, so take it all back first.
revoke all on public.live_recommendations from anon, authenticated;
grant select on public.live_recommendations to anon;
