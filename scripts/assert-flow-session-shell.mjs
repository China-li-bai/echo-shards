/**
 * P0-A: shared session progress bar + hotkeys.
 * Runtime checks sessionHotkeyAction; source contracts lock learner copy.
 * Run: node --import tsx scripts/assert-flow-session-shell.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  SESSION_STAGE_LABELS,
  sessionHotkeyAction,
} from "../apps/web/src/lib/use-session-hotkeys.ts";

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

function keyEvent(key, extra = {}) {
  return { key, ...extra };
}

section("hotkeys: space, enter, grades", () => {
  check(sessionHotkeyAction(keyEvent(" ")) === "space", "Space maps to space");
  check(sessionHotkeyAction(keyEvent("Spacebar")) === "space", "legacy Spacebar maps to space");
  check(sessionHotkeyAction(keyEvent("Enter")) === "enter", "Enter maps to enter");
  check(sessionHotkeyAction(keyEvent("1")) === 1, "1 maps to grade 1");
  check(sessionHotkeyAction(keyEvent("2")) === 2, "2 maps to grade 2");
  check(sessionHotkeyAction(keyEvent("3")) === 3, "3 maps to grade 3");
  check(sessionHotkeyAction(keyEvent("4")) === 4, "4 maps to grade 4");
  check(sessionHotkeyAction(keyEvent("0")) === null, "0 is ignored");
  check(sessionHotkeyAction(keyEvent("5")) === null, "5 is ignored");
  check(sessionHotkeyAction(keyEvent("a")) === null, "letter keys are ignored");
  check(sessionHotkeyAction(keyEvent("Escape")) === null, "Escape is ignored");
});

section("hotkeys: typing targets silence Space and grades, keep Enter", () => {
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
    check(
      sessionHotkeyAction(keyEvent(" ", { target: { tagName } })) === null,
      `Space in ${tagName} is ignored`,
    );
    check(
      sessionHotkeyAction(keyEvent("3", { target: { tagName } })) === null,
      `grade 3 in ${tagName} is ignored`,
    );
    check(
      sessionHotkeyAction(keyEvent("Enter", { target: { tagName } })) === "enter",
      `Enter in ${tagName} still submits`,
    );
  }
  check(
    sessionHotkeyAction(keyEvent(" ", { target: { tagName: "DIV", isContentEditable: true } })) ===
      null,
    "Space in contenteditable is ignored",
  );
  check(
    sessionHotkeyAction(keyEvent("2", { target: { tagName: "DIV", isContentEditable: true } })) ===
      null,
    "grade in contenteditable is ignored",
  );
  check(
    sessionHotkeyAction(keyEvent("Enter", { target: { tagName: "DIV", isContentEditable: true } })) ===
      "enter",
    "Enter in contenteditable still submits",
  );
  check(
    sessionHotkeyAction(keyEvent(" ", { target: { tagName: "BUTTON" } })) === "space",
    "Space on a button still maps to space",
  );
});

section("hotkeys: modifier keys are ignored", () => {
  check(sessionHotkeyAction(keyEvent(" ", { ctrlKey: true })) === null, "Ctrl+Space is ignored");
  check(sessionHotkeyAction(keyEvent("Enter", { metaKey: true })) === null, "Meta+Enter is ignored");
  check(sessionHotkeyAction(keyEvent("3", { altKey: true })) === null, "Alt+3 is ignored");
  check(sessionHotkeyAction(keyEvent("1", { shiftKey: true })) === 1, "Shift+1 still grades (no modifier lock)");
});

section("stage labels are learner copy", () => {
  check(SESSION_STAGE_LABELS[1] === "初遇", "stage 1 is 初遇");
  check(SESSION_STAGE_LABELS[2] === "提取", "stage 2 is 提取");
  check(SESSION_STAGE_LABELS[3] === "激活", "stage 3 is 激活");
  check(SESSION_STAGE_LABELS[4] === "锚定", "stage 4 is 锚定");
  check(Object.keys(SESSION_STAGE_LABELS).length === 4, "exactly four stages");
});

section("source contracts", () => {
  const barPath = join(webSrc, "components/session-progress-bar.tsx");
  const hookPath = join(webSrc, "lib/use-session-hotkeys.ts");
  check(existsSync(barPath), "session-progress-bar.tsx exists");
  check(existsSync(hookPath), "use-session-hotkeys.ts exists");
  if (!existsSync(barPath) || !existsSync(hookPath)) return;

  const bar = read("components/session-progress-bar.tsx");
  const hook = read("lib/use-session-hotkeys.ts");

  check(bar.includes("SessionProgressBar"), "progress bar exports SessionProgressBar");
  check(bar.includes("stage"), "progress bar accepts stage");
  check(bar.includes("current") && bar.includes("total"), "progress bar accepts current/total");
  check(bar.includes("SESSION_STAGE_LABELS"), "progress bar renders SESSION_STAGE_LABELS");
  for (const label of ["初遇", "提取", "激活", "锚定"]) {
    check(hook.includes(label), `hotkeys module owns learner label 「${label}」`);
  }
  check(/\d+\s*\/\s*\{?total|current\s*\/\s*total|\{current\}.*\{total\}/.test(bar), "progress bar shows current / total");

  const jargon = ["FSRS", "TOPRA", "CEFR", "getUserMedia", "aspect"];
  for (const word of jargon) {
    check(!bar.includes(word), `progress bar must not show ${word}`);
    check(!hook.includes(word), `hotkeys must not mention ${word}`);
  }

  check(hook.includes("export function sessionHotkeyAction"), "hook file exports sessionHotkeyAction");
  check(hook.includes("export function useSessionHotkeys"), "hook file exports useSessionHotkeys");
  check(hook.includes("keydown"), "hook listens to keydown");
  check(hook.includes("preventDefault"), "hook prevents default for mapped keys");
  check(
    hook.includes("INPUT") && hook.includes("TEXTAREA"),
    "hook silences shortcuts inside INPUT/TEXTAREA",
  );
});

if (failures.length > 0) {
  console.error(`assert-flow-session-shell: FAIL (${failures.length})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("assert-flow-session-shell: ok (hotkeys + progress bar copy)");
