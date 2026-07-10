import { AGENTS_END, AGENTS_START } from "../core/constants.js";
import type { InstalledAgentEntry } from "../core/manifest.js";

export function renderAgentsMdBlock(installedAgents: InstalledAgentEntry[] = []): string {
  const tableRows =
    installedAgents.length > 0
      ? installedAgents
          .map(
            (agent) =>
              `| \`${agent.installedName}\` | ${agent.description} | \`${agent.model}\` | ${agent.reasoningEffort} | ${agent.sandboxMode} |`
          )
          .join("\n")
      : "| No helper agents installed yet | - | - | - | - |";

  return `${AGENTS_START}

## Codex Subagent Pack routing policy

The active Codex model is the parent coordinator.

The parent owns:

- requirement interpretation;
- architecture and product decisions;
- security-sensitive reasoning;
- final diff review;
- final user-facing output.

Use installed helper agents for bounded work according to their declared role,
model, reasoning effort, sandbox, and output contract.

When proactive delegation is available, prefer installed specialized agents
whose descriptions match the subtask. Otherwise, explicitly spawn the relevant
installed agent.

The parent must review all helper-agent results before finalizing.

### Installed helper agents

| Agent | Role | Model | Effort | Sandbox |
|---|---|---|---|---|
${tableRows}

### Routing rules

- Use helper agents for bounded, local, read-heavy, log-heavy, test-writing, implementation, or review tasks.
- Prefer Luna for clear and repeatable work.
- Prefer Terra for general implementation and everyday reasoning.
- Prefer Sol for complex, ambiguous, or high-value review work.
- Keep final architecture, security-sensitive decisions, auth, payment, secrets, destructive operations, and final approval in the parent.
- Pass only the minimum relevant context.
- Require concise structured output.
- Avoid parallel write-heavy agents that may edit overlapping files.
- Max and Ultra are reasoning modes, not model IDs; helper packs do not enable them by default.
- Keep \`agents.max_depth = 1\` unless the user explicitly changes their Codex configuration.

${AGENTS_END}`;
}
