# Architecture

[简体中文](zh/architecture.md)

Codex Subagent Pack has six cooperating layers:

1. **Model Catalog** — shared model metadata from `registry/models/openai.yaml`.
2. **Agent Template Model Policy** — a role's risk, sandbox, requirements, restrictions, recommendations, and output contract.
3. **Agent Pack** — concrete per-Agent model and reasoning-effort routing.
4. **Selection Engine** — deterministic resolution of Pack choices and CLI overrides.
5. **Renderer** — generated `.codex/agents/*.toml`, routing guidance, and managed files.
6. **Manifest** — schema v3 installed state, resolved selections, and managed-file hashes.

```text
Model Catalog + Template modelPolicy + Pack route + CLI overrides
                              |
                              v
             resolved model and reasoning effort per Agent
                              |
                              v
        Agent TOML + AGENTS.md routing block + Manifest v3
```

The active Codex model is the parent coordinator. The tool configures helper Agents only; it never automatically changes the parent model.

## Selection precedence

Model and reasoning-effort resolution use the same order:

1. Per-Agent CLI map: `--model-map` or `--effort-map`
2. Global CLI override: `--model` or `--reasoning-effort`
3. Per-Agent Pack configuration
4. Agent Template recommendation or default
5. Model Catalog default

`gpt-5.6` canonicalizes to `gpt-5.6-sol`. Unknown models require an explicit `--allow-unknown-model` and are recorded without Catalog capability claims. `max` and `ultra` are reasoning modes, not model IDs, and are never built-in Pack defaults.

## Install flow

`codex-subagent-pack init` loads the Catalog, Templates, and selected Pack (default: `standard`); validates Template, provider, model, and sandbox constraints; resolves each Agent independently; renders static TOML and prompt templates; safely patches project files; and writes Manifest schema v3.

The `standard` Pack routes exploration and log summarization to `gpt-5.6-luna`, patch and test work to `gpt-5.6-terra`, and review to `gpt-5.6-terra` with `high` effort.

## Security boundaries

- `danger-full-access` Templates are rejected.
- Community Templates cannot define scripts, commands, MCP, provider/auth, or token collection.
- Spark is rejected when a Template requires vision or disallows text-only models.
- `custom-provider` is rejected for workspace-write Templates.
- Provider/auth configuration is user-level only.
- Unmanaged same-name files and user-modified managed files are not silently overwritten or removed.
- `agents.max_depth` remains `1` unless the user changes it.

See the complete [security model](security-model.md).

## Compatibility

Manifest schema v2 is migrated in memory to schema v3. The next mutating `init`, `packs add`, or `agents add` writes schema v3 without dropping existing Agent records. Legacy `modelTargets` Templates can be loaded into an in-memory `modelPolicy` for migration; new built-ins and new documentation use `modelPolicy` only.
