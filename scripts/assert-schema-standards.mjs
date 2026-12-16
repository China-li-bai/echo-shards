/**
 * Data-layer contract: apply 001–004 on PGlite and verify table/field design
 * against the learner runtime + database-schema-standards (engine, keys,
 * CHECKs, comments, timestamptz, license isolation, RLS on new tables,
 * load/reconcile). Does not connect to hosted Supabase.
 *
 * Run: node scripts/assert-schema-standards.mjs
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

const EXPECTED_TABLES = [
  "users",
  "lexemes",
  "cards",
  "review_logs",
  "quests",
  "quest_runs",
  "progress",
  "content_packs",
  "lemma_sources",
  "lemmas",
  "lemma_forms",
  "lexeme_senses",
  "session_batches",
  "agent_runs",
  "session_proposals",
  "learning_events",
  "learner_memory_items",
  "eval_scores",
  "daily_cues",
  "meaning_use_records",
];

const CONTENT_TABLES = [
  "lexemes",
  "quests",
  "content_packs",
  "lemma_sources",
  "lemmas",
  "lemma_forms",
  "lexeme_senses",
];

const PRIVATE_LOOP_TABLES = ["daily_cues", "meaning_use_records"];

const FORBIDDEN_SCHEDULE_COLUMNS = ["due", "stability", "scheduled_days", "grade", "reps", "lapses"];
const FORBIDDEN_MEDIA_NAMES = /audio|waveform|recording|wav|voiceprint|pronunciation_score/;
const EVENT_TYPES = [
  "intent",
  "proposal_accepted",
  "proposal_rejected",
  "retrieval_grade",
  "must_elicit_hit",
  "must_elicit_miss",
  "quest_success",
  "quest_fail",
  "abandon",
  "session_start",
  "session_end",
  "enrichment_request",
  "policy_breach",
  "pronunciation_experiment",
  "meaning_use",
  "daily_cue_added",
  "daily_cue_spoken",
];

const db = new PGlite({ extensions: { pgcrypto } });
const sql = (path) => readFile(new URL(path, import.meta.url), "utf8");

async function asUser(user, statement, params = [], role = "authenticated") {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
    await tx.exec(`set local role ${role}`);
    return tx.query(statement, params);
  });
}

async function denied(user, statement, params = [], role = "authenticated") {
  await assert.rejects(
    () => asUser(user, statement, params, role),
    (error) => error.code === "42501" && /row-level security/.test(error.message),
  );
}

function rowsOf(result) {
  return result.rows;
}

try {
  await db.exec(await sql("../supabase/migrations/001_text_foundation.sql"));
  await db.exec(await sql("../supabase/migrations/002_content_and_events.sql"));
  await db.exec(await sql("./fixtures/e6a-rls.sql"));
  await db.exec(await sql("../supabase/migrations/003_rls_local_policy.sql"));
  await db.exec(await sql("../supabase/migrations/004_learner_loop_tables.sql"));

  const tables = rowsOf(
    await db.query(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE'
       order by table_name`,
    ),
  ).map((row) => row.table_name);
  assert.deepEqual([...tables].sort(), [...EXPECTED_TABLES].sort(), "public tables match the published ledger");

  const missingPk = [];
  for (const table of EXPECTED_TABLES) {
    const pk = rowsOf(
      await db.query(
        `select 1 from information_schema.table_constraints
         where table_schema = 'public' and table_name = $1 and constraint_type = 'PRIMARY KEY'`,
        [table],
      ),
    );
    if (pk.length === 0) missingPk.push(table);
  }
  assert.deepEqual(missingPk, [], "every ledger table has a primary key");

  const timeCols = rowsOf(
    await db.query(
      `select table_name, column_name, data_type
       from information_schema.columns
       where table_schema = 'public'
         and (column_name like '%\\_at' escape '\\'
           or column_name in ('due', 'last_review', 'expires_at'))`,
    ),
  );
  const badTime = timeCols.filter((row) => row.data_type !== "timestamp with time zone");
  assert.deepEqual(badTime, [], "clock fields are timestamptz");

  const media = rowsOf(
    await db.query(
      `select table_name, column_name, data_type, udt_name
       from information_schema.columns
       where table_schema = 'public'`,
    ),
  ).filter(
    (row) =>
      row.udt_name === "bytea" ||
      FORBIDDEN_MEDIA_NAMES.test(row.column_name) ||
      row.data_type === "bytea",
  );
  assert.deepEqual(media, [], "no audio/binary learner columns");

  for (const table of ["daily_cues", "meaning_use_records", "quest_runs"]) {
    const cols = rowsOf(
      await db.query(
        `select column_name from information_schema.columns
         where table_schema = 'public' and table_name = $1`,
        [table],
      ),
    ).map((row) => row.column_name);
    for (const forbidden of FORBIDDEN_SCHEDULE_COLUMNS) {
      assert.equal(cols.includes(forbidden), false, `${table} must not carry ${forbidden}`);
    }
  }

  const comments = rowsOf(
    await db.query(
      `select c.relname as table_name
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       join pg_description d on d.objoid = c.oid and d.objsubid = 0
       where n.nspname = 'public' and c.relkind = 'r'`,
    ),
  ).map((row) => row.table_name);
  const uncommented = EXPECTED_TABLES.filter((table) => !comments.includes(table));
  assert.deepEqual(uncommented, [], "every ledger table has COMMENT ON");

  const cardUnique = rowsOf(
    await db.query(
      `select 1
       from pg_constraint
       where conrelid = 'public.cards'::regclass
         and contype = 'u'
         and pg_get_constraintdef(oid) like '%(user_id, lexeme_id, aspect)%'`,
    ),
  );
  assert.equal(cardUnique.length, 1, "cards unique (user_id, lexeme_id, aspect)");

  const cueUnique = rowsOf(
    await db.query(
      `select 1
       from pg_constraint
       where conrelid = 'public.daily_cues'::regclass
         and contype = 'u'
         and pg_get_constraintdef(oid) like '%(user_id, day_id, cue)%'`,
    ),
  );
  assert.equal(cueUnique.length, 1, "daily_cues unique (user_id, day_id, cue)");

  const eventCheck = rowsOf(
    await db.query(
      `select pg_get_constraintdef(oid) as def
       from pg_constraint
       where conrelid = 'public.learning_events'::regclass
         and conname = 'learning_events_event_type_check'`,
    ),
  )[0]?.def ?? "";
  for (const type of EVENT_TYPES) {
    assert.match(eventCheck, new RegExp(`'${type}'`), `event_type allows ${type}`);
  }

  const dailyCols = Object.fromEntries(
    rowsOf(
      await db.query(
        `select column_name, data_type, is_nullable
         from information_schema.columns
         where table_schema = 'public' and table_name = 'daily_cues'`,
      ),
    ).map((row) => [row.column_name, row]),
  );
  for (const name of ["id", "user_id", "day_id", "lexeme_id", "orthography", "gloss_zh", "cue", "spoken_count", "created_at"]) {
    assert.ok(dailyCols[name], `daily_cues.${name} exists`);
  }
  assert.equal(dailyCols.spoken_count.data_type, "integer");
  assert.equal(dailyCols.created_at.data_type, "timestamp with time zone");

  const useCols = Object.fromEntries(
    rowsOf(
      await db.query(
        `select column_name, data_type
         from information_schema.columns
         where table_schema = 'public' and table_name = 'meaning_use_records'`,
      ),
    ).map((row) => [row.column_name, row]),
  );
  for (const name of [
    "id",
    "user_id",
    "card_id",
    "lemma",
    "forms",
    "sentence",
    "verdict",
    "reasons",
    "learner_note",
    "meaning_judged",
    "semantic_status",
    "event_type",
    "schema_version",
    "checked_at",
  ]) {
    assert.ok(useCols[name], `meaning_use_records.${name} exists`);
  }
  assert.equal(useCols.forms.data_type, "jsonb");
  assert.equal(useCols.meaning_judged.data_type, "boolean");

  const fks = rowsOf(
    await db.query(
      `select
         tc.table_name,
         kcu.column_name,
         ccu.table_name as foreign_table
       from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu
         on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
       join information_schema.constraint_column_usage ccu
         on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
       where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`,
    ),
  );
  const fkSet = new Set(fks.map((row) => `${row.table_name}.${row.column_name}->${row.foreign_table}`));
  for (const expected of [
    "daily_cues.user_id->users",
    "daily_cues.lexeme_id->lexemes",
    "meaning_use_records.user_id->users",
    "meaning_use_records.card_id->cards",
    "cards.user_id->users",
    "cards.lexeme_id->lexemes",
    "review_logs.card_id->cards",
  ]) {
    assert.equal(fkSet.has(expected), true, `FK ${expected}`);
  }

  const dueBefore = rowsOf(
    await db.query("select due, stability, scheduled_days from cards where id = 'A'"),
  )[0];

  await db.query(
    `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
     values ('cue-a1', $1, '2026-12-16', 'fixture', 'fixture', '义', '泡咖啡')`,
    [A],
  );
  await db.query(
    `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
     values ('cue-a2', $1, '2026-12-16', 'fixture', 'fixture', '义', '等电梯')`,
    [A],
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
         values ('cue-a3', $1, '2026-12-16', 'fixture', 'fixture', '义', '通勤')`,
        [A],
      ),
    (error) => error.code === "23514",
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
         values ('cue-dup', $1, '2026-12-16', 'fixture', 'fixture', '义', '泡咖啡')`,
        [A],
      ),
    (error) => error.code === "23505" || error.code === "23514",
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
         values ('cue-bad-day', $1, '16/12/2026', 'fixture', 'fixture', '义', '睡前')`,
        [A],
      ),
    (error) => error.code === "23514",
  );

  await db.query(
    `insert into meaning_use_records(
       id, user_id, card_id, lemma, forms, sentence, verdict, reasons, learner_note
     ) values (
       'use-a1', $1, 'A', 'fixture', '["fixture"]'::jsonb,
       'The fixture is here.', 'basic_pass', '["basic_form_ok"]'::jsonb, 'form only'
     )`,
    [A],
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into meaning_use_records(
           id, user_id, card_id, lemma, sentence, verdict, meaning_judged
         ) values ('use-bad', $1, 'A', 'fixture', 'The fixture is here.', 'basic_pass', true)`,
        [A],
      ),
    (error) => error.code === "23514",
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into meaning_use_records(
           id, user_id, card_id, lemma, sentence, verdict, event_type
         ) values ('use-grade', $1, 'A', 'fixture', 'The fixture is here.', 'basic_pass', 'retrieval_grade')`,
        [A],
      ),
    (error) => error.code === "23514",
  );
  await assert.rejects(
    () =>
      db.query(
        `insert into meaning_use_records(
           id, user_id, card_id, lemma, sentence, verdict
         ) values ('use-long', $1, 'A', 'fixture', $2, 'basic_pass')`,
        [A, "x".repeat(241)],
      ),
    (error) => error.code === "23514",
  );

  for (const type of EVENT_TYPES) {
    await db.query(
      `insert into learning_events(user_id, event_type) values ($1, $2)`,
      [A, type],
    );
  }
  await assert.rejects(
    () => db.query(`insert into learning_events(user_id, event_type) values ($1, 'set_due')`, [A]),
    (error) => error.code === "23514",
  );

  const dueAfter = rowsOf(
    await db.query("select due, stability, scheduled_days from cards where id = 'A'"),
  )[0];
  assert.deepEqual(dueAfter, dueBefore, "cue/sentence/event inserts do not rewrite FSRS due");

  const loaded = rowsOf(
    await db.query(
      `select
         (select count(*)::int from daily_cues where user_id = $1) as cues,
         (select count(*)::int from meaning_use_records where user_id = $1) as uses,
         (select count(*)::int from learning_events where user_id = $1 and event_type = any($2::text[])) as typed_events`,
      [A, EVENT_TYPES],
    ),
  )[0];
  assert.equal(loaded.cues, 2, "reconcile: two daily cues");
  assert.equal(loaded.uses, 1, "reconcile: one meaning_use");
  assert.equal(loaded.typed_events, EVENT_TYPES.length + 1, "reconcile: each event_type plus fixture retrieval_grade");

  await db.query(
    `insert into daily_cues(id, user_id, day_id, lexeme_id, orthography, gloss_zh, cue)
     values ('cue-b1', $1, '2026-12-16', 'fixture', 'fixture', '义', '泡咖啡')`,
    [B],
  );
  assert.equal((await asUser(A, "select id from daily_cues")).rows.length, 2, "A sees own cues");
  assert.equal((await asUser(A, "select id from daily_cues where user_id = $1", [B])).rows.length, 0);
  assert.equal((await asUser(B, "select id from daily_cues")).rows.length, 1);
  await denied(A, "insert into daily_cues(id,user_id,day_id,lexeme_id,orthography,gloss_zh,cue) values('stolen',$1,'2026-12-16','fixture','fixture','义','睡前')", [B]);
  await denied(
    A,
    "insert into meaning_use_records(id,user_id,card_id,lemma,sentence,verdict) values('stolen',$1,'B','fixture','The fixture is here.','basic_pass')",
    [A],
  );

  for (const table of PRIVATE_LOOP_TABLES) {
    assert.equal((await asUser(A, `select * from ${table}`, [], "anon")).rows.length, 0, `${table}: anon denied`);
  }
  for (const table of CONTENT_TABLES) {
    assert.equal((await asUser(A, `select * from ${table}`)).rows.length, 1, `${table}: shared read`);
  }

  const rls = rowsOf(
    await db.query(
      `select c.relname as table_name, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = any($1)`,
      [PRIVATE_LOOP_TABLES],
    ),
  );
  assert.equal(rls.every((row) => row.relrowsecurity && row.relforcerowsecurity), true, "new learner tables force RLS");

  console.log(
    "assert-schema-standards: ok (PGlite 001–004; keys/checks/comments/timestamptz; daily_cues cap; meaning_use isolation; event_type; RLS)",
  );
} finally {
  await db.close();
}
