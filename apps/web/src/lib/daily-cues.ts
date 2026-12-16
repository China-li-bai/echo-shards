import { dayIdShanghai } from "@echo-shards/core";

export const DAILY_CUE_STORAGE_KEY = "echo-shards.daily-cues.v1";
export const DAILY_CUE_DAY_CAP = 2;
export const DAILY_CUE_PRESETS = ["泡咖啡", "等电梯", "通勤", "睡前"] as const;

export interface DailyCueItem {
  id: string;
  day_id: string;
  lexeme_id: string;
  orthography: string;
  gloss_zh: string;
  cue: string;
  spoken_count: number;
}

export function loadDailyCues(storage: Storage): DailyCueItem[] {
  try {
    const raw = storage.getItem(DAILY_CUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { version?: number; items?: DailyCueItem[] };
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

export function saveDailyCues(storage: Storage, items: DailyCueItem[]): void {
  storage.setItem(DAILY_CUE_STORAGE_KEY, JSON.stringify({ version: 1, items }));
}

export function todayDailyCues(storage: Storage, now: Date = new Date()): DailyCueItem[] {
  const today = dayIdShanghai(now);
  return loadDailyCues(storage).filter((item) => item.day_id === today);
}

export function addDailyCueItem(input: {
  storage: Storage;
  lexeme_id: string;
  orthography: string;
  gloss_zh: string;
  cue: string;
  now?: Date;
}): { items: DailyCueItem[]; added: boolean } {
  const now = input.now ?? new Date();
  const today = dayIdShanghai(now);
  const cue = input.cue.trim();
  if (!cue || !input.lexeme_id) {
    return { items: todayDailyCues(input.storage, now), added: false };
  }
  const others = loadDailyCues(input.storage).filter((item) => item.day_id !== today);
  const todayItems = loadDailyCues(input.storage).filter((item) => item.day_id === today);
  if (todayItems.length >= DAILY_CUE_DAY_CAP || todayItems.some((item) => item.cue === cue)) {
    return { items: todayItems, added: false };
  }
  const nextItem: DailyCueItem = {
    id: `${today}:${input.lexeme_id}:${todayItems.length}`,
    day_id: today,
    lexeme_id: input.lexeme_id,
    orthography: input.orthography,
    gloss_zh: input.gloss_zh,
    cue,
    spoken_count: 0,
  };
  const todayNext = [...todayItems, nextItem];
  saveDailyCues(input.storage, [...others, ...todayNext]);
  return { items: todayNext, added: true };
}

export function markDailyCueSpoken(
  storage: Storage,
  id: string,
  now: Date = new Date(),
): DailyCueItem[] {
  const today = dayIdShanghai(now);
  const all = loadDailyCues(storage).map((item) =>
    item.id === id ? { ...item, spoken_count: item.spoken_count + 1 } : item,
  );
  saveDailyCues(storage, all);
  return all.filter((item) => item.day_id === today);
}
