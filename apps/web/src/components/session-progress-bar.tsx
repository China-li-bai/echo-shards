"use client";

import Link from "next/link";
import { cn } from "cn";
import {
  SESSION_STAGE_LABELS,
  type SessionStage,
} from "@/lib/use-session-hotkeys";

const STAGES: SessionStage[] = [1, 2, 3, 4];

export function SessionProgressBar({
  stage,
  current,
  total,
}: {
  stage: SessionStage;
  current: number;
  total: number;
}) {
  return (
    <div aria-label="本轮进度">
      <div className="flex items-center justify-between gap-3">
        <ol className="flex min-w-0 flex-1 items-end gap-2">
          {STAGES.map((item) => {
            const reached = item <= stage;
            const here = item === stage;
            return (
              <li key={item} className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span
                  className={cn("h-1.5 rounded-full", reached ? "bg-primary" : "bg-muted")}
                  aria-hidden
                />
                <span
                  className={cn(
                    "hidden truncate text-center text-xs sm:block",
                    here ? "font-medium text-primary" : "text-muted-foreground",
                  )}
                  aria-current={here ? "step" : undefined}
                >
                  {item} {SESSION_STAGE_LABELS[item]}
                </span>
              </li>
            );
          })}
        </ol>
        <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:inline">
          {current} / {total}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground sm:hidden">
        {SESSION_STAGE_LABELS[stage]} · {current}/{total}
      </p>
    </div>
  );
}

export function ImmersiveSessionChrome({
  stage,
  current,
  total,
}: {
  stage: SessionStage;
  current: number;
  total: number;
}) {
  return (
    <div className="sticky top-0 z-10 -mx-4 bg-background/90 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:static sm:z-0 sm:mx-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:backdrop-blur-none">
      <div className="mb-2 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          退出
        </Link>
      </div>
      <SessionProgressBar stage={stage} current={current} total={total} />
    </div>
  );
}
