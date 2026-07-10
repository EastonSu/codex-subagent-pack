# 架构

[English](../architecture.md)

Codex Subagent Pack 由六层协同组成：

1. **Model Catalog** — `registry/models/openai.yaml` 中共享的模型元数据。
2. **Agent Template Model Policy** — 角色的风险、sandbox、requirements、restrictions、recommendations 和 output contract。
3. **Agent Pack** — 每个 Agent 的具体模型和 reasoning effort 路由。
4. **Selection Engine** — 对 Pack 选择和 CLI 覆盖进行确定性解析。
5. **Renderer** — 生成 `.codex/agents/*.toml`、路由说明和托管文件。
6. **Manifest** — schema v3 的安装状态、解析结果和托管文件 hash。

```text
Model Catalog + Template modelPolicy + Pack 路由 + CLI 覆盖
                              |
                              v
               每个 Agent 的解析后 model 和 reasoning effort
                              |
                              v
        Agent TOML + AGENTS.md 路由区块 + Manifest v3
```

当前激活的 Codex model 是 parent coordinator。工具只配置 helper Agent，不会自动修改 parent model。

## 选择优先级

model 和 reasoning effort 使用相同优先级：

1. 逐 Agent CLI map：`--model-map` 或 `--effort-map`
2. 全局 CLI 覆盖：`--model` 或 `--reasoning-effort`
3. 逐 Agent Pack 配置
4. Agent Template recommendation 或 default
5. Model Catalog default

`gpt-5.6` 会 canonicalize 为 `gpt-5.6-sol`。未知 model 必须显式使用 `--allow-unknown-model`，并且记录时不会附带 Catalog capability 声明。`max` 和 `ultra` 是 reasoning mode，不是 model ID，也不会作为内置 Pack default。

## 安装流程

`codex-subagent-pack init` 会加载 Catalog、Template 和所选 Pack（默认 `standard`）；验证 Template、provider、model 和 sandbox 限制；独立解析每个 Agent；渲染静态 TOML 和 prompt template；安全地修补项目文件；并写入 Manifest schema v3。

`standard` Pack 将探索和日志摘要路由到 `gpt-5.6-luna`，补丁和测试工作路由到 `gpt-5.6-terra`，评审路由到 `gpt-5.6-terra` 且使用 `high` effort。

## 安全边界

- `danger-full-access` Template 会被拒绝。
- Community Template 不能定义 scripts、commands、MCP、provider/auth 或 token collection。
- 当 Template 需要 vision 或不允许 text-only model 时，Spark 会被拒绝。
- workspace-write Template 会拒绝 `custom-provider`。
- provider/auth 配置仅限用户级。
- 非托管同名文件和用户修改过的托管文件不会被静默覆盖或删除。
- 除非用户自行修改，`agents.max_depth` 保持 `1`。

完整限制请参阅[安全模型](security-model.md)。

## 兼容性

Manifest schema v2 会在内存中迁移为 schema v3。下一次会修改状态的 `init`、`packs add` 或 `agents add` 会写入 schema v3，且不会丢失已有 Agent 记录。旧版 `modelTargets` Template 可在迁移时加载为内存中的 `modelPolicy`；新的内置内容和新文档仅使用 `modelPolicy`。
