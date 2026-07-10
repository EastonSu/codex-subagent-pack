# 安全模型

[English](../security-model.md)

本文是技术安全模型。私密漏洞报告指导请参阅仓库[安全政策](../../SECURITY.md)。

Codex Subagent Pack 写入静态配置和 prompt template。它不会将 Template 作为 script 执行，也不会修改 Codex runtime。

## Provider 边界

- CLI 从不请求或保存 API key 值。
- 它不会写入 `experimental_bearer_token`、项目级 provider/auth 或全局默认 `model_provider`。
- provider 配置只会写入用户级 `~/.codex/`。
- `doctor --include-user` 可报告环境变量是否存在，但不会输出变量值。
- Custom-provider Agent 为 read-only；workspace-write Template 不能使用 `custom-provider`。

## Template 边界

Community Template 不能定义 scripts、commands、MCP、provider/auth 或 token collection。验证会拒绝 `danger-full-access`。workspace-write Template 必须具有匹配的 medium 或 high risk metadata。需要 vision 或禁止 text-only model 的 Template 不能使用 Spark。`max` 和 `ultra` 不能作为 Template default。

## 托管文件边界

非托管同名文件会被跳过而非静默覆盖。托管文件只有在 Manifest hash 仍匹配时才会被覆盖或删除；用户修改过的托管文件会保留。

## Parent 边界

当前激活的 Codex model 是 parent coordinator。高风险、架构、安全、认证、支付、secret、密码学、破坏性操作和最终审批必须由 parent 处理。helper 输出在 parent 审查前仅为建议。
