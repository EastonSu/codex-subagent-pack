import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export function findProjectRoot(cwd = process.cwd()): string {
  const packageRoot = findNearestPackageRoot(cwd);
  if (packageRoot !== null) {
    return packageRoot;
  }

  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return cwd;
  }
}

function findNearestPackageRoot(cwd: string): string | null {
  let current = path.resolve(cwd);

  while (true) {
    if (existsSync(path.join(current, "package.json"))) {
      return current;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}
