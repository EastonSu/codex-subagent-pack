import type { ModelCatalog, ModelCatalogEntry } from "./model-types.js";

export function createModelCatalog(input: {
  schemaVersion: number;
  defaultModel: string;
  models: ModelCatalogEntry[];
  sourceFile: string;
}): ModelCatalog {
  if (input.schemaVersion !== 1) {
    throw new Error(`Unsupported model catalog schemaVersion: ${input.schemaVersion}`);
  }

  const byId = new Map<string, ModelCatalogEntry>();
  for (const model of input.models) {
    if (byId.has(model.id)) {
      throw new Error(`Duplicate model catalog id: ${model.id}`);
    }
    byId.set(model.id, model);
  }

  if (!byId.has(input.defaultModel)) {
    throw new Error(`Model catalog defaultModel is not defined: ${input.defaultModel}`);
  }

  return {
    schemaVersion: input.schemaVersion,
    defaultModel: input.defaultModel,
    models: input.models,
    byId,
    sourceFile: input.sourceFile
  };
}

export function getCatalogModel(catalog: ModelCatalog, id: string): ModelCatalogEntry | undefined {
  return catalog.byId.get(id);
}

