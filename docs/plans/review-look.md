这次改造的核心目标是把冷启动路径压缩为 **「首页 1 次点击 → `/look` 音义初遇 → `/review` 提取·激活·锚定 → 首页日常触发打卡」** 的单一心流闭环，同时严格守住仓库现有的 `assert-pr1`～`pr8`、`assert-e3b` 与 `assert-e8a` 校验门禁。

## 1. 营地首页（`/`）低保真原型与改造要点

```svg
<svg viewBox="0 0 680 390" xmlns="http://www.w3.org/2000/svg">
  <style>
    text { font-family: 'Google Sans Flex', var(--font-family, 'Google Sans', sans-serif); font-weight: 400; stroke: none; }
    .t-l1 { font-size: 15px; fill: var(--text-primary, #1f1f1f); fill: light-dark(#1f1f1f, #e3e3e3); }
    .t-l2 { font-family: 'Google Sans Code', ui-monospace, monospace; font-size: 12px; font-style: italic; fill: var(--text-secondary, #5f6368); fill: light-dark(#5f6368, #9aa0a6); }
    .t-l4 { font-size: 13px; fill: var(--text-secondary, #5f6368); fill: light-dark(#5f6368, #9aa0a6); }
    .t-cta { font-size: 14px; fill: var(--accent, #006a6a); fill: light-dark(#005050, #9dd2ff); }
    .frame { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #1a1c1e); stroke: var(--border, #727676); stroke: light-dark(#c4c7c5, #444746); stroke-width: 1.25; }
    .card { fill: var(--bg-card, #f4f5f4); fill: light-dark(#f4f5f4, #242628); stroke: var(--border, #c4c7c5); stroke: light-dark(#d8dbd9, #3c4043); stroke-width: 1; }
    .card-soft { fill: var(--bg-card, #f4f5f4); fill: light-dark(#f4f5f4, #242628); stroke: none; }
    .pill { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #2d2f33); stroke: var(--border, #c4c7c5); stroke: light-dark(#c4c7c5, #52565a); stroke-width: 1; }
    .pill-focal { fill: var(--accent-container, #d2ecec); fill: light-dark(#d2ecec, #17373a); stroke: var(--accent, #006a6a); stroke: light-dark(#006a6a, #7dd3d3); stroke-width: 1.25; }
    .shard { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #2d2f33); stroke: var(--border, #c4c7c5); stroke: light-dark(#c4c7c5, #52565a); stroke-width: 1; }
    .divider { fill: none; stroke: var(--grid, #e3e3e3); stroke: light-dark(#e3e3e3, #33363a); stroke-width: 1; }
  </style>

  <rect class="frame" x="36" y="16" width="608" height="358" rx="18" />

  <text class="t-l1" x="58" y="42" dominant-baseline="central">言灵残片</text>
  <rect class="pill-focal" x="352" y="29" width="54" height="26" rx="13" />
  <text class="t-cta" x="379" y="42" text-anchor="middle" dominant-baseline="central">营地</text>
  <text class="t-l4" x="434" y="42" text-anchor="middle" dominant-baseline="central">日课</text>
  <text class="t-l4" x="498" y="42" text-anchor="middle" dominant-baseline="central">市集(锁)</text>
  <text class="t-l4" x="580" y="42" text-anchor="middle" dominant-baseline="central">跟读(锁)</text>
  <line class="divider" x1="36" y1="66" x2="644" y2="66" />

  <rect class="card" x="58" y="78" width="564" height="148" rx="18" />
  <rect class="pill-focal" x="76" y="92" width="144" height="24" rx="12" />
  <text class="t-cta" x="148" y="104" text-anchor="middle" dominant-baseline="central">今日轨道 · 先练意思</text>
  <text class="t-l4" x="604" y="104" text-anchor="end" dominant-baseline="central">今日 0/5 词（断签切轻装日）</text>

  <text class="t-l1" x="76" y="136" dominant-baseline="central">先认识几个词，再试着记起来。</text>

  <rect class="pill-focal" x="76" y="152" width="198" height="34" rx="17" />
  <text class="t-cta" x="175" y="169" text-anchor="middle" dominant-baseline="central">开始今天的练习（直达初遇）</text>

  <rect class="pill" x="288" y="156" width="118" height="26" rx="13" />
  <text class="t-l4" x="347" y="169" text-anchor="middle" dominant-baseline="central">换一批词 /day</text>

  <rect class="pill" x="76" y="196" width="156" height="22" rx="11" />
  <text class="t-l4" x="154" y="207" text-anchor="middle" dominant-baseline="central">1 · 日课 初遇</text>
  <rect class="pill" x="246" y="196" width="156" height="22" rx="11" />
  <text class="t-l4" x="324" y="207" text-anchor="middle" dominant-baseline="central">2 · 潮汐 提取</text>
  <rect class="pill" x="416" y="196" width="188" height="22" rx="11" />
  <text class="t-l4" x="510" y="207" text-anchor="middle" dominant-baseline="central">3 · 市集 练完一轮再来</text>

  <rect class="card-soft" x="58" y="238" width="564" height="56" rx="16" />
  <text class="t-l1" x="76" y="258" dominant-baseline="central">今日日常触发：泡咖啡时开口说一句</text>
  <text class="t-l2" x="76" y="278" dominant-baseline="central">actually — It is actually pretty easy.</text>
  <rect class="pill" x="424" y="252" width="72" height="28" rx="14" />
  <text class="t-l4" x="460" y="266" text-anchor="middle" dominant-baseline="central">听一句</text>
  <rect class="pill-focal" x="506" y="252" width="98" height="28" rx="14" />
  <text class="t-cta" x="555" y="266" text-anchor="middle" dominant-baseline="central">刚说了一句</text>

  <rect class="card" x="58" y="306" width="372" height="56" rx="16" />
  <text class="t-l1" x="76" y="325" dominant-baseline="central">拼写残片墙</text>
  <text class="t-l4" x="76" y="346" dominant-baseline="central">练过意思并隔夜后出现</text>
  <rect class="shard" x="256" y="320" width="32" height="28" rx="4" />
  <rect class="shard" x="296" y="320" width="32" height="28" rx="4" />
  <rect class="shard" x="336" y="320" width="32" height="28" rx="4" />
  <rect class="shard" x="376" y="320" width="32" height="28" rx="4" />

  <rect class="card-soft" x="444" y="306" width="178" height="56" rx="16" />
  <text class="t-l4" x="533" y="334" text-anchor="middle" dominant-baseline="central">营地账本（默认折叠）</text>
</svg>
```

* **一键自动装配直达 `/look**`：改造 `page.tsx` 与 `camp-practice-cta.tsx`，点击「开始今天的练习」时若本地尚无当日 `echo-shards.day-plan.v1`，直接按高频就绪词库 + FSRS 到期队列自动装配 5 词并写入 `localStorage`，跳过 `/day` 配置墙直达 `/look?aspect=meaning&from=day&ids=...`。
* **断签轻装日切片**：若检测到 FSRS 到期积压超过 20 词，不展示红色积压总数，自动取最易唤回的 5 个到期词装配「轻装复盘」计划。
* **门禁兼容**：保留 `camp-practice-cta.tsx` 中的「先认识几个词，再试着记起来。」「开始今天的练习」「练完一轮再来」等断言文案；`/day` 退居主 CTA 右侧次级轻入口「换一批词」。

## 2. 音义初遇（`/look`）低保真原型与改造要点

```svg
<svg viewBox="0 0 680 316" xmlns="http://www.w3.org/2000/svg">
  <style>
    text { font-family: 'Google Sans Flex', var(--font-family, 'Google Sans', sans-serif); font-weight: 400; stroke: none; }
    .t-word { font-size: 24px; fill: var(--text-primary, #1f1f1f); fill: light-dark(#1f1f1f, #e3e3e3); }
    .t-l1 { font-size: 15px; fill: var(--text-primary, #1f1f1f); fill: light-dark(#1f1f1f, #e3e3e3); }
    .t-l2 { font-family: 'Google Sans Code', ui-monospace, monospace; font-size: 13px; font-style: italic; fill: var(--text-secondary, #5f6368); fill: light-dark(#5f6368, #9aa0a6); }
    .t-l4 { font-size: 13px; fill: var(--text-secondary, #5f6368); fill: light-dark(#5f6368, #9aa0a6); }
    .t-cta { font-size: 14px; fill: var(--accent, #006a6a); fill: light-dark(#005050, #9dd2ff); }
    .frame { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #1a1c1e); stroke: var(--border, #727676); stroke: light-dark(#c4c7c5, #444746); stroke-width: 1.25; }
    .card { fill: var(--bg-card, #f4f5f4); fill: light-dark(#f4f5f4, #242628); stroke: var(--border, #c4c7c5); stroke: light-dark(#d8dbd9, #3c4043); stroke-width: 1; }
    .pill { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #2d2f33); stroke: var(--border, #c4c7c5); stroke: light-dark(#c4c7c5, #52565a); stroke-width: 1; }
    .pill-focal { fill: var(--accent-container, #d2ecec); fill: light-dark(#d2ecec, #17373a); stroke: var(--accent, #006a6a); stroke: light-dark(#006a6a, #7dd3d3); stroke-width: 1.25; }
    .seg-on { fill: var(--accent, #006a6a); fill: light-dark(#006a6a, #7dd3d3); stroke: none; }
    .seg-off { fill: var(--grid, #e3e3e3); fill: light-dark(#e3e3e3, #3c4043); stroke: none; }
  </style>

  <rect class="frame" x="36" y="16" width="608" height="284" rx="18" />

  <text class="t-l4" x="60" y="42" dominant-baseline="central">← 退出</text>
  <rect class="seg-on" x="150" y="34" width="88" height="6" rx="3" />
  <rect class="seg-off" x="248" y="34" width="88" height="6" rx="3" />
  <rect class="seg-off" x="346" y="34" width="88" height="6" rx="3" />
  <rect class="seg-off" x="444" y="34" width="88" height="6" rx="3" />
  <text class="t-cta" x="194" y="54" text-anchor="middle" dominant-baseline="central">1 初遇</text>
  <text class="t-l4" x="292" y="54" text-anchor="middle" dominant-baseline="central">2 提取</text>
  <text class="t-l4" x="390" y="54" text-anchor="middle" dominant-baseline="central">3 激活</text>
  <text class="t-l4" x="488" y="54" text-anchor="middle" dominant-baseline="central">4 锚定</text>
  <text class="t-l4" x="620" y="42" text-anchor="end" dominant-baseline="central">1 / 5</text>

  <rect class="card" x="110" y="76" width="460" height="158" rx="18" />
  <text class="t-l4" x="340" y="98" text-anchor="middle" dominant-baseline="central">音义初遇 · 先听音看义，不考拼写</text>
  <text class="t-word" x="340" y="130" text-anchor="middle" dominant-baseline="central">actually</text>

  <rect class="pill" x="220" y="150" width="114" height="26" rx="13" />
  <text class="t-l4" x="277" y="163" text-anchor="middle" dominant-baseline="central">播音 (Space)</text>
  <rect class="pill" x="346" y="150" width="114" height="26" rx="13" />
  <text class="t-l4" x="403" y="163" text-anchor="middle" dominant-baseline="central">0.8x 慢速</text>

  <text class="t-l1" x="340" y="196" text-anchor="middle" dominant-baseline="central">实际上；其实</text>
  <text class="t-l2" x="340" y="218" text-anchor="middle" dominant-baseline="central">It is actually pretty easy.</text>

  <rect class="pill-focal" x="218" y="250" width="244" height="36" rx="18" />
  <text class="t-cta" x="340" y="268" text-anchor="middle" dominant-baseline="central">认识了，下一个 (Enter)</text>
</svg>
```

* **沉浸无导航壳 + 4 段式进度条**：抽出共享组件 `SessionProgressBar`（stage 1–4：初遇 / 提取 / 激活 / 锚定），`/look` 点亮第 1 段，隐藏顶栏多余导航以压低外在认知负荷。
* **零下载朗读 + 键盘心流**：切卡自动触发 Web Speech API 播音（不阻塞加载端侧大模型），支持 `Space` 重播、`Enter` 切下一词；看完最后 1 词平滑无缝进入 `/review`。

## 3. 提取·激活·锚定三拍流（`/review`）低保真原型与改造要点

```svg
<svg viewBox="0 0 680 340" xmlns="http://www.w3.org/2000/svg">
  <style>
    text { font-family: 'Google Sans Flex', var(--font-family, 'Google Sans', sans-serif); font-weight: 400; stroke: none; }
    .t-l1 { font-size: 14px; fill: var(--text-primary, #1f1f1f); fill: light-dark(#1f1f1f, #e3e3e3); }
    .t-word { font-size: 18px; fill: var(--text-primary, #1f1f1f); fill: light-dark(#1f1f1f, #e3e3e3); }
    .t-l4 { font-size: 12px; fill: var(--text-secondary, #5f6368); fill: light-dark(#5f6368, #9aa0a6); }
    .t-cta { font-size: 12px; fill: var(--accent, #006a6a); fill: light-dark(#005050, #9dd2ff); }
    .card { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #1a1c1e); stroke: var(--border, #c4c7c5); stroke: light-dark(#c4c7c5, #444746); stroke-width: 1.25; }
    .box { fill: var(--bg-card, #f4f5f4); fill: light-dark(#f4f5f4, #242628); stroke: none; }
    .pill { fill: var(--bg, #ffffff); fill: light-dark(#ffffff, #2d2f33); stroke: var(--border, #c4c7c5); stroke: light-dark(#c4c7c5, #52565a); stroke-width: 1; }
    .pill-focal { fill: var(--accent-container, #d2ecec); fill: light-dark(#d2ecec, #17373a); stroke: var(--accent, #006a6a); stroke: light-dark(#006a6a, #7dd3d3); stroke-width: 1.25; }
    .seg-on { fill: var(--accent, #006a6a); fill: light-dark(#006a6a, #7dd3d3); stroke: none; }
    .seg-off { fill: var(--grid, #e3e3e3); fill: light-dark(#e3e3e3, #3c4043); stroke: none; }
  </style>

  <rect class="card" x="32" y="20" width="192" height="300" rx="16" />
  <rect class="seg-on" x="48" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="89" y="34" width="36" height="4" rx="2" />
  <rect class="seg-off" x="130" y="34" width="36" height="4" rx="2" />
  <rect class="seg-off" x="171" y="34" width="36" height="4" rx="2" />
  <text class="t-cta" x="128" y="54" text-anchor="middle" dominant-baseline="central">拍 2 · 单模提取</text>

  <rect class="box" x="46" y="70" width="164" height="92" rx="12" />
  <text class="t-l4" x="128" y="88" text-anchor="middle" dominant-baseline="central">新词 · 第一次练</text>
  <text class="t-word" x="128" y="114" text-anchor="middle" dominant-baseline="central">actually</text>
  <text class="t-l4" x="128" y="142" text-anchor="middle" dominant-baseline="central">按 Space 揭晓释义</text>

  <rect class="pill" x="46" y="176" width="78" height="34" rx="12" />
  <text class="t-l4" x="85" y="193" text-anchor="middle" dominant-baseline="central">1 忘了</text>
  <rect class="pill" x="132" y="176" width="78" height="34" rx="12" />
  <text class="t-l4" x="171" y="193" text-anchor="middle" dominant-baseline="central">2 模糊</text>
  <rect class="pill-focal" x="46" y="218" width="78" height="34" rx="12" />
  <text class="t-cta" x="85" y="235" text-anchor="middle" dominant-baseline="central">3 记得</text>
  <rect class="pill" x="132" y="218" width="78" height="34" rx="12" />
  <text class="t-l4" x="171" y="235" text-anchor="middle" dominant-baseline="central">4 很熟</text>
  <text class="t-l4" x="128" y="286" text-anchor="middle" dominant-baseline="central">连错 2 次切 8s 缓冲卡</text>

  <rect class="card" x="244" y="20" width="192" height="300" rx="16" />
  <rect class="seg-on" x="260" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="301" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="342" y="34" width="36" height="4" rx="2" />
  <rect class="seg-off" x="383" y="34" width="36" height="4" rx="2" />
  <text class="t-cta" x="340" y="54" text-anchor="middle" dominant-baseline="central">拍 3 · 迁移激活</text>

  <rect class="box" x="258" y="70" width="164" height="78" rx="12" />
  <text class="t-l1" x="340" y="92" text-anchor="middle" dominant-baseline="central">用这个词写一句</text>
  <text class="t-l4" x="340" y="114" text-anchor="middle" dominant-baseline="central">中文义：实际上；其实</text>
  <text class="t-cta" x="340" y="134" text-anchor="middle" dominant-baseline="central">点此偷看英文</text>

  <rect class="pill" x="258" y="160" width="164" height="48" rx="12" />
  <text class="t-l4" x="340" y="184" text-anchor="middle" dominant-baseline="central">先开口说，再写短句…</text>

  <rect class="pill-focal" x="258" y="220" width="164" height="32" rx="16" />
  <text class="t-cta" x="340" y="236" text-anchor="middle" dominant-baseline="central">提交短句 (Enter)</text>
  <text class="t-l4" x="340" y="286" text-anchor="middle" dominant-baseline="central">首次正确率低自动降 3 词</text>

  <rect class="card" x="456" y="20" width="192" height="300" rx="16" />
  <rect class="seg-on" x="472" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="513" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="554" y="34" width="36" height="4" rx="2" />
  <rect class="seg-on" x="595" y="34" width="36" height="4" rx="2" />
  <text class="t-cta" x="552" y="54" text-anchor="middle" dominant-baseline="central">拍 4 · 情境锚定</text>

  <text class="t-l1" x="552" y="82" text-anchor="middle" dominant-baseline="central">选 1 个日常触发场景</text>
  <rect class="pill-focal" x="470" y="100" width="78" height="28" rx="14" />
  <text class="t-cta" x="509" y="114" text-anchor="middle" dominant-baseline="central">泡咖啡</text>
  <rect class="pill" x="556" y="100" width="78" height="28" rx="14" />
  <text class="t-l4" x="595" y="114" text-anchor="middle" dominant-baseline="central">等电梯</text>
  <rect class="pill" x="470" y="136" width="78" height="28" rx="14" />
  <text class="t-l4" x="509" y="150" text-anchor="middle" dominant-baseline="central">通勤</text>
  <rect class="pill" x="556" y="136" width="78" height="28" rx="14" />
  <text class="t-l4" x="595" y="150" text-anchor="middle" dominant-baseline="central">睡前</text>

  <rect class="box" x="470" y="176" width="164" height="44" rx="12" />
  <text class="t-l4" x="552" y="198" text-anchor="middle" dominant-baseline="central">如果泡咖啡，就说 actually</text>

  <rect class="pill-focal" x="470" y="232" width="164" height="32" rx="16" />
  <text class="t-cta" x="552" y="248" text-anchor="middle" dominant-baseline="central">保存并回营地</text>
  <text class="t-l4" x="552" y="286" text-anchor="middle" dominant-baseline="central">限绑 1–2 个，防线索冲突</text>
</svg>
```

* **单手键盘心流（注意输入框隔离）**：`Space` 揭晓/重播、`1–4` 提交 FSRS 评分、`Enter` 提交激活短句或进入下一张；当焦点位于 `<input>` / `<textarea>` 内时自动屏蔽单键快捷键，防止打字误触发。
* **一键场景芯片（锚定拍）**：总结页提供「泡咖啡 / 等电梯 / 通勤 / 睡前」4 枚预设芯片，点击即填入 If-Then 触发文案并持久化至 `echo-shards.daily-cues.v1`（限制单日 1–2 条），回到 `/` 首页自动置顶展示。
* **严守门禁红线**：不渲染 `prompt.cefr`，保留「用这个词写一句」「新词 · 第一次练」「再练」「去练意思」等既有断言文本，绝不引入 `getUserMedia` 或发音打分映射。

## 4. P0 渐进式实施步骤

1. **抽离共享分段进度条与键盘快捷键 Hook:** 新增 2 个纯前端小组件.
新建 `apps/web/src/components/session-progress-bar.tsx`（接收 `stage: 1 | 2 | 3 | 4` 与 `current/total`）和 `apps/web/src/lib/use-session-hotkeys.ts`（统一处理 `Space`、`1–4`、`Enter`，并在输入框聚焦时自动静默）。


2. **改造首页 CTA 自动装配 day-plan.v1 直达 /look:** 修改 page.tsx 与 camp-practice-cta.tsx.
从 `page.tsx` 向 `CampPracticeCta` 传入已就绪高频词列表；点击「开始今天的练习」时，若当日无 `echo-shards.day-plan.v1`，按默认 5 词（或断签积压 >20 词时切 5 词轻装日）自动装配并落盘，路由直达 `/look?aspect=meaning&from=day&ids=...`，保留 `/day` 作为次级「换一批词」入口。


3. **升级 /look 沉浸音义初遇页:** 修改 look-ahead-gate.tsx.
挂载 `SessionProgressBar`（点亮第 1 段），补充 Web Speech API 播音与 0.8x 慢速按钮，绑定 `Space` 重播与 `Enter` 下一词，最后 1 词结束直接跳转 `/review`。


4. **升级 /review 三拍心流与一键场景芯片:** 修改 review-session.tsx.
按当前步骤动态点亮 `SessionProgressBar` 第 2/3/4 段；接入 `Space` 揭晓与 `1–4` FSRS 评分快捷键；在总结锚定区加入「泡咖啡 / 等电梯 / 通勤 / 睡前」一键芯片写入 `echo-shards.daily-cues.v1`（保留所有 `assert-pr3/pr4/pr5/e3b/e8a` 断言文案）。


5. **本地回归与门禁校验:** 验证所有既有不变量.
在仓库根目录运行 `npm run check`，确认 `assert-pr1`～`pr8`、`assert-e3b`、`assert-e8a` 全绿，并手动走查一次「首页 1 点击 → `/look` → `/review` → 首页触发卡」全链路。