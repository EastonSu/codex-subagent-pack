# Contributing

See the [Template authoring guide](docs/contributing/template-authoring.md) and [Registry reference](docs/reference/registry.md) for the full contributor workflow.

## Local Checks

```bash
npm ci
npm run lint
npm test
npm run build
npm pack --dry-run
```

## Agent Templates

Add:

```text
registry/agents/<category>/<slug>/
  agent.yaml
  instructions.md
  test-prompts.md
  README.md
```

Then run:

```bash
codex-subagent-pack templates validate registry/agents/<category>/<slug>
codex-subagent-pack templates render registry/agents/<category>/<slug> --model gpt-5.6-luna
```

Use `modelPolicy` with complete Catalog model IDs. Do not copy model family/tier/lifecycle/provider metadata into a Template. Do not include scripts, commands, MCP setup, provider auth, tokens, API keys, `danger-full-access`, secret collection, or write-capable custom-provider behavior.

Workspace-write Templates require medium/high risk metadata and must set `allowCustomProvider: false`. Spark may only be recommended when text-only operation is allowed. Test prompts must explicitly spawn the Agent, wait for it, and leave final judgment to the active parent coordinator.

Remote registries are not implemented.
