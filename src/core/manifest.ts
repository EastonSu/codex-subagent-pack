import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadBuiltinModelCatalog } from "../models/load-model-catalog.js";
import type {
  CodexReasoningEffort,
  ModelLifecycle,
  ModelSelectionSource,
  ReasoningSelectionSource
} from "../models/model-types.js";
import { MANIFEST_PATH, VERSION } from "./constants.js";
import { readTextIfExists } from "./fs-safe.js";
import { sha256 } from "./hashing.js";
import { resolveProjectPath } from "./paths.js";

export type ManagedFileKind = "managed-block" | "managed-section" | "managed-file";

export interface ManagedFileEntry {
  kind: ManagedFileKind;
  startMarker?: string;
  endMarker?: string;
  sha256?: string;
}

export interface Manifest {
  schemaVersion: 3;
  tool: "codex-subagent-pack";
  version: string;
  modelCatalogVersion: number;
  installedAt: string;
  project: {
    pack: string;
    defaultModel: string;
  };
  installedPacks: InstalledPackEntry[];
  installedAgents: InstalledAgentEntry[];
  withSkill: boolean;
  managedBlocks: {
    "AGENTS.md": "codex-subagent-pack";
  };
  managedFiles: Record<string, ManagedFileEntry>;
  userProvider: {
    installed: false;
    providerId: null;
    envKey: null;
  };
}

export interface InstalledPackEntry {
  id: string;
  version: string;
}

export interface InstalledAgentEntry {
  id: string;
  templateVersion: string;
  installedName: string;
  file: string;
  requestedModel: string;
  model: string;
  modelFamily: string;
  modelTier: string;
  modelLifecycle: ModelLifecycle | null;
  modelProvider: string | null;
  reasoningEffort: CodexReasoningEffort;
  modelSelectionSource: ModelSelectionSource;
  reasoningSelectionSource: ReasoningSelectionSource;
  isCatalogModel: boolean;
  sandboxMode: string;
  scope: "project" | "user";
  source: "builtin" | "community";
  description: string;
  hash: string;
}

interface ManifestV2 {
  schemaVersion: 2;
  tool?: string;
  version: string;
  installedAt: string;
  project: {
    pack: string;
    defaultModel: string;
  };
  installedPacks: Array<{ id: string; version: string; model?: string }>;
  installedAgents: Array<{
    templateId: string;
    templateVersion: string;
    installedName: string;
    file: string;
    modelTarget: string;
    model: string;
    modelProvider: string | null;
    sandboxMode: string;
    scope: "project" | "user";
    source: "builtin" | "community";
    description: string;
    hash: string;
  }>;
  withSkill: boolean;
  managedFiles: Record<string, ManagedFileEntry>;
}

export async function readManifest(root: string): Promise<Manifest | null> {
  try {
    const raw = await readFile(resolveProjectPath(root, MANIFEST_PATH), "utf8");
    const parsed = JSON.parse(raw) as { schemaVersion?: number };
    if (parsed.schemaVersion === 3) {
      return parsed as Manifest;
    }
    if (parsed.schemaVersion === 2) {
      return await migrateManifestV2(parsed as ManifestV2);
    }
    throw new Error(`Unsupported manifest schemaVersion: ${String(parsed.schemaVersion)}`);
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function migrateManifestV2(manifest: ManifestV2): Promise<Manifest> {
  const catalog = await loadBuiltinModelCatalog();
  return {
    schemaVersion: 3,
    tool: "codex-subagent-pack",
    version: manifest.version,
    modelCatalogVersion: catalog.schemaVersion,
    installedAt: manifest.installedAt,
    project: manifest.project,
    installedPacks: manifest.installedPacks.map(({ id, version }) => ({ id, version })),
    installedAgents: manifest.installedAgents.map((agent) => {
      const catalogModel = catalog.byId.get(agent.modelTarget) ?? catalog.byId.get(agent.model);
      return {
        id: agent.templateId,
        templateVersion: agent.templateVersion,
        installedName: agent.installedName,
        file: agent.file,
        requestedModel: agent.modelTarget,
        model: agent.model,
        modelFamily: catalogModel?.family ?? "unknown",
        modelTier: catalogModel?.tier ?? "unknown",
        modelLifecycle: catalogModel?.lifecycle ?? null,
        modelProvider: agent.modelProvider,
        reasoningEffort: catalogModel?.defaultReasoningEffort ?? "medium",
        modelSelectionSource:
          agent.modelTarget === "custom-provider" ? "custom-provider" : "pack-default",
        reasoningSelectionSource: "model-default",
        isCatalogModel: catalogModel !== undefined,
        sandboxMode: agent.sandboxMode,
        scope: agent.scope,
        source: agent.source,
        description: agent.description,
        hash: agent.hash
      };
    }),
    withSkill: manifest.withSkill,
    managedBlocks: {
      "AGENTS.md": "codex-subagent-pack"
    },
    managedFiles: manifest.managedFiles,
    userProvider: {
      installed: false,
      providerId: null,
      envKey: null
    }
  };
}

export async function createProjectManifest(input: {
  root: string;
  pack: string;
  defaultModel: string;
  installedPacks: InstalledPackEntry[];
  installedAgents: InstalledAgentEntry[];
  withSkill: boolean;
  managedFilePaths: string[];
  existingInstalledAt?: string;
}): Promise<Manifest> {
  const catalog = await loadBuiltinModelCatalog();
  const managedFiles: Manifest["managedFiles"] = {
    "AGENTS.md": {
      kind: "managed-block",
      startMarker: "<!-- codex-subagent-pack:start -->",
      endMarker: "<!-- codex-subagent-pack:end -->"
    },
    ".codex/config.toml": {
      kind: "managed-section",
      startMarker: "[agents]"
    }
  };

  for (const relPath of input.managedFilePaths) {
    const content = await readTextIfExists(resolveProjectPath(input.root, relPath));
    if (content !== null) {
      managedFiles[relPath] = {
        kind: "managed-file",
        sha256: sha256(content)
      };
    }
  }

  return {
    schemaVersion: 3,
    tool: "codex-subagent-pack",
    version: VERSION,
    modelCatalogVersion: catalog.schemaVersion,
    installedAt: input.existingInstalledAt ?? new Date().toISOString(),
    project: {
      pack: input.pack,
      defaultModel: input.defaultModel
    },
    installedPacks: input.installedPacks,
    installedAgents: input.installedAgents,
    withSkill: input.withSkill,
    managedBlocks: {
      "AGENTS.md": "codex-subagent-pack"
    },
    managedFiles,
    userProvider: {
      installed: false,
      providerId: null,
      envKey: null
    }
  };
}

export async function writeManifest(
  root: string,
  manifest: Manifest,
  dryRun: boolean
): Promise<void> {
  if (dryRun) {
    return;
  }

  const filePath = resolveProjectPath(root, MANIFEST_PATH);
  await import("node:fs/promises").then(({ mkdir }) => mkdir(path.dirname(filePath), { recursive: true }));
  await writeFile(filePath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

export async function detectModifiedManagedFiles(
  root: string,
  manifest: Manifest
): Promise<string[]> {
  const modified: string[] = [];

  for (const [relPath, entry] of Object.entries(manifest.managedFiles)) {
    if (entry.kind !== "managed-file" || entry.sha256 === undefined) {
      continue;
    }

    const content = await readTextIfExists(resolveProjectPath(root, relPath));
    if (content === null || sha256(content) !== entry.sha256) {
      modified.push(relPath);
    }
  }

  return modified;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error;
}
