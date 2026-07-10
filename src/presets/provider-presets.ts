export type ProviderPresetId = "openrouter" | "vercel" | "litellm" | "generic";

export interface ProviderPreset {
  id: ProviderPresetId;
  providerId: string;
  displayName: string;
  baseUrl: string;
  envKey: string;
  model: string;
  wireApi: "responses";
  httpHeaders?: Record<string, string>;
  envKeyInstructions?: string;
}

const openRouterReferer = "https://github.com/oden/codex-subagent-pack";

export const providerPresets: Record<ProviderPresetId, ProviderPreset> = {
  openrouter: {
    id: "openrouter",
    providerId: "csp_openrouter",
    displayName: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    envKey: "OPENROUTER_API_KEY",
    model: "~openai/gpt-latest",
    wireApi: "responses",
    httpHeaders: {
      "HTTP-Referer": openRouterReferer,
      "X-OpenRouter-Title": "Codex Subagent Pack"
    }
  },
  vercel: {
    id: "vercel",
    providerId: "csp_vercel",
    displayName: "Vercel AI Gateway",
    baseUrl: "https://ai-gateway.vercel.sh/v1",
    envKey: "AI_GATEWAY_API_KEY",
    model: "anthropic/claude-sonnet-4.6",
    wireApi: "responses"
  },
  litellm: {
    id: "litellm",
    providerId: "csp_litellm",
    displayName: "LiteLLM Proxy",
    baseUrl: "http://localhost:4000/v1",
    envKey: "LITELLM_API_KEY",
    model: "anthropic-model",
    wireApi: "responses",
    envKeyInstructions:
      "Set LITELLM_API_KEY if your LiteLLM proxy requires it. Codex Subagent Pack never stores API keys."
  },
  generic: {
    id: "generic",
    providerId: "csp_helper",
    displayName: "Custom Responses-compatible Helper Provider",
    baseUrl: "https://example.com/v1",
    envKey: "CODEX_HELPER_API_KEY",
    model: "helper-model",
    wireApi: "responses"
  }
};

export function getProviderPreset(id: string | undefined): ProviderPreset {
  const presetId = (id ?? "openrouter") as ProviderPresetId;
  const preset = providerPresets[presetId];

  if (preset === undefined) {
    throw new Error(
      `Unknown provider preset "${id}". Expected openrouter, vercel, litellm, or generic.`
    );
  }

  return preset;
}
