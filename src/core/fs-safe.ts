import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { sha256 } from "./hashing.js";
import type { Manifest } from "./manifest.js";
import { resolveProjectPath } from "./paths.js";

export type FileOperationStatus =
  | "created"
  | "updated"
  | "unchanged"
  | "deleted"
  | "missing"
  | "skipped"
  | "dry-run";

export interface FileOperation {
  relPath: string;
  status: FileOperationStatus;
  message?: string;
}

export async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

export async function writeTextIfChanged(
  filePath: string,
  content: string,
  dryRun: boolean
): Promise<FileOperationStatus> {
  const existing = await readTextIfExists(filePath);

  if (existing === content) {
    return "unchanged";
  }

  if (dryRun) {
    return "dry-run";
  }

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content, "utf8");
  return existing === null ? "created" : "updated";
}

export async function writeManagedFile(
  root: string,
  relPath: string,
  content: string,
  previousManifest: Manifest | null,
  dryRun: boolean
): Promise<FileOperation> {
  const filePath = resolveProjectPath(root, relPath);
  const existing = await readTextIfExists(filePath);

  if (existing === content) {
    return { relPath, status: "unchanged" };
  }

  if (existing !== null && !canOverwriteManaged(relPath, existing, previousManifest)) {
    return {
      relPath,
      status: "skipped",
      message: "Existing file is not recognized as Codex Subagent Pack-managed."
    };
  }

  if (dryRun) {
    return {
      relPath,
      status: "dry-run",
      message: existing === null ? "Would create managed file." : "Would update managed file."
    };
  }

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content, "utf8");

  return { relPath, status: existing === null ? "created" : "updated" };
}

export async function removeManagedFile(
  root: string,
  relPath: string,
  expectedContent: string,
  previousManifest: Manifest | null,
  dryRun: boolean
): Promise<FileOperation> {
  const filePath = resolveProjectPath(root, relPath);
  const existing = await readTextIfExists(filePath);

  if (existing === null) {
    return { relPath, status: "missing" };
  }

  const matchesCurrentTemplate = existing === expectedContent;
  const matchesManifest =
    previousManifest?.managedFiles[relPath]?.kind === "managed-file" &&
    previousManifest.managedFiles[relPath].sha256 === sha256(existing);

  if (!matchesCurrentTemplate && !matchesManifest) {
    return {
      relPath,
      status: "skipped",
      message: "File appears modified; leaving it in place."
    };
  }

  if (dryRun) {
    return { relPath, status: "dry-run", message: "Would delete managed file." };
  }

  await rm(filePath, { force: true });
  return { relPath, status: "deleted" };
}

function canOverwriteManaged(
  relPath: string,
  existing: string,
  previousManifest: Manifest | null
): boolean {
  const entry = previousManifest?.managedFiles[relPath];
  return entry?.kind === "managed-file" && entry.sha256 === sha256(existing);
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error;
}
