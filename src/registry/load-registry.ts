import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isCodexReasoningEffort, type CodexReasoningEffort } from "../models/model-types.js";
import type { AgentPack, AgentPackEntry, AgentTemplate } from "./agent-template.js";
import { parseYaml, type YamlValue } from "./yaml.js";

export function getPackageRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
}

export function getBuiltinRegistryRoot(): string {
  return path.join(getPackageRoot(), "registry");
}

export async function loadAgentTemplate(templateDir: string): Promise<AgentTemplate> {
  const yamlPath = path.join(templateDir, "agent.yaml");
  const [yamlRaw, instructions, testPrompts, readme] = await Promise.all([
    readFile(yamlPath, "utf8"),
    readFile(path.join(templateDir, "instructions.md"), "utf8"),
    readFile(path.join(templateDir, "test-prompts.md"), "utf8"),
    readFile(path.join(templateDir, "README.md"), "utf8")
  ]);
  const parsed = expectObject(parseYaml(yamlRaw), yamlPath);

  return {
    id: readString(parsed, "id", yamlPath),
    slug: readString(parsed, "slug", yamlPath),
    version: readString(parsed, "version", yamlPath),
    title: readString(parsed, "title", yamlPath),
    description: readString(parsed, "description", yamlPath),
    category: readString(parsed, "category", yamlPath),
    tags: readStringArray(parsed, "tags", yamlPath),
    author: {
      name: readString(readObject(parsed, "author", yamlPath), "name", yamlPath)
    },
    license: readString(parsed, "license", yamlPath),
    risk: {
      level: readString(readObject(parsed, "risk", yamlPath), "level", yamlPath) as AgentTemplate["risk"]["level"],
      reason: readString(readObject(parsed, "risk", yamlPath), "reason", yamlPath)
    },
    sandbox: {
      default: readString(
        readObject(parsed, "sandbox", yamlPath),
        "default",
        yamlPath
      ) as AgentTemplate["sandbox"]["default"],
      allowed: readStringArray(readObject(parsed, "sandbox", yamlPath), "allowed", yamlPath) as AgentTemplate["sandbox"]["allowed"]
    },
    modelPolicy: readModelPolicy(parsed, yamlPath),
    render: {
      nameTemplate: readString(readObject(parsed, "render", yamlPath), "nameTemplate", yamlPath),
      fileNameTemplate: readString(readObject(parsed, "render", yamlPath), "fileNameTemplate", yamlPath),
      nicknameCandidates: readStringArray(
        readObject(parsed, "render", yamlPath),
        "nicknameCandidates",
        yamlPath
      )
    },
    outputContract: {
      requiredSections: readStringArray(
        readObject(parsed, "outputContract", yamlPath),
        "requiredSections",
        yamlPath
      )
    },
    install: {
      defaultScope: readString(
        readObject(parsed, "install", yamlPath),
        "defaultScope",
        yamlPath
      ) as AgentTemplate["install"]["defaultScope"],
      allowUserScope: readBoolean(readObject(parsed, "install", yamlPath), "allowUserScope", yamlPath),
      allowMultipleInstances: readBoolean(
        readObject(parsed, "install", yamlPath),
        "allowMultipleInstances",
        yamlPath
      )
    },
    instructions,
    testPrompts,
    readme,
    sourceDir: templateDir
  };
}

export async function loadBuiltinAgentTemplates(): Promise<AgentTemplate[]> {
  const root = path.join(getBuiltinRegistryRoot(), "agents");
  const dirs = await findTemplateDirs(root);
  const templates = await Promise.all(dirs.map((dir) => loadAgentTemplate(dir)));
  return templates.sort((a, b) => a.id.localeCompare(b.id));
}

export async function loadBuiltinTemplateById(templateId: string): Promise<AgentTemplate> {
  const templates = await loadBuiltinAgentTemplates();
  const template = templates.find((entry) => entry.id === templateId);
  if (template === undefined) {
    throw new Error(`Unknown agent template "${templateId}". Run codex-subagent-pack agents list.`);
  }

  return template;
}

export async function loadPack(packPath: string): Promise<AgentPack> {
  const raw = await readFile(packPath, "utf8");
  const parsed = expectObject(parseYaml(raw), packPath);

  return {
    id: readString(parsed, "id", packPath),
    version: readString(parsed, "version", packPath),
    title: readString(parsed, "title", packPath),
    description: readString(parsed, "description", packPath),
    defaultModel: readOptionalModelTarget(parsed, "defaultModel", packPath),
    agents: readPackEntries(parsed, packPath),
    requirements: {
      notes: readOptionalStringArray(readOptionalObject(parsed, "requirements") ?? {}, "notes")
    },
    routingHints: readOptionalStringArray(parsed, "routingHints"),
    warnings: readOptionalStringArray(parsed, "warnings"),
    status: readOptionalString(parsed, "status") === "planned" ? "planned" : "stable",
    exposed: readOptionalBoolean(parsed, "exposed") !== false,
    sourceFile: packPath
  };
}

export async function loadBuiltinPacks(): Promise<AgentPack[]> {
  const root = path.join(getBuiltinRegistryRoot(), "packs");
  const entries = await readdir(root, { withFileTypes: true });
  const packFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".yaml"))
    .map((entry) => path.join(root, entry.name));
  const packs = await Promise.all(packFiles.map((file) => loadPack(file)));
  return packs.sort((a, b) => a.id.localeCompare(b.id));
}

export async function loadBuiltinPackById(packId: string): Promise<AgentPack> {
  const packs = await loadBuiltinPacks();
  const alias = normalizePackAlias(packId);
  const pack = packs.find((entry) => entry.id === alias);
  if (pack === undefined) {
    throw new Error(`Unknown pack "${packId}". Run codex-subagent-pack packs list.`);
  }

  return pack;
}

export function normalizePackAlias(packId: string): string {
  if (packId === "full-openai") {
    return "full";
  }
  return packId;
}

async function findTemplateDirs(root: string): Promise<string[]> {
  const result: string[] = [];
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const childEntries = await readdir(absolute, { withFileTypes: true });
      if (childEntries.some((child) => child.isFile() && child.name === "agent.yaml")) {
        result.push(absolute);
      } else {
        result.push(...(await findTemplateDirs(absolute)));
      }
    }
  }
  return result;
}

function readModelPolicy(
  parsed: Record<string, YamlValue>,
  context: string
): AgentTemplate["modelPolicy"] {
  const policy = readOptionalObject(parsed, "modelPolicy");
  if (policy !== undefined) {
    const requirements = readOptionalObject(policy, "requirements") ?? {};
    const restrictions = readOptionalObject(policy, "restrictions") ?? {};
    const effort = readString(policy, "defaultReasoningEffort", context);
    if (!isCodexReasoningEffort(effort)) {
      throw new Error(`${context}: modelPolicy.defaultReasoningEffort is invalid.`);
    }

    return {
      taskClass: readString(policy, "taskClass", context),
      recommended: readStringArray(policy, "recommended", context),
      requirements: {
        tools: readOptionalBoolean(requirements, "tools"),
        vision: readOptionalBoolean(requirements, "vision"),
        minimumTier: readOptionalString(requirements, "minimumTier")
      },
      restrictions: {
        allowTextOnly: readOptionalBoolean(restrictions, "allowTextOnly") ?? true,
        allowCustomProvider: readOptionalBoolean(restrictions, "allowCustomProvider") ?? false
      },
      defaultReasoningEffort: effort
    };
  }

  return migrateLegacyModelTargets(readObject(parsed, "modelTargets", context), context);
}

function migrateLegacyModelTargets(
  value: Record<string, YamlValue>,
  context: string
): AgentTemplate["modelPolicy"] {
  const defaultModel = readString(value, "default", context);
  const supported = readObject(value, "supported", context);
  const recommended: string[] = [];
  let allowCustomProvider = false;

  for (const [modelId, rawSettings] of Object.entries(supported)) {
    const settings = expectObject(rawSettings, `${context}: modelTargets.supported.${modelId}`);
    const blocked = readOptionalBoolean(settings, "blocked") === true;
    if (modelId === "custom-provider" && !blocked) {
      allowCustomProvider = true;
    }
    if (readOptionalBoolean(settings, "recommended") === true && !blocked) {
      recommended.push(modelId);
    }
  }

  if (!recommended.includes(defaultModel)) {
    recommended.unshift(defaultModel);
  }

  return {
    taskClass: "legacy",
    recommended,
    requirements: {},
    restrictions: {
      allowTextOnly: true,
      allowCustomProvider
    },
    defaultReasoningEffort: defaultModel === "gpt-5.4" ? "high" : "medium"
  };
}

function readPackEntries(parsed: Record<string, YamlValue>, context: string): AgentPackEntry[] {
  const agents = parsed.agents;
  if (!Array.isArray(agents)) {
    throw new Error(`${context}: agents must be a list.`);
  }

  return agents.map((entry, index) => {
    if (typeof entry === "string") {
      return { id: entry };
    }
    const object = expectObject(entry, `${context}: agents[${index}]`);
    return {
      id: readString(object, "id", context),
      model: readOptionalModelTarget(object, "model", context),
      reasoningEffort: readOptionalReasoningEffort(object, "reasoningEffort", context),
      alias: readOptionalString(object, "alias")
    };
  });
}

function readOptionalModelTarget(
  parsed: Record<string, YamlValue>,
  key: string,
  context: string
): string | undefined {
  const value = readOptionalString(parsed, key);
  return value;
}

function readOptionalReasoningEffort(
  parsed: Record<string, YamlValue>,
  key: string,
  context: string
): CodexReasoningEffort | undefined {
  const value = readOptionalString(parsed, key);
  if (value === undefined) {
    return undefined;
  }
  if (!isCodexReasoningEffort(value)) {
    throw new Error(`${context}: ${key} is not a valid reasoning effort.`);
  }
  return value;
}

function readObject(parsed: Record<string, YamlValue>, key: string, context: string) {
  return expectObject(parsed[key], `${context}: ${key}`);
}

function readOptionalObject(parsed: Record<string, YamlValue>, key: string) {
  const value = parsed[key];
  return value === undefined ? undefined : expectObject(value, key);
}

function readString(parsed: Record<string, YamlValue>, key: string, context: string): string {
  const value = parsed[key];
  if (typeof value !== "string") {
    throw new Error(`${context}: ${key} must be a string.`);
  }

  return value;
}

function readOptionalString(parsed: Record<string, YamlValue>, key: string): string | undefined {
  const value = parsed[key];
  return typeof value === "string" ? value : undefined;
}

function readBoolean(parsed: Record<string, YamlValue>, key: string, context: string): boolean {
  const value = parsed[key];
  if (typeof value !== "boolean") {
    throw new Error(`${context}: ${key} must be boolean.`);
  }

  return value;
}

function readOptionalBoolean(parsed: Record<string, YamlValue>, key: string): boolean | undefined {
  const value = parsed[key];
  return typeof value === "boolean" ? value : undefined;
}

function readStringArray(
  parsed: Record<string, YamlValue>,
  key: string,
  context: string
): string[] {
  const value = parsed[key];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`${context}: ${key} must be a string list.`);
  }

  return value;
}

function readOptionalStringArray(parsed: Record<string, YamlValue>, key: string): string[] {
  const value = parsed[key];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    return [];
  }

  return value;
}

function expectObject(value: YamlValue | undefined, context: string): Record<string, YamlValue> {
  if (value === undefined || value === null || Array.isArray(value) || typeof value !== "object") {
    throw new Error(`${context}: expected object.`);
  }

  return value;
}
