import type { ProviderConfigInput } from "../templates/provider-config.js";
import { renderProviderConfigSection } from "../templates/provider-config.js";

const RESERVED_PROVIDER_IDS = new Set(["openai", "ollama", "lmstudio"]);

export interface UserProviderInfo {
  providerId: string;
  envKey: string | null;
}

export function validateProviderId(providerId: string): void {
  if (RESERVED_PROVIDER_IDS.has(providerId)) {
    throw new Error(`Provider id "${providerId}" is reserved by Codex and cannot be used.`);
  }

  if (!/^[A-Za-z0-9_-]+$/.test(providerId)) {
    throw new Error("Provider id must contain only letters, numbers, underscores, or hyphens.");
  }
}

export function validateEnvKey(envKey: string): void {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(envKey)) {
    throw new Error("env-key must be an environment variable name, not an API key value.");
  }
}

export function patchUserProviderConfig(
  existing: string | null,
  input: ProviderConfigInput
): string {
  validateProviderId(input.providerId);
  validateEnvKey(input.envKey);

  const section = renderProviderConfigSection(input);

  if (existing === null || existing.trim().length === 0) {
    return section;
  }

  const normalized = existing.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findProviderSection(lines, input.providerId);

  if (range === null) {
    const prefix = normalized.endsWith("\n") ? normalized : `${normalized}\n`;
    return `${prefix}\n${section}`;
  }

  return [...lines.slice(0, range.start), ...section.trimEnd().split("\n"), ...lines.slice(range.end)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

export function findCspUserProvider(existing: string | null): UserProviderInfo | null {
  if (existing === null) {
    return null;
  }

  const normalized = existing.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index]?.match(/^\s*\[model_providers\.(csp_[A-Za-z0-9_-]+)\]\s*$/);
    if (!match) {
      continue;
    }

    const providerId = match[1];
    const range = findProviderSection(lines, providerId);
    const body = range === null ? "" : lines.slice(range.start + 1, range.end).join("\n");
    const envMatch = body.match(/^\s*env_key\s*=\s*"([^"]+)"\s*$/m);
    return {
      providerId,
      envKey: envMatch?.[1] ?? null
    };
  }

  return null;
}

function findProviderSection(
  lines: string[],
  providerId: string
): { start: number; end: number } | null {
  const escaped = escapeRegExp(providerId);
  const start = lines.findIndex((line) =>
    new RegExp(`^\\s*\\[model_providers\\.${escaped}\\]\\s*$`).test(line)
  );

  if (start === -1) {
    return null;
  }

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^\s*\[[^\]]+\]\s*$/.test(lines[index] ?? "")) {
      end = index;
      break;
    }
  }

  return { start, end };
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
