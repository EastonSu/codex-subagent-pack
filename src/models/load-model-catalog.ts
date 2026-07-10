import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml, type YamlValue } from "../registry/yaml.js";
import { createModelCatalog } from "./model-catalog.js";
import {
  isCodexReasoningEffort,
  type ModelCatalog,
  type ModelCatalogEntry,
  type ModelLifecycle
} from "./model-types.js";

export function getBuiltinModelCatalogPath(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../registry/models/openai.yaml");
}

export async function loadBuiltinModelCatalog(): Promise<ModelCatalog> {
  return await loadModelCatalog(getBuiltinModelCatalogPath());
}

export async function loadModelCatalog(filePath: string): Promise<ModelCatalog> {
  const raw = await readFile(filePath, "utf8");
  const parsed = expectObject(parseYaml(raw), filePath);
  const modelsRaw = parsed.models;
  if (!Array.isArray(modelsRaw)) {
    throw new Error(`${filePath}: models must be a list.`);
  }

  const models = modelsRaw.map((value, index) =>
    readCatalogEntry(expectObject(value, `${filePath}: models[${index}]`), filePath)
  );

  return createModelCatalog({
    schemaVersion: readNumber(parsed, "schemaVersion", filePath),
    defaultModel: readString(parsed, "defaultModel", filePath),
    models,
    sourceFile: filePath
  });
}

function readCatalogEntry(value: Record<string, YamlValue>, context: string): ModelCatalogEntry {
  const provider = readString(value, "provider", context);
  if (provider !== "openai" && provider !== "custom") {
    throw new Error(`${context}: provider must be openai or custom.`);
  }

  const lifecycle = readString(value, "lifecycle", context);
  if (!isLifecycle(lifecycle)) {
    throw new Error(`${context}: invalid model lifecycle ${lifecycle}.`);
  }

  const effort = readString(value, "defaultReasoningEffort", context);
  if (!isCodexReasoningEffort(effort)) {
    throw new Error(`${context}: invalid defaultReasoningEffort ${effort}.`);
  }

  const capabilities = readOptionalObject(value, "capabilities");
  const restrictions = readOptionalObject(value, "restrictions");
  const access = readOptionalObject(value, "access");
  const supportedEfforts = readOptionalStringArray(value, "supportedReasoningEfforts");
  if (!supportedEfforts.every(isCodexReasoningEffort)) {
    throw new Error(`${context}: supportedReasoningEfforts contains an invalid value.`);
  }

  return {
    id: readString(value, "id", context),
    displayName: readString(value, "displayName", context),
    provider,
    family: readString(value, "family", context),
    tier: readString(value, "tier", context),
    lifecycle,
    defaultReasoningEffort: effort,
    recommendedRoles: readOptionalStringArray(value, "recommendedRoles"),
    capabilities:
      capabilities === undefined
        ? undefined
        : {
            textOnly: readOptionalBoolean(capabilities, "textOnly"),
            vision: readOptionalBoolean(capabilities, "vision"),
            tools: readOptionalBoolean(capabilities, "tools")
          },
    restrictions:
      restrictions === undefined
        ? undefined
        : { readOnlyOnly: readOptionalBoolean(restrictions, "readOnlyOnly") },
    access: access === undefined ? undefined : { note: readOptionalString(access, "note") },
    notes: readOptionalStringArray(value, "notes"),
    supportedReasoningEfforts: supportedEfforts.length === 0 ? undefined : supportedEfforts
  };
}

function isLifecycle(value: string): value is ModelLifecycle {
  return ["recommended", "specialized-preview", "compatibility", "advanced"].includes(value);
}

function expectObject(value: YamlValue | undefined, context: string): Record<string, YamlValue> {
  if (value === undefined || value === null || Array.isArray(value) || typeof value !== "object") {
    throw new Error(`${context}: expected object.`);
  }
  return value;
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
  return typeof parsed[key] === "string" ? (parsed[key] as string) : undefined;
}

function readNumber(parsed: Record<string, YamlValue>, key: string, context: string): number {
  const value = parsed[key];
  if (typeof value !== "number") {
    throw new Error(`${context}: ${key} must be a number.`);
  }
  return value;
}

function readOptionalBoolean(parsed: Record<string, YamlValue>, key: string): boolean | undefined {
  return typeof parsed[key] === "boolean" ? (parsed[key] as boolean) : undefined;
}

function readOptionalStringArray(parsed: Record<string, YamlValue>, key: string): string[] {
  const value = parsed[key];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error(`${key} must be a string list.`);
  }
  return value;
}

