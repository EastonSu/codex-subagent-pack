import type { CodexReasoningEffort, ModelId } from "../models/model-types.js";

export type SandboxMode = "read-only" | "workspace-write";
export type RiskLevel = "low" | "medium" | "high";

export interface AgentTemplate {
  id: string;
  slug: string;
  version: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  author: {
    name: string;
  };
  license: string;
  risk: {
    level: RiskLevel;
    reason: string;
  };
  sandbox: {
    default: SandboxMode;
    allowed: SandboxMode[];
  };
  modelPolicy: {
    taskClass: string;
    recommended: ModelId[];
    requirements: {
      tools?: boolean;
      vision?: boolean;
      minimumTier?: string;
    };
    restrictions: {
      allowTextOnly: boolean;
      allowCustomProvider: boolean;
    };
    defaultReasoningEffort: CodexReasoningEffort;
  };
  render: {
    nameTemplate: string;
    fileNameTemplate: string;
    nicknameCandidates: string[];
  };
  outputContract: {
    requiredSections: string[];
  };
  install: {
    defaultScope: "project" | "user";
    allowUserScope: boolean;
    allowMultipleInstances: boolean;
  };
  instructions: string;
  testPrompts: string;
  readme: string;
  sourceDir: string;
}

export interface TemplateValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface AgentPackEntry {
  id: string;
  model?: ModelId;
  reasoningEffort?: CodexReasoningEffort;
  alias?: string;
}

export interface AgentPack {
  id: string;
  version: string;
  title: string;
  description: string;
  defaultModel?: ModelId;
  agents: AgentPackEntry[];
  requirements: {
    notes: string[];
  };
  routingHints: string[];
  warnings: string[];
  status: "stable" | "planned";
  exposed: boolean;
  sourceFile: string;
}
