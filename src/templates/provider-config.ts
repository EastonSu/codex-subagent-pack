import type { ProviderPreset } from "../presets/provider-presets.js";

export interface ProviderConfigInput extends ProviderPreset {
  providerId: string;
  displayName: string;
  baseUrl: string;
  envKey: string;
  model: string;
}

export function renderProviderConfigSection(input: ProviderConfigInput): string {
  const lines = [
    `[model_providers.${input.providerId}]`,
    `name = ${tomlString(input.displayName)}`,
    `base_url = ${tomlString(input.baseUrl)}`,
    `env_key = ${tomlString(input.envKey)}`,
    `wire_api = "responses"`,
    `env_key_instructions = ${tomlString(renderEnvKeyInstruction(input.envKey, input.envKeyInstructions))}`
  ];

  if (input.httpHeaders !== undefined) {
    lines.push(`http_headers = ${renderInlineTable(input.httpHeaders)}`);
  }

  return `${lines.join("\n")}\n`;
}

function renderEnvKeyInstruction(envKey: string, custom?: string): string {
  return custom ?? `Set ${envKey} in your shell. Codex Subagent Pack never stores API keys.`;
}

function renderInlineTable(values: Record<string, string>): string {
  return `{ ${Object.entries(values)
    .map(([key, value]) => `${tomlString(key)} = ${tomlString(value)}`)
    .join(", ")} }`;
}

function tomlString(value: string): string {
  return JSON.stringify(value);
}
