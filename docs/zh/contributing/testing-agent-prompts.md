# Agent Prompt 测试

[English](../../contributing/testing-agent-prompts.md)

在生成项目 Prompt 前，先安装相应 Pack 或 Agent。项目 Prompt 从当前 Manifest 生成，因此只会包含与所选内容匹配的已安装 Agent 名称。

```bash
codex-subagent-pack test-prompts --backend openai
codex-subagent-pack test-prompts --backend custom-provider
codex-subagent-pack test-prompts --model gpt-5.6-sol
codex-subagent-pack test-prompts --all
```

`--backend` 可取 `openai`、`custom-provider` 或 `all`；`--model` 会按 model 过滤已安装项目 Agent；`--all` 会输出全部已安装 model 的 Prompt。运行 `--all` 生成的 Prompt 可能涉及多个 model，因此用户应主动决定是否运行，因为可能消耗账户额度或产生费用。

parent coordinator 必须显式 spawn 每个 helper，等待其完成，审查结构化结果，然后才给出最终结论。GPT-5.6 的可用性可能取决于账户、plan、workspace 和 rollout。Spark 需要符合资格的访问权限，且仅支持 text-only。Custom-provider Prompt 使用用户级 read-only Agent。离线 `doctor` 无法区分账户 model 不可访问和项目逻辑错误。
