import { realpathSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import prompts from "prompts";
import { MANIFEST_PATH, PROJECT_CONFIG_PATH, SKILL_PATH, VERSION } from "../core/constants.js";
import { readTextIfExists, writeManagedFile, writeTextIfChanged } from "../core/fs-safe.js";
import {
  createProjectManifest,
  readManifest,
  writeManifest,
  type InstalledAgentEntry
} from "../core/manifest.js";
import { patchAgentsMd } from "../core/patch-agents-md.js";
import { DEFAULT_AGENT_RUNTIME_SETTINGS, patchCodexConfig } from "../core/patch-codex-config.js";
import { resolveProjectPath } from "../core/paths.js";
import { findProjectRoot } from "../core/project-root.js";
import { loadBuiltinModelCatalog } from "../models/load-model-catalog.js";
import { planPackInstall } from "../registry/install-pack.js";
import { loadBuiltinAgentTemplates, loadBuiltinPackById } from "../registry/load-registry.js";
import { renderSkill } from "../templates/skill.js";
import { consoleLogger, formatOperation, type Logger, success, warn } from "../ui/log.js";

export interface InitOptions {
  cwd?: string;
  root?: string;
  pack?: string;
  model?: string;
  modelMap?: string[];
  reasoningEffort?: string;
  effortMap?: string[];
  allowUnknownModel?: boolean;
  withSkill?: boolean;
  dryRun?: boolean;
  yes?: boolean;
  logger?: Logger;
}

export async function runInit(options: InitOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const cwd = realpathSync(path.resolve(options.cwd ?? process.cwd()));
  const root = findProjectRoot(cwd, options.root);
  const dryRun = options.dryRun === true;
  const packId = options.pack ?? "standard";

  logger.log(`Codex Subagent Pack v${VERSION}`);
  if (root === cwd) {
    logger.log(`Project root: ${root}`);
  } else {
    logger.log(`Current directory: ${cwd}`);
    logger.log(`Target project root: ${root}`);
    if (!dryRun && options.yes !== true) {
      const answer = await prompts({
        type: "confirm",
        name: "confirmed",
        message: "Initialize Codex Subagent Pack in the target project root?",
        initial: false
      });
      if (answer.confirmed !== true) {
        logger.log(warn("Init cancelled."));
        return;
      }
    }
  }

  const [catalog, templates, pack] = await Promise.all([
    loadBuiltinModelCatalog(),
    loadBuiltinAgentTemplates(),
    loadBuiltinPackById(packId)
  ]);
  if (pack.status === "planned" || !pack.exposed) {
    throw new Error(`Pack "${packId}" is planned and is not exposed in v0.1.0.`);
  }

  const plan = planPackInstall({
    pack,
    templates,
    catalog,
    overrides: {
      model: options.model,
      modelMap: options.modelMap,
      reasoningEffort: options.reasoningEffort,
      effortMap: options.effortMap,
      allowUnknownModel: options.allowUnknownModel
    }
  });
  const withSkill = options.withSkill ?? true;
  const previousManifest = await readManifest(root);

  logger.log(`Pack: ${pack.id}`);
  logger.log(`Model routing: ${options.model ?? "per-agent pack defaults"}`);
  for (const warning of plan.warnings) {
    logger.log(warn(warning));
  }

  const managedFilePaths: string[] = Object.entries(previousManifest?.managedFiles ?? {})
    .filter(([, entry]) => entry.kind === "managed-file")
    .map(([relPath]) => relPath);
  const installedAgentsByName = new Map<string, InstalledAgentEntry>(
    (previousManifest?.installedAgents ?? []).map((agent) => [agent.installedName, agent])
  );

  for (const plannedAgent of plan.agents) {
    const operation = await writeManagedFile(
      root,
      plannedAgent.relPath,
      plannedAgent.content,
      previousManifest,
      dryRun
    );
    logger.log(formatOperation(operation));
    logger.log(
      `  ${plannedAgent.manifestEntry.id}: ${plannedAgent.manifestEntry.model} / ${plannedAgent.manifestEntry.reasoningEffort}`
    );
    if (operation.status !== "skipped" && operation.status !== "dry-run") {
      managedFilePaths.push(plannedAgent.relPath);
      installedAgentsByName.set(plannedAgent.manifestEntry.installedName, plannedAgent.manifestEntry);
    } else if (dryRun && operation.status === "dry-run") {
      installedAgentsByName.set(plannedAgent.manifestEntry.installedName, plannedAgent.manifestEntry);
    }
  }

  if (withSkill) {
    const operation = await writeManagedFile(
      root,
      SKILL_PATH,
      renderSkill(),
      previousManifest,
      dryRun
    );
    logger.log(formatOperation(operation));
    if (operation.status !== "skipped" && operation.status !== "dry-run") {
      managedFilePaths.push(SKILL_PATH);
    }
  }

  const installedAgents = [...installedAgentsByName.values()].sort((a, b) =>
    a.installedName.localeCompare(b.installedName)
  );
  const agentsPath = resolveProjectPath(root, "AGENTS.md");
  const agentsContent = patchAgentsMd(await readTextIfExists(agentsPath), installedAgents);
  const agentsStatus = await writeTextIfChanged(agentsPath, agentsContent, dryRun);
  logger.log(formatOperation({ relPath: "AGENTS.md", status: agentsStatus }));

  const configPath = resolveProjectPath(root, PROJECT_CONFIG_PATH);
  const configContent = patchCodexConfig(
    await readTextIfExists(configPath),
    DEFAULT_AGENT_RUNTIME_SETTINGS
  );
  const configStatus = await writeTextIfChanged(configPath, configContent, dryRun);
  logger.log(formatOperation({ relPath: PROJECT_CONFIG_PATH, status: configStatus }));

  if (dryRun) {
    logger.log(warn(`Dry run only. ${MANIFEST_PATH} was not written.`));
  } else {
    const manifest = await createProjectManifest({
      root,
      pack: pack.id,
      defaultModel: options.model ?? "per-agent",
      installedPacks: [plan.installedPack],
      installedAgents,
      withSkill,
      managedFilePaths,
      existingInstalledAt: previousManifest?.installedAt
    });
    await mkdir(path.dirname(resolveProjectPath(root, MANIFEST_PATH)), { recursive: true });
    await writeManifest(root, manifest, false);
    logger.log(
      formatOperation({ relPath: MANIFEST_PATH, status: previousManifest ? "updated" : "created" })
    );
  }

  logger.log("");
  logger.log(success("Project-level helper agents are installed."));
  logger.log("Model access cannot be verified offline. Use test-prompts inside Codex.");
}
