import { AGENTS_END, AGENTS_START } from "./constants.js";
import type { InstalledAgentEntry } from "./manifest.js";
import { renderAgentsMdBlock } from "../templates/agents-md.js";

export function patchAgentsMd(
  existing: string | null,
  installedAgents: InstalledAgentEntry[] = []
): string {
  const block = renderAgentsMdBlock(installedAgents);

  if (existing === null || existing.length === 0) {
    return `${block}\n`;
  }

  const hasStart = existing.includes(AGENTS_START);
  const hasEnd = existing.includes(AGENTS_END);

  if (hasStart !== hasEnd) {
    throw new Error("AGENTS.md contains a partial Codex Subagent Pack managed block.");
  }

  if (hasStart && hasEnd) {
    const start = existing.indexOf(AGENTS_START);
    const end = existing.indexOf(AGENTS_END, start);

    if (end < start) {
      throw new Error("AGENTS.md has Codex Subagent Pack markers in the wrong order.");
    }

    const after = end + AGENTS_END.length;
    return `${existing.slice(0, start)}${block}${existing.slice(after)}`;
  }

  const prefix = existing.endsWith("\n") ? existing : `${existing}\n`;
  return `${prefix}\n${block}\n`;
}

export function removeAgentsMdBlock(existing: string | null): string | null {
  if (existing === null) {
    return null;
  }

  const hasStart = existing.includes(AGENTS_START);
  const hasEnd = existing.includes(AGENTS_END);

  if (!hasStart && !hasEnd) {
    return existing;
  }

  if (hasStart !== hasEnd) {
    throw new Error("AGENTS.md contains a partial Codex Subagent Pack managed block.");
  }

  const start = existing.indexOf(AGENTS_START);
  const end = existing.indexOf(AGENTS_END, start);

  if (end < start) {
    throw new Error("AGENTS.md has Codex Subagent Pack markers in the wrong order.");
  }

  const after = end + AGENTS_END.length;
  const next = `${existing.slice(0, start)}${existing.slice(after)}`.replace(/\n{3,}/g, "\n\n");
  return next.trim().length === 0 ? "" : next;
}

export function hasAgentsManagedBlock(existing: string | null): boolean {
  return existing !== null && existing.includes(AGENTS_START) && existing.includes(AGENTS_END);
}
