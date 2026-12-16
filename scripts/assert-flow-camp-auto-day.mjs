/**
 * P0-B: camp CTA auto-assembles echo-shards.day-plan.v1 and goes to /look.
 * Run: node --import tsx scripts/assert-flow-camp-auto-day.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dayIdShanghai, LOCAL_LEARNER_ID, TideScheduler } from "../packages/core/src/index.ts";
import { DAY_PLAN_STORAGE_KEY } from "../apps/web/src/lib/camp-progress-local.ts";
import {
  DEFAULT_DAY_INTENT,
  LIGHT_LOAD_DUE_THRESHOLD,
  LIGHT_LOAD_INTENT,
  assembleTodayDayPlan,
  dueMeaningFromStorage,
  lookHrefFromIds,
  pickDayLexemeIds,
} from "../apps/web/src/lib/assemble-day-plan.ts";

const webSrc = new URL("../apps/web/src", import.meta.url).pathname;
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

function read(rel) {
  return readFileSync(join(webSrc, rel), "utf8");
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

function option(id) {
  return {
    id,
    orthography: id.replace("en_", ""),
    gloss_zh: "义",
    phonetic_text: "",
    source: "ngsl",
  };
}

const readyIds = ["en_a", "en_b", "en_c", "en_d", "en_e", "en_f", "en_g"];
const options = readyIds.map(option);

section("pick: ready words fill to 5", () => {
  const picked = pickDayLexemeIds({ due: [], readyIds });
  check(picked.ids.join() === "en_a,en_b,en_c,en_d,en_e", "fills 5 ready words in order");
  check(picked.lightLoad === false, "no due backlog is not light-load");
  check(picked.ids.length === 5, "default size is 5");
});

section("pick: due cards come first, then ready fill", () => {
  const now = new Date("2026-12-15T00:00:00.000Z");
  const picked = pickDayLexemeIds({
    due: [
      { lexeme_id: "en_due_2", stability: 1, due: new Date("2026-12-14T12:00:00.000Z") },
      { lexeme_id: "en_due_1", stability: 1, due: new Date("2026-12-13T12:00:00.000Z") },
    ],
    readyIds,
    now,
  });
  check(picked.ids[0] === "en_due_1", "earliest due is first");
  check(picked.ids[1] === "en_due_2", "later due is second");
  check(picked.ids.slice(2).join() === "en_a,en_b,en_c", "ready words fill the rest");
  check(picked.lightLoad === false, "2 due cards is not light-load");
});

section("pick: backlog over 20 takes the 5 easiest due words", () => {
  const due = [];
  for (let i = 0; i < 21; i += 1) {
    due.push({
      lexeme_id: `en_back_${i}`,
      stability: i,
      due: new Date(Date.UTC(2026, 0, 1, i)),
    });
  }
  const picked = pickDayLexemeIds({ due, readyIds: ["en_new"] });
  check(picked.lightLoad === true, "21 due cards trip light-load");
  check(picked.ids.length === 5, "light-load still caps at 5");
  check(
    picked.ids.join() === "en_back_20,en_back_19,en_back_18,en_back_17,en_back_16",
    "light-load prefers highest stability",
  );
  check(!picked.ids.includes("en_new"), "light-load does not add new words");
  check(LIGHT_LOAD_DUE_THRESHOLD === 20, "threshold stays 20");
});

section("assemble: writes today's meaning plan and look href", () => {
  const storage = memoryStorage();
  const result = assembleTodayDayPlan({
    storage,
    options,
    readyIds,
    due: [],
    now: new Date("2026-12-15T04:00:00.000Z"),
  });
  check(result.created === true, "cold start creates a plan");
  check(result.plan?.version === 1, "plan version is 1");
  check(result.plan?.day_id === dayIdShanghai(new Date("2026-12-15T04:00:00.000Z")), "plan uses Shanghai day");
  check(result.plan?.variant.aspect === "meaning", "auto plan is meaning");
  check(result.plan?.variant.lexeme_ids.length === 5, "auto plan has 5 ids");
  check(result.plan?.intent === DEFAULT_DAY_INTENT, "default intent is 今天先练意思");
  const stored = JSON.parse(storage.getItem(DAY_PLAN_STORAGE_KEY));
  check(stored.proposal_id === result.plan.proposal_id, "plan is persisted");
  const href = decodeURIComponent(result.lookHref);
  check(href.startsWith("/look?"), "href is /look");
  check(href.includes("aspect=meaning"), "href keeps aspect=meaning");
  check(href.includes("from=day"), "href uses from=day");
  check(href.includes("ids=en_a,en_b,en_c,en_d,en_e"), "href lists assembled ids");
});

section("assemble: does not overwrite today's plan", () => {
  const storage = memoryStorage();
  const first = assembleTodayDayPlan({ storage, options, readyIds, due: [] });
  const second = assembleTodayDayPlan({
    storage,
    options,
    readyIds: ["en_z"],
    due: [],
  });
  check(second.created === false, "second click does not create");
  check(second.plan.proposal_id === first.plan.proposal_id, "same proposal is reused");
  check(second.plan.variant.lexeme_ids.join() === first.plan.variant.lexeme_ids.join(), "ids stay");
});

section("assemble: empty pool writes nothing", () => {
  const storage = memoryStorage();
  const result = assembleTodayDayPlan({ storage, options: [], readyIds: [], due: [] });
  check(result.created === false && result.plan === null, "no plan when no words");
  check(storage.getItem(DAY_PLAN_STORAGE_KEY) === null, "empty pool does not write");
  check(result.lookHref === "/day", "empty pool falls back to /day");
});

section("assemble: light-load intent, no backlog copy", () => {
  const due = [];
  for (let i = 0; i < 21; i += 1) {
    due.push({
      lexeme_id: `en_x${i}`,
      stability: i,
      due: new Date("2026-01-01T00:00:00.000Z"),
    });
  }
  const lightOptions = due.map((row) => option(row.lexeme_id));
  const storage = memoryStorage();
  const result = assembleTodayDayPlan({
    storage,
    options: lightOptions,
    readyIds: ["en_new"],
    due,
  });
  check(result.lightLoad === true, "assemble reports light-load");
  check(result.plan?.intent === LIGHT_LOAD_INTENT, "light-load uses 轻装 intent");
  check(result.plan?.variant.lexeme_ids.length === 5, "light-load still 5 words");
  check(!JSON.stringify(result.plan).includes("积压"), "stored plan has no 积压");
});

section("dueMeaningFromStorage reads meaning round snapshots", () => {
  const t0 = new Date("2026-01-01T00:00:00.000Z");
  const now = new Date("2026-12-15T00:00:00.000Z");
  const tide = new TideScheduler({ requestRetention: 0.9 });
  const ids = [];
  for (let i = 0; i < 3; i += 1) {
    const card = tide.enqueueNew(LOCAL_LEARNER_ID, { id: `en_mem_${i}` }, "meaning", t0);
    tide.rate(card.id, 3, t0, { clientEventId: `mem-${i}` });
    ids.push(card.lexeme_id);
  }
  const storage = memoryStorage({
    "echo-shards.round.v2:ngsl:meaning": JSON.stringify({
      version: 2,
      aspect: "meaning",
      tide: tide.snapshot(),
    }),
  });
  const due = dueMeaningFromStorage(storage, now);
  check(due.length === 3, "three due meaning cards come back");
  check(
    ids.every((id) => due.some((row) => row.lexeme_id === id)),
    "lexeme ids match the stored cards",
  );
});

section("lookHrefFromIds shape", () => {
  const href = lookHrefFromIds(["en_a", "en_b"]);
  check(href === "/look?aspect=meaning&from=day&ids=en_a%2Cen_b" || href.includes("ids=en_a,en_b"), "ids land on /look");
  check(href.includes("from=day"), "from=day");
  check(href.includes("aspect=meaning"), "aspect=meaning");
});

section("camp source contracts", () => {
  const cta = read("components/camp-practice-cta.tsx");
  const page = read("app/page.tsx");
  const assemble = read("lib/assemble-day-plan.ts");

  check(cta.includes("开始今天的练习"), "primary CTA copy stays");
  check(cta.includes("先认识几个词，再试着记起来。"), "lesson-first subtitle stays");
  check(cta.includes("练完一轮再来"), "locked bazaar note stays");
  check(cta.includes("换一批词"), "secondary entry is 换一批词");
  check(cta.includes('href="/day"') || cta.includes('href={"/day"}'), "换一批词 goes to /day");
  check(cta.includes("assembleTodayDayPlan"), "CTA calls assembleTodayDayPlan");
  check(!cta.includes("积压"), "CTA has no 积压");
  check(!page.includes("积压"), "camp page has no 积压");
  check(page.includes("CampPracticeCta"), "camp page still hosts the CTA");
  check(page.includes("getDayLexemeOptions"), "camp page passes ready word options");
  check(assemble.includes("echo-shards.day-plan.v1") || assemble.includes("DAY_PLAN_STORAGE_KEY"), "assemble writes day-plan key");
  check(!assemble.includes("getUserMedia"), "assemble has no microphone");
});

if (failures.length > 0) {
  console.error(`assert-flow-camp-auto-day: FAIL (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("assert-flow-camp-auto-day: ok (auto day-plan, light-load, camp CTA)");
