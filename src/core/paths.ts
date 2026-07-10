import path from "node:path";

export function resolveProjectPath(root: string, relPath: string): string {
  return path.join(root, ...relPath.split("/"));
}

export function normalizeRelPath(input: string): string {
  return input.split(path.sep).join("/");
}
