# Model Catalog

[English](../../guides/models.md)

内置元数据来源是 `registry/models/openai.yaml`。通过 CLI 使用：

```bash
codex-subagent-pack models list
codex-subagent-pack models info gpt-5.6-sol
codex-subagent-pack models recommend review/reviewer
```

## Catalog lifecycle 和 ID

| Lifecycle | Model ID |
| --- | --- |
| `recommended` | `gpt-5.6-sol`、`gpt-5.6-terra`、`gpt-5.6-luna` |
| `specialized-preview` | `gpt-5.3-codex-spark` |
| `compatibility` | `gpt-5.5`、`gpt-5.4`、`gpt-5.4-mini` |
| `advanced` | `custom-provider` |

TypeScript 中的 model ID 是开放字符串，不是封闭 union。Catalog 成员资格会提供元数据和兼容性检查；它不代表某个账户一定可使用该 model。

`gpt-5.6` 是可接受的简写，会 canonicalize 为 `gpt-5.6-sol`。`sol`、`terra`、`luna`、`mini` 和 `spark` 是 tier 标签，不是可独立使用的 model ID。

## Reasoning effort

支持的值为 `none`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max` 和 `ultra`。`max` 与 `ultra` 是 reasoning mode，不是 model ID。内置 Pack 和 Template default 不能使用它们。若 Catalog 条目没有声明 effort compatibility，显式 CLI effort 会被接受并给出警告，而不是作出兼容性保证。

## 可用性限制

Catalog 中存在 model 不代表账户可用。可用性可能取决于用户的账户、plan、workspace 和 rollout。`gpt-5.3-codex-spark` 还需要符合资格的访问权限，并且只能处理 text-only 工作。离线 `doctor` 可验证本地安装状态，但无法验证真实账户权限。
