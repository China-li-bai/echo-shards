"use client";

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
    <div className="flex items-center justify-between gap-3" aria-label="本轮进度">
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
                  "truncate text-center text-xs",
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
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
        {current} / {total}
      </span>
    </div>
  );
}
