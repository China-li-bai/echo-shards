# 音义初遇心流 · 任务树与 PR 序列

来源：[review-look.md](./review-look.md)。原则：仓库用 `scripts/assert-*.mjs` 当测试真源；每个 PR **先写断言 → 实现到绿 → 再开下一个**。不改 FSRS / 同日单方面 / 跨夜硬规则；不引入 `getUserMedia`、发音打分、`prompt.cefr`。

## 总目标

冷启动压成一条心流：

`/` 1 次点击 → `/look` 音义初遇 → `/review` 提取·激活·锚定 → `/` 日常触发打卡

门禁：`assert-pr1`～`pr8`、`assert-e3b`、`assert-e8a` 以及本序列新增 `assert-flow-*` 全绿，最终 `npm run check` 通过。

## 任务树

```text
P0 单一心流闭环
├── P0-A 共享骨架（本 PR）
│   ├── SessionProgressBar（stage 1–4：初遇/提取/激活/锚定 + current/total）
│   └── useSessionHotkeys（Space / 1–4 / Enter；输入框内屏蔽 Space 与数字键）
├── P0-B 营地一键开练
│   ├── 无当日 day-plan.v1 时自动装配 5 词并落盘
│   ├── 到期积压 >20 切 5 词轻装日（不展示红色积压数）
│   └── 主 CTA 直达 /look；/day 降为「换一批词」
├── P0-C /look 沉浸初遇
│   ├── 点亮进度条第 1 段；隐藏顶栏导航
│   ├── Web Speech 自动播音 + 0.8x；Space 重播、Enter 下一词
│   └── 最后一词结束进 /review（保留 PR5/PR6 合签文案）
├── P0-D /review 三拍 + 场景芯片
│   ├── 按 phase 点亮第 2/3/4 段；Space 揭晓、1–4 评分
│   ├── 锚定区 4 枚芯片写入 daily-cues.v1（单日 1–2 条）
│   └── 守住 pr3/pr4/pr5/e3b/e8a 文案与禁区
└── P0-E 回归
    └── npm run check + 手动全链路走查
```

## PR 安排（最小可实现切片）

| PR | 分支建议 | 改哪些文件 | 测试（先写后实现） | 合入门槛 |
| --- | --- | --- | --- | --- |
| **P0-A** | `feat/flow-p0-session-shell` | 新建 `session-progress-bar.tsx`、`use-session-hotkeys.ts` | `assert-flow-session-shell` | 新断言绿；旧门禁不回潮 |
| **P0-B** | `feat/flow-p0-camp-auto-day` | `assemble-day-plan.ts`（新）、`camp-practice-cta.tsx`、`page.tsx`、`day-desk.tsx` | `assert-flow-camp-auto-day` | + pr1/pr2/pr5/pr7 |
| **P0-C** | `feat/flow-p0-look-immerse` | `look-ahead-gate.tsx`、`look/page.tsx`、`site-header.tsx` | `assert-flow-look-immerse` | + pr5/pr6/e8a |
| **P0-D** | `feat/flow-p0-review-beats` | `review-session.tsx`、`camp-today-steps.tsx` | `assert-flow-review-beats` | + pr3/pr4/pr5/e3b/e8a |
| **P0-E** | 可并入 D 或单独 chore | `package.json` 已挂齐断言 | `npm run check` | 全绿 |

历史 `PR1`–`PR8` 是已合入的学徒路径门禁，**不要复用编号**。本序列用 `flow-p0-*`。

## 各 PR 测试方案

### P0-A · 共享骨架

运行时（tsx 导入纯函数，对齐 `assert-e3b`）：

- `Space` → `space`；`Enter` → `enter`；`1`–`4` → 对应评分
- `INPUT` / `TEXTAREA` / `contenteditable` 内：`Space` 与 `1`–`4` 为忽略（避免打字误触发）
- `Enter` 在输入框内仍为 `enter`（激活短句提交）
- `Ctrl`/`Meta`/`Alt` 修饰键忽略
- 其它键忽略

源码契约（对齐 `assert-pr6`）：

- 两文件存在；进度条可见文案仅为「初遇 / 提取 / 激活 / 锚定」与 `current / total`
- 不出现学徒面黑话：`FSRS`、`TOPRA`、`CEFR`、`aspect`、`getUserMedia`
- Hook 使用 `sessionHotkeyAction`，监听 `keydown`，输入框内不 `preventDefault` 空格

本 PR **不**改 `/look`、`/review` 挂载点（留给 C/D，避免半截心流）。

### P0-B · 营地一键开练

运行时：

- 无 `echo-shards.day-plan.v1`：装配恰好 5 个 id，`version === 1`，`day_id` 为上海日，`variant.aspect === "meaning"`
- 已有当日计划：不覆盖，返回已有 ids
- 到期卡 >20：只取稳定性最高的 5 张到期卡；装配结果不含积压总数文案
- 到期卡 ≤20：到期优先，不足用就绪高频词补齐到 5
- 0 词时不写盘

源码契约：

- 主按钮仍是「开始今天的练习」；副文「先认识几个词，再试着记起来。」
- 出现次级「换一批词」链到 `/day`；主路径不再冷启动进 `/day`
- 保留「练完一轮再来」
- 不渲染红色积压总数（禁止「积压」「欠」「due」上界面）

### P0-C · `/look` 沉浸初遇

源码契约：

- 挂载 `SessionProgressBar` 且 `stage={1}`
- `speechSynthesis` + `SpeechSynthesisUtterance`；有「播音」与「0.8x」
- `useSessionHotkeys`：`onSpace` 重播、`onEnter` 下一词
- 最后一词走 `goReview` / `buildReviewHref`（可无缝跳过结束页，但保留合签「看过了，试着写意思」「下一个」）
- 无 `getUserMedia`、无发音打分
- `/look` 路径顶栏隐藏主导航

### P0-D · `/review` 三拍

运行时：

- 芯片仅「泡咖啡 / 等电梯 / 通勤 / 睡前」
- 写入 `echo-shards.daily-cues.v1` `version:1`；单日超过 2 条拒绝追加
- 清空练习记录会清掉该键（前缀 `echo-shards.` 已覆盖）

源码契约：

- `SessionProgressBar`：`answer|grade` → 2，`use` → 3，`summary` → 4
- `useSessionHotkeys` 接 Space 揭晓与 1–4
- 保留「用这个词写一句」「新词 · 第一次练」「再练」「去练意思」
- 不渲染 `prompt.cefr`；无 `getUserMedia`

### P0-E

`npm run check`（含 `assert-pr1`～`pr8`、`assert-e3b`、`assert-e8a`、全部 `assert-flow-*`）。

## 明确不做（本序列）

- 轮级 `<75%` 自动降 3 词、连错 2 次 8s 缓冲卡（P1）
- 跨模式 2h 冷却（ADR-002）
- 市集热身卡、跟读台改造
- 改调度契约、音界进链、麦克风
