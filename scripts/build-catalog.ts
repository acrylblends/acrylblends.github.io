#!/usr/bin/env bun
// build-catalog: write registry/catalog.json, the one list of Blends both acryl.dev and acrylblends.github.io read.
// It merges registry/index.json (reviewed entries in registry/blends/) with registry/discovered.json (Blends found in their own
// repositories), adds each Blend's place in the taxonomy and its page, blend.yaml and screenshot addresses, and writes the
// taxonomy itself. The build stops with a clear message when either list cannot be read. It runs before vite build and dev.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { categories } from "../src/lib/content.ts";
import { registryPlacement, type Placement } from "../src/lib/placement-map.ts";

const SITE = "https://acrylblends.github.io";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

type Raw = Record<string, unknown>;
type Origin = "official" | "community";

export interface CatalogPlacement {
  category: string;
  categorySlug: string | null;
  subcategory: string | null;
  subcategorySlug: string | null;
  page: string;
  screenshot: string | null;
}

export interface CatalogEntry extends Raw {
  id: string;
  origin: Origin;
  placement: CatalogPlacement | null;
  page: string;
  manifest: string;
  screenshot: string | null;
}

export interface CatalogTaxonomySub {
  name: string;
  slug: string;
  page: string;
}

export interface CatalogTaxonomy {
  number: number;
  name: string;
  slug: string;
  page: string;
  subs: CatalogTaxonomySub[];
}

export interface Catalog {
  formatVersion: 1;
  entries: CatalogEntry[];
  taxonomy: CatalogTaxonomy[];
}

const nonEmpty = (value: unknown): string | undefined => (typeof value === "string" && value.trim() !== "" ? value : undefined);

// category is optional: a discovered Blend's blend.yaml may omit metadata.category and still be placed by its package.json keywords or topics.
const REQUIRED = ["id", "name", "kind", "version", "path", "license", "description"] as const;

/** The entries of one registry file; throws with the file name and reason when it is not a list this script understands. */
export function entriesOf(document: unknown, file: string): Raw[] {
  if (typeof document !== "object" || document === null || Array.isArray(document)) throw new Error(`${file} is not a JSON object`);
  const doc = document as Raw;
  // discovered.json is written by scripts/sync-blends.ts without formatVersion; a version it does carry must be 1.
  if ((doc.formatVersion !== undefined && doc.formatVersion !== 1) || !Array.isArray(doc.entries)) throw new Error(`${file} is not formatVersion 1 with an entries list`);
  const entries: Raw[] = [];
  for (const [index, item] of doc.entries.entries()) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error(`${file} entry ${index} is not an object`);
    const entry = item as Raw;
    for (const field of REQUIRED) {
      if (nonEmpty(entry[field]) === undefined) throw new Error(`${file} entry ${index} has no ${field}`);
    }
    if (!/^blends\/[^/]+$/.test(String(entry.path))) throw new Error(`${file} entry ${String(entry.id)} has a path outside blends/: ${String(entry.path)}`);
    entries.push(entry);
  }
  return entries;
}

function readJson(file: string): unknown {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (cause) {
    throw new Error(`cannot read ${file}: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new Error(`${file} is not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

function rawPlacement(raw: Raw): Placement | undefined {
  const listed = raw.placement;
  if (typeof listed !== "object" || listed === null || Array.isArray(listed)) return undefined;
  const category = nonEmpty((listed as Raw).category);
  if (category === undefined) return undefined;
  const subcategory = nonEmpty((listed as Raw).subcategory);
  return { category, ...(subcategory !== undefined ? { subcategory } : {}) };
}

/** The hand-written taxonomy entry for a reviewed Blend; a discovered Blend's own placement from its blend.yaml and topics. */
function placementOf(raw: Raw): Placement | undefined {
  return registryPlacement[String(raw.id)] ?? rawPlacement(raw);
}

function rawUrl(repository: string, ref: string, file: string): string {
  return `${repository.replace("https://github.com/", "https://raw.githubusercontent.com/")}/${encodeURIComponent(ref)}/${file}`;
}

function toEntry(raw: Raw, fallbackOrigin: Origin, screenshotExists: (path: string) => boolean): CatalogEntry {
  const id = String(raw.id);
  const path = String(raw.path);
  const origin: Origin = raw.origin === "official" || raw.origin === "community" ? raw.origin : fallbackOrigin;
  const placement = placementOf(raw);
  const category = placement && categories.find((c) => c.name === placement.category);
  const sub = category?.subs.find((s) => s.name === placement?.subcategory);
  const repository = nonEmpty(raw.repository);
  const ref = nonEmpty(raw.ref);
  const fromRepository = repository !== undefined && ref !== undefined;
  const screenshot = fromRepository
    ? rawUrl(repository, ref, "docs/screenshot.png")
    : screenshotExists(path)
      ? `${SITE}/registry/${path}/docs/screenshot.png`
      : null;
  const page = category && sub ? `${SITE}/blends/${category.slug}/${sub.slug}/${id}` : `${SITE}/blends/b/${id}`;
  return {
    ...raw,
    id,
    origin,
    placement: placement !== undefined
      ? {
          category: placement.category,
          categorySlug: category?.slug ?? null,
          subcategory: placement.subcategory ?? null,
          subcategorySlug: sub?.slug ?? null,
          page,
          screenshot,
        }
      : null,
    page,
    manifest: fromRepository ? rawUrl(repository, ref, "blend.yaml") : `${SITE}/registry/${path}/blend.yaml`,
    screenshot,
  };
}

/** The catalog document from the two registry lists; reviewed entries come first and win over a discovered one with the same id. */
export function buildCatalog(indexDoc: unknown, discoveredDoc: unknown, screenshotExists: (path: string) => boolean = () => false): Catalog {
  const reviewed = entriesOf(indexDoc, "registry/index.json").map((entry) => toEntry(entry, "official", screenshotExists));
  const seen = new Set(reviewed.map((entry) => entry.id));
  const discovered = entriesOf(discoveredDoc, "registry/discovered.json").flatMap((raw) => {
    const entry = toEntry(raw, "community", screenshotExists);
    if (seen.has(entry.id)) return [];
    seen.add(entry.id);
    return [entry];
  });
  const taxonomy: CatalogTaxonomy[] = categories.map((category, index) => ({
    number: index + 1,
    name: category.name,
    slug: category.slug,
    page: `${SITE}/blends/${category.slug}`,
    subs: category.subs.map((sub) => ({ name: sub.name, slug: sub.slug, page: `${SITE}/blends/${category.slug}/${sub.slug}` })),
  }));
  return { formatVersion: 1, entries: [...reviewed, ...discovered], taxonomy };
}

/** Read both registry lists under rootDir and write registry/catalog.json; throws when either list cannot be read. */
export function writeCatalog(rootDir: string): Catalog {
  const index = readJson(join(rootDir, "registry/index.json"));
  const discovered = readJson(join(rootDir, "registry/discovered.json"));
  const catalog = buildCatalog(index, discovered, (path) => existsSync(join(rootDir, "registry", path, "docs/screenshot.png")));
  writeFileSync(join(rootDir, "registry/catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`);
  return catalog;
}

if (import.meta.main) {
  try {
    const catalog = writeCatalog(root);
    const community = catalog.entries.filter((entry) => entry.origin === "community").length;
    console.log(`blends catalog: ${catalog.entries.length} entries (${catalog.entries.length - community} official, ${community} community) -> registry/catalog.json`);
  } catch (cause) {
    console.error(`blends catalog: ${cause instanceof Error ? cause.message : String(cause)}`);
    process.exit(1);
  }
}
