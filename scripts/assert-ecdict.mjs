/**
 * ECDICT remainder import: gloss/IPA come from the dictionary CSV,
 * never from invented Chinese or fake /word/ phonetics. Human rows stay
 * untouched because existing lemmas are skipped.
 *
 * Run: node --import tsx scripts/assert-ecdict.mjs
 */
import {
  enrichmentRowsFromEcdict,
  exampleFromUpstreamEn,
  formatEcdictGloss,
  formatEcdictPhonetic,
} from "./lib/ecdict.ts";

const errors = [];
function check(condition, message) {
  if (!condition) errors.push(message);
}

check(
  formatEcdictGloss("n. 告诉, 吩咐, 讲述\\nvt. 告诉, 说") === "告诉；吩咐；讲述",
  `verb gloss should keep the first three Chinese senses, got ${formatEcdictGloss("n. 告诉, 吩咐, 讲述\\nvt. 告诉, 说")}`,
);
check(
  formatEcdictGloss("n. 苹果\\n[网络] 苹果公司；苹果电脑") === "苹果",
  "web-noise lines must not enter gloss_zh",
);
check(formatEcdictGloss("[网络] 胡德；兜帽") === "", "network-only rows must be empty");
check(formatEcdictPhonetic("tel") === "/tel/", "plain IPA should be wrapped");
check(formatEcdictPhonetic("/ˈæpl/") === "/ˈæpl/", "existing slashes should not double");
check(formatEcdictPhonetic("'єә") === "/'єә/", "ECDICT near-IPA letters must be kept");
check(formatEcdictPhonetic("") === "", "missing IPA must stay empty (no /word/ invention)");
check(formatEcdictPhonetic("???") === "", "non-IPA junk must stay empty");
check(
  exampleFromUpstreamEn("tell", "to give information to someone") ===
    "In daily speech, tell means: to give information to someone.",
  "English example must quote the upstream NGSL definition, not a new sentence",
);

const { rows, skipped } = enrichmentRowsFromEcdict({
  rankedLemmas: ["be", "tell", "ghostword"],
  existingLemmas: new Set(["be"]),
  enDefs: new Map([
    ["tell", "to give information to someone"],
    ["ghostword", "made up"],
  ]),
  dict: new Map([
    ["tell", { word: "tell", phonetic: "tel", translation: "n. 告诉, 讲述" }],
  ]),
});
check(rows.length === 1 && rows[0].lemma === "tell", "only unmatched dictionary hits should merge");
check(rows[0]?.tags.includes("ecdict-mit") === true, "dictionary rows must carry the ECDICT tag");
check(skipped.includes("be") === false, "already-enriched lemmas are skipped, not reported missing");
check(skipped.includes("ghostword") === true, "lemmas missing from ECDICT stay pending");

if (errors.length > 0) {
  console.error(`assert-ecdict: FAIL (${errors.length})`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log("assert-ecdict: ok");
