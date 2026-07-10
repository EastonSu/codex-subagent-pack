import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsxBin = path.join(repoRoot, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");
const cliPath = path.join(repoRoot, "src", "cli.ts");

describe("CLI smoke", () => {
  it("uses the Git root by default and supports an explicit nested root", () => {
    const gitRoot = makeProjectDir("csp-cli-root-");
    execFileSync("git", ["init", "--quiet"], { cwd: gitRoot });
    const cwd = path.join(gitRoot, "examples", "nested");
    mkdirSync(cwd, { recursive: true });

    const cancelled = spawnSync(tsxBin, [cliPath, "init"], {
      cwd,
      encoding: "utf8",
      input: "n\n"
    });
    expect(cancelled.status).toBe(0);
    expect(`${cancelled.stdout}${cancelled.stderr}`).toContain("Init cancelled");
    expect(existsSync(path.join(gitRoot, ".codex-subagent-pack.json"))).toBe(false);

    const output = execCli(cwd, ["init", "--yes"]);
    expect(output).toContain(`Current directory: ${realpathSync(cwd)}`);
    expect(output).toContain(`Target project root: ${realpathSync(gitRoot)}`);
    expect(existsSync(path.join(gitRoot, ".codex-subagent-pack.json"))).toBe(true);
    expect(existsSync(path.join(cwd, ".codex-subagent-pack.json"))).toBe(false);

    execCli(cwd, ["remove", "--yes"]);
    execCli(cwd, ["init", "--root", "."]);
    expect(existsSync(path.join(cwd, ".codex-subagent-pack.json"))).toBe(true);
    expect(execCli(cwd, ["doctor"])).toContain(`Found project root: ${realpathSync(cwd)}`);
  });

  it("installs the standard per-agent route, diagnoses it, and removes it", () => {
    const cwd = makeProjectDir("csp-cli-");
    execCli(cwd, ["init", "--yes"]);

    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    const agentsMd = readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
    expect(manifest.schemaVersion).toBe(3);
    expect(manifest.modelCatalogVersion).toBe(1);
    expect(manifest.project).toEqual({ pack: "standard", defaultModel: "per-agent" });
    expect(routeMap(manifest)).toMatchObject({
      "codebase/explorer": ["gpt-5.6-luna", "low"],
      "logs/log-summarizer": ["gpt-5.6-luna", "low"],
      "coding/patch-worker": ["gpt-5.6-terra", "medium"],
      "testing/test-writer": ["gpt-5.6-terra", "medium"],
      "review/reviewer": ["gpt-5.6-terra", "high"]
    });
    expect(agentsMd).toContain("The active Codex model is the parent coordinator");
    expect(agentsMd).toContain("| Agent | Role | Model | Effort | Sandbox |");
    expect(agentsMd).not.toMatch(/GPT-5\.5.*parent/);

    const doctor = execCli(cwd, ["doctor"]);
    expect(doctor).toContain("Manifest schemaVersion = 3");
    expect(doctor).toContain("Model catalog loaded");
    expect(doctor).toContain("Reasoning effort: low");
    expect(doctor).toContain("Model account access cannot be verified offline");

    execCli(cwd, ["remove", "--yes"]);
    expect(existsSync(path.join(cwd, ".codex-subagent-pack.json"))).toBe(false);
    expect(existsSync(path.join(cwd, ".codex", "agents", "csp_codebase_explorer.toml"))).toBe(false);
  });

  it("supports model catalog CLI commands", () => {
    const cwd = makeProjectDir("csp-models-");
    const list = execCli(cwd, ["models", "list"]);
    const info = execCli(cwd, ["models", "info", "gpt-5.6-sol"]);
    const shorthand = execCli(cwd, ["models", "info", "gpt-5.6"]);
    const recommend = execCli(cwd, ["models", "recommend", "codebase/explorer"]);
    expect(list).toContain("Recommended");
    expect(list).toContain("gpt-5.6-terra");
    expect(list).toContain("Specialized preview");
    expect(info).toContain("Default reasoning effort: high");
    expect(shorthand).toContain("gpt-5.6 resolves to gpt-5.6-sol");
    expect(recommend).toContain("gpt-5.6-luna");
  });

  it("supports registry list, info, validate, and render", () => {
    const cwd = makeProjectDir("csp-registry-");
    expect(execCli(cwd, ["agents", "list"])).toContain("coding/patch-worker");
    expect(execCli(cwd, ["packs", "list"])).toContain("spark-fast");
    expect(execCli(cwd, ["packs", "info", "standard"])).toContain(
      "review/reviewer -> gpt-5.6-terra / high"
    );
    expect(execCli(cwd, ["agents", "info", "codebase/explorer"])).toContain(
      "Recommended models: gpt-5.6-luna, gpt-5.6-terra"
    );
    const templatePath = path.join(repoRoot, "registry/agents/codebase/explorer");
    expect(execCli(cwd, ["templates", "validate", templatePath])).toContain("Template is valid");
    const rendered = execCli(cwd, [
      "templates",
      "render",
      templatePath,
      "--model",
      "gpt-5.6-sol",
      "--reasoning-effort",
      "high"
    ]);
    expect(rendered).toContain('model = "gpt-5.6-sol"');
    expect(rendered).toContain('model_reasoning_effort = "high"');
  });

  it("applies global model and reasoning overrides", () => {
    const cwd = makeProjectDir("csp-global-");
    const output = execCli(cwd, [
      "init",
      "--pack",
      "standard",
      "--model",
      "gpt-5.6-terra",
      "--reasoning-effort",
      "medium",
      "--yes"
    ]);
    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    expect(output).toContain("Global --model overrides");
    for (const agent of manifest.installedAgents) {
      expect(agent.model).toBe("gpt-5.6-terra");
      expect(agent.reasoningEffort).toBe("medium");
      expect(agent.modelSelectionSource).toBe("global-cli-override");
    }
  });

  it("applies per-agent maps above global overrides", () => {
    const cwd = makeProjectDir("csp-map-");
    execCli(cwd, [
      "init",
      "--pack",
      "standard",
      "--model",
      "gpt-5.6-terra",
      "--model-map",
      "review/reviewer=gpt-5.6-sol",
      "--reasoning-effort",
      "medium",
      "--effort-map",
      "review/reviewer=high",
      "--yes"
    ]);
    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    const reviewer = manifest.installedAgents.find((agent: { id: string }) => agent.id === "review/reviewer");
    expect(reviewer).toMatchObject({
      model: "gpt-5.6-sol",
      reasoningEffort: "high",
      modelSelectionSource: "agent-cli-override",
      reasoningSelectionSource: "agent-cli-override"
    });
  });

  it("canonicalizes gpt-5.6 before writing TOML and manifest", () => {
    const cwd = makeProjectDir("csp-alias-");
    const output = execCli(cwd, ["agents", "add", "review/reviewer", "--model", "gpt-5.6", "--yes"]);
    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    expect(output).toContain("gpt-5.6 resolves to gpt-5.6-sol");
    expect(manifest.installedAgents[0]).toMatchObject({
      requestedModel: "gpt-5.6",
      model: "gpt-5.6-sol"
    });
    expect(readFileSync(path.join(cwd, ".codex", "agents", "csp_reviewer.toml"), "utf8")).toContain(
      'model = "gpt-5.6-sol"'
    );
  });

  it("rejects unknown models unless explicitly allowed", () => {
    const rejected = spawnCli(makeProjectDir("csp-unknown-reject-"), [
      "agents",
      "add",
      "codebase/explorer",
      "--model",
      "gpt-future-model",
      "--yes"
    ]);
    expect(rejected.status).not.toBe(0);
    expect(rejected.stderr).toContain("--allow-unknown-model");

    const cwd = makeProjectDir("csp-unknown-allow-");
    const output = execCli(cwd, [
      "agents",
      "add",
      "codebase/explorer",
      "--model",
      "gpt-future-model",
      "--allow-unknown-model",
      "--yes"
    ]);
    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    expect(output).toContain("capability compatibility is not verified");
    expect(manifest.installedAgents[0].isCatalogModel).toBe(false);
  });

  it("rejects invalid map agent IDs and invalid effort values", () => {
    const badMap = spawnCli(makeProjectDir("csp-bad-map-"), [
      "init",
      "--pack",
      "standard",
      "--model-map",
      "review/migration-reviewer=gpt-5.6-sol",
      "--yes"
    ]);
    expect(badMap.status).not.toBe(0);
    expect(badMap.stderr).toContain("not in pack standard");

    const badEffort = spawnCli(makeProjectDir("csp-bad-effort-"), [
      "init",
      "--reasoning-effort",
      "extreme",
      "--yes"
    ]);
    expect(badEffort.status).not.toBe(0);
    expect(badEffort.stderr).toContain("none, minimal, low, medium, high, xhigh, max, ultra");
  });

  it("warns when Ultra is explicitly assigned to a helper", () => {
    const cwd = makeProjectDir("csp-ultra-");
    const output = execCli(cwd, [
      "init",
      "--pack",
      "review",
      "--effort-map",
      "review/reviewer=ultra",
      "--yes"
    ]);
    expect(output).toContain("Ultra can proactively delegate additional work");
    expect(output).toContain("agents.max_depth at 1");
  });

  it("prints test prompts only for matching installed agents", () => {
    const cwd = makeProjectDir("csp-prompts-");
    execCli(cwd, ["init", "--yes"]);
    const luna = execCli(cwd, ["test-prompts", "--model", "gpt-5.6-luna"]);
    expect(luna).toContain("csp_codebase_explorer");
    expect(luna).toContain("csp_log_summarizer");
    expect(luna).not.toContain("csp_patch_worker");
    expect(luna).toContain("Model availability depends on the user's Codex account");
  });

  it("supports review, Spark, and compatibility packs", () => {
    for (const [pack, expectedModel] of [
      ["review", "gpt-5.6-sol"],
      ["spark-fast", "gpt-5.3-codex-spark"],
      ["compatibility-gpt-5.4", "gpt-5.4-mini"]
    ]) {
      const cwd = makeProjectDir(`csp-${pack}-`);
      execCli(cwd, ["init", "--pack", pack, "--yes"]);
      expect(JSON.stringify(readJson(path.join(cwd, ".codex-subagent-pack.json")))).toContain(
        expectedModel
      );
    }
  });

  it("keeps provider config user-level and secret-free", () => {
    const cwd = makeProjectDir("csp-provider-");
    const home = mkdtempSync(path.join(os.tmpdir(), "csp-provider-home-"));
    execCli(cwd, ["init", "--yes"]);
    const projectConfigBefore = readFileSync(path.join(cwd, ".codex", "config.toml"), "utf8");
    execCli(cwd, ["provider", "add", "openrouter", "--yes", "--home", home]);

    const userConfig = readFileSync(path.join(home, ".codex", "config.toml"), "utf8");
    expect(userConfig).toContain('env_key = "OPENROUTER_API_KEY"');
    expect(userConfig).not.toContain("experimental_bearer_token");
    expect(userConfig).not.toContain("sk-or-");
    expect(readFileSync(path.join(cwd, ".codex", "config.toml"), "utf8")).toBe(projectConfigBefore);
    expect(readFileSync(path.join(home, ".codex", "agents", "csp_alt_explorer.toml"), "utf8")).toContain(
      'model_reasoning_effort = "medium"'
    );

    const doctor = execCli(cwd, ["doctor", "--include-user", "--home", home, "--json"]);
    expect(doctor).toContain("model_providers.csp_openrouter");
    expect(doctor).toContain("OPENROUTER_API_KEY");
    expect(doctor).not.toContain("sk-or-");
  });

  it("lets include-user inspect provider setup after project removal", () => {
    const cwd = makeProjectDir("csp-provider-only-");
    const home = mkdtempSync(path.join(os.tmpdir(), "csp-provider-only-home-"));
    execCli(cwd, ["init", "--yes"]);
    execCli(cwd, ["remove", "--yes"]);
    execCli(cwd, ["provider", "add", "openrouter", "--yes", "--home", home]);
    const result = JSON.parse(execCli(cwd, ["doctor", "--include-user", "--home", home, "--json"]));
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).toContain("checking user-level provider setup only");
  });

  it("preserves unmanaged and modified files", () => {
    const cwd = makeProjectDir("csp-preserve-");
    mkdirSync(path.join(cwd, ".codex", "agents"), { recursive: true });
    writeFileSync(path.join(cwd, "AGENTS.md"), "# Local Notes\n\nKeep me.\n", "utf8");
    const agentPath = path.join(cwd, ".codex", "agents", "csp_codebase_explorer.toml");
    writeFileSync(agentPath, 'name = "user_existing"\n', "utf8");
    expect(execCli(cwd, ["init", "--yes"])).toContain("skip");
    expect(readFileSync(agentPath, "utf8")).toBe('name = "user_existing"\n');
    execCli(cwd, ["remove", "--yes"]);
    expect(readFileSync(path.join(cwd, "AGENTS.md"), "utf8")).toContain("Keep me.");

    const modifiedCwd = makeProjectDir("csp-modified-");
    execCli(modifiedCwd, ["init", "--yes"]);
    const modifiedPath = path.join(modifiedCwd, ".codex", "agents", "csp_codebase_explorer.toml");
    writeFileSync(modifiedPath, `${readFileSync(modifiedPath, "utf8")}\n# user edit\n`, "utf8");
    expect(execCli(modifiedCwd, ["remove", "--yes"])).toContain("skip");
    expect(readFileSync(modifiedPath, "utf8")).toContain("# user edit");
  });

  it("rejects write-capable custom-provider agents and planned packs", () => {
    const customWrite = spawnCli(makeProjectDir("csp-custom-write-"), [
      "agents",
      "add",
      "testing/test-writer",
      "--model",
      "custom-provider",
      "--yes"
    ]);
    expect(customWrite.status).not.toBe(0);
    expect(customWrite.stderr).toContain("blocks custom-provider");

    const planned = spawnCli(makeProjectDir("csp-planned-"), ["packs", "add", "frontend", "--yes"]);
    expect(planned.status).not.toBe(0);
    expect(planned.stderr).toContain("planned");
  });

  it("preserves v2 Agent records when init writes schema v3", () => {
    const cwd = makeProjectDir("csp-v2-init-");
    const oldAgentPath = ".codex/agents/csp_migration_reviewer.toml";
    mkdirSync(path.join(cwd, ".codex", "agents"), { recursive: true });
    writeFileSync(
      path.join(cwd, ...oldAgentPath.split("/")),
      'name = "csp_migration_reviewer"\nmodel = "gpt-5.4"\nmodel_reasoning_effort = "high"\n',
      "utf8"
    );
    writeFileSync(
      path.join(cwd, ".codex-subagent-pack.json"),
      `${JSON.stringify({
        schemaVersion: 2,
        version: "0.1.0",
        installedAt: "2026-07-09T00:00:00.000Z",
        project: { pack: "review", defaultModel: "gpt-5.4" },
        installedPacks: [{ id: "review", version: "0.1.0", model: "gpt-5.4" }],
        installedAgents: [
          {
            templateId: "review/migration-reviewer",
            templateVersion: "0.1.0",
            installedName: "csp_migration_reviewer",
            file: oldAgentPath,
            modelTarget: "gpt-5.4",
            model: "gpt-5.4",
            modelProvider: null,
            sandboxMode: "read-only",
            scope: "project",
            source: "builtin",
            description: "Migration review.",
            hash: "legacy"
          }
        ],
        withSkill: false,
        managedFiles: { [oldAgentPath]: { kind: "managed-file", sha256: "legacy" } }
      })}\n`,
      "utf8"
    );

    execCli(cwd, ["init", "--pack", "standard", "--yes"]);
    const manifest = readJson(path.join(cwd, ".codex-subagent-pack.json"));
    expect(manifest.schemaVersion).toBe(3);
    expect(manifest.installedAgents.map((agent: { id: string }) => agent.id)).toContain(
      "review/migration-reviewer"
    );
  });
});

function execCli(cwd: string, args: string[]): string {
  return execFileSync(tsxBin, [cliPath, ...args], { cwd, encoding: "utf8" });
}

function spawnCli(cwd: string, args: string[]) {
  return spawnSync(tsxBin, [cliPath, ...args], { cwd, encoding: "utf8" });
}

function makeProjectDir(prefix: string): string {
  const cwd = mkdtempSync(path.join(os.tmpdir(), prefix));
  writeFileSync(path.join(cwd, "package.json"), '{"name":"tmp"}\n', "utf8");
  return cwd;
}

function readJson(filePath: string): any {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function routeMap(manifest: any): Record<string, [string, string]> {
  return Object.fromEntries(
    manifest.installedAgents.map((agent: any) => [agent.id, [agent.model, agent.reasoningEffort]])
  );
}
