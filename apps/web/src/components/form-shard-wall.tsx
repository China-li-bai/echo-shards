"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  WORD_TIDE_COPY,
  emptyShardWall,
  GRADE_LABEL,
  type Grade,
  type ShardLitView,
  type ShardWallView,
} from "@echo-shards/core";
import {
  getShardWallFromLocalStorage,
  resolveLexemeLabel,
} from "@/lib/shard-wall-local";
import { readTodayPracticeHref } from "@/lib/today-practice-href";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface FormShardWallProps {
  /** lexeme_id → orthography / display lemma */
  labels: Record<string, string>;
  /** quest_id → target lexeme ids (fallback for older deals without payload ids) */
  questTargetsById: Record<string, string[]>;
}

function formatSuccessTrail(shard: ShardLitView): string {
  const samples = [...shard.success_samples].reverse().slice(0, 3);
  if (samples.length === 0) return "尚无跨日 Good / Easy";
  const bits = samples.map((s) => {
    const grade = GRADE_LABEL[(s.grade as Grade) ?? 3] ?? { zh: "记得", en: "Good" };
    return `${s.day_id} ${grade.en}`;
  });
  return `跨日提取 ${shard.successful_days.length} 次 · 最近：${bits.join(" · ")}`;
}

function wallMeta(view: ShardWallView): string {
  if (view.cold) return "还没有痕迹";
  const parts: string[] = [];
  if (view.newly_lit_today_count > 0) {
    parts.push(`今日新亮 ${view.newly_lit_today_count}`);
  }
  parts.push(`累计亮 ${view.lit_count}`);
  if (view.seal_count > 0) {
    parts.push(`印记 ${view.seal_count}`);
  }
  if (view.far_shore.visible) {
    parts.push("远岸隐约");
  }
  return parts.join(" · ");
}

export function FormShardWall({ labels, questTargetsById }: FormShardWallProps) {
  const [view, setView] = useState<ShardWallView>(() => emptyShardWall());
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [practiceHref, setPracticeHref] = useState("/day");

  useEffect(() => {
    const next = getShardWallFromLocalStorage({ questTargetsById });
    setView(next);
    setReady(true);
    setPracticeHref(readTodayPracticeHref());
  }, [questTargetsById]);

  useEffect(() => {
    if (!selectedId) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const selected = useMemo(
    () => view.shards.find((s) => s.lexeme_id === selectedId) ?? null,
    [view.shards, selectedId],
  );

  const nearShards = useMemo(
    () => view.shards.filter((s) => s.newly_lit_today),
    [view.shards],
  );
  const farShards = useMemo(
    () => view.shards.filter((s) => !s.newly_lit_today),
    [view.shards],
  );

  function openShard(shard: ShardLitView) {
    setSelectedId(shard.lexeme_id);
  }

  function closeSheet() {
    setSelectedId(null);
  }

  function renderShard(shard: ShardLitView) {
    const label = resolveLexemeLabel(shard.lexeme_id, labels);
    const classes = [
      "shard",
      shard.lit ? "lit" : "faint-seal",
      shard.newly_lit_today ? "new-today" : shard.lit ? "older" : "",
      shard.has_seal ? "has-seal" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return (
      <button
        key={shard.lexeme_id}
        type="button"
        className={classes}
        aria-label={`${label}${shard.newly_lit_today ? " · 今日新亮" : ""}${shard.has_seal ? " · 成交印记" : ""}`}
        onClick={() => openShard(shard)}
      >
        <span className="shard-word">{label}</span>
        <span className="shard-aspect">形</span>
        {shard.has_seal ? (
          <span className="shard-seal" title="成交印记">
            印
          </span>
        ) : null}
        {shard.newly_lit_today ? (
          <span className="shard-new-tag">今日新亮</span>
        ) : null}
      </button>
    );
  }

  return (
    <>
      <Card className="realm-form wall-card overflow-hidden border-border/55 bg-card">
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="realm-badge">拼写</Badge>
              <CardTitle className="font-display text-xl sm:text-2xl">拼写残片墙</CardTitle>
            </div>
            <CardDescription className="max-w-xl text-sm leading-relaxed">
              练过之后，痕迹会留在这里
            </CardDescription>
          </div>
          <p
            className="inline-flex w-fit shrink-0 items-center rounded-full bg-muted/75 px-3 py-1 text-xs font-medium text-muted-foreground"
            aria-live="polite"
          >
            {ready ? wallMeta(view) : "读取练习痕迹…"}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div
            className={`wall-stage relative overflow-hidden rounded-[20px] ${
              view.cold || !ready ? "wall-stage-cold" : ""
            }`}
          >
            {/* Always-present faint far-shore label when cold; live far shore when due-soon */}
            {view.far_shore.visible ? (
              <div className="far-shore visible" aria-hidden="true">
                <div className="far-shore-glow" />
                <div className="far-shore-horizon" />
                {[22, 38, 51, 64, 78]
                  .slice(0, Math.min(5, Math.max(2, view.far_shore.due_soon_count)))
                  .map((left) => (
                    <span key={left} className="far-dot" style={{ left: `${left}%` }} />
                  ))}
                <span className="far-label">远岸 · 将至潮汐</span>
              </div>
            ) : view.cold || !ready ? (
              <div className="far-shore visible far-shore-faint" aria-hidden="true">
                <div className="far-shore-horizon" />
                <span className="far-label">远岸</span>
              </div>
            ) : null}

            <div className="wall-tide-line" aria-hidden="true" />

            <div className="shard-grid relative z-[1] flex min-h-[168px] flex-col items-center justify-center gap-3 px-4 py-7 pb-11">
              {!ready ? (
                <p className="text-sm text-muted-foreground">读取练过之后，痕迹会留在这里…</p>
              ) : view.cold ? (
                <div className="wall-cold-invite mx-auto flex max-w-sm flex-col items-center text-center">
                  <div className="shard-silhouette" aria-hidden="true">
                    <span className="shard-silhouette-facet" />
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-foreground">
                    练过意思并隔夜后，痕迹会出现在这里
                  </p>
                  <Button
                    variant="outline"
                    size="lg"
                    className="mt-4"
                    nativeButton={false}
                    render={<Link href={practiceHref} />}
                  >
                    先去练意思
                  </Button>
                </div>
              ) : (
                <>
                  {nearShards.length > 0 ? (
                    <div
                      className="shard-row shard-row-near flex flex-wrap items-center justify-center gap-2.5"
                      aria-label="今日新亮"
                    >
                      {nearShards.map(renderShard)}
                    </div>
                  ) : null}
                  {farShards.length > 0 ? (
                    <div
                      className={`shard-row shard-row-far flex flex-wrap items-center justify-center gap-2 ${
                        nearShards.length > 0 ? "mt-1 opacity-90" : ""
                      }`}
                      aria-label="较早亮起"
                    >
                      {farShards.map(renderShard)}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>

          {!view.cold ? (
            <div className="flex flex-wrap gap-3.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <i className="legend-swatch legend-lit" aria-hidden />
                已亮
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="legend-swatch legend-new" aria-hidden />
                今日新亮
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="legend-swatch legend-seal" aria-hidden />
                成交印记
              </span>
              {view.far_shore.visible ? (
                <span className="inline-flex items-center gap-1.5">
                  <i className="legend-swatch legend-far" aria-hidden />
                  远岸将至（不可点）
                </span>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {selected ? (
        <div
          className="shard-sheet-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shard-sheet-lemma"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSheet();
          }}
        >
          <div className="shard-sheet">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p id="shard-sheet-lemma" className="font-specimen text-3xl tracking-tight">
                  {resolveLexemeLabel(selected.lexeme_id, labels)}
                </p>
                <span className="mt-1.5 inline-block rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                  形 · 拼写痕迹
                </span>
              </div>
              <button
                type="button"
                className="grid size-9 place-items-center rounded-full bg-muted text-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="关闭"
                onClick={closeSheet}
              >
                ×
              </button>
            </div>

            <div className="mt-4 grid gap-2.5">
              <div className="rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
                <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  记得
                  <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    潮汐 · 练习痕迹
                  </span>
                </h4>
                <p className="text-sm">{formatSuccessTrail(selected)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {WORD_TIDE_COPY.shardLit} · 不同日子各记得一次，才亮灯；同一天连对不亮。
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
                <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  用出来过
                  <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    市集 · 成交印记
                  </span>
                </h4>
                <p className="text-sm">
                  {selected.deal_count > 0
                    ? `市集成交 ${selected.deal_count} 次 · 问价残片时留下印记`
                    : "尚未成交 · 记得不等于用出来过"}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  与「记得」分轨。
                </p>
              </div>
            </div>

            <div className="mt-3.5 rounded-2xl bg-secondary/55 px-3.5 py-2.5 text-xs text-secondary-foreground">
              {WORD_TIDE_COPY.shardLit}；潮汐还会再来。
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                onClick={closeSheet}
              >
                就这样
              </button>
              <Link
                href="/review?aspect=meaning"
                className="rounded-full px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/8"
              >
                去潮汐再碰一下
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
