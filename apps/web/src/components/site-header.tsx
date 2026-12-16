"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Home, NotebookPen, Store } from "lucide-react";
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

const BOTTOM = [
  { href: "/", label: "营地", icon: Home },
  { href: "/day", label: "日课", icon: NotebookPen },
  { href: "/quests", label: "市集", icon: Store, requiresFirstSuccess: true },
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

  useEffect(() => {
    document.body.dataset.shell = immersive ? "immerse" : "camp";
    return () => {
      delete document.body.dataset.shell;
    };
  }, [immersive]);

  const navReady = unlocked !== null;
  const showDeferred = unlocked === true;

  if (immersive) return null;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border/50 bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-16 lg:gap-4">
          <Link href="/" className="group flex min-h-11 min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_1px_3px_rgba(0,106,106,0.22)] transition-transform duration-200 group-hover:scale-[1.03]">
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
            <span className="min-w-0 leading-tight">
              <span className="font-display block truncate text-[15px] font-semibold text-foreground">
                言灵残片
              </span>
              <span className="hidden text-[11px] font-medium tracking-wide text-muted-foreground sm:block">
                Echo Shards
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <nav
              className="hidden flex-wrap items-center gap-1 text-sm lg:flex"
              aria-label="主壳"
            >
              {ALWAYS.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full px-3.5 py-1.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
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
                      className="inline-flex min-h-11 cursor-not-allowed items-center rounded-full px-3 py-1.5 text-muted-foreground/45"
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
                      "inline-flex min-h-11 items-center rounded-full px-3.5 py-1.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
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
                <span className="ml-1 hidden rounded-full bg-muted/80 px-2.5 py-1 text-[11px] text-muted-foreground xl:inline">
                  练完一轮再来
                </span>
              ) : null}
            </nav>
            <details className="relative hidden lg:block">
              <summary
                className={cn(
                  "inline-flex min-h-11 cursor-pointer list-none items-center rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden",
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
                        "block min-h-11 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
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
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border/60 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="主壳"
      >
        <ul className="mx-auto grid w-full max-w-5xl grid-cols-3">
          {BOTTOM.map((link) => {
            const active = isActive(pathname, link.href);
            const Icon = link.icon;
            const locked = "requiresFirstSuccess" in link && link.requiresFirstSuccess && !showDeferred;
            if (locked) {
              return (
                <li key={link.href} className="min-w-0">
                  <span
                    className="flex min-h-12 w-full cursor-not-allowed flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-medium text-muted-foreground opacity-80"
                    aria-disabled="true"
                    title="练完一轮再来"
                  >
                    <Icon className="size-5" aria-hidden />
                    {link.label}
                  </span>
                </li>
              );
            }
            return (
              <li key={link.href} className="min-w-0">
                <Link
                  href={link.href}
                  className={cn(
                    "flex min-h-12 w-full flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors",
                    active && "text-primary",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-5" aria-hidden />
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
