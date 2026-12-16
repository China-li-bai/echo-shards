# 架构决策记录（ADRs）与分阶段上线门禁（PRR）

本文档记录 **Echo Shards（言灵残片）** 的核心架构权衡，以及按演进阶段划分的最小必要上线门禁（避免在 Stage 0/1 承担 Stage 3 的重运维成本）。

## ADR-001：确定性调度权威与 Agent 提案权彻底解耦

- **状态**：Accepted（已落地，由 `assert-e2a` / `assert-e2b` 守护）
- **背景**：LLM 存在数值幻觉与状态漂移风险，直接让模型控制复习间隔会破坏 FSRS 数学收敛性，也会使客户端篡改难以校验。
- **决策**：
  - `TideScheduler.rate` 为 `due`、`stability`、`scheduled_days` 的唯一写入口。
  - 所有 Agent 输出负载必须经过 `assertNoScheduleFields` 静态/运行时阻断；越权尝试由 `EvalSentinel` 记入 `policy_breach`。
  - 客户端快照恢复必须重放 `ReviewLog` 校验，状态不一致时抛出 `TideRestoreError` 并安全重置；**若启用 `ts-fsrs` 的 `enable_fuzz`，必须基于 `review_id` 派生确定性随机种子**，确保多端重放得到完全一致的 `due` 日期。
- **备选方案**：由 LLM 动态推荐复习间隔（灵活但不可复现、Token 成本高且不可审计）。
- **后果与缓解**：排期算法变更需通过代码发布；换取了 100% 确定性、离线可运行与未来服务端权威同步的无缝兼容。

## ADR-002：将“日内跨模式冷却（2–4 小时）”与“跨夜掌握亮灯（≥2 自然日）”解耦

- **状态**：Proposed（待改造 `packages/core/src/agents/word-tide-gate.ts`）
- **背景**：TOPRA（Barcroft, 2002, 2003, 2004）说明的是单次任务内高负荷加工资源的并发竞争，而非不同模式必须隔夜；记忆巩固研究表明清醒期突触巩固与倒摄干扰衰减发生在数小时尺度（Wixted, 2004; Dudai, 2004），而整夜睡眠（12–24h）主要服务于系统级词汇整合（Dumay & Gaskell, 2007）。原有 `sameDayDefer` 一刀切隔夜锁会打断学习者“上午认义、下午拼写/开口”的日内节奏。
- **决策**：
  - **单轮内**：继续硬锁单一高负荷加工模式（允许低负荷听音辅助，TOPRA 护栏不变）。
  - **跨模式切换**：改为基于 `ReviewLog.reviewed_at` 时间戳的可配置冷却期，默认 **2 小时**（受突触巩固理论启发的工程默认值，支持 **30 分钟 / 2 小时 / 4 小时** 三档，后续按回访率数据校准）。
  - **长期掌握亮灯**：`form-shard-wall` 继续要求**不同自然日 ≥ 2 次 `grade ≥ 3` 提取**才亮灯，诚实反映跨夜巩固结果。
- **备选方案**：维持 24 小时跨夜全锁（实现最简单但挫伤高频推进心流）；完全取消冷却（易引发刚刷完义界立刻机械刷形界的短期伪记忆）。
- **后果与缓解**：需同步更新 `assert-word-tide-gate.mjs` 断言与 UI 冷却倒计时文案（如「词义刚沉淀，约 X 分钟后可开拼写」）。

## ADR-003：端侧优先语音推理、零下载冷启动与发音评估隔离

- **状态**：Accepted（已落地，由 `assert-e8a-pronunciation-boundary.mjs` 守护）
- **背景**：云端实时 TTS/STT 边际成本高，且用户录音涉及敏感生物声纹；同时自动发音打分误差大，混入 FSRS 会污染记忆曲线并加重零基础开口焦虑。但端侧量化模型（Kokoro TTS ~86 MB + Whisper STT ~15–40 MB）首次拉取体积较大，若阻塞冷启动会损害 60 秒首词到达率，且移动端浏览器存在显存/WebGPU 兼容性限制。
- **决策**：
  - **零下载冷启动 + 后台静默升级**：首轮学习默认立即使用零下载的原生 Web Speech API 保证秒开；用户完成首轮后，再于独立 **Web Worker** 中后台静默预下载 Kokoro TTS 与 Whisper STT 至浏览器 Cache API，就绪后无缝切换，低内存设备或加载失败自动回退 Web Speech API。
  - **隐私边界**：录音仅保存在本地 IndexedDB，默认不上传云端。
  - **评分隔离**：听写匹配结果仅作“词是否说到”的温和提示，严禁映射为 FSRS `Grade`。
- **后果与缓解**：首轮音质略逊于端侧神经语音，但彻底消除了 120+ MB 首次下载阻塞，保护了冷启动转化与移动端稳定性。

## ADR-004：渐进式数据架构（Local-First → 统一 PostgreSQL → 按阈值拆分）

- **状态**：Accepted（遵循不过度设计原则）
- **背景**：早期用户量小，直接上独立向量库（Qdrant）、图数据库（Neo4j）与 Kafka/K8s 会引入远超业务价值的运维负担。
- **决策**：
  - **Stage 0**：客户端 `localStorage`/IndexedDB + 本地事件快照，零云端数据库运维。
  - **Stage 1**：单一 Supabase PostgreSQL 实例承载关系账本（`cards`、`review_logs`、`learning_events`、`quest_runs`）、原生 RLS 多租户隔离与 `pgvector` 记忆检索；**多租户 RLS 向量查询必须开启 `pgvector 0.8+` 的 `hnsw.iterative_scan = relaxed_order`**（或对小租户走精确扫描/分区），防止 HNSW 后过滤导致召回率骤降。
  - **Stage 2 过渡优化与 Stage 3 逃生门**：当向量检索 P95 > 100 ms 或 HNSW 索引工作集超出可用内存时，**优先启用 `halfvec`（FP16 量化，内存减半）或 `pgvectorscale`（StreamingDiskANN）**；仅当上述优化后 P95 仍 > 100 ms 或需要亚 20 ms 强并发过滤检索时，再拆分独立向量库（如 Qdrant）。仅当月度 LLM 成本 ≥ $200 或 DAU ≥ 500 时独立部署 LLM Gateway（优先复用 Cloudflare AI Gateway 或 MIT 开源 LiteLLM Proxy，不自研网关）与完整 OTel/Grafana 栈。

## 分阶段上线就绪门禁（Stage-Scoped PRR Checklist）

### Stage 0 / Stage 1 必过门禁（当前与近期）
- [x] **核心不变量 CI 守护**：`npm run check` 全绿（含 `assert-e2a/e2b/e8a`、`assert-pr1`～`pr8`、`enrichment:validate`）。
- [x] **多租户 RLS 策略回归**：本地 PGlite 校验通过（`assert-e6a-rls.mjs`）。
- [x] **端侧语音隐私与降级**：录音不出端、首轮 Web Speech 零下载秒开、后台 Worker 加载失败自动回退。
- [ ] **ADR-002 落地**：`WordTideGate` 支持 2 小时可配置冷却，且与残片墙跨夜亮灯解耦。
- [ ] **零摩擦主路径**：首页一键装配 `day-plan.v1` 直达 `/look`，消除冷启动前配置墙。
- [ ] **Stage 1 云端同步**：接入 PostgreSQL 权威账本（含 `hnsw.iterative_scan` 与确定性 fuzz 种子）+ 客户端离线幂等补传（触发条件：跨设备需求或种子用户 ≥ 10）。

### Stage 2 / Stage 3 延后门禁（触达指标后再开启）
- [ ] **LLM Gateway 治理**：复用 Cloudflare AI Gateway 或 LiteLLM Proxy，统一鉴权、PII 脱敏、分级路由、Prompt Caching 与单用户日 Token 硬上限（触发条件：DAU ≥ 50 或启用动态 LLM 市集）。
- [ ] **可观测与 SIEM 审计**：全链路 OpenTelemetry `trace_id` + `policy_breach` 实时告警（触发条件：MAU ≥ 1,000）。
- [ ] **容灾与恢复演练**：PostgreSQL PITR 跨区备份与季度 RTO ≤ 30 分钟恢复演练（触发条件：公开运营 / SLA 承诺）。