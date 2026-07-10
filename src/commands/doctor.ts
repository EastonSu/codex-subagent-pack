import { access, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { MANIFEST_PATH, PROJECT_CONFIG_PATH, SKILL_PATH } from "../core/constants.js";
import { readTextIfExists } from "../core/fs-safe.js";
import { detectModifiedManagedFiles, readManifest } from "../core/manifest.js";
import { hasAgentsManagedBlock } from "../core/patch-agents-md.js";
import { hasExpectedAgentsConfig } from "../core/patch-codex-config.js";
import { findCspUserProvider } from "../core/patch-user-provider.js";
import { resolveProjectPath } from "../core/paths.js";
import { findProjectRoot } from "../core/project-root.js";
import { loadBuiltinModelCatalog } from "../models/load-model-catalog.js";
import { loadBuiltinAgentTemplates, loadBuiltinPacks } from "../registry/load-registry.js";
import { consoleLogger, fail, success, type Logger, warn } from "../ui/log.js";

export type DoctorStatus = "ok" | "warn" | "fail";

export interface DoctorCheck {
  status: DoctorStatus;
  label: string;
  details?: string;
}

export interface DoctorResult {
  ok: boolean;
  root: string;
  checks: DoctorCheck[];
}

export interface DoctorOptions {
  cwd?: string;
  includeUser?: boolean;
  json?: boolean;
  home?: string;
  logger?: Logger;
}

export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorResult> {
  const logger = options.logger ?? consoleLogger;
  const root = findProjectRoot(options.cwd);
  const [manifest, catalog, templates, packs] = await Promise.all([
    readManifest(root),
    loadBuiltinModelCatalog(),
    loadBuiltinAgentTemplates(),
    loadBuiltinPacks()
  ]);
  const inferredAgentFiles =
    manifest === null || manifest.installedAgents.length === 0 ? await inferInstalledAgentFiles(root) : [];
  const agentsMd = await readTextIfExists(resolveProjectPath(root, "AGENTS.md"));
  const config = await readTextIfExists(resolveProjectPath(root, PROJECT_CONFIG_PATH));
  const skillExists = await exists(resolveProjectPath(root, SKILL_PATH));
  const hasAgentsBlock = hasAgentsManagedBlock(agentsMd);
  const hasAgentsConfig = hasExpectedAgentsConfig(config);
  const hasProjectInstallSignal =
    manifest !== null || inferredAgentFiles.length > 0 || hasAgentsBlock || hasAgentsConfig || skillExists;
  const userProviderOnlyMode = options.includeUser === true && !hasProjectInstallSignal;
  const checks: DoctorCheck[] = [
    { status: "ok", label: `Found project root: ${root}` },
    { status: "ok", label: "Model catalog loaded: registry/models/openai.yaml" }
  ];

  if (userProviderOnlyMode) {
    checks.push({
      status: "warn",
      label: "No project-level Codex Subagent Pack install detected; checking user-level provider setup only."
    });
  }
  if (manifest === null) {
    checks.push({ status: "warn", label: `Manifest is missing: ${MANIFEST_PATH}` });
  } else {
    checks.push({ status: "ok", label: "Manifest schemaVersion = 3" });
    checks.push({ status: "ok", label: `Installed pack: ${manifest.project.pack}` });
    const installedPackIds = new Set(manifest.installedPacks.map((pack) => pack.id));
    for (const pack of packs.filter((entry) => installedPackIds.has(entry.id))) {
      for (const entry of pack.agents) {
        if (entry.model !== undefined && !catalog.byId.has(entry.model)) {
          checks.push({
            status: "fail",
            label: `Installed pack ${pack.id} references deleted catalog model ${entry.model}`
          });
        }
      }
    }
  }

  checks.push(
    hasAgentsBlock
      ? { status: "ok", label: "AGENTS.md contains Codex Subagent Pack routing block" }
      : {
          status: userProviderOnlyMode ? "warn" : "fail",
          label: "AGENTS.md is missing Codex Subagent Pack routing block"
        }
  );
  checks.push(
    hasAgentsConfig
      ? { status: "ok", label: ".codex/config.toml has [agents] max_threads=4 max_depth=1" }
      : {
          status: userProviderOnlyMode ? "warn" : "fail",
          label: ".codex/config.toml is missing expected [agents] settings"
        }
  );

  const templateMap = new Map(templates.map((template) => [template.id, template]));
  for (const agent of manifest?.installedAgents ?? []) {
    const filePath = resolveProjectPath(root, agent.file);
    const content = await readTextIfExists(filePath);
    if (content === null) {
      checks.push({ status: "fail", label: `${agent.file} is missing` });
      continue;
    }
    checks.push({ status: "ok", label: `Agent: ${agent.installedName}` });

    const tomlModel = readTomlString(content, "model");
    const tomlEffort = readTomlString(content, "model_reasoning_effort");
    checks.push(
      tomlModel === agent.model
        ? { status: "ok", label: `  Model: ${agent.model}` }
        : {
            status: "fail",
            label: `  Model mismatch: manifest=${agent.model}, TOML=${tomlModel ?? "missing"}`
          }
    );
    checks.push(
      tomlEffort === agent.reasoningEffort
        ? { status: "ok", label: `  Reasoning effort: ${agent.reasoningEffort}` }
        : {
            status: "fail",
            label: `  Reasoning mismatch: manifest=${agent.reasoningEffort}, TOML=${tomlEffort ?? "missing"}`
          }
    );
    checks.push({
      status: "ok",
      label: `  Selection source: ${agent.modelSelectionSource} / ${agent.reasoningSelectionSource}`
    });
    checks.push({ status: "ok", label: `  Sandbox: ${agent.sandboxMode}` });

    const catalogId = agent.modelSelectionSource === "custom-provider" ? "custom-provider" : agent.model;
    if (agent.isCatalogModel && !catalog.byId.has(catalogId)) {
      checks.push({ status: "fail", label: `Catalog model is missing: ${catalogId}` });
    }
    if (!agent.isCatalogModel) {
      checks.push({
        status: "warn",
        label: `Unknown model was explicitly recorded: ${agent.requestedModel}`
      });
    }
    if (agent.modelSelectionSource === "custom-provider" && agent.sandboxMode !== "read-only") {
      checks.push({ status: "fail", label: "custom-provider agent is not read-only" });
    }
    const template = templateMap.get(agent.id);
    if (
      agent.model === "gpt-5.3-codex-spark" &&
      (template?.modelPolicy.requirements.vision === true ||
        template?.modelPolicy.restrictions.allowTextOnly === false)
    ) {
      checks.push({ status: "fail", label: `${agent.installedName} violates Spark text-only limits` });
    }
    if (agent.reasoningEffort === "ultra") {
      checks.push({
        status: "warn",
        label: "Ultra is configured on a helper agent; it is generally most useful on the parent coordinator, and agents.max_depth remains 1."
      });
    }
  }

  for (const relPath of inferredAgentFiles) {
    checks.push({ status: "warn", label: `${relPath} exists but is not recorded in manifest v3` });
  }
  if ((manifest?.installedAgents.length ?? inferredAgentFiles.length) === 0) {
    checks.push({
      status: userProviderOnlyMode ? "warn" : "fail",
      label: "No Codex Subagent Pack helper agents found"
    });
  }

  checks.push(
    skillExists
      ? { status: "ok", label: `Skill installed: ${SKILL_PATH}` }
      : { status: userProviderOnlyMode ? "warn" : "fail", label: `Skill is missing: ${SKILL_PATH}` }
  );

  if (manifest !== null) {
    const modifiedFiles = await detectModifiedManagedFiles(root, manifest);
    checks.push(
      modifiedFiles.length === 0
        ? { status: "ok", label: "Managed file hashes match manifest" }
        : { status: "warn", label: `Managed files appear modified: ${modifiedFiles.join(", ")}` }
    );
  }

  checks.push({
    status: "warn",
    label: "Model account access cannot be verified offline. Run test-prompts for the selected model."
  });
  if (options.includeUser) {
    await addUserChecks(checks, options.home);
  }

  const result: DoctorResult = {
    ok: checks.every((check) => check.status !== "fail"),
    root,
    checks
  };
  if (options.json) {
    logger.log(JSON.stringify(result, null, 2));
  } else {
    for (const check of checks) {
      const line =
        check.status === "ok"
          ? success(check.label)
          : check.status === "warn"
            ? warn(check.label)
            : fail(check.label);
      logger.log(check.details ? `${line}\n  ${check.details}` : line);
    }
  }
  return result;
}

async function addUserChecks(checks: DoctorCheck[], homeOption: string | undefined): Promise<void> {
  const home = path.resolve(homeOption ?? os.homedir());
  const configPath = path.join(home, ".codex", "config.toml");
  const userConfig = await readTextIfExists(configPath);
  const provider = findCspUserProvider(userConfig);

  if (userConfig === null) {
    checks.push({ status: "warn", label: `User config is missing: ${displayUserPath(home, ".codex/config.toml")}` });
  } else if (provider === null) {
    checks.push({ status: "warn", label: `No [model_providers.csp_*] section found in ${displayUserPath(home, ".codex/config.toml")}` });
  } else {
    checks.push({ status: "ok", label: `User provider found: ${displayUserPath(home, ".codex/config.toml")} [model_providers.${provider.providerId}]` });
  }

  if (provider !== null) {
    for (const relPath of [".codex/agents/csp_alt_explorer.toml", ".codex/agents/csp_alt_log_summarizer.toml"]) {
      checks.push(
        (await exists(path.join(home, ...relPath.split("/"))))
          ? { status: "ok", label: `User custom-provider agent found: ${displayUserPath(home, relPath)}` }
          : { status: "warn", label: `User custom-provider agent is missing: ${displayUserPath(home, relPath)}` }
      );
    }
  }

  if (provider?.envKey !== undefined && provider.envKey !== null) {
    checks.push(
      process.env[provider.envKey]
        ? { status: "ok", label: `${provider.envKey} is set in the current environment` }
        : { status: "warn", label: `${provider.envKey} is not set in the current environment.` }
    );
  }
}

function readTomlString(content: string, key: string): string | null {
  const match = content.match(new RegExp(`^${key}\\s*=\\s*"([^"]*)"\\s*$`, "m"));
  return match?.[1] ?? null;
}

function displayUserPath(home: string, relPath: string): string {
  return path.resolve(home) === os.homedir()
    ? path.posix.join("~", ...relPath.split("/"))
    : path.join(home, ...relPath.split("/"));
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function inferInstalledAgentFiles(root: string): Promise<string[]> {
  const agentsDir = resolveProjectPath(root, ".codex/agents");
  try {
    const entries = await readdir(agentsDir);
    return entries.filter((entry) => /^csp_.*\.toml$/.test(entry)).map((entry) => `.codex/agents/${entry}`).sort();
  } catch {
    return [];
  }
}
