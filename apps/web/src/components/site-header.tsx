"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { hasFirstMeaningSuccess } from "@/lib/learner-practice-local";

/** Always reachable on the learner shell. */
const ALWAYS = [
  { href: "/", label: "营地" },
  { href: "/day", label: "日课" },
] as const;

/**
 * Unlocked only after「首成功」(hasFirstMeaningSuccess).
 * Before that: gray + non-clickable + 合签旁注「练完一轮再来」.
 */
const AFTER_FIRST_SUCCESS = [
  { href: "/review", label: "潮汐" },
  { href: "/quests", label: "市集" },
  { href: "/speak", label: "自我介绍" },
] as const;

/** Builder / ops shell — secondary */
const WORKSHOP = [
  { href: "/lexemes", label: "词库" },
  { href: "/enrichment", label: "审校" },
  // 评估移出学徒默认可达；直链 /eval 仍可用（搭建）
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function SiteHeader() {
  const pathname = usePathname();
  const immersive = pathname === "/look" || pathname.startsWith("/review");
  const workshopActive = WORKSHOP.some((link) => isActive(pathname, link.href));
  /** null = SSR/hydration pending; default locked to avoid flashing full nav on cold start */
  const [unlocked, setUnlocked] = useState<boolean | null>(null);

  useEffect(() => {
    setUnlocked(hasFirstMeaningSuccess());
  }, []);

  const navReady = unlocked !== null;
  const showDeferred = unlocked === true;

  if (immersive) return null;

  return (
    <header className="sticky top-0 z-20 border-b border-border/50 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_1px_3px_rgba(0,106,106,0.22)] transition-transform duration-200 group-hover:scale-[1.03]">
            <svg viewBox="0 0 32 32" className="size-5" aria-hidden>
              <path
                d="M4 22c4.5-8 8-8 11-1.5C18 27 21.5 27 28 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="24" cy="9" r="2.2" fill="currentColor" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="font-display block text-[15px] font-semibold text-foreground">
              言灵残片
            </span>
            <span className="block text-[11px] font-medium tracking-wide text-muted-foreground">
              Echo Shards
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <nav
            className="flex flex-wrap items-center gap-1 text-sm"
            aria-label="主壳"
          >
            {ALWAYS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    active &&
                      "bg-secondary text-secondary-foreground hover:bg-secondary",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
            {AFTER_FIRST_SUCCESS.map((link) => {
              const active = isActive(pathname, link.href);
              if (!navReady || !showDeferred) {
                return (
                  <span
                    key={link.href}
                    className="cursor-not-allowed rounded-full px-3 py-1.5 text-muted-foreground/45"
                    aria-disabled="true"
                    title="练完一轮再来"
                  >
                    {link.label}
                  </span>
                );
              }
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    active &&
                      "bg-secondary text-secondary-foreground hover:bg-secondary",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
            {navReady && !showDeferred ? (
              <span className="ml-1 hidden rounded-full bg-muted/80 px-2.5 py-1 text-[11px] text-muted-foreground sm:inline">
                练完一轮再来
              </span>
            ) : null}
          </nav>
          <details className="relative">
            <summary
              className={cn(
                "cursor-pointer list-none rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden",
                workshopActive && "bg-secondary text-secondary-foreground",
              )}
            >
              工坊
            </summary>
            <div className="absolute right-0 mt-2 min-w-[9.5rem] rounded-2xl border border-border/60 bg-card p-1.5 shadow-[0_8px_24px_rgba(0,32,32,0.12)]">
              {WORKSHOP.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "block rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                      active && "bg-secondary text-secondary-foreground hover:bg-secondary",
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
