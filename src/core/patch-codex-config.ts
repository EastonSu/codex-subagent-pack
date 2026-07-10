import { renderAgentsConfigSection } from "../templates/project-config.js";

const AGENT_KEYS = ["max_threads", "max_depth", "job_max_runtime_seconds"] as const;

export interface AgentRuntimeSettings {
  maxThreads: number;
  maxDepth: 1;
  jobMaxRuntimeSeconds: number;
}

export const DEFAULT_AGENT_RUNTIME_SETTINGS: AgentRuntimeSettings = {
  maxThreads: 4,
  maxDepth: 1,
  jobMaxRuntimeSeconds: 900
};

export function patchCodexConfig(existing: string | null, settings: AgentRuntimeSettings): string {
  const section = renderAgentsConfigSection(settings);

  if (existing === null || existing.trim().length === 0) {
    return section;
  }

  const normalized = existing.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findAgentsSection(lines);

  if (range === null) {
    const prefix = normalized.endsWith("\n") ? normalized : `${normalized}\n`;
    return `${prefix}\n${section}`;
  }

  const desired: Record<(typeof AGENT_KEYS)[number], number> = {
    max_threads: settings.maxThreads,
    max_depth: settings.maxDepth,
    job_max_runtime_seconds: settings.jobMaxRuntimeSeconds
  };

  const before = lines.slice(0, range.start + 1);
  const body = lines.slice(range.start + 1, range.end);
  const after = lines.slice(range.end);
  const seen = new Set<string>();

  const patchedBody = body.map((line) => {
    for (const key of AGENT_KEYS) {
      const match = line.match(new RegExp(`^(\\s*)${key}\\s*=.*$`));
      if (match) {
        seen.add(key);
        return `${match[1]}${key} = ${desired[key]}`;
      }
    }

    return line;
  });

  for (const key of AGENT_KEYS) {
    if (!seen.has(key)) {
      patchedBody.push(`${key} = ${desired[key]}`);
    }
  }

  return [...before, ...patchedBody, ...after].join("\n");
}

export function removeCodexConfigAgentsKeys(existing: string | null): string | null {
  if (existing === null) {
    return null;
  }

  const lines = existing.replace(/\r\n/g, "\n").split("\n");
  const range = findAgentsSection(lines);

  if (range === null) {
    return existing;
  }

  const before = lines.slice(0, range.start);
  const body = lines
    .slice(range.start + 1, range.end)
    .filter((line) => !AGENT_KEYS.some((key) => new RegExp(`^\\s*${key}\\s*=`).test(line)));
  const after = lines.slice(range.end);

  const keepSection = body.some((line) => line.trim().length > 0);
  const nextLines = keepSection
    ? [...before, "[agents]", ...body, ...after]
    : [...before, ...after];

  const next = nextLines.join("\n").replace(/\n{3,}/g, "\n\n");
  return next.trim().length === 0 ? "" : ensureTrailingNewline(next);
}

export function hasExpectedAgentsConfig(
  existing: string | null,
  settings: AgentRuntimeSettings = DEFAULT_AGENT_RUNTIME_SETTINGS
): boolean {
  if (existing === null) {
    return false;
  }

  const lines = existing.replace(/\r\n/g, "\n").split("\n");
  const range = findAgentsSection(lines);

  if (range === null) {
    return false;
  }

  const body = lines.slice(range.start + 1, range.end).join("\n");
  return (
    new RegExp(`^\\s*max_threads\\s*=\\s*${settings.maxThreads}\\s*$`, "m").test(body) &&
    new RegExp(`^\\s*max_depth\\s*=\\s*${settings.maxDepth}\\s*$`, "m").test(body) &&
    new RegExp(
      `^\\s*job_max_runtime_seconds\\s*=\\s*${settings.jobMaxRuntimeSeconds}\\s*$`,
      "m"
    ).test(body)
  );
}

function findAgentsSection(lines: string[]): { start: number; end: number } | null {
  const start = lines.findIndex((line) => /^\s*\[agents\]\s*$/.test(line));

  if (start === -1) {
    return null;
  }

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^\s*\[[^\]]+\]\s*$/.test(lines[index] ?? "")) {
      end = index;
      break;
    }
  }

  return { start, end };
}

function ensureTrailingNewline(input: string): string {
  return input.endsWith("\n") ? input : `${input}\n`;
}
