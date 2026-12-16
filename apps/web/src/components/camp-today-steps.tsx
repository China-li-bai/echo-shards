"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { hasFirstMeaningSuccess } from "@/lib/learner-practice-local";
import {
  type DailyCueItem,
  markDailyCueSpoken,
  todayDailyCues,
} from "@/lib/daily-cues";
import { Button } from "@/components/ui/button";

export interface CampStep {
  n: string;
  href: string;
  title: string;
  hint: string;
  icon: string;
  /** When true, gated until hasFirstMeaningSuccess (PR7). */
  requiresFirstSuccess?: boolean;
}

/**
 * Camp「今日步骤」次文链接：潮汐 / 市集在首成功前灰态不可点（合签旁注）。
 * 与顶栏同一判据，避免只改 header 漏主链旁入口。
 */
export function CampTodaySteps({ steps }: { steps: readonly CampStep[] }) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [cues, setCues] = useState<DailyCueItem[]>([]);

  useEffect(() => {
    setUnlocked(hasFirstMeaningSuccess());
    if (typeof localStorage === "undefined") return;
    setCues(todayDailyCues(localStorage));
  }, []);

  function markSpoken(id: string) {
    if (typeof localStorage === "undefined") return;
    setCues(markDailyCueSpoken(localStorage, id));
  }

  const open = unlocked === true;

  return (
    <div className="flex flex-col gap-3.5">
      <ol
        className="grid gap-2 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-2 sm:grid-cols-3"
        aria-label="今日步骤（次要）"
      >
        {steps.map((step) => {
          const locked = Boolean(step.requiresFirstSuccess) && !open;
          if (locked) {
            return (
              <li key={step.n}>
                <span
                  className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-xs text-muted-foreground/55"
                  aria-disabled="true"
                  title="练完一轮再来"
                >
                  <span
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground/60"
                    aria-hidden
                  >
                    {step.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {step.n} · {step.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-muted-foreground/60">
                      练完一轮再来
                    </span>
                  </span>
                </span>
              </li>
            );
          }
          return (
            <li key={step.n}>
              <Link
                href={step.href}
                className="flex items-center gap-3 rounded-xl bg-card/85 px-3 py-2.5 text-xs text-foreground shadow-[0_1px_2px_rgba(0,32,32,0.03)] transition-colors hover:bg-secondary/55"
              >
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
                  aria-hidden
                >
                  {step.icon}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {step.n} · {step.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                    {step.requiresFirstSuccess && open && step.title === "市集"
                      ? "意思练过一轮，可以来市集试试。"
                      : step.hint}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      {cues.length > 0 ? (
        <div className="rounded-2xl bg-[var(--md-sys-color-primary-container)]/45 px-4 py-3">
          <p className="text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
            今日日常触发 · 看到就开口
          </p>
          <ul className="mt-2.5 flex flex-col gap-2">
            {cues.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground"
              >
                <span>
                  当 <strong>{item.cue}</strong> → 用 <strong>{item.orthography}</strong>
                  {item.gloss_zh ? `（${item.gloss_zh.split("；")[0]}）` : ""} 说一句
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => markSpoken(item.id)}
                >
                  刚说了一句{item.spoken_count > 0 ? ` (${item.spoken_count})` : ""}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
