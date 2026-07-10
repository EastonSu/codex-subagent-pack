# Codex Subagent Pack

Codex Subagent Pack is a configuration toolkit and installer for multi-agent Codex workflows. It packages specialized helper agents, task boundaries, prompts, model recommendations, and routing rules as repeatable packs powered by GPT-5.6 Sol, Terra, Luna, GPT-5.3-Codex-Spark, compatibility models, or custom providers.

[中文说明](README.zh-CN.md)

Its goal is not simply to add more agents. It routes bounded work to suitable helpers according to task complexity, risk, and type. The parent Codex remains the active coordinator and owns requirement interpretation, architecture and security decisions, final diff review, and user-facing output; subagents focus on concrete work such as codebase exploration, log summarization, targeted implementation, testing, and review.

The tool installs `.codex/agents/*.toml`, generates an `AGENTS.md` routing policy, and records the resolved models, reasoning efforts, packs, and managed-file state in `.codex-subagent-pack.json`. It configures Codex project files; it does not modify the Codex runtime or automatically change the parent model.

## Quick Start

```bash
npx codex-subagent-pack init
codex -m gpt-5.6-sol
```

`init` defaults to the `standard` pack:

```bash
npx codex-subagent-pack init --pack standard
```

Codex Subagent Pack does not change the parent Codex model automatically. The active Codex model remains the parent coordinator.

The standard route is:

| Agent | Model | Effort |
| --- | --- | --- |
| Explorer | `gpt-5.6-luna` | low |
| Log summarizer | `gpt-5.6-luna` | low |
| Patch worker | `gpt-5.6-terra` | medium |
| Test writer | `gpt-5.6-terra` | medium |
| Reviewer | `gpt-5.6-terra` | high |

## How It Works

1. The parent Codex interprets the goal and retains responsibility for architecture, security, and final approval.
2. A pack provides role-specific agent, model, and reasoning-effort defaults.
3. Following the generated routing policy, Codex delegates bounded exploration, implementation, testing, or review work to matching helpers.
4. Helpers return concise, structured results for the parent to review and integrate.
5. The Manifest records the resolved configuration and managed-file state, while `doctor` diagnoses installation integrity and configuration drift.

Models and reasoning efforts resolve through per-agent CLI overrides, global CLI overrides, pack configuration, template recommendations, and Model Catalog defaults, in that order. This is reproducible configuration resolved at installation time, not an opaque runtime switch of the parent model.

## Why Use It

- Move search results, noisy logs, and local analysis out of the parent context.
- Separate implementation, testing, and review roles to reduce self-review bias.
- Reserve higher-capability models for complex or high-value work while lighter models handle clear, repeatable tasks.
- Package proven roles, prompts, and model routes as reusable workflows across projects.
- Keep configuration traceable, diagnosable, and removable through the Manifest, integrity checks, and explicit safety boundaries.

## Model Catalog

```bash
codex-subagent-pack models list
codex-subagent-pack models info gpt-5.6-sol
codex-subagent-pack models recommend codebase/explorer
```

Catalog model IDs are:

- Recommended: `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`
- Specialized preview: `gpt-5.3-codex-spark`
- Compatibility: `gpt-5.5`, `gpt-5.4`, `gpt-5.4-mini`
- Advanced: `custom-provider`

The official shorthand `gpt-5.6` resolves to `gpt-5.6-sol`; the canonical ID is stored for reproducible agent configuration. Tier words such as `sol`, `terra`, `luna`, `mini`, or `spark` are not standalone model IDs.

Model availability depends on the user's Codex account, plan, workspace, and rollout status. GPT-5.3-Codex-Spark also requires eligible access and is text-only.

## Packs

```bash
npx codex-subagent-pack init --pack testing
npx codex-subagent-pack init --pack review
npx codex-subagent-pack init --pack fast-coding
npx codex-subagent-pack init --pack spark-fast
npx codex-subagent-pack init --pack compatibility-gpt-5.4
npx codex-subagent-pack init --pack full
```

`testing` routes exploration to Luna, test writing to Terra, and strategy to Sol. `review` uses Terra for exploration and Sol for review work. `fast-coding` uses Luna and Terra and does not depend on Spark. `spark-fast` is the explicit text-only Spark path. `compatibility-gpt-5.4` uses GPT-5.4 Mini and GPT-5.4. `full` installs every mature built-in template once.

Inspect packs without installing:

```bash
codex-subagent-pack packs list
codex-subagent-pack packs info standard
codex-subagent-pack packs info review
```

## Model And Effort Overrides

Override every agent in a pack:

```bash
codex-subagent-pack init \
  --pack standard \
  --model gpt-5.6-terra \
  --reasoning-effort medium
```

Override individual agents:

```bash
codex-subagent-pack init \
  --pack standard \
  --model-map review/reviewer=gpt-5.6-sol \
  --effort-map review/reviewer=high
```

The selection precedence is:

1. `--model-map` / `--effort-map`
2. `--model` / `--reasoning-effort`
3. Per-agent Pack configuration
4. Agent Template recommendation
5. Model Catalog default

Unknown model IDs are rejected unless `--allow-unknown-model` is explicit. Unknown models are marked `isCatalogModel: false`; the tool does not claim capability compatibility for them.

Valid reasoning efforts are `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, and `ultra`.

Max and Ultra are reasoning modes, not model IDs. Built-in packs never select them by default. Ultra may proactively delegate additional work on supported models, but helper agents keep `agents.max_depth = 1`; Ultra is generally most useful on the parent coordinator. The tool never raises `agents.max_depth` automatically.

## Agent Templates

An Agent Template defines role, risk, sandbox, capability requirements, recommended models, reasoning policy, and output contract. Full model metadata lives only in the Model Catalog.

```bash
codex-subagent-pack agents list
codex-subagent-pack agents info codebase/explorer
codex-subagent-pack agents add review/reviewer --model gpt-5.6-sol --reasoning-effort high
codex-subagent-pack templates validate registry/agents/codebase/explorer
codex-subagent-pack templates render registry/agents/codebase/explorer --model gpt-5.6-luna
```

Generated names use the stable `csp_` prefix, such as `csp_codebase_explorer`, `csp_patch_worker`, and `csp_reviewer`.

Community templates may not define provider/auth, scripts, MCP setup, `danger-full-access`, secret collection, or write-capable custom-provider behavior.

## Manifest And Routing Policy

Manifest schema v3 records:

- requested and canonical model selection;
- family, tier, lifecycle, and catalog membership;
- reasoning effort;
- model and reasoning selection sources;
- sandbox, scope, installed pack, and managed-file hashes.

Schema v2 manifests are read and migrated in memory. The next `init`, `packs add`, or `agents add` writes schema v3 without dropping existing Agent records.

The generated `AGENTS.md` block begins with:

```text
The active Codex model is the parent coordinator.
```

Its installed-Agent table is generated from the Manifest and includes role, model, effort, and sandbox.

## Test And Diagnose

```bash
codex-subagent-pack doctor
codex-subagent-pack test-prompts --model gpt-5.6-luna
codex-subagent-pack test-prompts --model gpt-5.6-sol
codex-subagent-pack test-prompts --model gpt-5.3-codex-spark
codex-subagent-pack test-prompts --all
```

Test prompts are generated from currently installed project Agents, so they do not tell Codex to spawn names that are absent. `doctor` compares Manifest model/effort values with Agent TOML, but cannot verify account model access offline.

## Advanced: Custom Providers

```bash
codex-subagent-pack provider add openrouter
codex-subagent-pack doctor --include-user
codex-subagent-pack test-prompts --model custom-provider
```

Provider safety boundary:

- API key values are never requested or stored.
- Provider/auth configuration is written only to user-level `~/.codex/config.toml`.
- Project-level provider/auth is never written.
- The global default model provider is not changed.
- `doctor --include-user` reports only environment-variable names and presence.
- Custom-provider Agents are read-only; workspace-write Templates reject them.
- Responses-compatible providers are preferred.

`custom-provider` is a logical Catalog target. The renderer uses the user-configured provider ID and provider model for the actual TOML.

## Installed Files

Project-level:

```text
AGENTS.md
.codex/config.toml
.codex/agents/csp_*.toml
.agents/skills/codex-subagent-pack-router/SKILL.md
.codex-subagent-pack.json
```

Optional user-level provider setup:

```text
~/.codex/config.toml
~/.codex/agents/csp_alt_explorer.toml
~/.codex/agents/csp_alt_log_summarizer.toml
```

Codex Subagent Pack has no `postinstall` script and does not execute community templates as code.

## Development

```bash
npm install
npm run lint
npm test
npm run build
npm pack --dry-run
```

See the [documentation index](docs/README.md), [architecture](docs/architecture.md), [model catalog](docs/guides/models.md), [registry](docs/reference/registry.md), [template authoring](docs/contributing/template-authoring.md), [providers](docs/guides/providers.md), and [security model](docs/security-model.md).

## License

MIT
