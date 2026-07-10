# Template 编写

[English](../../contributing/template-authoring.md)

创建一个完整 Template 目录：

```text
registry/agents/<category>/<slug>/
  agent.yaml
  instructions.md
  test-prompts.md
  README.md
```

`category` 是 Template ID 使用的小写路径段。ID 必须为小写 slash-separated 形式（例如 `codebase/explorer`）。`slug` 必须使用小写字母、数字和下划线（例如 `codebase_explorer`）。

## 文件职责

- `agent.yaml` 定义 identity、risk、sandbox、`modelPolicy`、rendering 和 output contract。
- `instructions.md` 提供 helper 的受限工作说明。
- `test-prompts.md` 提供用于测试该 Template 的任务 Prompt。
- `README.md` 说明 Template 的用途和安全使用方式。

## Model policy

```yaml
modelPolicy:
  taskClass: repeatable
  recommended:
    - gpt-5.6-luna
    - gpt-5.6-terra
  requirements:
    tools: true
    vision: false
  restrictions:
    allowTextOnly: true
    allowCustomProvider: true
  defaultReasoningEffort: low
```

必须使用完整的 Catalog model ID。Template 不得重复 Catalog 的 family、tier、lifecycle、access 或 provider metadata。新贡献不得使用旧版 `modelTargets`；它只保留为兼容迁移输入。

## 限制

- 不得定义 scripts、commands、MCP、provider/auth、token collection、API key 或 `danger-full-access`。
- workspace-write Template 需要 medium 或 high risk metadata，且必须将 `allowCustomProvider` 设为 `false`。
- 需要 vision 或不允许 text-only model 的 Template 不能推荐 Spark。
- `max` 与 `ultra` 不能作为 Template default。
- instructions 必须要求简洁、结构化的输出，且不得收集 secret。
- test prompt 必须显式 spawn 已安装 Agent、等待结果，再由 parent 审查。

## 提交 Pull Request 前验证

```bash
codex-subagent-pack templates validate registry/agents/<category>/<slug>
codex-subagent-pack templates render registry/agents/<category>/<slug> --model gpt-5.6-luna
npm run lint
npm test
npm run build
```
