import type { ModelTargetId } from "./builtin-model-targets.js";

export function modelTargetNameSlug(modelTargetId: ModelTargetId): string {
  return modelTargetId.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function sanitizeProviderSlug(providerId: string): string {
  const slug = providerId
    .toLowerCase()
    .replace(/^csp_/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (slug.length === 0) {
    throw new Error("Provider id must contain at least one safe character.");
  }

  return slug;
}
