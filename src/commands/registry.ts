import { access } from "node:fs/promises";
import path from "node:path";
import { MANIFEST_PATH, PROJECT_CONFIG_PATH } from "../core/constants.js";
import {
  readTextIfExists,
  removeManagedFile,
  writeManagedFile,
  writeTextIfChanged
} from "../core/fs-safe.js";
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
import { resolveModel } from "../models/resolve-model.js";
import { planSingleAgentInstall } from "../registry/install-pack.js";
import {
  loadAgentTemplate,
  loadBuiltinAgentTemplates,
  loadBuiltinPacks,
  loadBuiltinTemplateById
} from "../registry/load-registry.js";
import { validateAgentTemplate } from "../registry/validate-agent-template.js";
import { consoleLogger, formatOperation, type Logger, success, warn } from "../ui/log.js";
import { runInit } from "./init.js";

export interface RegistryCommandOptions {
  cwd?: string;
  logger?: Logger;
}

export async function runModelsList(options: RegistryCommandOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const catalog = await loadBuiltinModelCatalog();
  const groups = [
    ["Recommended", "recommended"],
    ["Specialized preview", "specialized-preview"],
    ["Compatibility", "compatibility"],
    ["Advanced", "advanced"]
  ] as const;

  for (const [title, lifecycle] of groups) {
    logger.log(title);
    for (const model of catalog.models.filter((entry) => entry.lifecycle === lifecycle)) {
      logger.log(`  ${model.id}`);
    }
  }
}

export async function runModelsInfo(
  modelId: string,
  options: RegistryCommandOptions = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const catalog = await loadBuiltinModelCatalog();
  const direct = catalog.byId.get(modelId);
  const resolved = direct === undefined ? resolveModel(modelId, catalog) : undefined;
  const model = direct ?? resolved?.catalogEntry;
  if (model === undefined) {
    throw new Error(`Unknown catalog model: ${modelId}`);
  }
  if (resolved?.warning !== undefined) {
    logger.log(warn(resolved.warning));
  }
  logger.log(`ID: ${model.id}`);
  logger.log(`Display name: ${model.displayName}`);
  logger.log(`Family: ${model.family}`);
  logger.log(`Tier: ${model.tier}`);
  logger.log(`Lifecycle: ${model.lifecycle}`);
  logger.log(`Default reasoning effort: ${model.defaultReasoningEffort}`);
  logger.log(`Recommended roles: ${(model.recommendedRoles ?? []).join(", ") || "none declared"}`);
  logger.log(
    `Known restrictions: ${model.capabilities?.textOnly === true ? "text-only" : model.restrictions?.readOnlyOnly === true ? "read-only only" : "none declared"}`
  );
  logger.log(`Access notes: ${model.access?.note ?? "Model access cannot be verified offline."}`);
}

export async function runModelsRecommend(
  templateId: string,
  options: RegistryCommandOptions = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const [catalog, template] = await Promise.all([
    loadBuiltinModelCatalog(),
    loadBuiltinTemplateById(templateId)
  ]);
  const validation = validateAgentTemplate(template, catalog);
  if (!validation.ok) {
    throw new Error(validation.errors.join("\n"));
  }
  logger.log(`${template.id}`);
  logger.log(`Default reasoning effort: ${template.modelPolicy.defaultReasoningEffort}`);
  for (const modelId of template.modelPolicy.recommended) {
    const model = catalog.byId.get(modelId);
    logger.log(`  ${modelId}${model === undefined ? "" : `\t${model.displayName}`}`);
  }
}

export async function runAgentsList(options: RegistryCommandOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const templates = await loadBuiltinAgentTemplates();
  for (const template of templates) {
    logger.log(`${template.id}\t${template.title}\t${template.sandbox.default}`);
  }
}

export async function runAgentsInfo(
  templateId: string,
  options: RegistryCommandOptions = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const template = await loadTemplateFromInput(templateId);
  logger.log(`${template.title} (${template.id})`);
  logger.log(template.description);
  logger.log(`Version: ${template.version}`);
  logger.log(`Sandbox: ${template.sandbox.default}`);
  logger.log(`Recommended models: ${template.modelPolicy.recommended.join(", ")}`);
  logger.log(`Default reasoning effort: ${template.modelPolicy.defaultReasoningEffort}`);
}

export async function runAgentsAdd(
  templateInput: string,
  options: RegistryCommandOptions & {
    model?: string;
    reasoningEffort?: string;
    allowUnknownModel?: boolean;
    alias?: string;
    dryRun?: boolean;
    provider?: string;
    providerModel?: string;
  } = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const root = findProjectRoot(options.cwd);
  const [template, catalog, previousManifest] = await Promise.all([
    loadTemplateFromInput(templateInput),
    loadBuiltinModelCatalog(),
    readManifest(root)
  ]);
  const requestedModel = options.model ?? template.modelPolicy.recommended[0];
  const providerConfig =
    requestedModel === "custom-provider"
      ? {
          providerId: options.provider ?? "csp_openrouter",
          model: options.providerModel ?? "openai/gpt-latest"
        }
      : undefined;
  const planned = planSingleAgentInstall({
    template,
    catalog,
    model: options.model,
    reasoningEffort: options.reasoningEffort,
    allowUnknownModel: options.allowUnknownModel,
    alias: options.alias,
    providerConfig
  });
  for (const warningMessage of planned.warnings) {
    logger.log(warn(warningMessage));
  }
  const operation = await writeManagedFile(
    root,
    planned.relPath,
    planned.content,
    previousManifest,
    options.dryRun === true
  );
  logger.log(formatOperation(operation));

  const nextInstalledAgents = mergeInstalledAgents(
    previousManifest?.installedAgents ?? [],
    operation.status === "skipped" && options.dryRun !== true ? [] : [planned.manifestEntry]
  );

  await updateProjectMetadata({
    root,
    previousManifest,
    installedAgents: nextInstalledAgents,
    pack: previousManifest?.project.pack ?? "manual",
    defaultModel: previousManifest?.project.defaultModel ?? options.model ?? "per-agent",
    dryRun: options.dryRun === true,
    logger
  });

  logger.log(success(`Agent template installed: ${planned.manifestEntry.installedName}`));
}

export async function runAgentsRemove(
  installedName: string,
  options: RegistryCommandOptions & { dryRun?: boolean } = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const root = findProjectRoot(options.cwd);
  const manifest = await readManifest(root);
  const entry = manifest?.installedAgents.find((agent) => agent.installedName === installedName);
  if (manifest === null || entry === undefined) {
    throw new Error(`Installed agent "${installedName}" was not found in ${MANIFEST_PATH}.`);
  }

  const operation = await removeManagedFile(root, entry.file, "", manifest, options.dryRun === true);
  logger.log(formatOperation(operation));
  const installedAgents = manifest.installedAgents.filter((agent) => agent.installedName !== installedName);
  await updateProjectMetadata({
    root,
    previousManifest: manifest,
    installedAgents,
    pack: manifest.project.pack,
    defaultModel: manifest.project.defaultModel,
    dryRun: options.dryRun === true,
    logger
  });
}

export async function runPacksList(options: RegistryCommandOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const packs = (await loadBuiltinPacks()).filter((pack) => pack.exposed && pack.status !== "planned");
  for (const pack of packs) {
    logger.log(`${pack.id}\t${pack.title}\tper-agent routing`);
  }
}

export async function runPacksInfo(packId: string, options: RegistryCommandOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const packs = await loadBuiltinPacks();
  const pack = packs.find((entry) => entry.id === packId || (packId === "full-openai" && entry.id === "full"));
  if (pack === undefined) {
    throw new Error(`Unknown pack "${packId}".`);
  }
  logger.log(`${pack.title} (${pack.id})`);
  logger.log(pack.description);
  logger.log("Agents:");
  for (const agent of pack.agents) {
    logger.log(`- ${agent.id} -> ${agent.model ?? "template default"} / ${agent.reasoningEffort ?? "template default"}`);
  }
  for (const note of pack.requirements.notes) {
    logger.log(warn(note));
  }
}

export async function runPacksAdd(
  packId: string,
  options: RegistryCommandOptions & {
    model?: string;
    modelMap?: string[];
    reasoningEffort?: string;
    effortMap?: string[];
    allowUnknownModel?: boolean;
    dryRun?: boolean;
    yes?: boolean;
  } = {}
): Promise<void> {
  await runInit({
    cwd: options.cwd,
    pack: packId,
    model: options.model,
    modelMap: options.modelMap,
    reasoningEffort: options.reasoningEffort,
    effortMap: options.effortMap,
    allowUnknownModel: options.allowUnknownModel,
    dryRun: options.dryRun,
    yes: options.yes,
    logger: options.logger
  });
}

export async function runTemplatesValidate(
  templatePath: string,
  options: RegistryCommandOptions = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const [template, catalog] = await Promise.all([
    loadAgentTemplate(path.resolve(templatePath)),
    loadBuiltinModelCatalog()
  ]);
  const result = validateAgentTemplate(template, catalog);
  for (const warningMessage of result.warnings) {
    logger.log(warn(warningMessage));
  }
  if (!result.ok) {
    throw new Error(result.errors.join("\n"));
  }
  logger.log(success(`Template is valid: ${template.id}`));
}

export async function runTemplatesRender(
  templatePath: string,
  options: RegistryCommandOptions & {
    model?: string;
    reasoningEffort?: string;
    allowUnknownModel?: boolean;
    alias?: string;
    provider?: string;
    providerModel?: string;
  } = {}
): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const [template, catalog] = await Promise.all([
    loadAgentTemplate(path.resolve(templatePath)),
    loadBuiltinModelCatalog()
  ]);
  const requestedModel = options.model ?? template.modelPolicy.recommended[0];
  const planned = planSingleAgentInstall({
    template,
    catalog,
    model: options.model,
    reasoningEffort: options.reasoningEffort,
    allowUnknownModel: options.allowUnknownModel,
    alias: options.alias,
    providerConfig:
      requestedModel === "custom-provider"
        ? {
            providerId: options.provider ?? "csp_openrouter",
            model: options.providerModel ?? "openai/gpt-latest"
          }
        : undefined
  });
  planned.warnings.forEach((warningMessage) => logger.log(warn(warningMessage)));
  logger.log(planned.content);
}

async function updateProjectMetadata(input: {
  root: string;
  previousManifest: Awaited<ReturnType<typeof readManifest>>;
  installedAgents: InstalledAgentEntry[];
  pack: string;
  defaultModel: string;
  dryRun: boolean;
  logger: Logger;
}): Promise<void> {
  const agentsPath = resolveProjectPath(input.root, "AGENTS.md");
  const agentsContent = patchAgentsMd(await readTextIfExists(agentsPath), input.installedAgents);
  const agentsStatus = await writeTextIfChanged(agentsPath, agentsContent, input.dryRun);
  input.logger.log(formatOperation({ relPath: "AGENTS.md", status: agentsStatus }));

  const configPath = resolveProjectPath(input.root, PROJECT_CONFIG_PATH);
  const configContent = patchCodexConfig(
    await readTextIfExists(configPath),
    DEFAULT_AGENT_RUNTIME_SETTINGS
  );
  const configStatus = await writeTextIfChanged(configPath, configContent, input.dryRun);
  input.logger.log(formatOperation({ relPath: PROJECT_CONFIG_PATH, status: configStatus }));

  if (input.dryRun) {
    input.logger.log(warn(`Dry run only. ${MANIFEST_PATH} was not written.`));
    return;
  }

  const managedFilePaths = [
    ...new Set([
      ...Object.entries(input.previousManifest?.managedFiles ?? {})
        .filter(([, entry]) => entry.kind === "managed-file")
        .map(([relPath]) => relPath),
      ...input.installedAgents.map((agent) => agent.file)
    ])
  ];
  const manifest = await createProjectManifest({
    root: input.root,
    pack: input.pack,
    defaultModel: input.defaultModel,
    installedPacks: input.previousManifest?.installedPacks ?? [],
    installedAgents: input.installedAgents,
    withSkill: input.previousManifest?.withSkill ?? false,
    managedFilePaths,
    existingInstalledAt: input.previousManifest?.installedAt
  });
  await writeManifest(input.root, manifest, false);
  input.logger.log(
    formatOperation({ relPath: MANIFEST_PATH, status: input.previousManifest ? "updated" : "created" })
  );
}

function mergeInstalledAgents(
  existing: InstalledAgentEntry[],
  incoming: InstalledAgentEntry[]
): InstalledAgentEntry[] {
  const byName = new Map(existing.map((agent) => [agent.installedName, agent]));
  for (const agent of incoming) {
    byName.set(agent.installedName, agent);
  }
  return [...byName.values()].sort((a, b) => a.installedName.localeCompare(b.installedName));
}

async function loadTemplateFromInput(input: string) {
  const absolute = path.resolve(input);
  if (await exists(absolute)) {
    return await loadAgentTemplate(absolute);
  }
  return await loadBuiltinTemplateById(input);
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
