import kleur from "kleur";
import type { FileOperation } from "../core/fs-safe.js";

export interface Logger {
  log(message: string): void;
  error(message: string): void;
}

export const consoleLogger: Logger = {
  log(message: string) {
    console.log(message);
  },
  error(message: string) {
    console.error(message);
  }
};

export function formatOperation(operation: FileOperation): string {
  const label = operationLabel(operation.status);
  const suffix = operation.message ? ` - ${operation.message}` : "";
  return `${label} ${operation.relPath}${suffix}`;
}

export function success(message: string): string {
  return kleur.green(`✓ ${message}`);
}

export function warn(message: string): string {
  return kleur.yellow(`! ${message}`);
}

export function fail(message: string): string {
  return kleur.red(`✗ ${message}`);
}

function operationLabel(status: FileOperation["status"]): string {
  switch (status) {
    case "created":
      return kleur.green("create");
    case "updated":
      return kleur.cyan("update");
    case "unchanged":
      return kleur.gray("same  ");
    case "deleted":
      return kleur.red("delete");
    case "missing":
      return kleur.gray("miss  ");
    case "skipped":
      return kleur.yellow("skip  ");
    case "dry-run":
      return kleur.magenta("plan  ");
  }
}
