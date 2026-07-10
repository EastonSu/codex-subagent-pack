import { describe, expect, it } from "vitest";
import { AGENTS_END, AGENTS_START } from "../src/core/constants.js";
import type { InstalledAgentEntry } from "../src/core/manifest.js";
import { patchAgentsMd, removeAgentsMdBlock } from "../src/core/patch-agents-md.js";

const installedAgents: InstalledAgentEntry[] = [
  {
    id: "codebase/explorer",
    templateVersion: "0.2.0",
    installedName: "csp_codebase_explorer",
    file: ".codex/agents/csp_codebase_explorer.toml",
    requestedModel: "gpt-5.6-luna",
    model: "gpt-5.6-luna",
    modelFamily: "gpt-5.6",
    modelTier: "luna",
    modelLifecycle: "recommended",
    modelProvider: null,
    reasoningEffort: "low",
    modelSelectionSource: "pack-default",
    reasoningSelectionSource: "pack-default",
    isCatalogModel: true,
    sandboxMode: "read-only",
    scope: "project",
    source: "builtin",
    description: "Locate files and symbols.",
    hash: "sha256"
  }
];

describe("patchAgentsMd", () => {
  it("creates a new AGENTS.md", () => {
    const next = patchAgentsMd(null, installedAgents);

    expect(next).toContain(AGENTS_START);
    expect(next).toContain(AGENTS_END);
    expect(next).toContain("Codex Subagent Pack routing policy");
    expect(next).toContain("Installed helper agents");
    expect(next).toContain("csp_codebase_explorer");
    expect(next).toContain("The active Codex model is the parent coordinator");
    expect(next).toContain("| Agent | Role | Model | Effort | Sandbox |");
    expect(next).not.toMatch(/GPT-5\.5.*parent/);
  });

  it("appends block to existing AGENTS.md", () => {
    const next = patchAgentsMd("# Existing\n\nKeep me.\n");

    expect(next).toContain("# Existing");
    expect(next).toContain("Keep me.");
    expect(next).toContain(AGENTS_START);
  });

  it("replaces existing block", () => {
    const next = patchAgentsMd(`before\n${AGENTS_START}\nold\n${AGENTS_END}\nafter\n`);

    expect(next).toContain("before");
    expect(next).toContain("after");
    expect(next).not.toContain("old");
    expect(next.match(new RegExp(AGENTS_START, "g"))).toHaveLength(1);
  });

  it("preserves user content outside block when removing", () => {
    const next = removeAgentsMdBlock(`before\n\n${AGENTS_START}\nold\n${AGENTS_END}\n\nafter\n`);

    expect(next).toContain("before");
    expect(next).toContain("after");
    expect(next).not.toContain(AGENTS_START);
  });
});
