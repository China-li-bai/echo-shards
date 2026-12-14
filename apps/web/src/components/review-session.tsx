"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AgentEventLog,
  ASPECT_LABEL,
  CurriculumDirector,
  EvalSentinel,
  WORD_TIDE_COPY,
  apprenticeLockNote,
  apprenticeNoteAfterGrade,
  composeBatchWhyDebug,
  composeLearnerBatchWhy,
  dayIdShanghai,
  defaultIncludePhonology,
  deriveAspectUnlockState,
  formatDueShanghai,
  GRADE_LABEL,
  LOCAL_LEARNER_ID,
  SchedulePolicyError,
  STATE_LABEL,
  TideScheduler,
  TideSteward,
  TOPRA_ASPECTS,
  type Aspect,
  type EventLogSnapshot,
  type Grade,
} from "@echo-shards/core";
import { suggestAspectGrade, type AspectReveal } from "@/app/review/actions";
import { createGradeSubmitter, gradeFromHotkey, type GradeSubmitter } from "@/lib/grade-submit";
import { ROUND_SAVE_FAILED_MESSAGE, openStoredRound, type StoredRound } from "@/lib/round-compat";
import {
  buildMeaningUseOffer,
  createMeaningUseStep,
  meaningUseKeyAction,
  normalizeRoundPhase,
  type MeaningUseStep,
} from "@/lib/meaning-use-step";
import type { PoolId, ReviewPool } from "@/lib/content";
import { DAY_PLAN_KEY, type AcceptedDayPlan } from "@/components/day-desk";
import { isLearnerDebug } from "@/lib/learner-debug";
import { readTodayPracticeHref } from "@/lib/today-practice-href";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Phase = "answer" | "grade" | "summary" | "use";

interface SavedRound {
  version: 2;
  aspect: Aspect;
  lexemeIds: string[];
  tide: { cards: unknown[]; logs: unknown[] };
  log: EventLogSnapshot;
  index: number;
  phase: Phase;
  typed: string;
  reveal: AspectReveal | null;
  why: string;
  batchId: string;
  lastDue: string | null;
  questId?: string;
}

interface Engine {
  tide: TideScheduler;
  log: AgentEventLog;
  steward: TideSteward;
  why: string;
  batchId: string;
  aspect: Aspect;
  questId?: string;
}

const GRADES: Grade[] = [1, 2, 3, 4];

function storageKey(pool: PoolId, aspect: Aspect): string {
  return `echo-shards.round.v2:${pool}:${aspect}`;
}

function writeSaved(pool: PoolId, aspect: Aspect, saved: SavedRound): void {
  localStorage.setItem(storageKey(pool, aspect), JSON.stringify(saved));
}

function parseAspect(raw: string | null): Aspect {
  if (raw === "meaning" || raw === "phonology_text" || raw === "form") return raw;
  // 解锁链默认义→形；裸链不接 form，避免闸门锁态永远碰不到。
  return "meaning";
}

export function ReviewSession({ pools }: { pools: ReviewPool[] }) {
  const search = useSearchParams();
  const aspectFromQuery = parseAspect(search.get("aspect"));
  const fromDay = search.get("from") === "day";
  const questFromQuery = search.get("quest") ?? undefined;
  const idsParam = search.get("ids") ?? "";
  const idsFromQuery = useMemo(
    () =>
      idsParam
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    [idsParam],
  );

  const aspectPools = useMemo(
    () => pools.filter((pool) => pool.aspect === aspectFromQuery),
    [pools, aspectFromQuery],
  );
  const activePools = aspectPools.length > 0 ? aspectPools : pools;

  const [poolId, setPoolId] = useState<PoolId>(activePools[0]?.id ?? "seed");
  const pool = activePools.find((item) => item.id === poolId) ?? activePools[0];
  const aspect: Aspect = pool?.aspect ?? aspectFromQuery;
  const [nonce, setNonce] = useState(0);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("answer");
  const [typed, setTyped] = useState("");
  const [reveal, setReveal] = useState<AspectReveal | null>(null);
  const [lastDue, setLastDue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [traceVersion, setTraceVersion] = useState(0);
  const [dayNote, setDayNote] = useState<string | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  const [freshGain, setFreshGain] = useState<string | null>(null);
  const [gateNote, setGateNote] = useState<string | null>(null);
  const [recordHold, setRecordHold] = useState<string | null>(null);
  const [meaningPracticeHref, setMeaningPracticeHref] = useState("/day");
  const submitterRef = useRef<GradeSubmitter | null>(null);
  if (!submitterRef.current) {
    submitterRef.current = createGradeSubmitter({
      now: () => new Date(),
      newId: () => crypto.randomUUID(),
    });
  }
  const gradingRef = useRef<{ cardId: string | null; enabled: boolean }>({ cardId: null, enabled: false });
  gradingRef.current = { cardId: null, enabled: false };
  const confirmGradeRef = useRef<(grade: Grade, cardId: string) => void>(() => {});
  const meaningUseRef = useRef<MeaningUseStep | null>(null);
  if (!meaningUseRef.current && typeof localStorage !== "undefined") {
    meaningUseRef.current = createMeaningUseStep({
      storage: localStorage,
      now: () => new Date(),
      newId: () => crypto.randomUUID(),
    });
  }
  const phaseRef = useRef<Phase>("answer");
  phaseRef.current = phase;
  const useSubmitRef = useRef<() => void>(() => {});
  const [useView, setUseView] = useState({
    mode: "hidden" as "hidden" | "draft" | "done",
    lemma: "",
    text: "",
    note: null as string | null,
    canContinue: false,
  });
  const [showUseHint, setShowUseHint] = useState(false);

  useEffect(() => {
    setShowDebug(isLearnerDebug());
    setMeaningPracticeHref(readTodayPracticeHref());
  }, []);

  const filteredPrompts = useMemo(() => {
    if (!pool) return [];
    if (idsFromQuery.length === 0) return pool.prompts.slice(0, 5);
    const set = new Set(idsFromQuery);
    const filtered = pool.prompts.filter((prompt) => set.has(prompt.lexeme_id));
    return filtered.length > 0 ? filtered : pool.prompts.slice(0, 5);
  }, [pool, idsFromQuery]);

  const promptKey = filteredPrompts.map((prompt) => prompt.card_id).join("|");

  useEffect(() => {
    if (!pool) return;
    setGateNote(null);
    const ids = filteredPrompts.map((prompt) => prompt.lexeme_id);
    const tide = new TideScheduler({ requestRetention: 0.9 });
    const log = new AgentEventLog();
    let nextIndex = 0;
    let nextPhase: Phase = "answer";
    let nextTyped = "";
    let nextReveal: AspectReveal | null = null;
    let nextDue: string | null = null;
    let why = "";
    let batchId = "";
    let questId = questFromQuery;
    let dayPlanLog: EventLogSnapshot | null = null;

    if (fromDay) {
      try {
        const raw = localStorage.getItem(DAY_PLAN_KEY);
        if (raw) {
          const plan = JSON.parse(raw) as AcceptedDayPlan;
          if (plan.version === 1) {
            dayPlanLog = plan.event_log;
            questId = plan.variant.quest_id ?? questId;
            setDayNote(
              `来自日课提案 ${plan.variant.id} · ${plan.intent} · day ${plan.day_id}`,
            );
          }
        }
      } catch (err) {
        console.warn("[echo-shards] bad day-plan localStorage; ignoring", err);
      }
    }

    const opened = openStoredRound(localStorage, storageKey(pool.id, aspect), (round) => {
      // Replay checks the snapshot. openStoredRound writes only after this returns.
      // Keep historical ReviewLogs across batches; do not reject when today picks new lexemes.
      tide.restore(round.tide);
      if (round.log && typeof round.log === "object") {
        log.restore(round.log as EventLogSnapshot);
      }
    });
    if (opened.status === "held") {
      setRecordHold(opened.message);
      setGateNote(null);
      setEngine(null);
      return;
    }
    setRecordHold(null);

    const saved: StoredRound | null = opened.status === "ready" ? opened.round : null;
    const hasHistory = opened.status === "ready" && saved !== null && saved.tide.cards.length > 0;
    const sameBatch =
      hasHistory &&
      saved.aspect === aspect &&
      Array.isArray(saved.lexemeIds) &&
      saved.lexemeIds.join("|") === ids.join("|");

    if (hasHistory && saved && opened.status === "ready") {
      // Always keep restored FSRS cards + ReviewLogs (including when fromDay=true).
      if (opened.saved === false && opened.message) setError(opened.message);
      const savedPhase = normalizeRoundPhase(saved.phase);
      if (sameBatch && savedPhase !== "summary") {
        nextIndex = typeof saved.index === "number" ? saved.index : 0;
        nextPhase = savedPhase;
        nextTyped = typeof saved.typed === "string" ? saved.typed : "";
        nextReveal = (saved.reveal ?? null) as AspectReveal | null;
        nextDue = typeof saved.lastDue === "string" || saved.lastDue === null ? saved.lastDue : null;
        why = typeof saved.why === "string" ? saved.why : "";
        batchId = typeof saved.batchId === "string" ? saved.batchId : "";
        questId = typeof saved.questId === "string" ? saved.questId : questId;
      }
    } else {
      tide.restore({ cards: [], logs: [] });
      log.restore({ runs: [], proposals: [], events: [], eval_scores: [] });
    }

    if (dayPlanLog) {
      // Merge day-plan events without wiping historical review_logs or learning_events.
      const seenEventIds = new Set(log.events.map((e) => e.id));
      for (const evt of dayPlanLog.events ?? []) {
        if (!seenEventIds.has(evt.id)) {
          log.events.push(evt);
          seenEventIds.add(evt.id);
        }
      }
      const seenProposalIds = new Set(log.proposals.map((p) => p.id));
      for (const prop of dayPlanLog.proposals ?? []) {
        if (!seenProposalIds.has(prop.id)) {
          log.proposals.push(prop);
          seenProposalIds.add(prop.id);
        }
      }
    }

    if (!why) {
      const steward = new TideSteward(tide, log);
      const now = new Date();
      let lexemeIds = ids;
      if (!fromDay || log.events.every((event) => event.event_type !== "proposal_accepted")) {
        const director = new CurriculumDirector(log);
        const proposal = director.proposeDayPlan({
          lexemeIds: ids,
          intent: `${aspect} tide`,
          questId,
          includePhonology: aspect === "phonology_text",
        });
        const variantId =
          aspect === "meaning"
            ? "v-meaning"
            : aspect === "phonology_text"
              ? "v-phonology"
              : questId
                ? "v-form-quest"
                : "v-form";
        const variant = director.accept(proposal.id, variantId);
        lexemeIds = variant.lexeme_ids;
      }
      for (const track of TOPRA_ASPECTS) {
        steward.enqueueIds(LOCAL_LEARNER_ID, lexemeIds, track, now);
      }
      const batch = steward.buildSessionBatch(LOCAL_LEARNER_ID, aspect, now, {
        applyWordTideGate: true,
      });
      why = steward.explainWhyTheseCards(batch);
      batchId = batch.id;
      const gated = steward.gateDue(now, aspect, LOCAL_LEARNER_ID);
      log.recordEvent({
        event_type: "session_start",
        payload: {
          batch_id: batch.id,
          aspect,
          from_day: fromDay,
          due_unchanged: true,
        },
      });
      // 闸门可能锁空 / 顺延：以 batch 为准，不对齐时不报硬错（旁注说明）。
      if (
        batch.card_ids.length > 0 &&
        batch.card_ids.join("|") !== filteredPrompts.map((prompt) => prompt.card_id).join("|") &&
        !gated.sameDayCollision &&
        gated.lockedOut.length === 0 &&
        gated.deferred.length === 0
      ) {
        setError("这一批卡片和提示对不上。重置后再练。");
      }
    }

    // 闸门旁注：存档恢复也要重算，否则形界锁态 / 音界休整永远露不出。
    // 用解锁态判断「整潮是否可练」，勿把「已练过、due 在未来」误判成锁。
    {
      const gateSteward = new TideSteward(tide, log);
      const gateNow = new Date();
      const gated = gateSteward.gateDue(gateNow, aspect, LOCAL_LEARNER_ID);
      const logs = tide.getLogs();
      const cards = tide.allCards();
      const fromPrompts = filteredPrompts.map((prompt) => prompt.lexeme_id).filter(Boolean);
      const fromCards = cards
        .filter((c) => c.aspect === aspect)
        .map((c) => c.lexeme_id);
      const idsForGate =
        fromPrompts.length > 0
          ? fromPrompts
          : fromCards.length > 0
            ? fromCards
            : cards.map((c) => c.lexeme_id).filter(Boolean);
      let note: string | null = null;
      if (aspect === "phonology_text" && !defaultIncludePhonology()) {
        note = WORD_TIDE_COPY.phonologyRest;
      } else {
        const anyOpen = idsForGate.some((lexemeId) => {
          if (!lexemeId) return false;
          return deriveAspectUnlockState(lexemeId, aspect, logs, undefined, cards) !== "locked";
        });
        if (!anyOpen) {
          const sample = idsForGate[0];
          note = sample
            ? apprenticeLockNote(sample, aspect, logs, undefined, cards) ??
              WORD_TIDE_COPY.needCrossNightShape
            : WORD_TIDE_COPY.needCrossNightShape;
        } else if (gated.sameDayCollision || gated.deferred.length > 0) {
          note = WORD_TIDE_COPY.sameDayDefer;
        }
      }
      setGateNote(note);
    }

    // Normalize learner why (migrates older localStorage copy that still had due/queue jargon).
    why = composeLearnerBatchWhy(aspect, filteredPrompts.length || 1);

    const steward = new TideSteward(tide, log);
    const snapshot: SavedRound = {
      version: 2,
      aspect,
      lexemeIds: ids,
      tide: tide.snapshot(),
      log: log.snapshot(),
      index: nextIndex,
      phase: nextPhase,
      typed: nextTyped,
      reveal: nextReveal,
      why,
      batchId,
      lastDue: nextDue,
      questId,
    };
    try {
      writeSaved(pool.id, aspect, snapshot);
    } catch {
      setError(ROUND_SAVE_FAILED_MESSAGE);
    }
    setEngine({ tide, log, steward, why, batchId, aspect, questId });
    setIndex(nextIndex);
    setPhase(nextPhase);
    setTyped(nextTyped);
    setReveal(nextReveal);
    setLastDue(nextDue);
    setTraceVersion((value) => value + 1);
  }, [pool, promptKey, nonce, aspect, fromDay, questFromQuery, filteredPrompts]);

  function persist(patch: Partial<SavedRound> & { phase: Phase; index: number }): void {
    if (!engine || !pool) return;
    writeSaved(pool.id, aspect, {
      version: 2,
      aspect,
      lexemeIds: filteredPrompts.map((prompt) => prompt.lexeme_id),
      tide: engine.tide.snapshot(),
      log: engine.log.snapshot(),
      typed,
      reveal,
      why: engine.why,
      batchId: engine.batchId,
      lastDue,
      questId: engine.questId,
      ...patch,
    });
  }

  async function onCheck(event: React.FormEvent) {
    event.preventDefault();
    if (!pool || busy) return;
    const prompt = filteredPrompts[index];
    if (!prompt) return;
    setBusy(true);
    setError(null);
    try {
      const next = await suggestAspectGrade(prompt.lexeme_id, typed, aspect);
      setReveal(next);
      setPhase("grade");
      persist({ phase: "grade", index, typed, reveal: next });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "对照失败");
    } finally {
      setBusy(false);
    }
  }

  function confirmGrade(grade: Grade, clickedCardId: string) {
    if (!engine || !pool || !submitterRef.current) return;
    const displayed = filteredPrompts[index]?.card_id ?? null;
    submitterRef.current.show(displayed);
    let replayed = false;
    let dueLabel = "";
    const result = submitterRef.current.submit({
      cardId: clickedCardId,
      grade,
      rate: (attempt) => {
        const rated = engine.steward.rate(attempt.cardId, attempt.grade, attempt.reviewedAt, {
          client_event_id: attempt.clientEventId,
        });
        replayed = rated.replayed;
        dueLabel = formatDueShanghai(rated.card.review.due);
        return { replayed: rated.replayed };
      },
      persist: () => {
        const lexeme = pool.lexemes.find((row) => row.id === filteredPrompts[index]?.lexeme_id);
        const offerInput = buildMeaningUseOffer({
          aspect,
          cardId: clickedCardId,
          orthography: lexeme?.orthography ?? filteredPrompts[index]?.orthography_hint,
          inReadyPool: Boolean(lexeme),
        });
        const deferToUse = Boolean(offerInput);
        const nextIndex = deferToUse ? index : index + 1;
        const done = !deferToUse && nextIndex >= filteredPrompts.length;
        if (!replayed) {
          new EvalSentinel(engine.log).scoreRetrieval(grade);
          if (done) {
            engine.log.recordEvent({
              event_type: "session_end",
              payload: { batch_id: engine.batchId, aspect },
            });
          }
        }
        persist({
          phase: deferToUse ? "use" : done ? "summary" : "answer",
          index: nextIndex,
          lastDue: dueLabel,
          reveal: null,
          typed: "",
        });
      },
    });
    if (result.status === "rate-failed" || result.status === "save-failed") {
      if (result.status === "rate-failed") {
        const cause = new Error(result.error ?? "评分没有写进调度器");
        if (result.error?.includes("schedule field")) {
          new EvalSentinel(engine.log).flagPolicyBreach("tide_steward", new SchedulePolicyError(cause.message));
        }
      }
      setError(result.error ?? "评分没有保存");
      return;
    }
    if (result.status !== "saved") return;
    if (phaseRef.current === "use") return;
    setError(null);
    setLastDue(dueLabel);
    const lexeme = pool.lexemes.find((row) => row.id === filteredPrompts[index]?.lexeme_id);
    const offerInput = buildMeaningUseOffer({
      aspect,
      cardId: clickedCardId,
      orthography: lexeme?.orthography ?? filteredPrompts[index]?.orthography_hint,
      inReadyPool: Boolean(lexeme),
    });
    if (offerInput && meaningUseRef.current) {
      const decision = meaningUseRef.current.offer(offerInput);
      setUseView(meaningUseRef.current.view());
      if (decision.offered || decision.already) {
        setPhase("use");
        phaseRef.current = "use";
        if (decision.message) setError(decision.message);
        return;
      }
      if (decision.message) setError(decision.message);
    }
    const nextIndex = index + 1;
    const done = nextIndex >= filteredPrompts.length;
    setLastDue(dueLabel);
    const ratedCard = engine.tide.getCard(clickedCardId);
    const note = apprenticeNoteAfterGrade({
      lexemeId: ratedCard?.lexeme_id ?? clickedCardId,
      aspect: ratedCard?.aspect ?? aspect,
      grade,
      logs: engine.tide.getLogs(),
      now: new Date(),
      cards: engine.tide.allCards(),
    });
    setFreshGain(`${note} · 改天再练 ${dueLabel}`);
    setTraceVersion((value) => value + 1);
    if (done) {
      setPhase("summary");
    } else {
      setIndex(nextIndex);
      setPhase("answer");
      setTyped("");
      setReveal(null);
    }
  }
  confirmGradeRef.current = confirmGrade;

  function refreshUse() {
    if (!meaningUseRef.current) return;
    setUseView(meaningUseRef.current.view());
  }

  function submitUse() {
    meaningUseRef.current?.submit();
    refreshUse();
  }

  function skipUse() {
    meaningUseRef.current?.skip();
    refreshUse();
  }

  function finishUse() {
    const result = meaningUseRef.current?.finish();
    if (!result?.advance || !engine || !pool) return;
    const nextIndex = index + 1;
    const done = nextIndex >= filteredPrompts.length;
    if (done) {
      engine.log.recordEvent({
        event_type: "session_end",
        payload: { batch_id: engine.batchId, aspect },
      });
      setPhase("summary");
      persist({ phase: "summary", index: nextIndex, lastDue, reveal: null, typed: "" });
      return;
    }
    setIndex(nextIndex);
    setPhase("answer");
    setTyped("");
    setReveal(null);
    persist({ phase: "answer", index: nextIndex, lastDue, reveal: null, typed: "" });
  }
  useSubmitRef.current = submitUse;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (phaseRef.current === "use") {
        if (meaningUseKeyAction(event.key) === "submit") {
          event.preventDefault();
          useSubmitRef.current();
        }
        return;
      }
      const current = gradingRef.current;
      if (!current.enabled || !current.cardId) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      const keyGrade = gradeFromHotkey(event.key);
      if (!keyGrade) return;
      event.preventDefault();
      confirmGradeRef.current(keyGrade, current.cardId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (phase !== "use" || !meaningUseRef.current || !pool) return;
    if (meaningUseRef.current.view().mode !== "hidden") return;
    const current = filteredPrompts[index];
    if (!current) return;
    const lexeme = pool.lexemes.find((row) => row.id === current.lexeme_id);
    const offerInput = buildMeaningUseOffer({
      aspect,
      cardId: current.card_id,
      orthography: lexeme?.orthography ?? current.orthography_hint,
      inReadyPool: Boolean(lexeme),
    });
    if (!offerInput) return;
    meaningUseRef.current.offer(offerInput);
    setUseView(meaningUseRef.current.view());
  }, [phase, index, pool, aspect, filteredPrompts]);

  function reset() {
    if (!pool) return;
    localStorage.removeItem(storageKey(pool.id, aspect));
    submitterRef.current?.reset();
    setError(null);
    setEngine(null);
    setNonce((value) => value + 1);
  }

  if (!pool) {
    return <p className="text-muted-foreground">这一轮还没有能练的词。</p>;
  }

  if (recordHold) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-2xl">练习记录还在</CardTitle>
          <CardDescription>{recordHold}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button nativeButton={false} render={<Link href="/" />}>
            回营地
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (filteredPrompts.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>这一轮还没有能练{ASPECT_LABEL[aspect]}的词</CardTitle>
          <CardDescription>换个词表，或先去日课安排今天的练习。</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!engine) {
    return <p className="text-muted-foreground">正在准备这一潮…</p>;
  }

  const prompt = filteredPrompts[Math.min(index, filteredPrompts.length - 1)]!;
  const runs = engine.log.runs.slice(-6);
  const titleText =
    aspect === "form" ? prompt.gloss_zh : prompt.orthography_hint ?? prompt.cloze;
  const cardDue = engine.tide.getCard(prompt.card_id)?.review.due;
  const cardDueLabel = cardDue ? formatDueShanghai(cardDue) : "还没定下次练的时间";

  const cardLogs = engine.tide.getLogs().filter((log) => log.card_id === prompt.card_id);
  const cardReps = engine.tide.getCard(prompt.card_id)?.review.reps ?? 0;
  const isFirstPractice = cardLogs.length === 0 && cardReps === 0;
  /** PR5 回忆徽章：无 logs「新词 · 第一次练」；有 logs「再练」 */
  const recallBadge = isFirstPractice ? "新词 · 第一次练" : "再练";
  const progressLabel = `${ASPECT_LABEL[aspect]} ${Math.min(index + 1, filteredPrompts.length)}/${filteredPrompts.length}`;
  const practiceBlocked = Boolean(
    gateNote &&
      (gateNote.includes("还不能练") ||
        gateNote.includes("暂时不练") ||
        gateNote === WORD_TIDE_COPY.phonologyRest),
  );
  gradingRef.current = {
    cardId: phase === "grade" && !practiceBlocked ? prompt.card_id : null,
    enabled: phase === "grade" && !practiceBlocked,
  };

  return (
    <div className="tide-beach flex flex-col gap-5">
      <details className="group rounded-lg border border-border/70 bg-card/40 open:bg-card/70">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden">
          <span>本轮来源</span>
          <span className="text-xs group-open:hidden">展开</span>
          <span className="hidden text-xs group-open:inline">收起</span>
        </summary>
        <div className="space-y-3 border-t border-border/70 px-3 py-3">
          <div className="flex flex-wrap gap-2">
            {activePools.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={item.id === pool.id ? "default" : "outline"}
                onClick={() => {
                  setError(null);
                  setEngine(null);
                  setPoolId(item.id);
                  submitterRef.current?.reset();
                }}
              >
                {item.title}
              </Button>
            ))}
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/day" />}>
              日课提案
            </Button>
          </div>
          {dayNote ? <p className="text-sm text-primary">{dayNote}</p> : null}
          <p className="text-sm text-muted-foreground">{pool.detail}</p>
          <p className="text-sm text-muted-foreground">{engine.why}</p>
        </div>
      </details>

      {error ? (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {/* PR3: 锁/休整卡自己说一句原因；可练时旁注仍单独一行，避免与锁卡三叠 */}
      {gateNote && !practiceBlocked ? (
        <p
          role="status"
          className="rounded-lg border border-border/80 bg-secondary/60 px-3 py-2 text-sm text-muted-foreground"
        >
          {gateNote}
        </p>
      ) : null}

      {phase === "use" ? (
        <Card>
          <CardHeader>
            <Badge variant="secondary" className="w-fit">
              意→英主动产出
            </Badge>
            <CardTitle className="font-display text-2xl">用这个词写一句</CardTitle>
            <CardDescription>
              先看中文意思，边小声说出口边写一句日常短句，练「想到意思 → 蹦出英文」的通路。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="rounded-lg border border-border/80 bg-secondary/40 px-4 py-3">
              <p className="text-xs text-muted-foreground">中文意思线索</p>
              <p className="mt-1 text-xl font-medium">
                {pool.lexemes.find((row) => row.orthography === useView.lemma)?.gloss_zh ??
                  prompt.gloss_zh ??
                  useView.lemma}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowUseHint((prev) => !prev)}
                >
                  {showUseHint ? "隐藏英文词" : "想不起来？显示英文词"}
                </Button>
                {showUseHint ? (
                  <span className="font-display text-xl text-primary">{useView.lemma}</span>
                ) : null}
              </div>
            </div>
            <Textarea
              value={useView.text}
              onChange={(event) => {
                meaningUseRef.current?.setText(event.target.value);
                refreshUse();
              }}
              placeholder="试着先开口说出来，再写一句简短的日常英文"
            />
            {useView.note ? <p className="text-sm text-muted-foreground">{useView.note}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={submitUse}>
                看一看
              </Button>
              <Button type="button" variant="outline" onClick={skipUse}>
                先跳过
              </Button>
              {useView.canContinue ? (
                <Button
                  type="button"
                  onClick={() => {
                    setShowUseHint(false);
                    finishUse();
                  }}
                >
                  继续
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : phase === "summary" ? (
        <Summary
          engine={engine}
          lastDue={lastDue}
          onReset={reset}
          showDebug={showDebug}
          freshGain={freshGain}
          batchWords={filteredPrompts.map((p) => {
            const lx = pool.lexemes.find((row) => row.id === p.lexeme_id);
            return {
              id: p.lexeme_id,
              orthography: lx?.orthography ?? p.orthography_hint ?? p.lexeme_id,
              gloss_zh: lx?.gloss_zh ?? p.gloss_zh ?? "",
            };
          })}
        />
      ) : practiceBlocked ? (
        <Card className="tide-stage realm-locked overflow-hidden border-border/60">
          <CardHeader className="gap-3 pb-3">
            <Badge className="realm-badge">
              {ASPECT_LABEL[aspect]} ·{" "}
              {gateNote?.includes("暂时不练") ? "暂时不练" : "还不能练"}
            </Badge>
            {/* 只留一句原因（闸门旁注已是白话单行）；不叠副文 happy talk */}
            <CardTitle className="tide-gloss text-balance text-xl font-medium leading-snug">
              {gateNote}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-3">
            {aspect !== "meaning" ? (
              <Button size="lg" nativeButton={false} render={<Link href={meaningPracticeHref} />}>
                去练意思
              </Button>
            ) : null}
            <Link
              href="/day"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              回日课
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card
          className={`tide-stage overflow-hidden border-primary/20 ${
            aspect === "meaning"
              ? "realm-meaning"
              : aspect === "phonology_text"
                ? "realm-sound"
                : "realm-form"
          }${freshGain?.includes("开练") ? " realm-forge-open" : ""}`}
        >
          <CardHeader className="gap-3 pb-3">
            <div className="flex items-center justify-between gap-3">
              {/* PR4: 默认可达复习面不展示 CEFR；词条元数据仍可在工坊词库查看 */}
              <Badge className="realm-badge">{recallBadge}</Badge>
            </div>
            <CardTitle className="tide-gloss text-balance">{titleText}</CardTitle>
            <CardDescription className="text-base">{prompt.prompt}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {aspect === "form" ? (
              <p className="tide-cloze">{prompt.cloze}</p>
            ) : aspect === "meaning" ? (
              <p className="text-muted-foreground">写出中文义，再对照。</p>
            ) : (
              <p className="text-muted-foreground">
                写出文字音标；这一阶段不听录音。
              </p>
            )}
            {lastDue && phase === "answer" ? (
              <p className="text-sm text-muted-foreground">改天再练：{lastDue}</p>
            ) : null}
            {freshGain ? (
              <p role="status" className="rounded-lg border border-primary/30 bg-secondary/70 px-3 py-2 text-sm">
                {freshGain}
              </p>
            ) : null}

            {phase === "answer" ? (
              <form className="flex flex-col gap-3" onSubmit={onCheck}>
                <label htmlFor="answer" className="text-sm font-medium">
                  {aspect === "meaning"
                    ? "中文义"
                    : aspect === "phonology_text"
                      ? "文字音标"
                      : "拼写"}
                </label>
                <Input
                  id="answer"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={
                    aspect === "meaning"
                      ? "先写中文义，再对照"
                      : aspect === "phonology_text"
                        ? "先写 IPA / 音标，再对照"
                        : "先写出来，再对照"
                  }
                  className="h-11! text-base"
                />
                <div>
                  <Button type="submit" disabled={busy} className="h-11! px-4">
                    {busy
                      ? "对照中…"
                      : aspect === "meaning"
                        ? "对照释义"
                        : aspect === "phonology_text"
                          ? "对照音标"
                          : "对照拼写"}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="tide-grade-dock flex flex-col gap-4">
                <div className="rounded-lg bg-muted px-4 py-3">
                  <p className="text-sm text-muted-foreground">你写的</p>
                  <p className="text-lg">{typed.trim() || "（空）"}</p>
                  <p className="mt-3 text-sm text-muted-foreground">{reveal?.expected_label}</p>
                  <p className="font-display text-2xl">
                    {aspect === "meaning"
                      ? reveal?.gloss_zh
                      : aspect === "phonology_text"
                        ? reveal?.phonetic_text
                        : reveal?.orthography}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {reveal?.orthography} · {reveal?.phonetic_text}
                    {aspect !== "meaning" && reveal?.gloss_zh ? ` · ${reveal.gloss_zh}` : ""}
                  </p>
                  <p className="mt-3">{reveal?.example_sentence}</p>
                  {reveal?.example_sentence_zh ? (
                    <p className="text-muted-foreground">{reveal.example_sentence_zh}</p>
                  ) : null}
                </div>
                <div className="rounded-lg border border-border/80 bg-secondary/50 px-3 py-2 text-sm">
                  <p className="font-medium text-foreground">{recallBadge}</p>
                  <p className="mt-1 text-muted-foreground">{progressLabel}</p>
                  <p className="mt-1 text-muted-foreground">
                    改天再练：{cardDueLabel}
                  </p>
                  {lastDue ? (
                    <p className="mt-1 text-muted-foreground">上一张 · 改天再练：{lastDue}</p>
                  ) : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  你点的等级才算数。
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="评分">
                  {GRADES.map((grade) => {
                    const label = GRADE_LABEL[grade];
                    const suggested = reveal?.suggested === grade;
                    // PR6 合签：首日评分「忘了」→「没想起来」；回访仍「忘了」
                    const zh =
                      grade === 1 && isFirstPractice ? "没想起来" : label.zh;
                    return (
                      <Button
                        key={grade}
                        type="button"
                        variant={suggested ? "default" : "outline"}
                        className="h-14! flex-col gap-0"
                        onClick={() => confirmGrade(grade, prompt.card_id)}
                      >
                        <span>
                          {zh} · {label.en}
                        </span>
                        <span className="text-xs opacity-80">{suggested ? "建议" : ` ${grade}`}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {showDebug ? (
        <Card size="sm">
          <CardHeader>
            <Badge variant="outline">debug</Badge>
            <CardTitle>调度记录</CardTitle>
            <CardDescription>
              Tide Steward 只调用 rate。retrieval_grade 写入 learning_events。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {composeBatchWhyDebug(aspect, filteredPrompts.length || 1)}
            </p>
            <ul className="flex flex-col gap-1 font-mono text-xs" data-trace={traceVersion}>
              {runs.map((run) => (
                <li key={run.id} className="flex flex-wrap gap-x-3">
                  <span>{run.agent}</span>
                  <span>{run.tools.join(", ")}</span>
                  <span className="text-muted-foreground">{run.status}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

const DAILY_CUE_STORAGE_KEY = "echo-shards.daily-cues.v1";
const DAILY_CUE_PRESETS = [
  "倒水 / 拿水杯时",
  "等电梯 / 上下楼时",
  "打开电脑 / 解锁手机时",
  "买咖啡 / 点餐时",
  "开会 / 汇报前",
] as const;

interface DailyCueItem {
  id: string;
  day_id: string;
  lexeme_id: string;
  orthography: string;
  gloss_zh: string;
  cue: string;
  spoken_count: number;
}

function loadDailyCues(): DailyCueItem[] {
  try {
    const raw = localStorage.getItem(DAILY_CUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { version?: number; items?: DailyCueItem[] };
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

function saveDailyCues(items: DailyCueItem[]): void {
  try {
    localStorage.setItem(DAILY_CUE_STORAGE_KEY, JSON.stringify({ version: 1, items }));
  } catch {
    // ignore storage quota errors
  }
}

function Summary({
  engine,
  lastDue,
  onReset,
  showDebug,
  freshGain,
  batchWords,
}: {
  engine: Engine;
  lastDue: string | null;
  onReset: () => void;
  showDebug: boolean;
  freshGain: string | null;
  batchWords: Array<{ id: string; orthography: string; gloss_zh: string }>;
}) {
  const cards = engine.tide.allCards();
  const aspectLabel = ASPECT_LABEL[engine.aspect];
  const forgeOpen = Boolean(freshGain?.includes("开练"));
  const today = useMemo(() => dayIdShanghai(), []);
  const [selectedWordId, setSelectedWordId] = useState(batchWords[0]?.id ?? "");
  const [cueText, setCueText] = useState<string>(DAILY_CUE_PRESETS[0]);
  const [cues, setCues] = useState<DailyCueItem[]>(() =>
    typeof localStorage !== "undefined"
      ? loadDailyCues().filter((item) => item.day_id === today)
      : [],
  );

  function addDailyCue() {
    const target = batchWords.find((w) => w.id === selectedWordId) ?? batchWords[0];
    const cleanCue = cueText.trim();
    if (!target || !cleanCue) return;
    const all = loadDailyCues().filter((item) => item.day_id === today);
    const nextItem: DailyCueItem = {
      id: `${today}:${target.id}:${Date.now()}`,
      day_id: today,
      lexeme_id: target.id,
      orthography: target.orthography,
      gloss_zh: target.gloss_zh,
      cue: cleanCue,
      spoken_count: 0,
    };
    const updated = [...all, nextItem];
    saveDailyCues(updated);
    setCues(updated);
  }

  function markCueSpoken(id: string) {
    const updated = cues.map((item) =>
      item.id === id ? { ...item, spoken_count: item.spoken_count + 1 } : item,
    );
    saveDailyCues(updated);
    setCues(updated);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className={forgeOpen ? "realm-forge-open" : undefined}>
        <CardHeader>
          {forgeOpen ? (
            <Badge className="realm-badge w-fit">{freshGain?.split(" · ")[0]}</Badge>
          ) : null}
          <CardTitle className="font-display text-3xl">这一潮过去了</CardTitle>
          <CardDescription>
            {freshGain ? `${freshGain}。` : lastDue ? `最后一张 · 改天再练 ${lastDue}。` : ""}
            {aspectLabel}这一潮走完了；可以去市集把词用出来，或把词绑到日常事物上触发开口。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button type="button" onClick={onReset}>
            再练一轮
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <Link
                href={
                  engine.questId
                    ? `/quests?id=${encodeURIComponent(engine.questId)}`
                    : "/quests"
                }
              />
            }
          >
            去市集把词用出来
          </Button>
          <Button variant="ghost" nativeButton={false} render={<Link href="/day" />}>
            回日课
          </Button>
        </CardContent>
      </Card>

      {batchWords.length > 0 ? (
        <Card>
          <CardHeader>
            <Badge variant="secondary" className="w-fit">
              日常触发 · If-Then
            </Badge>
            <CardTitle className="font-display text-xl">绑定日常事物，看到就开口</CardTitle>
            <CardDescription>
              挑 1 个今天的词，绑到今天必然会碰到的事物或动作上。生活里触发开口不改下次复习时间。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {batchWords.map((w) => (
                <Button
                  key={w.id}
                  type="button"
                  size="sm"
                  variant={w.id === selectedWordId ? "default" : "outline"}
                  onClick={() => setSelectedWordId(w.id)}
                >
                  {w.orthography}
                  {w.gloss_zh ? `（${w.gloss_zh.split("；")[0]}）` : ""}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DAILY_CUE_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={cueText === preset ? "secondary" : "ghost"}
                  onClick={() => setCueText(preset)}
                >
                  {preset}
                </Button>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={cueText}
                onChange={(event) => setCueText(event.target.value)}
                placeholder="例如：看到桌上的水杯 / 等电梯时"
              />
              <Button type="button" onClick={addDailyCue}>
                绑定触发
              </Button>
            </div>
            {cues.length > 0 ? (
              <ul className="flex flex-col gap-2 border-t border-border/70 pt-3">
                {cues.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-secondary/30 px-3 py-2 text-sm"
                  >
                    <span>
                      <strong>当 {item.cue}</strong> → 开口用 <strong>{item.orthography}</strong>
                      {item.gloss_zh ? `（${item.gloss_zh.split("；")[0]}）` : ""} 说一句
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => markCueSpoken(item.id)}
                    >
                      刚在生活里说了一句{item.spoken_count > 0 ? ` (${item.spoken_count})` : ""}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {showDebug
        ? TOPRA_ASPECTS.map((track) => (
            <Card key={track} size="sm">
              <CardHeader>
                <Badge variant="outline">debug</Badge>
                <CardTitle>{ASPECT_LABEL[track]}</CardTitle>
                <CardDescription>
                  {track === engine.aspect ? "本轮评过" : "已入队，未进入本批"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2">
                  {cards
                    .filter((card) => card.aspect === track)
                    .map((card) => (
                      <li
                        key={card.id}
                        className="flex flex-col gap-0.5 border-b border-border/70 pb-2 last:border-0 sm:flex-row sm:items-baseline sm:justify-between"
                      >
                        <span className="font-medium">{card.lexeme_id}</span>
                        <span className="text-sm text-muted-foreground">
                          {STATE_LABEL[card.review.state] ?? card.review.state} · reps {card.review.reps} ·
                          due {formatDueShanghai(card.review.due)}
                        </span>
                      </li>
                    ))}
                </ul>
              </CardContent>
            </Card>
          ))
        : null}
    </div>
  );
}
