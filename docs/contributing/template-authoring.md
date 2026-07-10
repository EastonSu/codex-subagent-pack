# Template authoring

[简体中文](../zh/contributing/template-authoring.md)

Create one complete Template directory:

```text
registry/agents/<category>/<slug>/
  agent.yaml
  instructions.md
  test-prompts.md
  README.md
```

`category` is a lowercase path segment used by the Template ID. The ID is lowercase slash-separated (for example, `codebase/explorer`). `slug` must use lowercase letters, digits, and underscores (for example, `codebase_explorer`).

## File responsibilities

- `agent.yaml` defines identity, risk, sandbox, `modelPolicy`, rendering, and output contract.
- `instructions.md` provides the helper's bounded working instructions.
- `test-prompts.md` provides task prompts that exercise that Template.
- `README.md` explains the Template's purpose and safe use.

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

Use complete Catalog model IDs. A Template must not duplicate Catalog family, tier, lifecycle, access, or provider metadata. Do not use legacy `modelTargets` in new contributions. It remains a compatibility migration input only.

## Constraints

- Do not define scripts, commands, MCP, provider/auth, token collection, API keys, or `danger-full-access`.
- A workspace-write Template needs medium or high risk metadata and must set `allowCustomProvider: false`.
- A Template that requires vision or disallows text-only models cannot recommend Spark.
- `max` and `ultra` cannot be Template defaults.
- Instructions must request concise, structured output and must not collect secrets.
- Test prompts must explicitly spawn the installed Agent and wait for its result before the parent reviews it.

## Validate before a pull request

```bash
codex-subagent-pack templates validate registry/agents/<category>/<slug>
codex-subagent-pack templates render registry/agents/<category>/<slug> --model gpt-5.6-luna
npm run lint
npm test
npm run build
```
