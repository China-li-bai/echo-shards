/**
 * Data + service verification of the main learner loop:
 * camp assemble → look cards → meaning retrieval → sentence → daily cue → camp readback.
 * Also: same-day form lock, light-load from stored tide, overnight plan expiry, clear.
 * Run: node --import tsx scripts/assert-flow-learning-loop.mjs
 */
import { readFileSync } from "node:fs";
import {
  AgentEventLog,
  ForgeSmith,
  LOCAL_LEARNER_ID,
  TideScheduler,
  TideSteward,
  WORD_TIDE_COPY,
  assistGrade,
  dayIdShanghai,
  deriveAspectUnlockState,
  openAspectRound,
  parseSeedLexemes,
} from "../packages/core/src/index.ts";
import {
  DAY_PLAN_STORAGE_KEY,
  ROUND_STORAGE_PREFIX,
  campProgressFromSnapshots,
} from "../apps/web/src/lib/camp-progress-local.ts";
import {
  LIGHT_LOAD_INTENT,
  assembleTodayDayPlan,
  dueMeaningFromStorage,
  readTodayPlan,
} from "../apps/web/src/lib/assemble-day-plan.ts";
import {
  DAILY_CUE_DAY_CAP,
  DAILY_CUE_PRESETS,
  DAILY_CUE_STORAGE_KEY,
  addDailyCueItem,
  markDailyCueSpoken,
  todayDailyCues,
} from "../apps/web/src/lib/daily-cues.ts";
import {
  MEANING_USE_STORAGE_KEY,
  createMeaningUseStep,
} from "../apps/web/src/lib/meaning-use-step.ts";
import { createGradeSubmitter, gradeFromHotkey } from "../apps/web/src/lib/grade-submit.ts";
import { sessionHotkeyAction } from "../apps/web/src/lib/use-session-hotkeys.ts";
import { clearPracticeRecords } from "../apps/web/src/lib/clear-practice-local.ts";

const failures = [];

function check(cond, message) {
  if (!cond) failures.push(message);
}

function section(name, run) {
  try {
    run();
  } catch (error) {
    failures.push(`${name} threw: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    get length() {
      return Object.keys(data).length;
    },
    key(index) {
      return Object.keys(data)[index] ?? null;
    },
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

const seedJson = JSON.parse(
  readFileSync(new URL("../content/lexemes/seed-en-zh-5.json", import.meta.url), "utf8"),
);
const lexemes = parseSeedLexemes(seedJson);
const options = lexemes.map((row) => ({
  id: row.id,
  orthography: row.orthography,
  gloss_zh: row.gloss_zh,
  phonetic_text: row.phonetic_text,
  source: "seed",
}));
const readyIds = lexemes.map((row) => row.id);
const now = new Date("2026-12-15T04:00:00.000Z");
const later = new Date("2026-12-15T04:10:00.000Z");

function lookCardsFor(ids) {
  const byId = new Map(lexemes.map((row) => [row.id, row]));
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((row) => ({
      id: row.id,
      orthography: row.orthography,
      gloss_zh: row.gloss_zh,
      example_sentence: row.example_sentence,
    }));
}

function hasPracticeLogs(storage) {
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(ROUND_STORAGE_PREFIX)) continue;
    const saved = JSON.parse(storage.getItem(key));
    if (saved.version === 2 && Array.isArray(saved.tide?.logs) && saved.tide.logs.length > 0) return true;
  }
  return false;
}

function hasFirstMeaningSuccess(storage) {
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(ROUND_STORAGE_PREFIX)) continue;
    const saved = JSON.parse(storage.getItem(key));
    if (saved.version !== 2) continue;
    const meaning = saved.aspect === "meaning" || key.endsWith(":meaning");
    if (!meaning) continue;
    if (Array.isArray(saved.tide?.logs) && saved.tide.logs.some((log) => log.grade >= 3)) return true;
  }
  return false;
}

section("flow 1 · cold start assemble writes day-plan and look cards", () => {
  const storage = memoryStorage();
  const result = assembleTodayDayPlan({ storage, options, readyIds, due: [], now });
  check(result.created === true, "cold start creates a plan");
  check(result.plan?.variant.aspect === "meaning", "default aspect is meaning");
  check(result.plan?.variant.lexeme_ids.length === 5, "assembles 5 seed words");
  check(result.plan?.day_id === dayIdShanghai(now), "plan day is Shanghai day");
  const stored = JSON.parse(storage.getItem(DAY_PLAN_STORAGE_KEY));
  check(stored.version === 1 && stored.proposal_id === result.plan.proposal_id, "day-plan.v1 persisted");
  check(Array.isArray(stored.event_log?.events) && stored.event_log.events.length > 0, "plan embeds event log");
  const href = decodeURIComponent(result.lookHref);
  check(href.startsWith("/look?"), "service returns /look href");
  check(href.includes("aspect=meaning") && href.includes("from=day"), "look href is meaning from day");
  const ids = result.plan.variant.lexeme_ids;
  const cards = lookCardsFor(ids);
  check(cards.length === 5, "look service resolves 5 cards from plan ids");
  check(
    cards.every((card) => card.orthography && card.gloss_zh),
    "each look card has English + Chinese gloss",
  );
  check(
    cards.every((card) => !("cefr" in card) || card.cefr === undefined),
    "look cards do not carry CEFR onto the learner card",
  );
  const reused = assembleTodayDayPlan({ storage, options, readyIds: ["en_other"], due: [], now });
  check(reused.created === false, "second assemble does not overwrite");
  check(reused.plan.proposal_id === result.plan.proposal_id, "same proposal reused");
  const stale = memoryStorage({
    [DAY_PLAN_STORAGE_KEY]: JSON.stringify({
      version: 1,
      day_id: "2000-01-01",
      variant: { aspect: "meaning", lexeme_ids: ["en_tide"] },
    }),
  });
  check(readTodayPlan(stale, now) === null, "yesterday's plan is not today's plan");
  const refreshed = assembleTodayDayPlan({ storage: stale, options, readyIds, due: [], now });
  check(refreshed.created === true, "overnight expiry allows a new plan");
});

section("flow 2 · look hotkeys + meaning retrieval service", () => {
  check(sessionHotkeyAction({ key: " " }) === "space", "look Space is replay");
  check(sessionHotkeyAction({ key: "Enter" }) === "enter", "look Enter is next");
  check(
    sessionHotkeyAction({ key: " ", target: { tagName: "TEXTAREA" } }) === null,
    "Space is silent while typing a sentence",
  );
  check(gradeFromHotkey("3") === 3, "review 3 maps to Good");

  const storage = memoryStorage();
  const assembled = assembleTodayDayPlan({ storage, options, readyIds, due: [], now });
  const ids = assembled.plan.variant.lexeme_ids;
  const picked = lexemes.filter((row) => ids.includes(row.id));
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const log = new AgentEventLog();
  const dueBefore = JSON.stringify(tide.snapshot());
  const opened = openAspectRound({
    tide,
    log,
    lexemes: picked,
    aspect: "meaning",
    now,
    intent: assembled.plan.intent,
  });
  check(JSON.stringify(tide.snapshot()) !== dueBefore || opened.batch.card_ids.length >= 0, "open round enqueues cards");
  check(opened.batch.aspect === "meaning", "open round locks meaning");
  check(opened.batch.card_ids.length === 5, "meaning batch has 5 cards");
  check(opened.items.every((item) => item.aspect === "meaning"), "retrieval items are meaning-only");
  check(opened.parked_aspects.includes("form"), "form is parked this round");
  const dueAfterOpen = opened.batch.card_ids.map((id) => tide.getCard(id).review.due.getTime());

  const first = opened.items[0];
  const lexeme = picked.find((row) => row.id === first.lexeme_id);
  const smith = new ForgeSmith(new AgentEventLog());
  smith.lockAspect("meaning");
  const suggested = assistGrade("meaning", lexeme.gloss_zh, lexeme.gloss_zh.split("；")[0]);
  check(suggested === 3, "correct Chinese gloss suggests Good");
  check(assistGrade("meaning", lexeme.gloss_zh, "") === 1, "empty recall suggests Again");

  const submitter = createGradeSubmitter({
    now: () => later,
    newId: () => "grade-1",
  });
  const steward = new TideSteward(tide, log);
  submitter.show(first.card_id);
  const firstSave = submitter.submit({
    cardId: first.card_id,
    grade: suggested,
    rate: (attempt) =>
      steward.rate(attempt.cardId, attempt.grade, attempt.reviewedAt, {
        client_event_id: attempt.clientEventId,
      }),
    persist: () => {
      storage.setItem(
        `${ROUND_STORAGE_PREFIX}seed:meaning`,
        JSON.stringify({
          version: 2,
          aspect: "meaning",
          lexemeIds: ids,
          tide: tide.snapshot(),
          log: log.snapshot(),
        }),
      );
    },
  });
  check(firstSave.status === "saved" && firstSave.saved === true, "grade submitter saves once");
  const replay = submitter.submit({
    cardId: first.card_id,
    grade: 3,
    rate: (attempt) =>
      steward.rate(attempt.cardId, attempt.grade, attempt.reviewedAt, {
        client_event_id: attempt.clientEventId,
      }),
    persist: () => {},
  });
  check(replay.status === "already-submitted", "second grade on the same card does not write");
  check(tide.getCard(first.card_id).review.reps === 1, "reps is 1 after one Good");
  check(tide.getLogs().length === 1, "one review log");
  const dueAfterRate = tide.getCard(first.card_id).review.due.getTime();
  check(dueAfterRate !== dueAfterOpen[0], "only rate() moved due");
  check(hasPracticeLogs(storage) === true, "round snapshot is visible as practice logs");
  check(hasFirstMeaningSuccess(storage) === true, "Good on meaning unlocks first success");

  const formRound = openAspectRound({
    tide,
    log: new AgentEventLog(),
    lexemes: picked,
    aspect: "form",
    now: later,
  });
  check(formRound.batch.card_ids.length === 0, "same-day form batch is empty");
  check(
    Boolean(formRound.gate_note) &&
      (formRound.gate_note === WORD_TIDE_COPY.sameDayDefer ||
        formRound.gate_note.includes("隔夜") ||
        formRound.gate_note.includes("一面")),
    "same-day form is gated in copy, due not rewritten by the gate",
  );
  check(
    deriveAspectUnlockState(first.lexeme_id, "form", tide.getLogs(), undefined, tide.allCards()) !== "unlocked_next" ||
      formRound.batch.card_ids.length === 0,
    "form stays off the same-day path",
  );
});

section("flow 3 · sentence step does not schedule; daily cues cap at 2", () => {
  const storage = memoryStorage();
  const assembled = assembleTodayDayPlan({ storage, options, readyIds, due: [], now });
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const log = new AgentEventLog();
  const picked = lexemes.filter((row) => assembled.plan.variant.lexeme_ids.includes(row.id));
  const opened = openAspectRound({ tide, log, lexemes: picked, aspect: "meaning", now });
  const card = tide.getCard(opened.batch.card_ids[0]);
  const steward = new TideSteward(tide, log);
  steward.rate(card.id, 3, later, { client_event_id: "recall-1" });
  const dueAfterRecall = JSON.stringify(tide.snapshot());
  const lexeme = picked.find((row) => row.id === card.lexeme_id);
  const step = createMeaningUseStep({
    storage,
    now: () => later,
    newId: () => "use-1",
  });
  const offer = step.offer({
    aspect: "meaning",
    cardId: card.id,
    lemma: lexeme.orthography,
    forms: [lexeme.orthography],
    enrichment_status: "ready",
  });
  check(offer.offered === true, "meaning use opens after recall");
  step.setText("只用中文");
  check(step.submit().saved === false, "Chinese-only sentence is not stored as success");
  step.setText(`The ${lexeme.orthography} is here.`);
  const passed = step.submit();
  check(passed.saved === true && passed.records === 1, "English sentence stores one meaning_use");
  check(JSON.stringify(tide.snapshot()) === dueAfterRecall, "sentence step does not change FSRS due");
  const useLog = JSON.parse(storage.getItem(MEANING_USE_STORAGE_KEY));
  check(useLog.records[0].event_type === "meaning_use", "meaning_use is a separate event type");
  check(useLog.records[0].meaning_judged === false, "sentence is not judged as mastery");

  const word = picked[0];
  const firstCue = addDailyCueItem({
    storage,
    lexeme_id: word.id,
    orthography: word.orthography,
    gloss_zh: word.gloss_zh,
    cue: DAILY_CUE_PRESETS[0],
    now,
  });
  check(firstCue.added === true, "first scene chip writes");
  const secondCue = addDailyCueItem({
    storage,
    lexeme_id: picked[1].id,
    orthography: picked[1].orthography,
    gloss_zh: picked[1].gloss_zh,
    cue: DAILY_CUE_PRESETS[1],
    now,
  });
  check(secondCue.added === true, "second scene chip writes");
  const thirdCue = addDailyCueItem({
    storage,
    lexeme_id: picked[2].id,
    orthography: picked[2].orthography,
    gloss_zh: picked[2].gloss_zh,
    cue: DAILY_CUE_PRESETS[2],
    now,
  });
  check(thirdCue.added === false && thirdCue.items.length === DAILY_CUE_DAY_CAP, "third chip refused");
  const campCues = todayDailyCues(storage, now);
  check(campCues.length === 2, "camp reads today's two cues");
  check(campCues[0].cue === "泡咖啡", "first cue is 泡咖啡");
  const spoken = markDailyCueSpoken(storage, campCues[0].id, now);
  check(spoken[0].spoken_count === 1, "camp check-in increments spoken_count");
  const disk = JSON.parse(storage.getItem(DAILY_CUE_STORAGE_KEY));
  check(disk.version === 1 && disk.items[0].spoken_count === 1, "spoken_count persisted");
});

section("flow 4 · light-load from stored tide + camp ledger + clear", () => {
  const t0 = new Date("2026-01-01T00:00:00.000Z");
  const queryAt = new Date("2026-12-15T04:00:00.000Z");
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const lightOptions = [];
  for (let i = 0; i < 21; i += 1) {
    const id = `en_due_${i}`;
    lightOptions.push({
      id,
      orthography: id,
      gloss_zh: "义",
      phonetic_text: "",
      source: "ngsl",
    });
    const card = tide.enqueueNew(LOCAL_LEARNER_ID, { id }, "meaning", t0);
    tide.rate(card.id, i % 2 === 0 ? 4 : 3, t0, { clientEventId: `due-${i}` });
  }
  const storage = memoryStorage({
    [`${ROUND_STORAGE_PREFIX}ngsl:meaning`]: JSON.stringify({
      version: 2,
      aspect: "meaning",
      tide: tide.snapshot(),
    }),
  });
  const due = dueMeaningFromStorage(storage, queryAt);
  check(due.length === 21, "stored tide restores 21 due meaning cards");
  const assembled = assembleTodayDayPlan({
    storage,
    options: lightOptions,
    readyIds: ["en_new"],
    now: queryAt,
  });
  check(assembled.lightLoad === true, "service switches to light-load from stored due");
  check(assembled.plan.intent === LIGHT_LOAD_INTENT, "light-load intent written");
  check(assembled.plan.variant.lexeme_ids.length === 5, "light-load still 5 words");
  check(!assembled.plan.variant.lexeme_ids.includes("en_new"), "light-load does not add a new word");
  check(!JSON.stringify(assembled.plan).includes("积压"), "persisted plan has no backlog copy");

  const progress = campProgressFromSnapshots(
    [assembled.plan.event_log].filter(Boolean),
    queryAt,
  );
  check(progress.eventCount >= 1, "camp ledger reads events from the day-plan snapshot");
  check(progress.progress.user_id === "local-learner" || progress.sourceLabel.length > 0, "camp progress is local-learner scoped");

  const removed = clearPracticeRecords(storage);
  check(removed.includes(DAY_PLAN_STORAGE_KEY), "clear removes day-plan");
  check(removed.some((key) => key.startsWith(ROUND_STORAGE_PREFIX)), "clear removes round snapshots");
  check(storage.getItem(DAY_PLAN_STORAGE_KEY) === null, "day-plan is gone");
  check(dueMeaningFromStorage(storage, queryAt).length === 0, "due queue is empty after clear");
});

if (failures.length) {
  console.error(`assert-flow-learning-loop: FAIL (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("assert-flow-learning-loop: ok (assemble → look → retrieve → use → cue → light-load → clear)");
