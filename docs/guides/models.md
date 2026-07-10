# Model Catalog

[简体中文](../zh/guides/models.md)

The built-in metadata source is `registry/models/openai.yaml`. Use it through the CLI:

```bash
codex-subagent-pack models list
codex-subagent-pack models info gpt-5.6-sol
codex-subagent-pack models recommend review/reviewer
```

## Catalog lifecycle and IDs

| Lifecycle | Model IDs |
| --- | --- |
| `recommended` | `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna` |
| `specialized-preview` | `gpt-5.3-codex-spark` |
| `compatibility` | `gpt-5.5`, `gpt-5.4`, `gpt-5.4-mini` |
| `advanced` | `custom-provider` |

Model IDs are open strings in TypeScript, not a closed union. Catalog membership adds metadata and compatibility checks; it does not prove that a model is usable by a particular account.

`gpt-5.6` is an accepted shorthand that canonicalizes to `gpt-5.6-sol`. `sol`, `terra`, `luna`, `mini`, and `spark` are tier labels, not standalone model IDs.

## Reasoning effort

Supported values are `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, and `ultra`. `max` and `ultra` are reasoning modes, not model IDs. Built-in Pack and Template defaults cannot use either one. If a Catalog entry does not declare effort compatibility, an explicit CLI effort is accepted with a warning rather than a compatibility guarantee.

## Availability limits

Catalog presence does not grant account access. Availability can depend on the user's account, plan, workspace, and rollout. `gpt-5.3-codex-spark` additionally requires eligible access and supports text-only work only. Offline `doctor` can validate local installation state, but cannot verify real account permissions.
