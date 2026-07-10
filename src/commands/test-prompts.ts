import { readManifest } from "../core/manifest.js";
import { findProjectRoot } from "../core/project-root.js";
import { loadBuiltinModelCatalog } from "../models/load-model-catalog.js";
import { resolveModel } from "../models/resolve-model.js";
import {
  renderCustomProviderTestPrompts,
  renderTestPrompts
} from "../templates/readme-snippets.js";
import { consoleLogger, type Logger, warn } from "../ui/log.js";

export interface TestPromptsOptions {
  cwd?: string;
  selector?: string;
  logger?: Logger;
}

export async function runTestPrompts(options: TestPromptsOptions = {}): Promise<void> {
  const logger = options.logger ?? consoleLogger;
  const selector = options.selector ?? "all";
  if (selector === "custom-provider") {
    logger.log(renderCustomProviderTestPrompts());
    return;
  }

  const root = findProjectRoot(options.cwd);
  const [manifest, catalog] = await Promise.all([readManifest(root), loadBuiltinModelCatalog()]);
  const installedAgents = manifest?.installedAgents ?? [];
  let selected = installedAgents;

  if (selector !== "all" && selector !== "openai") {
    const resolved = resolveModel(selector, catalog);
    if (resolved.warning !== undefined) {
      logger.log(warn(resolved.warning));
    }
    selected = installedAgents.filter(
      (agent) => agent.model === resolved.canonicalId || agent.requestedModel === selector
    );
  } else if (selector === "openai") {
    selected = installedAgents.filter((agent) => agent.modelProvider === null);
  }

  logger.log(renderTestPrompts(selected));
}
