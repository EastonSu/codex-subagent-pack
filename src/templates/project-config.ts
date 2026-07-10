export interface AgentsConfigSettings {
  maxThreads: number;
  maxDepth: 1;
  jobMaxRuntimeSeconds: number;
}

export function renderAgentsConfigSection(preset: AgentsConfigSettings): string {
  return `[agents]
max_threads = ${preset.maxThreads}
max_depth = ${preset.maxDepth}
job_max_runtime_seconds = ${preset.jobMaxRuntimeSeconds}
`;
}
