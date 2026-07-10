import type { InstalledAgentEntry } from "../core/manifest.js";

const OUTPUT_SECTIONS: Readonly<Record<string, string>> = {
  "codebase/explorer": "relevant_files, key_symbols, execution_path, uncertainty, recommended_next_action",
  "logs/log-summarizer": "failing_command, first_meaningful_error, affected_files, likely_root_cause, confidence",
  "coding/patch-worker": "files_changed, summary, tests_run, remaining_risks",
  "testing/test-writer": "tests_added, behavior_covered, command_to_run, gaps_or_risks",
  "review/reviewer": "findings, severity, affected_files, suggested_parent_action, confidence",
  "review/test-strategist": "behavior_under_test, recommended_test_cases, existing_test_entry_points, gaps_or_risks, confidence",
  "review/migration-reviewer": "reviewed_scope, compatibility_risks, rollout_or_revert_risks, missing_checks, confidence"
};

export function renderTestPrompts(installedAgents: InstalledAgentEntry[]): string {
  if (installedAgents.length === 0) {
    return "No matching installed helper agents were found. Install a pack before running this model test.";
  }

  return installedAgents
    .map((agent, index) => {
      const availability = availabilityNote(agent.model);
      const sections = OUTPUT_SECTIONS[agent.id] ?? "findings, uncertainty, recommended_next_action";
      return `## ${index + 1}. ${agent.installedName} (${agent.model} / ${agent.reasoningEffort})

${availability === null ? "" : `${availability}\n\n`}请按 AGENTS.md 的 Codex Subagent Pack routing policy 工作。

显式 spawn ${agent.installedName}，完成与其声明职责一致的一项边界清晰任务。主线程等待它返回后，只总结：${sections}。The active Codex model remains the parent coordinator and must review the result.`;
    })
    .join("\n\n");
}

export function renderCustomProviderTestPrompts(): string {
  return `## 1. csp_alt_explorer (custom-provider)

Requires \`codex-subagent-pack provider add\` and the configured environment variable.

请显式 spawn csp_alt_explorer 读取 README.md、AGENTS.md 和 .codex/agents 目录。主线程等待它返回后，只总结 findings 和任何 PROVIDER_COMPATIBILITY_RISK。

## 2. csp_alt_log_summarizer (custom-provider)

请显式 spawn csp_alt_log_summarizer 总结一段模拟失败日志。主线程等待它返回后，只输出 first_meaningful_error、affected_files、likely_root_cause 和 confidence。`;
}

function availabilityNote(model: string): string | null {
  if (model.startsWith("gpt-5.6-")) {
    return "Model availability depends on the user's Codex account, plan, workspace, and rollout status.";
  }
  if (model === "gpt-5.3-codex-spark") {
    return "Requires eligible GPT-5.3-Codex-Spark access and supports text-only tasks.";
  }
  return null;
}
