/**
 * ECDICT (MIT, Linwei) helpers for NGSL remainder import.
 * Parses the upstream CSV; never invents Chinese glosses or IPA.
 */

export type EcdictHit = {
  word: string;
  phonetic: string;
  translation: string;
};

export type EnrichmentRow = {
  lemma: string;
  gloss_zh: string;
  phonetic_text: string;
  example_sentence: string;
  collocations: string[];
  tags: string[];
};

const POS_PREFIX =
  /^(?:[a-z]{1,8}|vt|vi|vbl|prep|conj|pron|aux|abbr|pref|suf|pl|pp|art|num|int)\.\s*/i;
const DOMAIN_TAG = /^\[[^\]]+\]\s*/;
const CJK = /[\u3400-\u9fff]/;
const NOISE_SENSE = /网络|人名|地名|商标|品牌|网址|网站/;

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

export function formatEcdictPhonetic(raw: string): string {
  const inner = raw.trim().replace(/^\/+|\/+$/g, "").replace(/\s+/g, " ");
  if (inner.length < 1 || inner.length > 48) return "";
  // ECDICT mixes IPA with near-IPA letters (e.g. Cyrillic schwa). Require a letter, reject junk.
  if (!/\p{L}/u.test(inner)) return "";
  return `/${inner}/`;
}

export function formatEcdictGloss(translation: string): string {
  const lines = translation
    .replace(/\\n/g, "\n")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const senses: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (line.startsWith("[网络]")) continue;
    let rest = line.replace(DOMAIN_TAG, "").replace(POS_PREFIX, "").trim();
    rest = rest.replace(DOMAIN_TAG, "").replace(POS_PREFIX, "").trim();
    if (!rest || NOISE_SENSE.test(rest) && rest.length > 12) continue;
    for (const piece of rest.split(/[；;，,、/]+/)) {
      const sense = piece
        .replace(/[()（）【】\[\]<>《》]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!CJK.test(sense)) continue;
      if (NOISE_SENSE.test(sense)) continue;
      if (sense.length < 1 || sense.length > 16) continue;
      const key = sense.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      senses.push(sense);
      if (senses.length >= 3) {
        return senses.join("；");
      }
    }
  }
  return senses.join("；");
}

export function exampleFromUpstreamEn(orthography: string, glossEn: string): string {
  const def = glossEn.replace(/\s+/g, " ").replace(/\.+$/, "").trim();
  if (!def) return "";
  return `In daily speech, ${orthography} means: ${def}.`;
}

export function loadEcdictIndex(
  csvText: string,
  wanted: ReadonlySet<string>,
): Map<string, EcdictHit> {
  const dict = new Map<string, EcdictHit>();
  if (wanted.size === 0) return dict;
  const lines = csvText.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line?.trim()) continue;
    const cols = parseCsvLine(line);
    const word = (cols[0] ?? "").trim().toLowerCase();
    if (!word || !wanted.has(word) || dict.has(word)) continue;
    dict.set(word, {
      word,
      phonetic: (cols[1] ?? "").trim(),
      translation: (cols[3] ?? "").trim(),
    });
    if (dict.size === wanted.size) break;
  }
  return dict;
}

export function enrichmentRowsFromEcdict(input: {
  rankedLemmas: readonly string[];
  existingLemmas: ReadonlySet<string>;
  enDefs: ReadonlyMap<string, string>;
  dict: ReadonlyMap<string, EcdictHit>;
}): { rows: EnrichmentRow[]; skipped: string[] } {
  const rows: EnrichmentRow[] = [];
  const skipped: string[] = [];
  for (const rawLemma of input.rankedLemmas) {
    const key = rawLemma.toLowerCase();
    if (input.existingLemmas.has(key)) continue;
    const hit = input.dict.get(key);
    if (!hit) {
      skipped.push(rawLemma);
      continue;
    }
    const gloss_zh = formatEcdictGloss(hit.translation);
    const phonetic_text = formatEcdictPhonetic(hit.phonetic);
    const orth = key === "i" ? "I" : key;
    const example_sentence = exampleFromUpstreamEn(orth, input.enDefs.get(key) ?? "");
    if (!gloss_zh || !phonetic_text || !example_sentence) {
      skipped.push(rawLemma);
      continue;
    }
    rows.push({
      lemma: orth,
      gloss_zh,
      phonetic_text,
      example_sentence,
      collocations: [],
      tags: ["ngsl-s", "spoken-mvp", "ecdict-mit"],
    });
  }
  return { rows, skipped };
}
