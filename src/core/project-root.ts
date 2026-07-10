import { execFileSync } from "node:child_process";
import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { MANIFEST_PATH } from "./constants.js";

export function findProjectRoot(cwd = process.cwd(), explicitRoot?: string): string {
  const currentDirectory = realpathSync(path.resolve(cwd));

  if (explicitRoot !== undefined) {
    return resolveExplicitRoot(currentDirectory, explicitRoot);
  }

  const gitRoot = findGitRoot(currentDirectory);
  if (gitRoot === null) {
    return currentDirectory;
  }

  return findNearestManifestRoot(currentDirectory, gitRoot) ?? gitRoot;
}

function resolveExplicitRoot(cwd: string, explicitRoot: string): string {
  const root = path.resolve(cwd, explicitRoot);
  if (!existsSync(root)) {
    throw new Error(`Project root does not exist: ${root}`);
  }
  if (!statSync(root).isDirectory()) {
    throw new Error(`Project root is not a directory: ${root}`);
  }
  return realpathSync(root);
}

function findGitRoot(cwd: string): string | null {
  try {
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
    return realpathSync(root);
  } catch {
    return null;
  }
}

function findNearestManifestRoot(cwd: string, gitRoot: string): string | null {
  let current = path.resolve(cwd);
  const boundary = path.resolve(gitRoot);

  while (true) {
    if (existsSync(path.join(current, MANIFEST_PATH))) {
      return current;
    }

    if (current === boundary) {
      return null;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}
