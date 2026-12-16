import type { Metadata } from "next";
import { Suspense } from "react";
import { LookAheadGate } from "@/components/look-ahead-gate";
import { getLookCards } from "@/lib/content";

export const metadata: Metadata = {
  title: "先看一眼",
};

/**
 * PR6 recognition half-beat (学徒名「先看一眼」；内部：认识半拍).
 * Walk word + gloss + optional example before meaning recall.
 */
export default function LookPage() {
  // Broad pool; client filters by ?ids= or today's day-plan.
  const cards = getLookCards();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-5 sm:px-6 sm:py-10">
      <Suspense
        fallback={
          <div className="flex flex-col gap-3" aria-hidden>
            <div className="h-10 animate-pulse rounded-xl bg-muted" />
            <div className="h-56 animate-pulse rounded-3xl bg-muted" />
            <div className="h-12 animate-pulse rounded-full bg-muted" />
          </div>
        }
      >
        <LookAheadGate cards={cards} />
      </Suspense>
    </div>
  );
}
