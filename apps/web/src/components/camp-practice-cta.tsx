"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { hasFirstMeaningSuccess } from "@/lib/learner-practice-local";
import { readTodayPracticeHref } from "@/lib/today-practice-href";

/** Camp primary CTA: one solid button; bazaar gated until first meaning success (PR7). */
export function CampPracticeCta() {
  const [href, setHref] = useState("/day");
  /** null = hydration pending; default locked (cold-start safe). */
  const [unlocked, setUnlocked] = useState<boolean | null>(null);

  useEffect(() => {
    setHref(readTodayPracticeHref());
    setUnlocked(hasFirstMeaningSuccess());
  }, []);

  const bazaarOpen = unlocked === true;

  return (
    <div className="flex shrink-0 flex-col items-start gap-2.5 sm:items-end">
      <Link
        href={href}
        className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-[0_2px_8px_rgba(0,106,106,0.22)] transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-primary/92 hover:shadow-[0_4px_14px_rgba(0,106,106,0.28)] active:scale-[0.98]"
      >
        开始今天的练习
      </Link>
      <p className="max-w-[16rem] text-xs text-muted-foreground sm:text-right">
        先认识几个词，再试着记起来。
      </p>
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
