# Registry reference

[简体中文](../zh/reference/registry.md)

```text
registry/
  models/openai.yaml
  agents/<category>/<slug>/
    agent.yaml
    instructions.md
    test-prompts.md
    README.md
  packs/*.yaml
  index.json
```

The Model Catalog owns shared model IDs and metadata. An Agent Template owns a reusable role, safety constraints, and `modelPolicy`. A Pack selects a concrete model and reasoning effort for each included Template.

```bash
codex-subagent-pack agents list
codex-subagent-pack agents info codebase/explorer
codex-subagent-pack agents add codebase/explorer --model gpt-5.6-luna
codex-subagent-pack packs list
codex-subagent-pack packs info standard
codex-subagent-pack packs add review --model-map review/reviewer=gpt-5.6-sol
```

## Built-ins

The mature built-in Templates are `codebase/explorer`, `logs/log-summarizer`, `coding/patch-worker`, `testing/test-writer`, `review/reviewer`, `review/test-strategist`, and `review/migration-reviewer`. The `full` Pack installs each mature Template once with role-appropriate routing. Planned or compatibility-only Pack metadata is not exposed as a normal install choice. Remote registries are not implemented.

## Maintaining registry data

`registry/index.json` is checked-in, hand-maintained metadata; this repository has no index-generation command. When adding a Template, add its complete directory, register its ID in `registry/index.json`, then run `codex-subagent-pack templates validate <path>`, `codex-subagent-pack templates render <path> --model <model-id>`, `npm run lint`, and `npm test`.

When adding a Pack, add `registry/packs/<pack-id>.yaml`, add the exposed Pack ID to `registry/index.json` when appropriate, and run the same validation suite. Maintain Catalog metadata only in `registry/models/openai.yaml`; Templates must not duplicate a model's family, tier, lifecycle, access, or provider metadata.
