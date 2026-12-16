-- Learner-loop ledger that Stage 0 already writes to localStorage.
-- Append-only: do not rewrite 001–003. Engine is PostgreSQL (PGlite in CI).
-- Isolation: cards (FSRS) ≠ quest_runs (bazaar) ≠ daily_cues (spoken check-in)
--            ≠ meaning_use_records (form-only sentence). None of the last three
--            carry due / stability / scheduled_days / grade.
-- 003 deliberately skipped event_type expansion; this migration is that seam.
begin;

comment on table public.users is 'Learner account placeholder; Stage 1 maps to auth.uid()';
comment on table public.lexemes is '001 compatibility shell for seed JSON; new imports prefer lemmas + lexeme_senses';
comment on table public.cards is 'FSRS card per (user × lexeme × aspect). Only TideScheduler.rate may write due';
comment on table public.review_logs is 'Retrieval grade log. Replay inputs for restore; not a quest or sentence log';
comment on table public.quests is 'Static or generated info-gap definitions; client cannot write';
comment on table public.quest_runs is 'One bazaar attempt. Success is must_elicit, never an FSRS grade';
comment on table public.progress is 'Camp XP / shards / streak projection; derived from events';

alter table public.learning_events drop constraint if exists learning_events_event_type_check;
alter table public.learning_events add constraint learning_events_event_type_check
  check (event_type in (
    'intent',
    'proposal_accepted',
    'proposal_rejected',
    'retrieval_grade',
    'must_elicit_hit',
    'must_elicit_miss',
    'quest_success',
    'quest_fail',
    'abandon',
    'session_start',
    'session_end',
    'enrichment_request',
    'policy_breach',
    'pronunciation_experiment',
    'meaning_use',
    'daily_cue_added',
    'daily_cue_spoken'
  ));

comment on column public.learning_events.event_type is
  'Unified stream types; meaning_use and daily_cue_* also have structured tables';

create table if not exists public.daily_cues (
  id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  day_id text not null check (day_id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  lexeme_id text not null references public.lexemes(id),
  orthography text not null,
  gloss_zh text not null,
  cue text not null,
  spoken_count int not null default 0 check (spoken_count >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, day_id, cue)
);

create index if not exists daily_cues_user_day_idx
  on public.daily_cues (user_id, day_id);

comment on table public.daily_cues is
  'Daily spoken check-in chips. Isolated from cards; cap 2 scenes per learner day';
comment on column public.daily_cues.orthography is
  'Lemma snapshot at pin time; join key remains lexeme_id';
comment on column public.daily_cues.gloss_zh is
  'Gloss snapshot at pin time; not a CEFR or FSRS field';
comment on column public.daily_cues.spoken_count is
  'Camp 刚说了一句 increments; never mapped to Grade';

create or replace function public.echo_shards_daily_cues_cap()
returns trigger
language plpgsql
as $$
declare
  n int;
begin
  select count(*) into n
  from public.daily_cues
  where user_id = new.user_id and day_id = new.day_id;
  if n >= 2 then
    raise exception 'daily_cues day cap is 2'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists daily_cues_day_cap on public.daily_cues;
create trigger daily_cues_day_cap
  before insert on public.daily_cues
  for each row execute function public.echo_shards_daily_cues_cap();

create table if not exists public.meaning_use_records (
  id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  lemma text not null,
  forms jsonb not null default '[]'::jsonb,
  sentence text not null default '',
  verdict text not null
    check (verdict in ('basic_pass', 'basic_fail', 'not_assessable', 'skipped')),
  reasons jsonb not null default '[]'::jsonb,
  learner_note text not null default '',
  meaning_judged boolean not null default false check (meaning_judged = false),
  semantic_status text not null default 'not_evaluated' check (semantic_status = 'not_evaluated'),
  event_type text not null default 'meaning_use' check (event_type = 'meaning_use'),
  schema_version int not null default 1 check (schema_version = 1),
  checked_at timestamptz not null default now(),
  check (char_length(sentence) <= 240)
);

create index if not exists meaning_use_records_user_idx
  on public.meaning_use_records (user_id, checked_at desc);
create index if not exists meaning_use_records_card_idx
  on public.meaning_use_records (card_id);

comment on table public.meaning_use_records is
  'Form-only sentence after meaning recall. Isolated from FSRS; meaning_judged stays false';
comment on column public.meaning_use_records.meaning_judged is
  'Always false: this table does not claim the sentence meaning was scored';
comment on column public.meaning_use_records.event_type is
  'Fixed meaning_use; never retrieval_grade';

-- Fixture/003 GRANT ALL ran before these tables existed. Authenticated DML
-- must be explicit so RLS is the gate, not missing privileges.
grant select, insert, update, delete on table
  public.daily_cues, public.meaning_use_records
to anon, authenticated;
revoke truncate, references, trigger on table
  public.daily_cues, public.meaning_use_records
from public, anon, authenticated;

alter table public.daily_cues enable row level security;
alter table public.daily_cues force row level security;
alter table public.meaning_use_records enable row level security;
alter table public.meaning_use_records force row level security;

do $$
begin
  create policy own_rows on public.daily_cues for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
exception when duplicate_object then null;
end $$;

do $$
begin
  create policy own_rows on public.meaning_use_records for all to authenticated
    using (user_id = (select auth.uid()))
    with check (
      user_id = (select auth.uid())
      and exists (
        select 1 from public.cards c
        where c.id = card_id and c.user_id = (select auth.uid())
      )
    );
exception when duplicate_object then null;
end $$;

commit;
