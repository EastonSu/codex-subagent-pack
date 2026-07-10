export type ModelId = string;

export type ModelLifecycle =
  | "recommended"
  | "specialized-preview"
  | "compatibility"
  | "advanced";

export const REASONING_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "ultra"
] as const;

export type CodexReasoningEffort = (typeof REASONING_EFFORTS)[number];

export type ModelSelectionSource =
  | "pack-default"
  | "template-default"
  | "model-default"
  | "global-cli-override"
  | "agent-cli-override"
  | "custom-provider"
  | "unknown-model-override";

export type ReasoningSelectionSource =
  | "model-default"
  | "template-default"
  | "pack-default"
  | "global-cli-override"
  | "agent-cli-override";

export interface ModelCatalogEntry {
  id: ModelId;
  displayName: string;
  provider: "openai" | "custom";
  family: string;
  tier: string;
  lifecycle: ModelLifecycle;
  defaultReasoningEffort: CodexReasoningEffort;
  recommendedRoles?: string[];
  capabilities?: {
    textOnly?: boolean;
    vision?: boolean;
    tools?: boolean;
  };
  restrictions?: {
    readOnlyOnly?: boolean;
  };
  access?: {
    note?: string;
  };
  notes?: string[];
  supportedReasoningEfforts?: CodexReasoningEffort[];
}

export interface ModelCatalog {
  schemaVersion: number;
  defaultModel: ModelId;
  models: ModelCatalogEntry[];
  byId: ReadonlyMap<ModelId, ModelCatalogEntry>;
  sourceFile: string;
}

export interface ProviderModelConfig {
  providerId: string;
  model: string;
  providerSlug?: string;
}

export interface ResolvedModel {
  requestedId: string;
  canonicalId: string;
  catalogEntry?: ModelCatalogEntry;
  isKnown: boolean;
  warning?: string;
  model: string;
  modelProvider: string | null;
  nameSlug: string;
}

export function isCodexReasoningEffort(value: string): value is CodexReasoningEffort {
  return REASONING_EFFORTS.includes(value as CodexReasoningEffort);
}

