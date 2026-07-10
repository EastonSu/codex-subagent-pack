import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createProjectManifest,
  detectModifiedManagedFiles,
  readManifest,
  writeManifest,
  type InstalledAgentEntry
} from "../src/core/manifest.js";

describe("manifest v3", () => {
  it("creates schema v3 with model selection metadata and hashes", async () => {
    const root = await makeTempDir();
    const relPath = ".codex/agents/csp_codebase_explorer.toml";
    await writeFixture(root, relPath, 'model = "gpt-5.6-sol"\n');
    const manifest = await createProjectManifest({
      root,
      pack: "review",
      defaultModel: "per-agent",
      installedPacks: [{ id: "review", version: "0.2.0" }],
      installedAgents: [makeAgent(relPath)],
      withSkill: true,
      managedFilePaths: [relPath]
    });
    await writeManifest(root, manifest, false);

    const raw = await readFile(path.join(root, ".codex-subagent-pack.json"), "utf8");
    const loaded = await readManifest(root);
    expect(raw).not.toContain("API_KEY");
    expect(loaded?.schemaVersion).toBe(3);
    expect(loaded?.modelCatalogVersion).toBe(1);
    expect(loaded?.installedAgents[0]).toMatchObject({
      requestedModel: "gpt-5.6",
      model: "gpt-5.6-sol",
      modelFamily: "gpt-5.6",
      modelTier: "sol",
      reasoningEffort: "high",
      modelSelectionSource: "agent-cli-override",
      reasoningSelectionSource: "agent-cli-override",
      isCatalogModel: true
    });
    expect(loaded?.managedFiles[relPath]?.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("reads and migrates schema v2 in memory without dropping agents", async () => {
    const root = await makeTempDir();
    await writeFixture(
      root,
      ".codex-subagent-pack.json",
      `${JSON.stringify({
        schemaVersion: 2,
        version: "0.1.0",
        installedAt: "2026-07-09T00:00:00.000Z",
        project: { pack: "standard", defaultModel: "gpt-5.4-mini" },
        installedPacks: [{ id: "standard", version: "0.1.0", model: "gpt-5.4-mini" }],
        installedAgents: [
          {
            templateId: "codebase/explorer",
            templateVersion: "0.1.0",
            installedName: "csp_codebase_explorer",
            file: ".codex/agents/csp_codebase_explorer.toml",
            modelTarget: "gpt-5.4-mini",
            model: "gpt-5.4-mini",
            modelProvider: null,
            sandboxMode: "read-only",
            scope: "project",
            source: "builtin",
            description: "Locate files.",
            hash: "abc"
          }
        ],
        withSkill: false,
        managedFiles: {}
      }, null, 2)}\n`
    );

    const loaded = await readManifest(root);
    expect(loaded?.schemaVersion).toBe(3);
    expect(loaded?.installedAgents).toHaveLength(1);
    expect(loaded?.installedAgents[0]).toMatchObject({
      id: "codebase/explorer",
      requestedModel: "gpt-5.4-mini",
      model: "gpt-5.4-mini",
      modelFamily: "gpt-5.4",
      modelTier: "mini",
      isCatalogModel: true
    });
  });

  it("writes migrated v2 state back as v3 on the next manifest update", async () => {
    const root = await makeTempDir();
    const oldPath = ".codex-subagent-pack.json";
    await writeFixture(
      root,
      oldPath,
      `${JSON.stringify({
        schemaVersion: 2,
        version: "0.1.0",
        installedAt: "2026-07-09T00:00:00.000Z",
        project: { pack: "standard", defaultModel: "gpt-5.4-mini" },
        installedPacks: [],
        installedAgents: [],
        withSkill: false,
        managedFiles: {}
      })}\n`
    );
    const migrated = await readManifest(root);
    expect(migrated).not.toBeNull();
    await writeManifest(root, migrated!, false);
    expect(JSON.parse(await readFile(path.join(root, oldPath), "utf8")).schemaVersion).toBe(3);
  });

  it("detects modified managed files", async () => {
    const root = await makeTempDir();
    const relPath = ".codex/agents/csp_codebase_explorer.toml";
    await writeFixture(root, relPath, "before\n");
    const manifest = await createProjectManifest({
      root,
      pack: "standard",
      defaultModel: "per-agent",
      installedPacks: [{ id: "standard", version: "0.2.0" }],
      installedAgents: [],
      withSkill: false,
      managedFilePaths: [relPath]
    });
    await writeFixture(root, relPath, "after\n");
    await expect(detectModifiedManagedFiles(root, manifest)).resolves.toEqual([relPath]);
  });
});

function makeAgent(relPath: string): InstalledAgentEntry {
  return {
    id: "review/reviewer",
    templateVersion: "0.2.0",
    installedName: "csp_reviewer",
    file: relPath,
    requestedModel: "gpt-5.6",
    model: "gpt-5.6-sol",
    modelFamily: "gpt-5.6",
    modelTier: "sol",
    modelLifecycle: "recommended",
    modelProvider: null,
    reasoningEffort: "high",
    modelSelectionSource: "agent-cli-override",
    reasoningSelectionSource: "agent-cli-override",
    isCatalogModel: true,
    sandboxMode: "read-only",
    scope: "project",
    source: "builtin",
    description: "Review changes.",
    hash: "sha256"
  };
}

async function makeTempDir(): Promise<string> {
  return await mkdtemp(path.join(os.tmpdir(), "csp-manifest-"));
}

async function writeFixture(root: string, relPath: string, content: string): Promise<void> {
  const filePath = path.join(root, ...relPath.split("/"));
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content, "utf8");
}
