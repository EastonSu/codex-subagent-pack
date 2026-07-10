import { describe, expect, it } from "vitest";
import { renderAltAgentFiles } from "../src/templates/alt-agents.js";

describe("alternative provider agent templates", () => {
  const files = renderAltAgentFiles({
    providerId: "csp_openrouter",
    model: "~openai/gpt-latest"
  });

  it("alt explorer includes model_provider and read-only sandbox", () => {
    const content = files.get(".codex/agents/csp_alt_explorer.toml");

    expect(content).toContain('name = "csp_alt_explorer"');
    expect(content).toContain('model_provider = "csp_openrouter"');
    expect(content).toContain('sandbox_mode = "read-only"');
    expect(content).toContain("PROVIDER_COMPATIBILITY_RISK");
  });

  it("alt log summarizer includes model_provider and read-only sandbox", () => {
    const content = files.get(".codex/agents/csp_alt_log_summarizer.toml");

    expect(content).toContain('name = "csp_alt_log_summarizer"');
    expect(content).toContain('model_provider = "csp_openrouter"');
    expect(content).toContain('sandbox_mode = "read-only"');
    expect(content).toContain("Keep the answer under 300 words");
  });
});
