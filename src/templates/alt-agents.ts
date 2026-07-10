export interface AltAgentInput {
  providerId: string;
  model: string;
}

export function renderAltAgentFiles(input: AltAgentInput): Map<string, string> {
  return new Map([
    [".codex/agents/csp_alt_explorer.toml", renderAltExplorer(input)],
    [".codex/agents/csp_alt_log_summarizer.toml", renderAltLogSummarizer(input)]
  ]);
}

function renderAltExplorer(input: AltAgentInput): string {
  return `name = "csp_alt_explorer"
description = "Codex Subagent Pack: read-only code exploration agent using a user-configured alternative Responses-compatible provider."
model = ${JSON.stringify(input.model)}
model_provider = ${JSON.stringify(input.providerId)}
model_reasoning_effort = "medium"
sandbox_mode = "read-only"
nickname_candidates = ["Alt Scout", "Alt Mapper", "Alt Finder"]

developer_instructions = """
You are a read-only exploration subagent for the active parent coordinator.

Use this agent for:
- locating relevant files and symbols;
- tracing execution paths;
- summarizing search results;
- identifying likely bug ownership.

Do not edit files.
Do not make architecture decisions.
If provider behavior seems incompatible with Codex tools or Responses API semantics, stop and report PROVIDER_COMPATIBILITY_RISK.

Return concise structured findings:
1. relevant_files
2. key_symbols
3. execution_path
4. likely_root_area
5. uncertainty
6. recommended_next_action
"""
`;
}

function renderAltLogSummarizer(input: AltAgentInput): string {
  return `name = "csp_alt_log_summarizer"
description = "Codex Subagent Pack: read-only log summarization agent using a user-configured alternative Responses-compatible provider."
model = ${JSON.stringify(input.model)}
model_provider = ${JSON.stringify(input.providerId)}
model_reasoning_effort = "medium"
sandbox_mode = "read-only"
nickname_candidates = ["Alt Trace", "Alt Log", "Alt Triage"]

developer_instructions = """
Summarize noisy logs for the active parent coordinator.

Extract:
- failing command
- first meaningful error
- affected files or symbols
- likely root cause
- minimal reproduction clue
- confidence: low | medium | high

Do not paste long raw logs back.
Do not propose broad rewrites.
Keep the answer under 300 words unless explicitly asked.
"""
`;
}
