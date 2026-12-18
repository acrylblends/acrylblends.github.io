import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCatalog, writeCatalog, type CatalogEntry } from "../build-catalog.ts";
import { blendMatchesSearch } from "../../src/lib/blend-search.ts";

const composer = {
  id: "acrylblends.composer", name: "ACRYL Composer", kind: "Blueprint", version: "0.5.0", path: "blends/acrylblends.composer",
  license: "MIT", category: "media", description: "A composer's harmony workstation: pick a key, browse chords, scales and modes.", runtime: "acrylblends", origin: "official",
};
const contentMachine = {
  id: "acrylblends.content-machine", name: "Content Machine", kind: "Blueprint", version: "0.1.3", path: "blends/acrylblends.content-machine",
  license: "MIT", category: "media", description: "An all-in-one AI video editor: adds captions, music, a title and b-roll.", runtime: "acrylblends",
};
const teamNotes = {
  id: "inboxxobni.team-notes", name: "Team Notes", kind: "Blueprint", version: "0.1.0", path: "blends/inboxxobni.team-notes",
  license: "MIT", category: "application", description: "A community test Blend.", runtime: "acrylblends", origin: "community", publisher: "inboxxobni",
  repository: "https://github.com/inboxxobni/team-notes", ref: "v0.1.0", source: "github:inboxxobni/team-notes#v0.1.0",
  placement: { category: "Application", subcategory: "Productivity" },
};
const index = { formatVersion: 1, entries: [{ ...composer, origin: undefined }, contentMachine] };
const discovered = { formatVersion: 1, entries: [teamNotes] };

const placementOf = (entry: CatalogEntry) =>
  entry.placement === null
    ? undefined
    : { category: entry.placement.category, ...(entry.placement.subcategory !== null ? { subcategory: entry.placement.subcategory } : {}) };

test("merges reviewed and discovered Blends with taxonomy placement and links", () => {
  const catalog = buildCatalog(index, discovered, (path) => path === "blends/acrylblends.composer");
  expect(catalog.formatVersion).toBe(1);
  expect(catalog.entries.map((entry) => entry.id)).toEqual(["acrylblends.composer", "acrylblends.content-machine", "inboxxobni.team-notes"]);
  expect(catalog.taxonomy.length).toBeGreaterThan(50);

  const [composed, machine, notes] = catalog.entries;
  expect(composed.origin).toBe("official");
  expect(composed.placement).toEqual({
    category: "Media", categorySlug: "media", subcategory: "Music", subcategorySlug: "music",
    page: "https://acrylblends.github.io/blends/media/music/acrylblends.composer",
    screenshot: "https://acrylblends.github.io/registry/blends/acrylblends.composer/docs/screenshot.png",
  });
  expect(composed.manifest).toBe("https://acrylblends.github.io/registry/blends/acrylblends.composer/blend.yaml");
  expect(composed.page).toBe("https://acrylblends.github.io/blends/media/music/acrylblends.composer");
  expect(machine.placement?.category).toBe("Media");
  expect(machine.screenshot).toBeNull();
  expect(notes.origin).toBe("community");
  expect(notes.publisher).toBe("inboxxobni");
  expect(notes.placement?.category).toBe("Application");
  expect(notes.placement?.subcategory).toBe("Productivity");
  expect(notes.manifest).toBe("https://raw.githubusercontent.com/inboxxobni/team-notes/v0.1.0/blend.yaml");
  expect(notes.screenshot).toBe("https://raw.githubusercontent.com/inboxxobni/team-notes/v0.1.0/docs/screenshot.png");
  expect(notes.page).toBe("https://acrylblends.github.io/blends/application/productivity/inboxxobni.team-notes");
});

test("a pull-request listing keeps its listing mark and placement in the catalog", () => {
  const listed = { ...teamNotes, id: "inboxxobni.listed-notes", repository: "https://github.com/inboxxobni/team-notes", ref: "v0.1.0", listing: "pull-request", placement: { category: "Business", subcategory: "CRM" } };
  const catalog = buildCatalog(index, { formatVersion: 1, entries: [listed] });
  const entry = catalog.entries.find((item) => item.id === "inboxxobni.listed-notes");
  expect(entry?.origin).toBe("community");
  expect(entry?.listing).toBe("pull-request");
  expect(entry?.placement?.category).toBe("Business");
  expect(entry?.placement?.subcategory).toBe("CRM");
  expect(entry?.source).toBe("github:inboxxobni/team-notes#v0.1.0");
});

test("accepts a discovered Blend whose blend.yaml names no category", () => {
  const { category: _ignored, ...noCategory } = teamNotes;
  const catalog = buildCatalog(index, { formatVersion: 1, entries: [noCategory] });
  const entry = catalog.entries.find((item) => item.id === "inboxxobni.team-notes");
  expect(entry?.placement?.category).toBe("Application");
  expect(entry?.placement?.subcategory).toBe("Productivity");
});

test("a reviewed Blend wins over a discovered one with the same id", () => {
  const catalog = buildCatalog({ formatVersion: 1, entries: [composer] }, { formatVersion: 1, entries: [composer, teamNotes] });
  expect(catalog.entries.map((entry) => entry.id)).toEqual(["acrylblends.composer", "inboxxobni.team-notes"]);
  expect(catalog.entries[0].origin).toBe("official");
});

test("refuses a list that cannot be read, naming the file", () => {
  expect(() => buildCatalog({ formatVersion: 2, entries: [] }, discovered)).toThrow(/registry\/index\.json/);
  expect(() => buildCatalog(index, { formatVersion: 1, entries: [{ ...teamNotes, path: "../escape" }] })).toThrow(/registry\/discovered\.json/);
  expect(() => buildCatalog(index, { formatVersion: 1, entries: [{ ...teamNotes, name: "" }] })).toThrow(/registry\/discovered\.json.*name/);
  const empty = mkdtempSync(join(tmpdir(), "build-catalog-test-"));
  try {
    expect(() => writeCatalog(empty)).toThrow(/cannot read .*registry\/index\.json/);
    mkdirSync(join(empty, "registry"));
    writeFileSync(join(empty, "registry/index.json"), JSON.stringify(index));
    expect(() => writeCatalog(empty)).toThrow(/cannot read .*registry\/discovered\.json/);
    writeFileSync(join(empty, "registry/discovered.json"), JSON.stringify(discovered));
    const written = writeCatalog(empty);
    expect(written.entries).toHaveLength(3);
    expect(JSON.parse(readFileSync(join(empty, "registry/catalog.json"), "utf8")).entries).toHaveLength(3);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test("searching music finds both the Blend described as music and the one placed under Music", () => {
  const catalog = buildCatalog(index, discovered);
  const matching = (query: string) => catalog.entries.filter((entry) => blendMatchesSearch(entry, placementOf(entry), query)).map((entry) => entry.id);
  expect(matching("music")).toEqual(["acrylblends.composer", "acrylblends.content-machine"]);
  expect(matching("MUSIC")).toEqual(["acrylblends.composer", "acrylblends.content-machine"]);
  expect(matching("community test")).toEqual(["inboxxobni.team-notes"]);
  expect(matching("")).toHaveLength(3);
});
