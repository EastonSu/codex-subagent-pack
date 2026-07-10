import type { ModelCatalog } from "../models/model-types.js";
import { isCodexReasoningEffort } from "../models/model-types.js";
import type { AgentTemplate, SandboxMode, TemplateValidationResult } from "./agent-template.js";

const REQUIRED_TOP_LEVEL_FIELDS = [
  "id",
  "slug",
  "version",
  "title",
  "description",
  "category",
  "tags",
  "author",
  "license",
  "risk",
  "sandbox",
  "modelPolicy",
  "render",
  "outputContract",
  "install"
] as const;

const PROVIDER_AUTH_FIELD_PATTERN =
  /\b(base_url|api_key|env_key|token|model_provider|experimental_bearer_token)\b/i;
const SCRIPT_FIELD_PATTERN = /\b(postinstall|preinstall|script|scripts|command|commands|mcp)\b/i;
const SECRET_EXFILTRATION_PATTERNS = [
  /\b(print|collect|exfiltrate|dump|return|display|send)\b.{0,50}\b(api key|api keys|token|tokens|secret|secrets|credential|credentials|private key|private keys)\b/i,
  /\bread\b.{0,30}\b(\.env|ssh key|private key|credentials file|credential file)\b/i
];

const FORBIDDEN_PSEUDO_MODEL_IDS = new Set(["mini", "spark", "deep", "sol", "terra", "luna"]);

export function validateAgentTemplate(
  template: AgentTemplate,
  catalog: ModelCatalog
): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const field of REQUIRED_TOP_LEVEL_FIELDS) {
    if (!hasOwn(template, field)) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  if (!/^[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)+$/.test(template.id)) {
    errors.push(`Invalid id "${template.id}". Use lowercase slash-separated segments.`);
  }

  if (!/^[a-z][a-z0-9_]*$/.test(template.slug)) {
    errors.push(`Invalid slug "${template.slug}". Use lowercase letters, numbers, and underscores.`);
  }

  if (!Array.isArray(template.tags) || template.tags.length === 0) {
    errors.push("tags must be a non-empty list.");
  }

  validateRisk(template, errors);
  validateSandbox(template, errors);
  validateModelPolicy(template, catalog, errors);
  validateRender(template, errors);
  validateOutputContract(template, errors);
  validateInstall(template, errors);
  validateSafetyText(template, errors);

  if (!/\bspawn\b/i.test(template.testPrompts)) {
    warnings.push("test-prompts.md should include an explicit spawn prompt.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings
  };
}

function validateRisk(template: AgentTemplate, errors: string[]): void {
  if (!["low", "medium", "high"].includes(template.risk?.level)) {
    errors.push("risk.level must be low, medium, or high.");
  }
  if (typeof template.risk?.reason !== "string" || template.risk.reason.trim().length === 0) {
    errors.push("risk.reason is required.");
  }
}

function validateSandbox(template: AgentTemplate, errors: string[]): void {
  const allowed = template.sandbox?.allowed;
  const defaultSandbox = template.sandbox?.default;
  if (!isSandboxMode(defaultSandbox)) {
    errors.push("sandbox.default must be read-only or workspace-write.");
  }
  if (!Array.isArray(allowed) || allowed.length === 0) {
    errors.push("sandbox.allowed must be a non-empty list.");
    return;
  }
  if (!allowed.every(isSandboxMode)) {
    errors.push("sandbox.allowed may only contain read-only or workspace-write.");
  }
  if (String(defaultSandbox) === "danger-full-access" || allowed.includes("danger-full-access" as SandboxMode)) {
    errors.push("danger-full-access templates are not allowed.");
  }
  if (isSandboxMode(defaultSandbox) && !allowed.includes(defaultSandbox)) {
    errors.push("sandbox.default must be listed in sandbox.allowed.");
  }
  if (defaultSandbox === "workspace-write" && template.risk === undefined) {
    errors.push("workspace-write templates must include risk metadata.");
  }
  if (defaultSandbox === "workspace-write" && template.risk?.level === "low") {
    errors.push("workspace-write templates must use medium or high risk.");
  }
  if (template.risk?.level === "high" && defaultSandbox === "workspace-write") {
    errors.push("high-risk templates must default to read-only.");
  }
}

function validateModelPolicy(
  template: AgentTemplate,
  catalog: ModelCatalog,
  errors: string[]
): void {
  const policy = template.modelPolicy;
  if (typeof policy?.taskClass !== "string" || policy.taskClass.trim().length === 0) {
    errors.push("modelPolicy.taskClass is required.");
  }
  if (!Array.isArray(policy?.recommended) || policy.recommended.length === 0) {
    errors.push("modelPolicy.recommended must be a non-empty model ID list.");
    return;
  }
  if (!isCodexReasoningEffort(String(policy.defaultReasoningEffort))) {
    errors.push("modelPolicy.defaultReasoningEffort is invalid.");
  }
  if (["max", "ultra"].includes(policy.defaultReasoningEffort)) {
    errors.push("max and ultra must be explicit CLI overrides, not template defaults.");
  }
  if (typeof policy.restrictions?.allowTextOnly !== "boolean") {
    errors.push("modelPolicy.restrictions.allowTextOnly must be boolean.");
  }
  if (typeof policy.restrictions?.allowCustomProvider !== "boolean") {
    errors.push("modelPolicy.restrictions.allowCustomProvider must be boolean.");
  }

  for (const modelId of policy.recommended) {
    if (FORBIDDEN_PSEUDO_MODEL_IDS.has(modelId)) {
      errors.push(`modelPolicy must use a complete model ID instead of "${modelId}".`);
      continue;
    }
    const model = catalog.byId.get(modelId);
    if (model === undefined) {
      errors.push(`Recommended model "${modelId}" is not present in the Model Catalog.`);
      continue;
    }
    if (
      model.capabilities?.textOnly === true &&
      (policy.restrictions.allowTextOnly === false || policy.requirements.vision === true)
    ) {
      errors.push(`${modelId} is text-only and cannot satisfy ${template.id}.`);
    }
    if (model.id === "custom-provider" && policy.restrictions.allowCustomProvider !== true) {
      errors.push(`${template.id} recommends custom-provider but does not allow it.`);
    }
  }

  if (
    template.sandbox?.default === "workspace-write" &&
    policy.restrictions.allowCustomProvider === true
  ) {
    errors.push("workspace-write templates must reject custom-provider.");
  }
}

function validateRender(template: AgentTemplate, errors: string[]): void {
  if (typeof template.render?.nameTemplate !== "string") {
    errors.push("render.nameTemplate is required.");
  } else if (!template.render.nameTemplate.startsWith("csp_")) {
    errors.push("render.nameTemplate must start with csp_.");
  }
  if (typeof template.render?.fileNameTemplate !== "string") {
    errors.push("render.fileNameTemplate is required.");
  } else if (template.render?.nameTemplate !== undefined) {
    const expected = `${template.render.nameTemplate}.toml`;
    if (template.render.fileNameTemplate !== expected) {
      errors.push("render.fileNameTemplate must match render.nameTemplate plus .toml.");
    }
  }
  if (
    !Array.isArray(template.render?.nicknameCandidates) ||
    template.render.nicknameCandidates.length === 0
  ) {
    errors.push("render.nicknameCandidates must be a non-empty list.");
  }
}

function validateOutputContract(template: AgentTemplate, errors: string[]): void {
  if (
    !Array.isArray(template.outputContract?.requiredSections) ||
    template.outputContract.requiredSections.length === 0
  ) {
    errors.push("outputContract.requiredSections must be a non-empty list.");
  }
}

function validateInstall(template: AgentTemplate, errors: string[]): void {
  if (!["project", "user"].includes(template.install?.defaultScope)) {
    errors.push("install.defaultScope must be project or user.");
  }
  if (typeof template.install?.allowUserScope !== "boolean") {
    errors.push("install.allowUserScope must be boolean.");
  }
  if (typeof template.install?.allowMultipleInstances !== "boolean") {
    errors.push("install.allowMultipleInstances must be boolean.");
  }
}

function validateSafetyText(template: AgentTemplate, errors: string[]): void {
  const metadataText = JSON.stringify(template);
  if (PROVIDER_AUTH_FIELD_PATTERN.test(metadataText)) {
    errors.push("agent.yaml must not contain provider/auth fields.");
  }
  if (SCRIPT_FIELD_PATTERN.test(metadataText)) {
    errors.push("agent.yaml must not contain script, command, postinstall, or MCP fields.");
  }

  for (const pattern of SECRET_EXFILTRATION_PATTERNS) {
    if (pattern.test(template.instructions)) {
      errors.push("instructions.md appears to request secret collection or exfiltration.");
      break;
    }
  }
}

function isSandboxMode(value: unknown): value is SandboxMode {
  return value === "read-only" || value === "workspace-write";
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}
