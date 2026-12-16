import { CampLedger } from "@/components/camp-ledger";
import { CampPracticeCta } from "@/components/camp-practice-cta";
import { CampTodaySteps, type CampStep } from "@/components/camp-today-steps";
import { FormShardWall } from "@/components/form-shard-wall";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getDayLexemeOptions,
  getFloorSummary,
  getLexemeRows,
  getQuest,
  listQuests,
} from "@/lib/content";

export default function HomePage() {
  const floor = getFloorSummary();
  const quest = getQuest();
  const { counts, meta } = floor;
  const dayOptions = getDayLexemeOptions();
  const readyIds = getLexemeRows()
    .filter((row) => row.enrichment_status === "ready")
    .sort((a, b) => (a.freq_rank ?? 99_999) - (b.freq_rank ?? 99_999))
    .map((row) => row.id);
  const autoIds = readyIds.length > 0 ? readyIds : dayOptions.map((row) => row.id);
  const labels: Record<string, string> = {};
  for (const row of getLexemeRows()) {
    labels[row.id] = row.lemma;
  }
  for (const row of dayOptions) {
    labels[row.id] = row.orthography;
  }
  const questTargetsById: Record<string, string[]> = {};
  for (const q of listQuests()) {
    questTargetsById[q.id] = [...q.target_lexemes];
  }

  const steps: CampStep[] = [
    { n: "1", href: "/day", title: "日课", hint: "先看一眼", icon: "日" },
    {
      n: "2",
      href: "/review?aspect=meaning",
      title: "潮汐",
      hint: "大约五个词 · 练意思",
      icon: "潮",
      requiresFirstSuccess: true,
    },
    {
      n: "3",
      href: "/quests",
      title: "市集",
      hint: quest.title,
      icon: "市",
      requiresFirstSuccess: true,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-7 px-4 py-8 sm:px-6 sm:py-10">
      <section className="flex flex-col gap-1.5">
        <span className="inline-flex w-fit items-center rounded-full bg-secondary/75 px-3 py-0.5 text-xs font-semibold tracking-wide text-secondary-foreground">
          营地
        </span>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-3xl tracking-tight text-foreground sm:text-4xl">
            言灵残片
          </h1>
          <p className="text-base font-medium text-muted-foreground">Echo Shards</p>
        </div>
      </section>

      {/* 今日轨道：唯一主路径；M3 焦点卡片 + 内部三步轨道条 */}
      <section>
        <Card className="realm-form overflow-hidden border-primary/20 bg-card shadow-[0_2px_12px_rgba(0,106,106,0.06)]">
          <CardHeader className="gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="realm-badge">今日轨道</Badge>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className="realm-dot" aria-hidden />
                  今天先练意思
                </span>
              </div>
              <CardTitle className="font-display text-2xl text-balance sm:text-3xl">
                日课 → 潮汐 → 市集
              </CardTitle>
              <CardDescription className="max-w-lg text-sm leading-relaxed">
                每次只专攻单一记忆模式，先认意思再间隔提取，最后在市集里把词用出来。
              </CardDescription>
            </div>
            <CampPracticeCta options={dayOptions} readyIds={autoIds} />
          </CardHeader>
          <CardContent className="pt-0">
            {/* PR2: 步骤条降为次文；PR7: 潮汐/市集首成功前灰态 */}
            <CampTodaySteps steps={steps} />
          </CardContent>
        </Card>
      </section>

      {/* 拼写残片墙：轨道下；非导航项 */}
      <section aria-label="拼写残片墙">
        <FormShardWall labels={labels} questTargetsById={questTargetsById} />
      </section>

      {/* 营地账本：一行折叠；旁注替代大横幅 */}
      <section>
        <CampLedger
          floor={{
            ready: counts.ready,
            lemmas: counts.lemmas,
            partial: counts.partial,
            pending: counts.pending,
            forms: counts.forms,
            license: meta.pack.license,
            coverageNote: meta.pack.coverage_note ?? "",
          }}
        />
      </section>
    </div>
  );
}
