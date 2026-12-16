/**
 * Mobile shell: viewport-fit, bottom 3-tab bar, immersive hide, touch targets.
 * Run: node --import tsx scripts/assert-flow-mobile-shell.mjs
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

const layout = read("app/layout.tsx");
const header = read("components/site-header.tsx");
const footer = read("components/site-footer.tsx");
const css = read("app/globals.css");
const campCta = read("components/camp-practice-cta.tsx");
const lookGate = read("components/look-ahead-gate.tsx");
const review = read("components/review-session.tsx");
const chrome = read("components/session-progress-bar.tsx");
const lookPage = read("app/look/page.tsx");

check(layout.includes("viewportFit") && layout.includes('"cover"'), "root viewport-fit=cover");
check(layout.includes("device-width"), "root width=device-width");
check(layout.includes("themeColor"), "status bar theme color");

check(header.includes('label: "营地"') && header.includes('label: "日课"') && header.includes('label: "市集"'), "bottom bar keeps 营地 / 日课 / 市集");
check(header.includes("lg:hidden"), "bottom bar is phone/tablet only");
check(header.includes("工坊") && header.includes("hidden lg:block"), "workshop stays off the phone header");
check(header.includes("hidden") && header.includes("lg:flex"), "top capsules hide on small screens");
check(header.includes("min-h-12"), "bottom tabs meet 44px touch height");
check(header.includes("safe-area-inset-bottom"), "bottom bar uses safe-area");
check(header.includes("safe-area-inset-top"), "top bar uses safe-area");
check(header.includes("练完一轮再来"), "locked 市集 still uses 练完一轮再来");
check(header.includes('aria-disabled="true"'), "locked nav stays aria-disabled");
check(
  header.includes("/look") && (header.includes("immersive") || header.includes("return null")),
  "site-header hides chrome on /look",
);
check(header.includes('dataset.shell') || header.includes("data-shell"), "immersive sets body shell flag");

check(footer.includes("usePathname"), "footer follows the same immersive path");
check(footer.includes("/look") && footer.includes("return null"), "footer hides in the learning stream");

check(css.includes("100dvh"), "body uses dynamic viewport height");
check(css.includes("safe-area-inset-left"), "body pads notch sides");
check(css.includes("data-shell") && css.includes("#main"), "camp shell leaves room for the bottom bar");

check(campCta.includes("w-full") && campCta.includes("开始今天的练习"), "camp CTA is full-width on a phone");
check(lookGate.includes("ImmersiveSessionChrome"), "look uses the sticky session chrome");
check(review.includes("ImmersiveSessionChrome"), "review uses the sticky session chrome");
check(chrome.includes("退出"), "session chrome keeps 退出");
check(lookPage.includes("safe-area-inset-bottom"), "look page clears the home indicator");

if (errors.length) {
  console.error("assert-flow-mobile-shell: FAIL");
  for (const error of errors) console.error(" ", error);
  process.exit(1);
}

console.log("assert-flow-mobile-shell: ok (viewport, bottom 3-tab, immersive hide, touch)");
