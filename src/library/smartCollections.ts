import type { LibraryQuery } from "./libraryQuery";

export interface SmartCollection {
  id: string;
  name: string;
  query: LibraryQuery;
}

export const SMART_COLLECTIONS_SCHEMA_VERSION = 1;

export interface SmartCollectionStore {
  version: typeof SMART_COLLECTIONS_SCHEMA_VERSION;
  collections: SmartCollection[];
}

export function emptySmartCollectionStore(): SmartCollectionStore {
  return { version: SMART_COLLECTIONS_SCHEMA_VERSION, collections: [] };
}

export function parseSmartCollectionStore(raw: unknown): SmartCollectionStore {
  if (!raw || typeof raw !== "object") {
    return emptySmartCollectionStore();
  }
  const record = raw as Partial<SmartCollectionStore>;
  if (record.version !== SMART_COLLECTIONS_SCHEMA_VERSION) {
    return emptySmartCollectionStore();
  }
  const collections = Array.isArray(record.collections)
    ? record.collections.filter(isSmartCollection).map(normalizeCollection)
    : [];
  return { version: SMART_COLLECTIONS_SCHEMA_VERSION, collections };
}

export function upsertSmartCollection(
  store: SmartCollectionStore,
  entry: SmartCollection,
): SmartCollectionStore {
  const idx = store.collections.findIndex((c) => c.id === entry.id);
  const collections = [...store.collections];
  if (idx === -1) {
    collections.push(entry);
  } else {
    collections[idx] = entry;
  }
  collections.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return { version: SMART_COLLECTIONS_SCHEMA_VERSION, collections };
}

export function removeSmartCollection(store: SmartCollectionStore, id: string): SmartCollectionStore {
  return {
    version: SMART_COLLECTIONS_SCHEMA_VERSION,
    collections: store.collections.filter((c) => c.id !== id),
  };
}

export function slugCollectionId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `collection-${Date.now()}`;
}

function isSmartCollection(value: unknown): value is SmartCollection {
  if (!value || typeof value !== "object") {
    return false;
  }
  const c = value as Partial<SmartCollection>;
  return typeof c.id === "string" && typeof c.name === "string" && typeof c.query === "object" && c.query !== null;
}

function normalizeCollection(c: SmartCollection): SmartCollection {
  return {
    id: c.id.trim(),
    name: c.name.trim(),
    query: {
      text: (c.query.text ?? "").trim(),
      category: c.query.category?.trim() || undefined,
      tag: c.query.tag?.trim() || undefined,
      readStatus: c.query.readStatus,
      minRating: c.query.minRating,
      favoritesOnly: c.query.favoritesOnly,
      hasExtract: c.query.hasExtract,
      hasTranslation: c.query.hasTranslation,
    },
  };
}
