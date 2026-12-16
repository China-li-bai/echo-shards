/**
 * Service-layer situations for the main learner loop (not the happy path only).
 * Run: node --import tsx scripts/assert-flow-learning-situations.mjs
 */
import { readFileSync } from "node:fs";
import {
  AgentEventLog,
  ForgeSmith,
  TideScheduler,
  TideSteward,
  assistGrade,
  checkMeaningUse,
  dayIdShanghai,
  openAspectRound,
  parseSeedLexemes,
} from "../packages/core/src/index.ts";
import {
  DAY_PLAN_STORAGE_KEY,
  ROUND_STORAGE_PREFIX,
} from "../apps/web/src/lib/camp-progress-local.ts";
import {
  LIGHT_LOAD_DUE_THRESHOLD,
  LIGHT_LOAD_INTENT,
  assembleTodayDayPlan,
  lookHrefFromIds,
  pickDayLexemeIds,
  readTodayPlan,
  dueMeaningFromStorage,
} from "../apps/web/src/lib/assemble-day-plan.ts";
import {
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

function dueCards(count, stability = 2) {
  return Array.from({ length: count }, (_, i) => ({
    lexeme_id: `en_due_${i}`,
    stability: stability + i / 100,
    due: new Date("2026-12-14T00:00:00.000Z"),
  }));
}

section("empty / corrupt assemble", () => {
  const empty = assembleTodayDayPlan({ storage: memoryStorage(), options: [], readyIds: [], due: [], now });
  check(empty.plan === null && empty.created === false, "no ids → no plan");
  check(empty.lookHref === "/day", "empty assemble sends the learner to /day");

  const corrupt = memoryStorage({ [DAY_PLAN_STORAGE_KEY]: "{not-json" });
  check(readTodayPlan(corrupt, now) === null, "corrupt day-plan is not today's plan");
  const recovered = assembleTodayDayPlan({ storage: corrupt, options, readyIds, due: [], now });
  check(recovered.created === true && recovered.plan?.variant.lexeme_ids.length === 5, "corrupt storage can assemble a new plan");

  const wrongVersion = memoryStorage({
    [DAY_PLAN_STORAGE_KEY]: JSON.stringify({
      version: 2,
      day_id: dayIdShanghai(now),
      variant: { aspect: "meaning", lexeme_ids: ["en_tide"] },
    }),
  });
  check(readTodayPlan(wrongVersion, now) === null, "version 2 is not accepted as v1");
});

section("light-load threshold 20 vs 21", () => {
  const atCap = pickDayLexemeIds({ due: dueCards(LIGHT_LOAD_DUE_THRESHOLD), readyIds: ["en_new"] });
  check(atCap.lightLoad === false, "20 due is not light-load");
  check(atCap.ids.includes("en_new") || atCap.ids.length === 5, "at 20, new ready words may still fill");

  const over = pickDayLexemeIds({ due: dueCards(LIGHT_LOAD_DUE_THRESHOLD + 1), readyIds: ["en_new"] });
  check(over.lightLoad === true, "21 due is light-load");
  check(!over.ids.includes("en_new"), "light-load drops the new word");
  check(over.ids.length === 5, "light-load still picks 5");

  const mixed = pickDayLexemeIds({
    due: dueCards(2),
    readyIds,
  });
  check(mixed.lightLoad === false, "two due cards stay on the default path");
  check(mixed.ids.length === 5, "due plus ready fills to 5");
});

section("look href encoding + form round ignored by due queue", () => {
  const href = lookHrefFromIds(["en_tide", "en_echo"]);
  check(href.includes("ids="), "look href has ids");
  check(decodeURIComponent(href).includes("en_tide,en_echo"), "comma-separated ids survive encoding");
  check(href.includes("aspect=meaning") && href.includes("from=day"), "look href stays meaning from day");

  const storage = memoryStorage({
    [`${ROUND_STORAGE_PREFIX}seed:form`]: JSON.stringify({
      version: 2,
      aspect: "form",
      tide: { cards: [], logs: [] },
    }),
    [`${ROUND_STORAGE_PREFIX}seed:meaning`]: "{bad",
  });
  check(dueMeaningFromStorage(storage, now).length === 0, "form keys and corrupt meaning snapshots are ignored");
});

section("hotkeys stay silent in fields; grades 1 and 4 save once", () => {
  check(sessionHotkeyAction({ key: "1" }) === 1, "1 is Again");
  check(sessionHotkeyAction({ key: "4" }) === 4, "4 is Easy");
  check(gradeFromHotkey("1") === 1 && gradeFromHotkey("4") === 4, "hotkey map covers Again and Easy");
  check(
    sessionHotkeyAction({ key: " ", target: { tagName: "INPUT" } }) === null,
    "Space is silent in an input",
  );

  const storage = memoryStorage();
  const assembled = assembleTodayDayPlan({ storage, options, readyIds, due: [], now });
  const picked = lexemes.filter((row) => assembled.plan.variant.lexeme_ids.includes(row.id));
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const log = new AgentEventLog();
  const opened = openAspectRound({ tide, log, lexemes: picked, aspect: "meaning", now });
  const steward = new TideSteward(tide, log);
  const submitter = createGradeSubmitter({ now: () => later, newId: () => "again-1" });
  const first = opened.items[0];
  submitter.show(first.card_id);
  const again = submitter.submit({
    cardId: first.card_id,
    grade: 1,
    rate: (attempt) =>
      steward.rate(attempt.cardId, attempt.grade, attempt.reviewedAt, {
        client_event_id: attempt.clientEventId,
      }),
    persist: () => {},
  });
  check(again.status === "saved", "Again saves");
  check(tide.getCard(first.card_id).review.reps === 1, "Again still counts as one rep");
  const replay = submitter.submit({
    cardId: first.card_id,
    grade: 4,
    rate: (attempt) =>
      steward.rate(attempt.cardId, attempt.grade, attempt.reviewedAt, {
        client_event_id: attempt.clientEventId,
      }),
    persist: () => {},
  });
  check(replay.status === "already-submitted", "Easy cannot replace an already saved Again");
});

section("meaning-use situations do not schedule", () => {
  const storage = memoryStorage();
  const assembled = assembleTodayDayPlan({ storage, options, readyIds, due: [], now });
  const picked = lexemes.filter((row) => assembled.plan.variant.lexeme_ids.includes(row.id));
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const log = new AgentEventLog();
  const opened = openAspectRound({ tide, log, lexemes: picked, aspect: "meaning", now });
  const steward = new TideSteward(tide, log);
  const card = tide.getCard(opened.batch.card_ids[0]);
  steward.rate(card.id, 3, later, { client_event_id: "recall-sit" });
  const due = JSON.stringify(tide.snapshot());
  const lexeme = picked.find((row) => row.id === card.lexeme_id);

  const tokenOnly = checkMeaningUse({
    lemma: lexeme.orthography,
    sentence: lexeme.orthography,
    enrichment_status: "ready",
  });
  check(tokenOnly.verdict === "basic_fail", "repeating the word is not a sentence");
  const pending = checkMeaningUse({
    lemma: lexeme.orthography,
    sentence: `The ${lexeme.orthography} is here.`,
    enrichment_status: "pending",
  });
  check(pending.verdict === "not_assessable", "pending enrichment is not scored as use");
  const overlong = checkMeaningUse({
    lemma: lexeme.orthography,
    sentence: `${lexeme.orthography} ${"word ".repeat(80)}`,
    enrichment_status: "ready",
  });
  check(overlong.verdict === "not_assessable", "overlong sentence is not assessed");

  const step = createMeaningUseStep({ storage, now: () => later, newId: () => "skip-1" });
  step.offer({
    aspect: "meaning",
    cardId: card.id,
    lemma: lexeme.orthography,
    forms: [lexeme.orthography],
    enrichment_status: "ready",
  });
  const skipped = step.skip();
  check(skipped.saved === true, "skip stores a record");
  const useLog = JSON.parse(storage.getItem(MEANING_USE_STORAGE_KEY));
  check(useLog.records[0].verdict === "skipped", "skip verdict is skipped");
  check(useLog.records[0].meaning_judged === false, "skip does not claim meaning");
  check(JSON.stringify(tide.snapshot()) === due, "skip / fail paths do not change due");
  check(assistGrade("meaning", lexeme.gloss_zh, "wrong") === 1, "wrong gloss suggests Again, not a sentence score");
});

section("cue duplicates, empty input, missing spoken id", () => {
  const storage = memoryStorage();
  const word = lexemes[0];
  const first = addDailyCueItem({
    storage,
    lexeme_id: word.id,
    orthography: word.orthography,
    gloss_zh: word.gloss_zh,
    cue: DAILY_CUE_PRESETS[0],
    now,
  });
  check(first.added === true, "first cue writes");
  const sameScene = addDailyCueItem({
    storage,
    lexeme_id: lexemes[1].id,
    orthography: lexemes[1].orthography,
    gloss_zh: lexemes[1].gloss_zh,
    cue: DAILY_CUE_PRESETS[0],
    now,
  });
  check(sameScene.added === false, "same scene is refused even for another word");
  const blank = addDailyCueItem({
    storage,
    lexeme_id: word.id,
    orthography: word.orthography,
    gloss_zh: word.gloss_zh,
    cue: "   ",
    now,
  });
  check(blank.added === false, "blank cue is refused");
  const missingLexeme = addDailyCueItem({
    storage,
    lexeme_id: "",
    orthography: word.orthography,
    gloss_zh: word.gloss_zh,
    cue: DAILY_CUE_PRESETS[1],
    now,
  });
  check(missingLexeme.added === false, "empty lexeme_id is refused");
  const before = todayDailyCues(storage, now);
  const spoken = markDailyCueSpoken(storage, "no-such-id", now);
  check(spoken.length === before.length, "unknown spoken id does not drop today's cues");
  check(spoken.every((item) => item.spoken_count === 0), "unknown spoken id does not increment");
});

section("clear keeps foreign keys and drops daily-cues", () => {
  const storage = memoryStorage({
    [DAY_PLAN_STORAGE_KEY]: '{"version":1}',
    [DAILY_CUE_STORAGE_KEY]: '{"version":1,"items":[]}',
    [MEANING_USE_STORAGE_KEY]: '{"version":1,"records":[]}',
    "theme": "dark",
  });
  const removed = clearPracticeRecords(storage);
  check(removed.includes(DAILY_CUE_STORAGE_KEY), "clear drops daily-cues");
  check(removed.includes(MEANING_USE_STORAGE_KEY), "clear drops meaning-use");
  check(storage.getItem("theme") === "dark", "non-learner keys stay");
  check(storage.getItem(DAY_PLAN_STORAGE_KEY) === null, "day-plan is gone");
});

section("ForgeSmith lock does not write due", () => {
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const log = new AgentEventLog();
  const opened = openAspectRound({ tide, log, lexemes, aspect: "meaning", now });
  const before = JSON.stringify(tide.snapshot());
  const smith = new ForgeSmith(new AgentEventLog());
  smith.lockAspect("meaning");
  check(JSON.stringify(tide.snapshot()) === before, "locking an aspect does not schedule");
  check(opened.parked_aspects.includes("form"), "form stays parked on a meaning round");
});

if (failures.length) {
  console.error(`assert-flow-learning-situations: FAIL (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  "assert-flow-learning-situations: ok (empty/corrupt, threshold, href, Again, use-skip, cue dup, clear, lock)",
);
