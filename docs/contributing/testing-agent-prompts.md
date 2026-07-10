# Testing agent prompts

[简体中文](../zh/contributing/testing-agent-prompts.md)

Install the Pack or Agent before generating project prompts. Project prompts are generated from the current Manifest, so they include only installed Agent names that match the selection.

```bash
codex-subagent-pack test-prompts --backend openai
codex-subagent-pack test-prompts --backend custom-provider
codex-subagent-pack test-prompts --model gpt-5.6-sol
codex-subagent-pack test-prompts --all
```

`--backend` accepts `openai`, `custom-provider`, or `all`; `--model` filters installed project Agents by model; `--all` prints prompts for every installed model. `--all` can involve multiple models when its generated prompts are run, so users should choose it deliberately because account limits or charges may apply.

The parent coordinator must explicitly spawn each helper, wait for completion, review the structured result, and only then provide the final conclusion. GPT-5.6 availability can depend on account, plan, workspace, and rollout. Spark needs eligible access and is text-only. Custom-provider prompts use user-level read-only Agents. Offline `doctor` cannot distinguish unavailable account access from a project logic error.
