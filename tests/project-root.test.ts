import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findProjectRoot } from "../src/core/project-root.js";

describe("findProjectRoot", () => {
  it("uses an explicit root relative to the current directory", () => {
    const parent = mkdtempSync(path.join(os.tmpdir(), "csp-root-explicit-"));
    const cwd = path.join(parent, "nested");
    mkdirSync(cwd);

    expect(findProjectRoot(cwd, ".")).toBe(realpathSync(cwd));
    expect(findProjectRoot(cwd, "..")).toBe(realpathSync(parent));
  });

  it("rejects an explicit root that is not an existing directory", () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), "csp-root-invalid-"));
    const filePath = path.join(cwd, "file.txt");
    writeFileSync(filePath, "not a directory\n", "utf8");

    expect(() => findProjectRoot(cwd, "missing")).toThrow("Project root does not exist");
    expect(() => findProjectRoot(cwd, "file.txt")).toThrow("Project root is not a directory");
  });

  it("prefers the nearest existing manifest within the current Git worktree", () => {
    const gitRoot = makeGitRoot("csp-root-manifest-");
    const project = path.join(gitRoot, "packages", "app");
    const cwd = path.join(project, "src");
    mkdirSync(cwd, { recursive: true });
    writeFileSync(path.join(project, ".codex-subagent-pack.json"), "{}\n", "utf8");

    expect(findProjectRoot(cwd)).toBe(realpathSync(project));
  });

  it("uses the Git root when no installation manifest exists", () => {
    const gitRoot = makeGitRoot("csp-root-git-");
    const cwd = path.join(gitRoot, "packages", "app");
    mkdirSync(cwd, { recursive: true });
    writeFileSync(path.join(cwd, "package.json"), "{}\n", "utf8");

    expect(findProjectRoot(cwd)).toBe(realpathSync(gitRoot));
  });

  it("uses cwd outside Git without scanning parent package or manifest files", () => {
    const parent = mkdtempSync(path.join(os.tmpdir(), "csp-root-cwd-"));
    const cwd = path.join(parent, "child");
    mkdirSync(cwd);
    writeFileSync(path.join(parent, "package.json"), "{}\n", "utf8");
    writeFileSync(path.join(parent, ".codex-subagent-pack.json"), "{}\n", "utf8");

    expect(findProjectRoot(cwd)).toBe(realpathSync(cwd));
  });
});

function makeGitRoot(prefix: string): string {
  const root = mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  return root;
}
