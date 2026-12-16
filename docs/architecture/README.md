# Echo Shards 架构总览与指标驱动演进计划

> **设计原则**：前期拒绝过度设计，保持单仓、本地优先与确定性核心；但在关键边界预留清晰契约（Seams），**只有当真实业务/性能指标触达阈值时，才按阶段解锁下一层基础设施**。

## 1. 当前基线与核心不变量（全阶段不变）

无论系统演进到哪个阶段，以下 5 条架构红线始终由代码和 CI 门禁（`npm run check`）强制守护：

1. **模型只提案，代码掌排期**：`TideScheduler.rate` 是 `due`、`stability`、`scheduled_days` 的唯一写入口；`assertNoScheduleFields` 拦截任何携带排期字段的 Agent 负载。
2. **单次单模 + 冷却与亮灯解耦**：同一学习回合内硬锁单一高负荷加工模式（允许低负荷听音辅助，TOPRA）；跨模式切换采用时间戳冷却（默认 2 小时，见 [ADR-002](./adrs.md)）；拼写残片墙亮灯继续要求跨不同自然日 ≥ 2 次成功提取（反映睡眠期系统整合）。
3. **记忆与实战分轨**：`cards`（FSRS 提取）与 `quest_runs`（市集信息差成交）、`daily_cues`（日常开口打卡）数据表与评分链路严格隔离；发音听写永不映射为 FSRS 评级。
4. **词库诚实、血缘可溯与许可证隔离**：NGSL-Spoken 1.2（CC BY-SA 4.0）与 ECDICT（MIT）来源清晰标注；未审词条保持空 `gloss_zh`，严禁模型编造释义。鉴于 CC BY-SA 4.0 的相同方式共享（ShareAlike）条款，基础词表与自研例句/市集脚本在数据层物理分离，运行时按 `lexeme_id` 关联。
5. **事件日志为单一事实源**：所有学习动作写入可幂等重放的 `learning_events`（客户端缓冲或服务端 PostgreSQL），确保从本地到云端平滑迁移。

## 2. 指标驱动的分阶段演进路线（Metric-Gated Roadmap）

**铁律：未触达“进入阈值”前，严禁提前引入下一阶段的组件或运维复杂度。**

| 阶段 | 定位与核心范围 | 当前/目标技术栈 | 进入下一阶段的量化触发指标 | 明确不做（防过度设计） |
| :--- | :--- | :--- | :--- | :--- |
| **Stage 0（当前）** | 单机本地优先 MVP + 零摩擦心流闭环 | Next.js (M3 UI) + `packages/core` + `localStorage`/IndexedDB + 首轮 Web Speech / 后台静默 Kokoro·Whisper + 静态 YAML 市集 | 连续 14 天个人/种子用户稳定使用，且出现跨设备同步需求或种子用户 ≥ 10 人 | 不接外部消息队列、不建独立向量库、不部署 K8s/Keycloak |
| **Stage 1（近期）** | 跨设备云端权威账本 + 2h 跨模式冷却 + 零摩擦沉浸流 | 接入 Supabase PostgreSQL + RLS（`learner_id = auth.uid()`）+ `pgvector`（启用 `hnsw.iterative_scan`）+ 离线 Write-Ahead 队列幂等同步 | 日活学习者（DAU）≥ 50，或静态市集脚本无法满足动态对话需求 | 不引入独立 LLM Gateway 集群、不拆分微服务 |
| **Stage 2（成长期）** | 受控动态市集 AI 对话 + 轻量可观测与 FinOps 限额 | 边缘 API 统一 LLM Proxy（优先 Cloudflare AI Gateway 或 MIT 开源 LiteLLM Proxy：分级路由 + Prompt Caching + 单人日 Token 上限）+ 基础 OTel Trace 与错误告警 + `pgvector` `halfvec` 量化 | MAU ≥ 1,000，或月度 LLM 账单 ≥ $200，或向量索引工作集逼近常驻内存上限 | 不引入 Neo4j / 独立 Qdrant / 企业 SIEM |
| **Stage 3（规模化）** | 高并发扩展、全栈 SRE 与容灾合规 | 独立 LLM Gateway + Model Registry + `pgvectorscale` / 溢出迁移 Qdrant + PITR 跨区容灾与季度恢复演练 | 启用 `halfvec` / `pgvectorscale` 后向量检索 P95 仍 > 100 ms（或 HNSW 工作集超出常驻内存），或企业/B2B 客户要求 SLA ≥ 99.9% 与合规审计 | 仅按瓶颈按需拆分，保持核心领域包纯函数化 |

## 3. 分层架构与可扩展接缝（Extensibility Seams）

```mermaid
flowchart TB
  subgraph Client["体验与端侧层 (apps/web)"]
    UI["Material 3 沉浸学习壳 (营地 / 沉浸流 / 市集 / 跟读)"]
    Voice["端侧语音 (首轮 Web Speech -> Worker 后台静默 Kokoro/Whisper)"]
    Sync["EventStore 抽象层 (Stage 0: Local -> Stage 1: Sync Queue)"]
  end

  subgraph Core["确定性领域核 (packages/core - 零外部依赖)"]
    Sched["TideScheduler (FSRS 唯一排期权威)"]
    Gate["WordTideGate (2h 跨模式冷却 + 跨夜亮灯)"]
    Quest["checkMustElicit (市集硬核验)"]
  end

  subgraph Future["按指标解锁的云端扩展面 (Stage 1 -> Stage 3)"]
    API["REST / OpenAPI 边缘接口 (Cloudflare Workers)"]
    PG["PostgreSQL + RLS + pgvector (Stage 1+ 权威账本)"]
    GW["LLM Gateway (Cloudflare / LiteLLM) + OTel (Stage 2+)"]
  end

  UI --> Voice
  UI --> Sync
  UI --> Core
  Sync -. "Stage 1 指标触发后接通" .-> API
  API -. "Stage 1+" .-> PG
  API -. "Stage 2+" .-> GW
```

### 预留的 4 条核心可扩展接缝（无需推倒重写）

1. **`EventStore` 存储接缝**：前端与核心包只面向事件流（`append` / `snapshot` / `replay`）编程。Stage 0 落本地 `localStorage`/文件；Stage 1 替换为带 `event_id` 幂等键的 Supabase PostgreSQL 同步器，业务代码零侵入。
2. **`WordTideGate` 策略配置接缝**：冷却时长（默认 2 小时，支持 30 分钟 / 2 小时 / 4 小时）与跨夜亮灯阈值（默认 2 个自然日）全部参数化配置，方便按留存数据做 A/B 调优。
3. **`LLMProvider` 网关接缝**：`EchoBroker` 与 `ForgeSmith` 不直连特定模型 SDK，统一走标准接口，Stage 2 只需切换至带缓存、降级与单人 Token 限额的统一代理（Cloudflare AI Gateway 或 LiteLLM Proxy）。
4. **`VoiceProvider` 端侧隔离接缝**：首轮使用 Web Speech API 零下载开练，后续在 Web Worker 静默拉取 Kokoro/Whisper 并在低内存或加载失败时自动降级，且接口返回值严禁暴露给 `TideScheduler.rate`。

## 4. 核心观测指标体系（驱动演进的仪表盘）

无需在 Stage 0 部署重型监控栈，但从 Stage 0 起通过本地事件日志即可统计以下 5 个北极星指标，用来决定是否推进下一阶段：

| 指标 | 定义 | 健康基准 | 异常时触发的动作 |
| :--- | :--- | :--- | :--- |
| **冷启动 60s 首词到达率** | 首次打开到完成第 1 个词初遇的比例 | ≥ 80% | 若偏低，继续削减首页与日课前配置步骤，确认未在首轮阻塞下载端侧语音模型 |
| **单轮 5 词完课率** | 进入沉浸流后走完 5 词提取的比例 | ≥ 75% | 若偏低，检查默认词量（降为 3 词）或防挫败缓冲 |
| **2h 冷却后日内回访率** | 当天练完词义、2 小时后开启第二模态的比例 | ≥ 35% | 用于校准 30m / 2h / 4h 最优冷却阈值 |
| **现实开口日均打卡数** | `daily_cue_spoken` 事件日均触发次数 | ≥ 2 次/天 | 若偏低，优化总结页一键场景芯片与首页触发卡位置 |
| **跨夜留存亮灯率** | 次日再次提取 `grade ≥ 3` 点亮残片的比例 | ≥ 65% | 低于 50% 时调优初遇例句质量或 FSRS 初始间隔 |

## 5. 文档导航

- [学习心流、交互逻辑与全站页面设计](./learning-flow-and-ux.md)
- [架构决策记录（ADR）与分阶段上线门禁（PRR）](./adrs.md)
- [现有代码基线说明](../../ARCHITECTURE.md)
- [历史演进设计参考](../evolution-architecture.md)