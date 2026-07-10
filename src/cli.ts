#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { runDoctor } from "./commands/doctor.js";
import { runInit } from "./commands/init.js";
import { runProviderAdd } from "./commands/provider-add.js";
import {
  runAgentsAdd,
  runAgentsInfo,
  runAgentsList,
  runAgentsRemove,
  runModelsInfo,
  runModelsList,
  runModelsRecommend,
  runPacksAdd,
  runPacksInfo,
  runPacksList,
  runTemplatesRender,
  runTemplatesValidate
} from "./commands/registry.js";
import { runRemove } from "./commands/remove.js";
import { runTestPrompts } from "./commands/test-prompts.js";
import { VERSION } from "./core/constants.js";

interface RoutingOptions {
  model?: string;
  modelMap?: string[];
  reasoningEffort?: string;
  effortMap?: string[];
  allowUnknownModel?: boolean;
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name("codex-subagent-pack")
    .description("Install model-routed custom subagents for Codex workflows.")
    .version(VERSION);

  program
    .command("init [pack]")
    .description("Install a project-level subagent pack and routing policy.")
    .option("--root <path>", "target project root; relative paths resolve from the current directory")
    .option("--pack <pack>", "agent pack id")
    .option("--model <model>", "override the model for every agent in the pack")
    .option("--model-map <agent=model>", "override one agent model", collectRepeated, [])
    .option("--reasoning-effort <effort>", "override reasoning effort for every agent")
    .option("--effort-map <agent=effort>", "override one agent reasoning effort", collectRepeated, [])
    .option("--allow-unknown-model", "allow explicit models not present in the catalog")
    .option("--no-skill", "skip .agents/skills/codex-subagent-pack-router/SKILL.md")
    .option("--dry-run", "print planned changes without writing files")
    .option("--yes", "accept safe defaults")
    .action(
      async (
        packArgument: string | undefined,
        options: RoutingOptions & {
          pack?: string;
          root?: string;
          skill: boolean;
          dryRun?: boolean;
          yes?: boolean;
        }
      ) => {
        await runInit({
          root: options.root,
          pack: options.pack ?? packArgument,
          model: options.model,
          modelMap: options.modelMap,
          reasoningEffort: options.reasoningEffort,
          effortMap: options.effortMap,
          allowUnknownModel: options.allowUnknownModel,
          withSkill: options.skill,
          dryRun: options.dryRun,
          yes: options.yes
        });
      }
    );

  program
    .command("doctor")
    .description("Check project-level installation and optional user-level provider setup.")
    .option("--include-user", "include user-level provider checks")
    .option("--json", "print machine-readable result")
    .option("--home <path>", "home directory for user-level provider checks")
    .action(async (options: { includeUser?: boolean; json?: boolean; home?: string }) => {
      const result = await runDoctor(options);
      if (!result.ok) {
        process.exitCode = 1;
      }
    });

  program
    .command("remove")
    .description("Remove project-level Codex Subagent Pack managed files and blocks.")
    .option("--yes", "skip confirmation")
    .option("--dry-run", "print planned removals without deleting files")
    .action(async (options: { yes?: boolean; dryRun?: boolean }) => {
      await runRemove(options);
    });

  program
    .command("test-prompts")
    .description("Print prompts for installed helper agents.")
    .option("--backend <backend>", "compatibility selector: openai, custom-provider, or all", "all")
    .option("--model <model>", "only print prompts for agents installed with this model")
    .option("--all", "print prompts for every installed model")
    .action(async (options: { backend?: string; model?: string; all?: boolean }) => {
      await runTestPrompts({ selector: options.all ? "all" : options.model ?? options.backend });
    });

  const models = program.command("models").description("Browse the model catalog.");
  models
    .command("list")
    .description("List catalog models by lifecycle.")
    .action(async () => {
      await runModelsList();
    });
  models
    .command("info <model-id>")
    .description("Show model catalog metadata.")
    .action(async (modelId: string) => {
      await runModelsInfo(modelId);
    });
  models
    .command("recommend <template-id>")
    .description("Show a template's recommended models.")
    .action(async (templateId: string) => {
      await runModelsRecommend(templateId);
    });

  const agents = program.command("agents").description("Browse and install agent templates.");
  agents.command("list").action(async () => await runAgentsList());
  agents.command("info <template-id>").action(async (templateId: string) => await runAgentsInfo(templateId));
  agents
    .command("add <template-id>")
    .description("Install one agent template.")
    .option("--model <model>", "model ID")
    .option("--reasoning-effort <effort>", "reasoning effort")
    .option("--allow-unknown-model", "allow a model not present in the catalog")
    .option("--alias <alias>", "safe lowercase alias for the installed agent name")
    .option("--provider <provider-id>", "provider id for --model custom-provider")
    .option("--provider-model <model>", "provider model for --model custom-provider")
    .option("--yes", "accept safe defaults")
    .option("--dry-run", "print planned changes without writing files")
    .action(
      async (
        templateId: string,
        options: {
          model?: string;
          reasoningEffort?: string;
          allowUnknownModel?: boolean;
          alias?: string;
          provider?: string;
          providerModel?: string;
          yes?: boolean;
          dryRun?: boolean;
        }
      ) => await runAgentsAdd(templateId, options)
    );
  agents
    .command("remove <installed-name>")
    .option("--dry-run", "print planned changes without deleting files")
    .action(async (installedName: string, options: { dryRun?: boolean }) => {
      await runAgentsRemove(installedName, options);
    });

  const packs = program.command("packs").description("Browse and install agent packs.");
  packs.command("list").action(async () => await runPacksList());
  packs.command("info <pack-id>").action(async (packId: string) => await runPacksInfo(packId));
  packs
    .command("add <pack-id>")
    .description("Install a built-in agent pack.")
    .option("--model <model>", "override the model for every pack agent")
    .option("--model-map <agent=model>", "override one agent model", collectRepeated, [])
    .option("--reasoning-effort <effort>", "override reasoning effort for every pack agent")
    .option("--effort-map <agent=effort>", "override one agent reasoning effort", collectRepeated, [])
    .option("--allow-unknown-model", "allow explicit models not present in the catalog")
    .option("--dry-run", "print planned changes without writing files")
    .option("--yes", "accept safe defaults")
    .action(async (packId: string, options: RoutingOptions & { dryRun?: boolean; yes?: boolean }) => {
      await runPacksAdd(packId, options);
    });

  const templates = program.command("templates").description("Validate and render agent templates.");
  templates
    .command("validate <template-path>")
    .action(async (templatePath: string) => await runTemplatesValidate(templatePath));
  templates
    .command("render <template-path>")
    .description("Render an agent template as Codex custom agent TOML.")
    .option("--model <model>", "model ID")
    .option("--reasoning-effort <effort>", "reasoning effort")
    .option("--allow-unknown-model", "allow a model not present in the catalog")
    .option("--alias <alias>", "safe lowercase alias")
    .option("--provider <provider-id>", "provider id for --model custom-provider")
    .option("--provider-model <model>", "provider model for --model custom-provider")
    .action(
      async (
        templatePath: string,
        options: {
          model?: string;
          reasoningEffort?: string;
          allowUnknownModel?: boolean;
          alias?: string;
          provider?: string;
          providerModel?: string;
        }
      ) => await runTemplatesRender(templatePath, options)
    );

  const provider = program.command("provider").description("Manage user-level providers.");
  provider
    .command("add [preset]")
    .description("Add a user-level Responses-compatible helper provider.")
    .option("--provider-id <id>", "provider id to write under [model_providers.<id>]")
    .option("--display-name <name>", "provider display name")
    .option("--base-url <url>", "Responses-compatible base URL")
    .option("--env-key <name>", "environment variable name containing the API key")
    .option("--model <model>", "helper model name")
    .option("--home <path>", "home directory for writing user-level Codex config")
    .option("--yes", "accept defaults and skip prompts")
    .option("--allow-write-agents", "planned for v0.3.0")
    .action(async (preset: string | undefined, options: Record<string, unknown>) => {
      await runProviderAdd({
        preset,
        providerId: asOptionalString(options.providerId),
        displayName: asOptionalString(options.displayName),
        baseUrl: asOptionalString(options.baseUrl),
        envKey: asOptionalString(options.envKey),
        model: asOptionalString(options.model),
        home: asOptionalString(options.home),
        yes: options.yes === true,
        allowWriteAgents: options.allowWriteAgents === true
      });
    });

  program.command("diff").action(() => {
    throw new Error("diff is planned for v0.3.0. Use init --dry-run in v0.1.0.");
  });
  program.command("update").action(() => {
    throw new Error("update is planned for v0.3.0. Re-run init to update managed files.");
  });

  return program;
}

function collectRepeated(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export async function main(argv = process.argv): Promise<void> {
  const program = createProgram();
  try {
    await program.parseAsync(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  }
}

function isDirectExecution(): boolean {
  if (process.argv[1] === undefined) {
    return false;
  }
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return fileURLToPath(import.meta.url) === process.argv[1];
  }
}

if (isDirectExecution()) {
  void main();
}
