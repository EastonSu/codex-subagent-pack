import os from "node:os";
import path from "node:path";
import prompts from "prompts";
import { renderEnvInstructions } from "../core/env-instructions.js";
import { readTextIfExists, writeTextIfChanged } from "../core/fs-safe.js";
import { patchUserProviderConfig } from "../core/patch-user-provider.js";
import { getProviderPreset, providerPresets, type ProviderPresetId } from "../presets/provider-presets.js";
import { renderAltAgentFiles } from "../templates/alt-agents.js";
import type { ProviderConfigInput } from "../templates/provider-config.js";
import { consoleLogger, formatOperation, success, type Logger } from "../ui/log.js";

export interface ProviderAddOptions {
  preset?: string;
  providerId?: string;
  displayName?: string;
  baseUrl?: string;
  envKey?: string;
  model?: string;
  home?: string;
  yes?: boolean;
  allowWriteAgents?: boolean;
  logger?: Logger;
}

export async function runProviderAdd(options: ProviderAddOptions = {}): Promise<void> {
  if (options.allowWriteAgents === true) {
    throw new Error("--allow-write-agents is planned for v0.3.0 and is not available in v0.1.0.");
  }

  const logger = options.logger ?? consoleLogger;
  const preset = await resolvePreset(options);
  const input = await resolveProviderInput(preset.id, {
    ...preset,
    providerId: options.providerId ?? preset.providerId,
    displayName: options.displayName ?? preset.displayName,
    baseUrl: options.baseUrl ?? preset.baseUrl,
    envKey: options.envKey ?? preset.envKey,
    model: options.model ?? preset.model
  }, options);
  const home = path.resolve(options.home ?? os.homedir());
  const codexRoot = path.join(home, ".codex");
  const configPath = path.join(codexRoot, "config.toml");
  const existingConfig = await readTextIfExists(configPath);
  const nextConfig = patchUserProviderConfig(existingConfig, input);
  const configStatus = await writeTextIfChanged(configPath, nextConfig, false);

  logger.log(formatOperation({ relPath: displayPath(home, ".codex/config.toml"), status: configStatus }));

  const altFiles = renderAltAgentFiles({
    providerId: input.providerId,
    model: input.model
  });

  for (const [relPath, content] of altFiles) {
    const filePath = path.join(home, ...relPath.split("/"));
    const status = await writeTextIfChanged(filePath, content, false);
    logger.log(formatOperation({ relPath: displayPath(home, relPath), status }));
  }

  logger.log("");
  logger.log(success("Provider config written to user-level Codex config."));
  logger.log(`Provider config written to ${displayPath(home, ".codex/config.toml")}`);
  logger.log(`Alt helper agents written to ${displayPath(home, ".codex/agents/")}`);
  logger.log("");
  logger.log(renderEnvInstructions(input.envKey));
}

async function resolvePreset(options: ProviderAddOptions) {
  if (options.preset !== undefined || options.yes === true) {
    return getProviderPreset(options.preset);
  }

  const answer = await prompts({
    type: "select",
    name: "preset",
    message: "Provider preset",
    choices: [
      { title: "openrouter", value: "openrouter" },
      { title: "vercel", value: "vercel" },
      { title: "litellm", value: "litellm" },
      { title: "generic", value: "generic" }
    ],
    initial: 0
  });

  return getProviderPreset(answer.preset as string | undefined);
}

async function resolveProviderInput(
  presetId: ProviderPresetId,
  defaults: ProviderConfigInput,
  options: ProviderAddOptions
): Promise<ProviderConfigInput> {
  if (options.yes === true) {
    return defaults;
  }

  const answers = await prompts([
    {
      type: "text",
      name: "providerId",
      message: "Provider id",
      initial: defaults.providerId
    },
    {
      type: "text",
      name: "displayName",
      message: "Display name",
      initial: defaults.displayName
    },
    {
      type: "text",
      name: "baseUrl",
      message: "Base URL",
      initial: defaults.baseUrl
    },
    {
      type: "text",
      name: "envKey",
      message: "API key environment variable",
      initial: defaults.envKey
    },
    {
      type: "text",
      name: "model",
      message: "Helper model",
      initial: defaults.model
    }
  ]);

  return {
    ...providerPresets[presetId],
    providerId: readAnswer(answers.providerId, defaults.providerId),
    displayName: readAnswer(answers.displayName, defaults.displayName),
    baseUrl: readAnswer(answers.baseUrl, defaults.baseUrl),
    envKey: readAnswer(answers.envKey, defaults.envKey),
    model: readAnswer(answers.model, defaults.model)
  };
}

function readAnswer(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function displayPath(home: string, relPath: string): string {
  const normalizedRel = relPath.endsWith("/") ? relPath : relPath;
  if (path.resolve(home) === os.homedir()) {
    return path.posix.join("~", ...normalizedRel.split(path.sep).join("/").split("/"));
  }

  return path.join(home, ...normalizedRel.split("/"));
}
