import {
  AgentEventLog,
  CurriculumDirector,
  dayIdShanghai,
  defaultIncludePhonology,
  TideScheduler,
  type PlanVariant,
} from "@echo-shards/core";
import type { DayLexemeOption } from "./content";
import { DAY_PLAN_STORAGE_KEY, ROUND_STORAGE_PREFIX } from "./camp-progress-local";

export interface AcceptedDayPlan {
  version: 1;
  day_id: string;
  intent: string;
  proposal_id: string;
  variant: PlanVariant;
  accepted_at: string;
  event_log: ReturnType<AgentEventLog["snapshot"]>;
}

export const DAY_PLAN_SIZE = 5;
export const LIGHT_LOAD_DUE_THRESHOLD = 20;
export const DEFAULT_DAY_INTENT = "今天先练意思";
export const LIGHT_LOAD_INTENT = "今天轻装复盘";
const DEFAULT_QUEST_ID = "echo-bazaar-info-gap-01";

export interface DueMeaningCard {
  lexeme_id: string;
  stability: number;
  due: Date;
}

export interface AssembleDayPlanResult {
  plan: AcceptedDayPlan | null;
  created: boolean;
  lightLoad: boolean;
  lookHref: string;
}

function uniqueIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function pickDayLexemeIds(input: {
  due: readonly DueMeaningCard[];
  readyIds: readonly string[];
  limit?: number;
  now?: Date;
}): { ids: string[]; lightLoad: boolean } {
  const limit = input.limit ?? DAY_PLAN_SIZE;
  const due = [...input.due];
  const lightLoad = due.length > LIGHT_LOAD_DUE_THRESHOLD;
  if (lightLoad) {
    due.sort((a, b) => b.stability - a.stability || a.due.getTime() - b.due.getTime());
    return { ids: uniqueIds(due.map((row) => row.lexeme_id)).slice(0, limit), lightLoad: true };
  }
  due.sort((a, b) => a.due.getTime() - b.due.getTime());
  return {
    ids: uniqueIds([...due.map((row) => row.lexeme_id), ...input.readyIds]).slice(0, limit),
    lightLoad: false,
  };
}

export function lookHrefFromIds(
  ids: readonly string[],
  variant?: { id?: string; include_quest?: boolean; quest_id?: string | null },
): string {
  const params = new URLSearchParams({
    aspect: "meaning",
    from: "day",
    ids: ids.join(","),
  });
  if (variant?.id) params.set("variant", variant.id);
  if (variant?.include_quest && variant.quest_id) params.set("quest", variant.quest_id);
  return `/look?${params.toString()}`;
}

export function readTodayPlan(storage: Storage, now: Date = new Date()): AcceptedDayPlan | null {
  try {
    const raw = storage.getItem(DAY_PLAN_STORAGE_KEY);
    if (!raw) return null;
    const plan = JSON.parse(raw) as AcceptedDayPlan;
    if (plan.version !== 1 || plan.day_id !== dayIdShanghai(now)) return null;
    if (!plan.variant?.lexeme_ids?.length) return null;
    return plan;
  } catch {
    return null;
  }
}

export function dueMeaningFromStorage(storage: Storage, now: Date = new Date()): DueMeaningCard[] {
  const byLexeme = new Map<string, DueMeaningCard>();
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(ROUND_STORAGE_PREFIX) || !key.endsWith(":meaning")) continue;
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { version?: number; tide?: { cards?: unknown[]; logs?: unknown[] } };
      if (parsed.version !== 2 || !parsed.tide) continue;
      const tide = new TideScheduler({ requestRetention: 0.9 });
      tide.restore(parsed.tide as { cards: never[]; logs: never[] }, now);
      for (const card of tide.getDue(now, "meaning")) {
        const current = byLexeme.get(card.lexeme_id);
        if (!current || card.review.stability > current.stability) {
          byLexeme.set(card.lexeme_id, {
            lexeme_id: card.lexeme_id,
            stability: card.review.stability,
            due: card.review.due,
          });
        }
      }
    } catch {
      /* skip a corrupt round; camp still has to open */
    }
  }
  return [...byLexeme.values()];
}

function persistNewPlan(input: {
  storage: Storage;
  lexemeIds: string[];
  options: readonly DayLexemeOption[];
  now: Date;
  intent: string;
}): AcceptedDayPlan {
  const log = new AgentEventLog();
  const director = new CurriculumDirector(log);
  const phoneticReady = input.options
    .filter((row) => input.lexemeIds.includes(row.id))
    .every((row) => Boolean(row.phonetic_text?.trim()));
  const proposal = director.proposeDayPlan({
    lexemeIds: input.lexemeIds,
    intent: input.intent,
    questId: DEFAULT_QUEST_ID,
    includePhonology: defaultIncludePhonology() && phoneticReady,
    now: input.now,
  });
  const preferred =
    proposal.variants.find((row) => row.id === "v-meaning") ??
    proposal.variants.find((row) => row.aspect === "meaning") ??
    proposal.variants[0];
  if (!preferred) {
    throw new Error("没有可用提案");
  }
  const variant = director.accept(proposal.id, preferred.id);
  const saved: AcceptedDayPlan = {
    version: 1,
    day_id: proposal.day_id,
    intent: proposal.intent ?? input.intent,
    proposal_id: proposal.id,
    variant,
    accepted_at: input.now.toISOString(),
    event_log: log.snapshot(),
  };
  input.storage.setItem(DAY_PLAN_STORAGE_KEY, JSON.stringify(saved));
  return saved;
}

export function assembleTodayDayPlan(input: {
  storage: Storage;
  options: readonly DayLexemeOption[];
  readyIds: readonly string[];
  due?: readonly DueMeaningCard[];
  now?: Date;
}): AssembleDayPlanResult {
  const now = input.now ?? new Date();
  const existing = readTodayPlan(input.storage, now);
  if (existing) {
    return {
      plan: existing,
      created: false,
      lightLoad: existing.intent === LIGHT_LOAD_INTENT,
      lookHref: lookHrefFromIds(existing.variant.lexeme_ids, existing.variant),
    };
  }
  const due = input.due ?? dueMeaningFromStorage(input.storage, now);
  const picked = pickDayLexemeIds({ due, readyIds: input.readyIds, now });
  if (picked.ids.length === 0) {
    return { plan: null, created: false, lightLoad: false, lookHref: "/day" };
  }
  const plan = persistNewPlan({
    storage: input.storage,
    lexemeIds: picked.ids,
    options: input.options,
    now,
    intent: picked.lightLoad ? LIGHT_LOAD_INTENT : DEFAULT_DAY_INTENT,
  });
  return {
    plan,
    created: true,
    lightLoad: picked.lightLoad,
    lookHref: lookHrefFromIds(plan.variant.lexeme_ids, plan.variant),
  };
}
