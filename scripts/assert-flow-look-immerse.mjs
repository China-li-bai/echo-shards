/**
 * P0-C: /look immersive first meeting — progress stage 1, speech, hotkeys, then /review.
 * Run: node --import tsx scripts/assert-flow-look-immerse.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const webSrc = new URL("../apps/web/src", import.meta.url).pathname;
const errors = [];

function read(rel) {
  return readFileSync(join(webSrc, rel), "utf8");
}

function check(cond, message) {
  if (!cond) errors.push(message);
}

const lookGate = read("components/look-ahead-gate.tsx");
const lookPage = read("app/look/page.tsx");
const header = read("components/site-header.tsx");

check(
  lookGate.includes("SessionProgressBar") || lookGate.includes("ImmersiveSessionChrome"),
  "look-ahead-gate mounts SessionProgressBar",
);
check(/stage=\{1\}/.test(lookGate) || /stage=\{1 /.test(lookGate), "look progress lights stage 1");
check(lookGate.includes("current") && lookGate.includes("total") || lookGate.includes("activeCards.length"), "look progress has current/total");

check(lookGate.includes("speechSynthesis"), "look uses Web Speech API");
check(lookGate.includes("SpeechSynthesisUtterance"), "look builds an utterance");
check(lookGate.includes("播音"), "look has 播音");
check(lookGate.includes("0.8"), "look has 0.8x slow rate");
check(!lookGate.includes("getUserMedia"), "look has no microphone");
check(!lookGate.includes("pronunciationScoreToGrade"), "look does not map speech scores");

check(lookGate.includes("useSessionHotkeys"), "look binds session hotkeys");
check(lookGate.includes("onSpace") && lookGate.includes("onEnter"), "look maps Space replay and Enter next");

check(lookGate.includes("看一眼意思；等下自己想起来。"), "PR6 guide copy stays");
check(lookGate.includes("下一个"), "PR6 下一个 stays");
check(lookGate.includes("看过了，试着写意思"), "PR6 close CTA stays in source");
check(lookGate.includes("已经练过 · 直接回忆"), "PR6 skip stays");
check(lookGate.includes("hasPracticeLogs"), "skip still gates on logs");
check(lookGate.includes("goReview") || lookGate.includes("buildReviewHref"), "last card still enters /review");

check(lookPage.includes("先看一眼"), "look page title stays");
check(lookPage.includes("getLookCards"), "look page still loads cards via getLookCards");

check(
  header.includes("/look") && (header.includes("immersive") || header.includes("return null")),
  "site-header hides chrome on /look",
);

if (errors.length) {
  console.error("assert-flow-look-immerse: FAIL");
  for (const error of errors) console.error(" ", error);
  process.exit(1);
}

console.log("assert-flow-look-immerse: ok (stage 1, speech, hotkeys, PR6 copy, hidden nav)");
