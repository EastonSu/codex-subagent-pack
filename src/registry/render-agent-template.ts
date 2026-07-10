import {
  isCodexReasoningEffort,
  type CodexReasoningEffort,
  type ModelSelectionSource,
  type ReasoningSelectionSource,
  type ResolvedModel
} from "../models/model-types.js";
import type { AgentTemplate, SandboxMode } from "./agent-template.js";

export interface RenderAgentTemplateInput {
  template: AgentTemplate;
  requestedModel: string;
  resolvedModel: ResolvedModel;
  reasoningEffort: CodexReasoningEffort;
  modelSelectionSource: ModelSelectionSource;
  reasoningSelectionSource: ReasoningSelectionSource;
  alias?: string;
  scope?: "project" | "user";
}

export interface RenderedAgentTemplate {
  name: string;
  fileName: string;
  content: string;
  sandboxMode: SandboxMode;
  warnings: string[];
}

export function renderAgentTemplate(input: RenderAgentTemplateInput): RenderedAgentTemplate {
  const scope = input.scope ?? input.template.install.defaultScope;
  const model = input.resolvedModel.catalogEntry;
  if (!isCodexReasoningEffort(input.reasoningEffort)) {
    throw new Error(`Invalid reasoning effort: ${String(input.reasoningEffort)}`);
  }
  if (
    input.resolvedModel.canonicalId === "custom-provider" &&
    input.template.modelPolicy.restrictions.allowCustomProvider !== true
  ) {
    throw new Error(`${input.template.id} blocks custom-provider.`);
  }
  if (input.resolvedModel.canonicalId === "custom-provider" && input.template.sandbox.default !== "read-only") {
    throw new Error("custom-provider can only render read-only templates in v0.1.0.");
  }
  if (
    model?.capabilities?.textOnly === true &&
    (input.template.modelPolicy.restrictions.allowTextOnly === false ||
      input.template.modelPolicy.requirements.vision === true)
  ) {
    throw new Error(`${model.id} is text-only and cannot render ${input.template.id}.`);
  }
  if (
    model?.supportedReasoningEfforts !== undefined &&
    !model.supportedReasoningEfforts.includes(input.reasoningEffort)
  ) {
    throw new Error(`${model.id} does not support reasoning effort ${input.reasoningEffort}.`);
  }
  if (scope === "user" && input.template.install.allowUserScope !== true) {
    throw new Error(`${input.template.id} does not allow user scope.`);
  }

  const name = resolveRenderedName(input.template, input.resolvedModel, input.alias);
  const fileName = resolveRenderedFileName(input.template, input.resolvedModel, input.alias, name);
  const description = `Codex Subagent Pack: ${input.template.description} Using ${input.resolvedModel.canonicalId}.`;

  const lines = [
    `name = ${tomlString(name)}`,
    `description = ${tomlString(description)}`,
    `model = ${tomlString(input.resolvedModel.model)}`
  ];

  if (input.resolvedModel.modelProvider !== null) {
    lines.push(`model_provider = ${tomlString(input.resolvedModel.modelProvider)}`);
  }

  lines.push(
    `model_reasoning_effort = ${tomlString(input.reasoningEffort)}`,
    `sandbox_mode = ${tomlString(input.template.sandbox.default)}`,
    `nickname_candidates = [${input.template.render.nicknameCandidates.map(tomlString).join(", ")}]`,
    "",
    `developer_instructions = ${tomlMultilineString(renderDeveloperInstructions(input))}`
  );

  return {
    name,
    fileName,
    content: `${lines.join("\n")}\n`,
    sandboxMode: input.template.sandbox.default,
    warnings: input.resolvedModel.warning === undefined ? [] : [input.resolvedModel.warning]
  };
}

export function resolveRenderedName(
  template: AgentTemplate,
  resolvedModel: ResolvedModel,
  alias?: string
): string {
  if (alias !== undefined) {
    const safeAlias = sanitizeAlias(alias);
    return safeAlias.startsWith("csp_") ? safeAlias : `csp_${safeAlias}`;
  }

  const variables: Record<string, string> = {
    modelSlug: resolvedModel.nameSlug,
    slug: template.slug
  };

  return template.render.nameTemplate.replace(/\$\{([A-Za-z0-9_]+)\}/g, (_, key: string) => {
    return variables[key] ?? "";
  });
}

export function resolveRenderedFileName(
  template: AgentTemplate,
  resolvedModel: ResolvedModel,
  alias: string | undefined,
  name: string
): string {
  if (alias !== undefined) {
    return `${name}.toml`;
  }

  const variables: Record<string, string> = {
    modelSlug: resolvedModel.nameSlug,
    slug: template.slug
  };
  const fileName = template.render.fileNameTemplate.replace(
    /\$\{([A-Za-z0-9_]+)\}/g,
    (_, key: string) => variables[key] ?? ""
  );

  if (pathUnsafe(fileName) || !fileName.endsWith(".toml")) {
    throw new Error(`Template ${template.id} rendered an unsafe file name.`);
  }

  return fileName;
}

export function sanitizeAlias(alias: string): string {
  if (!/^[a-z0-9_]+$/.test(alias)) {
    throw new Error("Alias must use lowercase letters, numbers, and underscores only.");
  }
  if (alias.includes("..") || alias.includes("/") || alias.includes("\\")) {
    throw new Error("Alias must not contain path traversal characters.");
  }

  return alias;
}

function renderDeveloperInstructions(input: RenderAgentTemplateInput): string {
  const providerNote =
    input.resolvedModel.canonicalId === "custom-provider"
      ? "\n\nIf the configured provider appears incompatible with Codex subagent execution, return PROVIDER_COMPATIBILITY_RISK."
      : "";

  return `${input.template.instructions.trim()}

Requested model: ${input.requestedModel}.
Resolved model: ${input.resolvedModel.canonicalId}.
Reasoning effort: ${input.reasoningEffort}.
The active Codex model is the parent coordinator and remains responsible for final review.
Required output sections: ${input.template.outputContract.requiredSections.join(", ")}.${providerNote}`;
}

function tomlString(value: string): string {
  return JSON.stringify(value);
}

function pathUnsafe(fileName: string): boolean {
  return fileName.includes("/") || fileName.includes("\\") || fileName.includes("..");
}

function tomlMultilineString(value: string): string {
  return `"""\n${value.replace(/"""/g, '\\"\\"\\"')}\n"""`;
}
