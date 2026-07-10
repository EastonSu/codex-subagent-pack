import { getCatalogModel } from "./model-catalog.js";
import type {
  ModelCatalog,
  ProviderModelConfig,
  ResolvedModel
} from "./model-types.js";

const MODEL_ALIASES: Readonly<Record<string, string>> = {
  "gpt-5.6": "gpt-5.6-sol"
};

const FORBIDDEN_PSEUDO_MODEL_IDS = new Set(["mini", "spark", "deep", "sol", "terra", "luna"]);

export function resolveModel(
  requestedId: string,
  catalog: ModelCatalog,
  options: {
    allowUnknownModel?: boolean;
    providerConfig?: ProviderModelConfig;
  } = {}
): ResolvedModel {
  if (FORBIDDEN_PSEUDO_MODEL_IDS.has(requestedId)) {
    throw new Error(`Model "${requestedId}" is not a valid model ID. Use a complete model ID.`);
  }

  const canonicalId = MODEL_ALIASES[requestedId] ?? requestedId;
  const catalogEntry = getCatalogModel(catalog, canonicalId);
  const aliasWarning =
    requestedId === canonicalId
      ? undefined
      : `${requestedId} resolves to ${canonicalId}. Exact model IDs are stored for reproducible agent configuration.`;

  if (catalogEntry === undefined) {
    if (options.allowUnknownModel !== true) {
      throw new Error(
        `Unknown model "${requestedId}". Use --allow-unknown-model to render it without catalog capability claims.`
      );
    }

    return {
      requestedId,
      canonicalId,
      isKnown: false,
      warning: `Unknown model "${requestedId}" is allowed explicitly; capability compatibility is not verified.`,
      model: canonicalId,
      modelProvider: null,
      nameSlug: sanitizeModelSlug(canonicalId)
    };
  }

  if (catalogEntry.id === "custom-provider") {
    if (options.providerConfig === undefined) {
      throw new Error(
        "custom-provider requires --provider and a configured provider model. Run codex-subagent-pack provider add first."
      );
    }

    return {
      requestedId,
      canonicalId,
      catalogEntry,
      isKnown: true,
      warning: aliasWarning,
      model: options.providerConfig.model,
      modelProvider: options.providerConfig.providerId,
      nameSlug: options.providerConfig.providerSlug ?? sanitizeModelSlug(options.providerConfig.providerId)
    };
  }

  return {
    requestedId,
    canonicalId,
    catalogEntry,
    isKnown: true,
    warning: aliasWarning,
    model: canonicalId,
    modelProvider: null,
    nameSlug: sanitizeModelSlug(canonicalId)
  };
}

export function sanitizeModelSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

