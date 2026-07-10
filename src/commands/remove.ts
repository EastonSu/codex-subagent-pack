import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import prompts from "prompts";
import {
  MANIFEST_PATH,
  PROJECT_CONFIG_PATH,
  SKILL_PATH
} from "../core/constants.js";
import {
  readTextIfExists,
  removeManagedFile,
  writeTextIfChanged
} from "../core/fs-safe.js";
import { readManifest } from "../core/manifest.js";
import { removeAgentsMdBlock } from "../core/patch-agents-md.js";
import { removeCodexConfigAgentsKeys } from "../core/patch-codex-config.js";
import { resolveProjectPath } from "../core/paths.js";
import { findProjectRoot } from "../core/project-root.js";
import { renderSkill } from "../templates/skill.js";
import { consoleLogger, formatOperation, type Logger, warn } from "../ui/log.js";

export interface RemoveOptions {
  cwd?: string;
  yes?: boolean;
  dryRun?: boolean;
  logger?: Logger;
}

export async function runRemove(options: RemoveOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const root = findProjectRoot(options.cwd);
  const dryRun = options.dryRun === true;

  logger.log(`Project root: ${root}`);
  logger.log("This will remove Codex Subagent Pack project-level managed files and blocks.");

  if (!dryRun && options.yes !== true) {
    const answer = await prompts({
      type: "confirm",
      name: "confirmed",
      message: "Remove Codex Subagent Pack project configuration?",
      initial: false
    });

    if (answer.confirmed !== true) {
      logger.log(warn("Remove cancelled."));
      return;
    }
  }

  const previousManifest = await readManifest(root);

  const agentsPath = resolveProjectPath(root, "AGENTS.md");
  const nextAgents = removeAgentsMdBlock(await readTextIfExists(agentsPath));
  if (nextAgents !== null) {
    const status = await writeTextIfChanged(agentsPath, nextAgents, dryRun);
    logger.log(formatOperation({ relPath: "AGENTS.md", status }));
  }

  const configPath = resolveProjectPath(root, PROJECT_CONFIG_PATH);
  const nextConfig = removeCodexConfigAgentsKeys(await readTextIfExists(configPath));
  if (nextConfig !== null) {
    const status = await writeTextIfChanged(configPath, nextConfig, dryRun);
    logger.log(formatOperation({ relPath: PROJECT_CONFIG_PATH, status }));
  }

  for (const agent of previousManifest?.installedAgents ?? []) {
    const operation = await removeManagedFile(root, agent.file, "", previousManifest, dryRun);
    logger.log(formatOperation(operation));
  }

  const skillOperation = await removeManagedFile(
    root,
    SKILL_PATH,
    renderSkill(),
    previousManifest,
    dryRun
  );
  logger.log(formatOperation(skillOperation));

  if (!dryRun) {
    await removeEmptyDirectory(resolveProjectPath(root, path.dirname(SKILL_PATH)));
    await rm(resolveProjectPath(root, MANIFEST_PATH), { force: true });
    logger.log(formatOperation({ relPath: MANIFEST_PATH, status: "deleted" }));
  } else {
    logger.log(formatOperation({ relPath: MANIFEST_PATH, status: "dry-run", message: "Would delete manifest." }));
  }
}

async function removeEmptyDirectory(directory: string): Promise<void> {
  try {
    const entries = await readdir(directory);
    if (entries.length === 0) {
      await rm(directory, { recursive: true, force: true });
    }
  } catch {
    // Directory may already be absent; remove should be idempotent.
  }
}
