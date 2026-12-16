"use client";

import { usePathname } from "next/navigation";
import { ClearPracticeRecords } from "@/components/clear-practice-records";

export function SiteFooter() {
  const pathname = usePathname();
  const immersive = pathname === "/look" || pathname.startsWith("/review");
  if (immersive) return null;

  return (
    <footer className="mt-14 border-t border-border/50 bg-[var(--md-sys-color-surface-container-low)]/60">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start gap-x-8 gap-y-4 px-4 py-6 text-xs text-muted-foreground sm:px-6">
        {/* PR4: 出处进折叠，不抢学徒主路径扫视 */}
        <details className="group max-w-xl">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-full px-3 py-1 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
            关于词表
          </summary>
          <div className="mt-2.5 space-y-1 rounded-2xl bg-card/80 px-4 py-3 leading-relaxed text-muted-foreground">
            <p>
              口语常用词表来自 NGSL-Spoken 1.2 © Charles Browne & Brent Culligan，CC BY-SA
              4.0。
            </p>
            <p>
              最常用的一百个词由人手写中文义。其余中文义和音标来自开源词典 ECDICT（Linwei，MIT）。
            </p>
          </div>
        </details>
        {/* PR8: 演示卫生 — 可发现、非主 CTA；须确认后才清本机练习痕迹 */}
        <details className="group max-w-xl">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-full px-3 py-1 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
            演示
          </summary>
          <div className="mt-2.5 rounded-2xl bg-card/80 px-4 py-3">
            <ClearPracticeRecords />
          </div>
        </details>
      </div>
    </footer>
  );
}
