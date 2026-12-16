import type { Metadata } from "next";
import { DayDesk } from "@/components/day-desk";
import { getDayLexemeOptions } from "@/lib/content";

export const metadata: Metadata = {
  title: "日课",
};

export default function DayPage() {
  const options = getDayLexemeOptions();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-10">
      <div className="max-w-2xl">
        <p className="text-sm font-medium tracking-[0.16em] text-primary uppercase">
          日课
        </p>
        <h1 className="font-display mt-2 text-3xl sm:text-5xl">今天要练的词</h1>
      </div>
      <DayDesk options={options} />
    </div>
  );
}
