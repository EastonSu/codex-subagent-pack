# Security model

[简体中文](zh/security-model.md)

This is the technical security model. For private vulnerability-reporting guidance, see the repository [Security Policy](../SECURITY.md).

Codex Subagent Pack writes static configuration and prompt templates. It does not execute Templates as scripts and does not modify the Codex runtime.

## Provider boundary

- The CLI never requests or stores API-key values.
- It never writes `experimental_bearer_token`, project-level provider/auth, or the global default `model_provider`.
- Provider configuration is written only under user-level `~/.codex/`.
- `doctor --include-user` can report an environment variable's presence, not its value.
- Custom-provider Agents are read-only; workspace-write Templates cannot use `custom-provider`.

## Template boundary

Community Templates cannot define scripts, commands, MCP, provider/auth, or token collection. Validation rejects `danger-full-access`. A workspace-write Template must carry matching medium or high risk metadata. Spark cannot serve a Template that requires vision or forbids text-only models. `max` and `ultra` are not Template defaults.

## Managed-file boundary

An unmanaged same-name file is skipped rather than silently overwritten. A managed file is overwritten or removed only when its Manifest hash still matches; a user-modified managed file remains in place.

## Parent boundary

The active Codex model is the parent coordinator. Keep high-risk, architecture, security, authentication, payments, secrets, cryptography, destructive operations, and final approval with the parent. Helper output is advisory until the parent reviews it.
