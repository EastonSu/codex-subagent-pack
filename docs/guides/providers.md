# Providers

[简体中文](../zh/guides/providers.md)

Custom providers are an advanced, optional capability. Custom-provider Agents are currently restricted to read-only roles.

```bash
codex-subagent-pack provider add openrouter
codex-subagent-pack doctor --include-user
codex-subagent-pack test-prompts --backend custom-provider
```

Supported presets are `openrouter`, `vercel`, `litellm`, and `generic`. `provider add` accepts `--home <path>` for an isolated user-level setup.

## What the CLI writes

The setup writes only user-level files such as:

```text
~/.codex/config.toml
~/.codex/agents/csp_alt_explorer.toml
~/.codex/agents/csp_alt_log_summarizer.toml
```

It stores an environment-variable name, never an API-key value. It does not write project-level provider/auth configuration, write `experimental_bearer_token`, or modify the global default `model_provider`. `doctor --include-user` can check whether the named variable exists, but never prints its value.

`custom-provider` is a logical Catalog target. The rendered `model` and `model_provider` come from the configured user-level provider. Workspace-write Templates cannot use `custom-provider`.

## Endpoint compatibility

The presets target Responses-compatible providers. A Chat Completions-only endpoint may need a compatible gateway. Local environments and Codex Cloud can behave differently, so provider setup should be verified in the target environment without exposing secrets.
