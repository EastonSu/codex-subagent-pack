import { describe, expect, it } from "vitest";
import {
  DEFAULT_AGENT_RUNTIME_SETTINGS,
  patchCodexConfig,
  removeCodexConfigAgentsKeys
} from "../src/core/patch-codex-config.js";

describe("patchCodexConfig", () => {
  it("creates new .codex/config.toml", () => {
    expect(patchCodexConfig(null, DEFAULT_AGENT_RUNTIME_SETTINGS)).toBe(`[agents]
max_threads = 4
max_depth = 1
job_max_runtime_seconds = 900
`);
  });

  it("appends [agents] when absent", () => {
    const next = patchCodexConfig(`[profile.default]
model = "gpt-5.5"
`, DEFAULT_AGENT_RUNTIME_SETTINGS);

    expect(next).toContain("[profile.default]");
    expect(next).toContain("[agents]");
    expect(next).toContain("max_threads = 4");
  });

  it("updates existing max_threads without duplicate [agents]", () => {
    const next = patchCodexConfig(`[agents]
max_threads = 2
`, DEFAULT_AGENT_RUNTIME_SETTINGS);

    expect(next).toContain("max_threads = 4");
    expect(next.match(/^\[agents\]$/gm)).toHaveLength(1);
  });

  it("preserves unrelated sections", () => {
    const next = patchCodexConfig(`[agents]
max_threads = 2

[notify]
enabled = true
`, DEFAULT_AGENT_RUNTIME_SETTINGS);

    expect(next).toContain("[notify]");
    expect(next).toContain("enabled = true");
    expect(next).toContain("job_max_runtime_seconds = 900");
  });

  it("removes only managed agent keys", () => {
    const next = removeCodexConfigAgentsKeys(`[agents]
max_threads = 4
max_depth = 1
job_max_runtime_seconds = 900

[profile.default]
model = "gpt-5.5"
`);

    expect(next).not.toContain("max_threads");
    expect(next).toContain("[profile.default]");
  });
});
