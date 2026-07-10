import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

interface PackageJson {
  name: string;
  version: string;
  description: string;
  bin: Record<string, string>;
  files: string[];
  keywords: string[];
  scripts?: Record<string, string>;
  engines?: Record<string, string>;
  license: string;
  repository?: { url?: string };
  bugs?: { url?: string };
  homepage?: string;
}

describe("package metadata", () => {
  it("exposes only the primary CLI binary name", async () => {
    const pkg = await readPackage();

    expect(pkg.bin).toEqual({
      "codex-subagent-pack": "dist/cli.js"
    });
    expect(pkg.bin).not.toHaveProperty("codex-subagent");
    expect(pkg.bin).not.toHaveProperty("codex-subagent-kit");
    expect(pkg.bin).not.toHaveProperty("codex-agent-pack");
    expect(pkg.bin).not.toHaveProperty("cdx-agent");
  });

  it("publishes only required package files", async () => {
    const pkg = await readPackage();

    expect(pkg.files).toEqual([
      "dist",
      "registry",
      "docs",
      "README.md",
      "README.zh-CN.md",
      "LICENSE",
      "CHANGELOG.md",
      "SECURITY.md"
    ]);
  });

  it("contains npm search metadata without postinstall", async () => {
    const pkg = await readPackage();

    expect(pkg.name).toBe("codex-subagent-pack");
    expect(pkg.name).not.toBe("codex-subagent-kit");
    expect(pkg.name).not.toBe("codex-agent-pack");
    expect(pkg.version).toBe("0.1.1");
    expect(pkg.description).toBe(
      "Registry and installer for Codex custom subagents powered by GPT-5.6 Sol, Terra, Luna, GPT-5.3-Codex-Spark, compatibility models, or custom providers."
    );
    expect(pkg.license).toBe("MIT");
    expect(pkg.engines?.node).toBe(">=20");
    expect(pkg.scripts?.postinstall).toBeUndefined();
    expect(pkg.repository?.url).toContain("codex-subagent-pack");
    expect(pkg.bugs?.url).toContain("issues");
    expect(pkg.homepage).toContain("#readme");
    for (const keyword of [
      "codex",
      "openai",
      "subagent",
      "subagents",
      "custom-agents",
      "registry",
      "agent-templates",
      "agent-packs",
      "gpt-5.5",
      "gpt-5.6",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
      "gpt-5.4-mini",
      "gpt-5.3-codex-spark",
      "gpt-5.4",
      "ultra",
      "model-routing",
      "reasoning-effort",
      "agents-md",
      "agentic-coding",
      "developer-tools",
      "ai-coding"
    ]) {
      expect(pkg.keywords).toContain(keyword);
    }
  });

  it("README positions GPT-5.6 routing and links the Chinese README", async () => {
    const [readme, chinese] = await Promise.all([
      readFile("README.md", "utf8"),
      readFile("README.zh-CN.md", "utf8")
    ]);

    expect(readme).toContain("[中文说明](README.zh-CN.md)");
    expect(chinese).toContain("[English README](README.md)");
    expect(readme).toContain("npx codex-subagent-pack init");
    expect(readme).not.toContain("cdx-agent");
    expect(readme).toContain("gpt-5.3-codex-spark");
    expect(readme).toContain("gpt-5.6-sol");
    expect(readme).toContain("gpt-5.6-terra");
    expect(readme).toContain("gpt-5.6-luna");
    expect(readme).toContain("Model Catalog");
    expect(readme).toContain("--model-map");
    expect(readme).toContain("--effort-map");
    expect(readme).toContain("Max and Ultra are reasoning modes, not model IDs");
    expect(readme).toContain("The active Codex model is the parent coordinator");
    expect(readme).toContain("custom-provider");
    expect(readme).not.toMatch(/Spark-first|Spark first/i);
    expect(readme).not.toMatch(/--preset\s+mini/);
    expect(readme).not.toContain("npx codex-subagent-kit");
    expect(readme).not.toMatch(/npx codex-subagent(?:\s|$)/);
    expect(readme).not.toContain("npx codex-agent-pack");
  });

  it("ships the Model Catalog and no postinstall", async () => {
    const catalog = await readFile("registry/models/openai.yaml", "utf8");
    const pkg = await readPackage();
    expect(catalog).toContain("gpt-5.6-sol");
    expect(catalog).toContain("gpt-5.6-terra");
    expect(catalog).toContain("gpt-5.6-luna");
    expect(pkg.files).toContain("registry");
    expect(pkg.scripts?.postinstall).toBeUndefined();
  });

  it("open-source release files and workflows are present", async () => {
    const [changelog, contributing, security, ci, release, bug, feature, provider, pr] =
      await Promise.all([
        readFile("CHANGELOG.md", "utf8"),
        readFile("CONTRIBUTING.md", "utf8"),
        readFile("SECURITY.md", "utf8"),
        readFile(".github/workflows/ci.yml", "utf8"),
        readFile(".github/workflows/release.yml", "utf8"),
        readFile(".github/ISSUE_TEMPLATE/bug_report.yml", "utf8"),
        readFile(".github/ISSUE_TEMPLATE/feature_request.yml", "utf8"),
        readFile(".github/ISSUE_TEMPLATE/provider_compatibility.yml", "utf8"),
        readFile(".github/pull_request_template.md", "utf8")
      ]);

    expect(changelog).toContain("0.1.1");
    expect(contributing).toContain("templates validate");
    expect(security).toContain("never stores API keys");
    for (const command of ["npm ci", "npm run lint", "npm test", "npm run build"]) {
      expect(ci).toContain(command);
    }
    for (const command of ["workflow_dispatch", "publish", "npm run lint", "npm test", "npm run build", "npm pack --dry-run"]) {
      expect(release).toContain(command);
    }
    expect(release).toContain("secrets.NPM_TOKEN");
    expect(release).toContain("--provenance");
    expect(bug).toContain("Bug report");
    expect(feature).toContain("Feature request");
    expect(provider).toContain("Provider compatibility");
    expect(pr).toContain("No API keys");
  });
});

async function readPackage(): Promise<PackageJson> {
  return JSON.parse(await readFile("package.json", "utf8")) as PackageJson;
}
