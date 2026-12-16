/**
 * P0-D: /review three beats + daily cue chips (cap 1–2).
 * Run: node --import tsx scripts/assert-flow-review-beats.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dayIdShanghai } from "../packages/core/src/index.ts";
import { sessionStageForPhase } from "../apps/web/src/lib/use-session-hotkeys.ts";
import {
  DAILY_CUE_DAY_CAP,
  DAILY_CUE_PRESETS,
  DAILY_CUE_STORAGE_KEY,
  addDailyCueItem,
  todayDailyCues,
} from "../apps/web/src/lib/daily-cues.ts";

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

section("progress stage maps review phases", () => {
  check(sessionStageForPhase("answer") === 2, "answer is 提取");
  check(sessionStageForPhase("grade") === 2, "grade is still 提取");
  check(sessionStageForPhase("use") === 3, "use is 激活");
  check(sessionStageForPhase("summary") === 4, "summary is 锚定");
});

section("daily cue presets and cap", () => {
  check(DAILY_CUE_PRESETS.join() === "泡咖啡,等电梯,通勤,睡前", "four scene chips");
  check(DAILY_CUE_DAY_CAP === 2, "cap is 2");
  check(DAILY_CUE_STORAGE_KEY === "echo-shards.daily-cues.v1", "storage key");
  const storage = memoryStorage();
  const now = new Date("2026-12-15T04:00:00.000Z");
  const first = addDailyCueItem({
    storage,
    lexeme_id: "en_actually",
    orthography: "actually",
    gloss_zh: "实际上",
    cue: "泡咖啡",
    now,
  });
  check(first.added === true && first.items.length === 1, "first cue writes");
  const second = addDailyCueItem({
    storage,
    lexeme_id: "en_easy",
    orthography: "easy",
    gloss_zh: "容易",
    cue: "等电梯",
    now,
  });
  check(second.added === true && second.items.length === 2, "second cue writes");
  const third = addDailyCueItem({
    storage,
    lexeme_id: "en_pretty",
    orthography: "pretty",
    gloss_zh: "相当",
    cue: "通勤",
    now,
  });
  check(third.added === false && third.items.length === 2, "third cue is refused");
  const stored = JSON.parse(storage.getItem(DAILY_CUE_STORAGE_KEY));
  check(stored.version === 1 && stored.items.length === 2, "disk keeps two items");
  check(todayDailyCues(storage, now).every((item) => item.day_id === dayIdShanghai(now)), "items are today");
});

section("review source contracts", () => {
  const review = read("components/review-session.tsx");
  const campSteps = read("components/camp-today-steps.tsx");
  check(
    review.includes("SessionProgressBar") || review.includes("ImmersiveSessionChrome"),
    "review mounts SessionProgressBar",
  );
  check(review.includes("sessionStageForPhase"), "review maps phase to stage");
  check(review.includes("useSessionHotkeys"), "review uses session hotkeys");
  check(review.includes("用这个词写一句"), "sentence prompt stays");
  check(review.includes("新词 · 第一次练"), "first-practice badge stays");
  check(review.includes('"再练"'), "return badge stays");
  check(review.includes("去练意思"), "lock CTA stays");
  check(!/prompt\.cefr\s*\?/.test(review) && !/\{prompt\.cefr\}/.test(review), "no CEFR on default card");
  check(!review.includes("getUserMedia"), "review has no microphone");
  check(review.includes("DAILY_CUE_PRESETS"), "review renders DAILY_CUE_PRESETS chips");
  check(review.includes("DAILY_CUE_DAY_CAP") || review.includes("addDailyCueItem"), "review uses capped cue helper");
  check(review.includes("回营地"), "summary can return to camp");
  check(campSteps.includes("DAILY_CUE_STORAGE_KEY") || campSteps.includes("daily-cues"), "camp reads daily cues");
  check(campSteps.includes("刚说了一句"), "camp still has spoken check-in");
});

if (failures.length) {
  console.error(`assert-flow-review-beats: FAIL (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("assert-flow-review-beats: ok (stages, cue cap, review copy)");
