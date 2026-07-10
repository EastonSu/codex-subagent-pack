import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_AGENT_RUNTIME_SETTINGS,
  patchCodexConfig
} from "../src/core/patch-codex-config.js";

describe("safety requirements", () => {
  it("does not define postinstall", async () => {
    const pkg = JSON.parse(await readFile("package.json", "utf8")) as {
      scripts?: Record<string, string>;
    };

    expect(pkg.scripts?.postinstall).toBeUndefined();
  });

  it("does not write provider/auth keys into project config", () => {
    const next = patchCodexConfig(null, DEFAULT_AGENT_RUNTIME_SETTINGS);

    expect(next).not.toContain("model_provider");
    expect(next).not.toContain("model_providers");
    expect(next).not.toContain("openai_base_url");
    expect(next).not.toContain("experimental_bearer_token");
    expect(next).not.toContain("env_key");
  });
});
