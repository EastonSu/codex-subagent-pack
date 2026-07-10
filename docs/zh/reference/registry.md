# Registry 参考

[English](../../reference/registry.md)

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

Model Catalog 负责共享 model ID 和 metadata。Agent Template 负责可复用角色、安全限制和 `modelPolicy`。Pack 为其包含的每个 Template 选择具体 model 和 reasoning effort。

```bash
codex-subagent-pack agents list
codex-subagent-pack agents info codebase/explorer
codex-subagent-pack agents add codebase/explorer --model gpt-5.6-luna
codex-subagent-pack packs list
codex-subagent-pack packs info standard
codex-subagent-pack packs add review --model-map review/reviewer=gpt-5.6-sol
```

## 内置内容

成熟的内置 Template 包括 `codebase/explorer`、`logs/log-summarizer`、`coding/patch-worker`、`testing/test-writer`、`review/reviewer`、`review/test-strategist` 和 `review/migration-reviewer`。`full` Pack 会以与角色匹配的路由各安装一次成熟 Template。计划中或仅用于兼容的 Pack metadata 不会作为普通安装选项暴露。未实现 remote registry。

## 维护 Registry 数据

`registry/index.json` 是已提交、手工维护的 metadata；此仓库没有 index generation 命令。新增 Template 时，添加完整目录，将其 ID 登记到 `registry/index.json`，然后运行 `codex-subagent-pack templates validate <path>`、`codex-subagent-pack templates render <path> --model <model-id>`、`npm run lint` 和 `npm test`。

新增 Pack 时，添加 `registry/packs/<pack-id>.yaml`，并在适用时将 exposed Pack ID 添加到 `registry/index.json`，再运行相同验证。Catalog metadata 仅在 `registry/models/openai.yaml` 中维护；Template 不应重复维护 model family、tier、lifecycle、access 或 provider metadata。
