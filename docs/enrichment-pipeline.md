# Enrichment 审校管线（文字先行）

目标：给 NGSL-S pending lemmas 补 `gloss_zh` / `phonetic_text` / 例句，**禁止编造**。

人审批次见 [evolution-architecture.md](evolution-architecture.md) 第 4 节。剩余高频词可以用 MIT 协议的 ECDICT 一次性导入，不算模型填空。

## 命令

```bash
npm run enrichment:validate   # 形状 + pending 空 gloss 政策；违规非 0
npm run enrichment:queue      # 写出 content/lexemes/enrichment-queue.json（仅上游英义）
npm run enrichment:merge -- --from path/to/reviewed.json
npm run enrichment:merge -- --ecdict /tmp/ecdict.csv
```

## 流程

1. `enrichment:queue` 列出下一批评审行：`status=needs_review`，`gloss_zh=""`。
2. 人工编辑器填写 `gloss_zh`、`phonetic_text`、`example_sentence`（可改 `status` 为 `reviewed`）。
3. `enrichment:merge --from <reviewed>` 合并进 `enrichment-top50-zh.json`，再跑 `import:ngsl-s` + `enrichment:validate`。
4. 网页 `/enrichment` 只读展示队列与合并说明。

## ECDICT 剩余词导入

ECDICT（https://github.com/skywind3000/ECDICT ，MIT，Linwei）提供中文义与 IPA。全量 CSV 不进仓库。

```bash
curl -L -o /tmp/ecdict.csv https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv
npm run enrichment:merge -- --ecdict /tmp/ecdict.csv
npm run enrichment:queue
```

规则：

- 已有人工行（当前频序 1–100）不覆盖。
- 中文义、音标只来自 ECDICT 字段；缺 IPA 或中文义的 lemma 仍 pending。
- 英文例句用 NGSL-S `_en.csv` 的上游英义，不新写中文例句。
- 导入行带 `ecdict-mit`；署名见 `content/lexemes/NOTICE-ECDICT`。

## 硬规则

- pending catalog 行必须空 `gloss_zh`（UI 显示「待审校」）。
- merge 拒绝缺字段的行，不会用模型填中文义。
- 语音 ASR/TTS 不在本管线。
