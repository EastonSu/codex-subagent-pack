import { describe, expect, it } from "vitest";
import { patchUserProviderConfig } from "../src/core/patch-user-provider.js";
import { providerPresets } from "../src/presets/provider-presets.js";

describe("provider config patching", () => {
  it("appends provider block", () => {
    const next = patchUserProviderConfig("[profile.default]\nmodel = \"gpt-5.5\"\n", {
      ...providerPresets.openrouter
    });

    expect(next).toContain("[profile.default]");
    expect(next).toContain("[model_providers.csp_openrouter]");
    expect(next).toContain('env_key = "OPENROUTER_API_KEY"');
    expect(next).toContain('wire_api = "responses"');
  });

  it("updates existing provider block", () => {
    const next = patchUserProviderConfig(
      `[model_providers.csp_openrouter]
name = "Old"
base_url = "https://old.example"
env_key = "OLD_KEY"
wire_api = "responses"

[notify]
enabled = true
`,
      {
        ...providerPresets.openrouter,
        displayName: "OpenRouter New"
      }
    );

    expect(next).toContain('name = "OpenRouter New"');
    expect(next).not.toContain('name = "Old"');
    expect(next.match(/^\[model_providers\.csp_openrouter\]$/gm)).toHaveLength(1);
  });

  it("preserves unrelated sections", () => {
    const next = patchUserProviderConfig(
      `[profiles.work]
model = "gpt-5.5"

[notify]
enabled = true
`,
      {
        ...providerPresets.vercel
      }
    );

    expect(next).toContain("[profiles.work]");
    expect(next).toContain("[notify]");
    expect(next).toContain("[model_providers.csp_vercel]");
  });

  it("rejects reserved provider ids", () => {
    expect(() =>
      patchUserProviderConfig(null, {
        ...providerPresets.generic,
        providerId: "openai"
      })
    ).toThrow(/reserved/);
  });

  it("never writes API key values", () => {
    expect(() =>
      patchUserProviderConfig(null, {
        ...providerPresets.generic,
        envKey: "sk-real-secret"
      })
    ).toThrow(/environment variable name/);
  });

  it("never writes experimental_bearer_token", () => {
    const next = patchUserProviderConfig(null, {
      ...providerPresets.generic
    });

    expect(next).not.toContain("experimental_bearer_token");
  });
});
