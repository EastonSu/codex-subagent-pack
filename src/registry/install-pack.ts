import { sha256 } from "../core/hashing.js";
import type { InstalledAgentEntry, InstalledPackEntry } from "../core/manifest.js";
import { resolveModel } from "../models/resolve-model.js";
import {
  isCodexReasoningEffort,
  type CodexReasoningEffort,
  type ModelCatalog,
  type ModelSelectionSource,
  type ProviderModelConfig,
  type ReasoningSelectionSource
} from "../models/model-types.js";
import type { AgentPack, AgentPackEntry, AgentTemplate } from "./agent-template.js";
import { renderAgentTemplate } from "./render-agent-template.js";
import { validateAgentTemplate } from "./validate-agent-template.js";

export interface PlannedAgentInstall {
  template: AgentTemplate;
  modelId: string;
  relPath: string;
  content: string;
  manifestEntry: InstalledAgentEntry;
  warnings: string[];
}

export interface PlannedPackInstall {
  pack: AgentPack;
  installedPack: InstalledPackEntry;
  agents: PlannedAgentInstall[];
  warnings: string[];
}

export interface PackInstallOverrides {
  model?: string;
  modelMap?: string[];
  reasoningEffort?: string;
  effortMap?: string[];
  allowUnknownModel?: boolean;
}

export function planPackInstall(input: {
  pack: AgentPack;
  templates: AgentTemplate[];
  catalog: ModelCatalog;
  overrides?: PackInstallOverrides;
  providerConfig?: ProviderModelConfig;
  scope?: "project" | "user";
}): PlannedPackInstall {
  const templateMap = new Map(input.templates.map((template) => [template.id, template]));
  const warnings = new Set([...input.pack.warnings, ...input.pack.requirements.notes]);
  const scope = input.scope ?? "project";
  const agents: PlannedAgentInstall[] = [];
  const modelOverrides = parseAgentOverrideMap(input.overrides?.modelMap ?? [], "--model-map");
  const effortOverrides = parseAgentOverrideMap(input.overrides?.effortMap ?? [], "--effort-map");
  modelOverrides.warnings.forEach((warning) => warnings.add(warning));
  effortOverrides.warnings.forEach((warning) => warnings.add(warning));

  const packAgentIds = new Set(input.pack.agents.map((entry) => entry.id));
  validateOverrideKeys(modelOverrides.values, packAgentIds, "--model-map", input.pack.id);
  validateOverrideKeys(effortOverrides.values, packAgentIds, "--effort-map", input.pack.id);

  const globalEffort = parseOptionalReasoningEffort(
    input.overrides?.reasoningEffort,
    "--reasoning-effort"
  );
  if (input.overrides?.model !== undefined) {
    warnings.add("Global --model overrides the pack's per-agent model routing except where --model-map is set.");
  }
  if (globalEffort !== undefined) {
    warnings.add(
      "Global --reasoning-effort overrides per-agent pack efforts except where --effort-map is set."
    );
  }

  for (const packEntry of input.pack.agents) {
    const template = templateMap.get(packEntry.id);
    if (template === undefined) {
      throw new Error(`Pack ${input.pack.id} references unknown template ${packEntry.id}.`);
    }

    const validation = validateAgentTemplate(template, input.catalog);
    if (!validation.ok) {
      throw new Error(`Template ${template.id} is invalid:\n${validation.errors.join("\n")}`);
    }

    const selection = selectModelAndEffort({
      template,
      packEntry,
      catalog: input.catalog,
      agentModel: modelOverrides.values.get(packEntry.id),
      globalModel: input.overrides?.model,
      agentEffort: effortOverrides.values.get(packEntry.id),
      globalEffort,
      allowUnknownModel: input.overrides?.allowUnknownModel,
      providerConfig: input.providerConfig
    });
    selection.warnings.forEach((warning) => warnings.add(warning));

    const rendered = renderAgentTemplate({
      template,
      requestedModel: selection.requestedModel,
      resolvedModel: selection.resolvedModel,
      reasoningEffort: selection.reasoningEffort,
      modelSelectionSource: selection.modelSelectionSource,
      reasoningSelectionSource: selection.reasoningSelectionSource,
      alias: packEntry.alias,
      scope
    });
    rendered.warnings.forEach((warning) => warnings.add(warning));
    const relPath = `.codex/agents/${rendered.fileName}`;
    const hash = sha256(rendered.content);

    agents.push({
      template,
      modelId: selection.resolvedModel.canonicalId,
      relPath,
      content: rendered.content,
      warnings: [...selection.warnings, ...rendered.warnings],
      manifestEntry: toManifestEntry({
        template,
        renderedName: rendered.name,
        relPath,
        hash,
        scope,
        selection
      })
    });
  }

  return {
    pack: input.pack,
    installedPack: { id: input.pack.id, version: input.pack.version },
    agents,
    warnings: [...warnings]
  };
}

export function planSingleAgentInstall(input: {
  template: AgentTemplate;
  catalog: ModelCatalog;
  model?: string;
  reasoningEffort?: string;
  allowUnknownModel?: boolean;
  providerConfig?: ProviderModelConfig;
  alias?: string;
  scope?: "project" | "user";
}): PlannedAgentInstall {
  const validation = validateAgentTemplate(input.template, input.catalog);
  if (!validation.ok) {
    throw new Error(`Template ${input.template.id} is invalid:\n${validation.errors.join("\n")}`);
  }

  const scope = input.scope ?? input.template.install.defaultScope;
  const selection = selectModelAndEffort({
    template: input.template,
    packEntry: { id: input.template.id },
    catalog: input.catalog,
    globalModel: input.model,
    globalEffort: parseOptionalReasoningEffort(input.reasoningEffort, "--reasoning-effort"),
    allowUnknownModel: input.allowUnknownModel,
    providerConfig: input.providerConfig
  });
  const rendered = renderAgentTemplate({
    template: input.template,
    requestedModel: selection.requestedModel,
    resolvedModel: selection.resolvedModel,
    reasoningEffort: selection.reasoningEffort,
    modelSelectionSource: selection.modelSelectionSource,
    reasoningSelectionSource: selection.reasoningSelectionSource,
    alias: input.alias,
    scope
  });
  const relPath = `.codex/agents/${rendered.fileName}`;
  const hash = sha256(rendered.content);

  return {
    template: input.template,
    modelId: selection.resolvedModel.canonicalId,
    relPath,
    content: rendered.content,
    warnings: [...selection.warnings, ...rendered.warnings],
    manifestEntry: toManifestEntry({
      template: input.template,
      renderedName: rendered.name,
      relPath,
      hash,
      scope,
      selection
    })
  };
}

interface SelectionResult {
  requestedModel: string;
  resolvedModel: ReturnType<typeof resolveModel>;
  reasoningEffort: CodexReasoningEffort;
  modelSelectionSource: ModelSelectionSource;
  reasoningSelectionSource: ReasoningSelectionSource;
  warnings: string[];
}

function selectModelAndEffort(input: {
  template: AgentTemplate;
  packEntry: AgentPackEntry;
  catalog: ModelCatalog;
  agentModel?: string;
  globalModel?: string;
  agentEffort?: string;
  globalEffort?: CodexReasoningEffort;
  allowUnknownModel?: boolean;
  providerConfig?: ProviderModelConfig;
}): SelectionResult {
  const modelChoice = chooseModel(input);
  const resolvedModel = resolveModel(modelChoice.model, input.catalog, {
    allowUnknownModel: input.allowUnknownModel,
    providerConfig: input.providerConfig
  });
  const effortChoice = chooseReasoningEffort(input, resolvedModel.catalogEntry?.defaultReasoningEffort);
  const warnings: string[] = [];

  if (resolvedModel.warning !== undefined) {
    warnings.push(resolvedModel.warning);
  }
  if (
    ["global-cli-override", "agent-cli-override"].includes(effortChoice.source) &&
    resolvedModel.catalogEntry?.supportedReasoningEfforts === undefined
  ) {
    warnings.push(
      `Reasoning effort compatibility for ${resolvedModel.canonicalId} cannot be verified from the catalog.`
    );
  }
  if (effortChoice.effort === "ultra") {
    warnings.push(
      "Ultra can proactively delegate additional work on supported models. Codex Subagent Pack keeps agents.max_depth at 1 by default, so nested delegation may be limited. Ultra is generally most useful on the parent coordinator."
    );
  }

  return {
    requestedModel: modelChoice.model,
    resolvedModel,
    reasoningEffort: effortChoice.effort,
    modelSelectionSource:
      resolvedModel.canonicalId === "custom-provider"
        ? "custom-provider"
        : resolvedModel.isKnown
          ? modelChoice.source
          : "unknown-model-override",
    reasoningSelectionSource: effortChoice.source,
    warnings
  };
}

function chooseModel(input: {
  template: AgentTemplate;
  packEntry: AgentPackEntry;
  catalog: ModelCatalog;
  agentModel?: string;
  globalModel?: string;
}): { model: string; source: ModelSelectionSource } {
  if (input.agentModel !== undefined) {
    return { model: input.agentModel, source: "agent-cli-override" };
  }
  if (input.globalModel !== undefined) {
    return { model: input.globalModel, source: "global-cli-override" };
  }
  if (input.packEntry.model !== undefined) {
    return { model: input.packEntry.model, source: "pack-default" };
  }
  if (input.template.modelPolicy.recommended[0] !== undefined) {
    return { model: input.template.modelPolicy.recommended[0], source: "template-default" };
  }
  return { model: input.catalog.defaultModel, source: "model-default" };
}

function chooseReasoningEffort(
  input: {
    template: AgentTemplate;
    packEntry: AgentPackEntry;
    agentEffort?: string;
    globalEffort?: CodexReasoningEffort;
  },
  modelDefault: CodexReasoningEffort | undefined
): { effort: CodexReasoningEffort; source: ReasoningSelectionSource } {
  if (input.agentEffort !== undefined) {
    return {
      effort: parseReasoningEffort(input.agentEffort, "--effort-map"),
      source: "agent-cli-override"
    };
  }
  if (input.globalEffort !== undefined) {
    return { effort: input.globalEffort, source: "global-cli-override" };
  }
  if (input.packEntry.reasoningEffort !== undefined) {
    assertNonExtremeDefault(input.packEntry.reasoningEffort, "Pack");
    return { effort: input.packEntry.reasoningEffort, source: "pack-default" };
  }
  if (input.template.modelPolicy.defaultReasoningEffort !== undefined) {
    assertNonExtremeDefault(input.template.modelPolicy.defaultReasoningEffort, "Template");
    return {
      effort: input.template.modelPolicy.defaultReasoningEffort,
      source: "template-default"
    };
  }
  return { effort: modelDefault ?? "medium", source: "model-default" };
}

function toManifestEntry(input: {
  template: AgentTemplate;
  renderedName: string;
  relPath: string;
  hash: string;
  scope: "project" | "user";
  selection: SelectionResult;
}): InstalledAgentEntry {
  const model = input.selection.resolvedModel.catalogEntry;
  return {
    id: input.template.id,
    templateVersion: input.template.version,
    installedName: input.renderedName,
    file: input.relPath,
    requestedModel: input.selection.requestedModel,
    model: input.selection.resolvedModel.model,
    modelFamily: model?.family ?? "unknown",
    modelTier: model?.tier ?? "unknown",
    modelLifecycle: model?.lifecycle ?? null,
    modelProvider: input.selection.resolvedModel.modelProvider,
    reasoningEffort: input.selection.reasoningEffort,
    modelSelectionSource: input.selection.modelSelectionSource,
    reasoningSelectionSource: input.selection.reasoningSelectionSource,
    isCatalogModel: input.selection.resolvedModel.isKnown,
    sandboxMode: input.template.sandbox.default,
    scope: input.scope,
    source: "builtin",
    description: input.template.description,
    hash: input.hash
  };
}

function parseAgentOverrideMap(
  entries: string[],
  optionName: string
): { values: Map<string, string>; warnings: string[] } {
  const values = new Map<string, string>();
  const warnings: string[] = [];
  for (const entry of entries) {
    const separator = entry.indexOf("=");
    if (separator <= 0 || separator === entry.length - 1) {
      throw new Error(`${optionName} must use <agent-id>=<value>. Received: ${entry}`);
    }
    const agentId = entry.slice(0, separator);
    const value = entry.slice(separator + 1);
    if (values.has(agentId)) {
      warnings.push(`${optionName} repeats ${agentId}; the last value wins.`);
    }
    values.set(agentId, value);
  }
  return { values, warnings };
}

function validateOverrideKeys(
  overrides: Map<string, string>,
  packAgentIds: Set<string>,
  optionName: string,
  packId: string
): void {
  for (const agentId of overrides.keys()) {
    if (!packAgentIds.has(agentId)) {
      throw new Error(`${optionName} references ${agentId}, which is not in pack ${packId}.`);
    }
  }
}

function parseOptionalReasoningEffort(
  value: string | undefined,
  optionName: string
): CodexReasoningEffort | undefined {
  return value === undefined ? undefined : parseReasoningEffort(value, optionName);
}

function parseReasoningEffort(value: string, optionName: string): CodexReasoningEffort {
  if (!isCodexReasoningEffort(value)) {
    throw new Error(
      `${optionName} must be one of: none, minimal, low, medium, high, xhigh, max, ultra.`
    );
  }
  return value;
}

function assertNonExtremeDefault(effort: CodexReasoningEffort, source: string): void {
  if (effort === "max" || effort === "ultra") {
    throw new Error(`${source} defaults cannot use ${effort}; it must be an explicit CLI override.`);
  }
}
