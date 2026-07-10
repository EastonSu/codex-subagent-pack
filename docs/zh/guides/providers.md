# Provider

[English](../../guides/providers.md)

Custom provider 是高级、可选能力。Custom-provider Agent 当前仅限 read-only 角色。

```bash
codex-subagent-pack provider add openrouter
codex-subagent-pack doctor --include-user
codex-subagent-pack test-prompts --backend custom-provider
```

支持的 preset 为 `openrouter`、`vercel`、`litellm` 和 `generic`。`provider add` 支持 `--home <path>`，用于隔离的用户级设置。

## CLI 写入内容

设置只会写入如下用户级文件：

```text
~/.codex/config.toml
~/.codex/agents/csp_alt_explorer.toml
~/.codex/agents/csp_alt_log_summarizer.toml
```

它只保存环境变量名称，绝不保存 API key 值。它不会写入项目级 provider/auth、写入 `experimental_bearer_token`，也不会修改全局默认 `model_provider`。`doctor --include-user` 可以检查指定变量是否存在，但绝不输出变量值。

`custom-provider` 是逻辑 Catalog target。渲染的 `model` 和 `model_provider` 来自用户级 provider 配置。workspace-write Template 不能使用 `custom-provider`。

## Endpoint 兼容性

preset 面向 Responses-compatible provider。仅支持 Chat Completions 的 endpoint 可能需要兼容 gateway。本地环境和 Codex Cloud 的行为可能不同，因此应在目标环境中验证 provider 设置，且不要暴露 secret。
