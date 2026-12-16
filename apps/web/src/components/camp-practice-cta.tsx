"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DayLexemeOption } from "@/lib/content";
import {
  LIGHT_LOAD_DUE_THRESHOLD,
  assembleTodayDayPlan,
  dueMeaningFromStorage,
} from "@/lib/assemble-day-plan";
import { hasFirstMeaningSuccess } from "@/lib/learner-practice-local";
import { Button } from "@/components/ui/button";

/** Camp primary CTA: one solid button; bazaar gated until first meaning success (PR7). */
export function CampPracticeCta({
  options,
  readyIds,
}: {
  options: DayLexemeOption[];
  readyIds: string[];
}) {
  const router = useRouter();
  /** null = hydration pending; default locked (cold-start safe). */
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [lightLoad, setLightLoad] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setUnlocked(hasFirstMeaningSuccess());
    setLightLoad(dueMeaningFromStorage(localStorage).length > LIGHT_LOAD_DUE_THRESHOLD);
  }, []);

  const bazaarOpen = unlocked === true;

  function startPractice() {
    if (busy) return;
    setBusy(true);
    try {
      const result = assembleTodayDayPlan({
        storage: localStorage,
        options,
        readyIds,
      });
      router.push(result.lookHref);
    } catch {
      router.push("/day");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full shrink-0 flex-col items-stretch gap-2.5 sm:w-auto sm:items-end">
      <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        <Button
          type="button"
          size="lg"
          className="h-12 w-full px-7 text-sm font-semibold shadow-[0_2px_8px_rgba(0,106,106,0.22)] sm:w-auto"
          onClick={startPractice}
          disabled={busy}
        >
          开始今天的练习
        </Button>
        <Link
          href="/day"
          className="inline-flex min-h-11 items-center justify-center rounded-full px-3 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:h-8 sm:min-h-0"
        >
          换一批词
        </Link>
      </div>
      <p className="max-w-[16rem] text-xs text-muted-foreground sm:text-right">
        先认识几个词，再试着记起来。
      </p>
      {lightLoad ? (
        <p className="max-w-[16rem] text-xs text-muted-foreground sm:text-right">
          今天先再练几个见过的词。
        </p>
      ) : null}
      {bazaarOpen ? (
        <div className="flex flex-col items-start gap-0.5 sm:items-end">
          <Link
            href="/quests"
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            去市集问价
          </Link>
          <p className="max-w-[16rem] text-[11px] text-muted-foreground/85 sm:text-right">
            意思练过一轮，可以来市集试试。
          </p>
        </div>
      ) : (
        <p
          className="inline-flex items-center rounded-full bg-muted/80 px-2.5 py-0.5 text-[11px] text-muted-foreground sm:text-right"
          title="练完一轮再来"
        >
          市集 · 练完一轮再来
        </p>
      )}
    </div>
  );
}
