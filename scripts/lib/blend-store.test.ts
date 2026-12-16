import { describe, expect, test } from "bun:test";
import {
  EMPTY_STORE_SEARCH,
  filterStoreItems,
  placeSlugs,
  readStoreSearch,
  storeCategories,
  storeSearchParams,
  webboxesStartUrl,
  type StoreBlendLike,
  type Placed,
} from "../../src/lib/blend-store.ts";

interface Blend extends StoreBlendLike {
  readonly version?: string;
}

const placed = (id: string, name: string, origin: "official" | "community", category: string, subcategory: string | undefined, description = ""): Placed<Blend> => ({
  entry: { id, name, origin, description },
  placement: { category, ...(subcategory === undefined ? {} : { subcategory }) },
});

const items: Placed<Blend>[] = [
  placed("acrylblends.daw", "ACRYLDAW", "official", "Media", "Music", "An agent-driven music studio"),
  placed("acryl.beatmaker", "ACRYL Beat Maker", "official", "Media", "Music", "A browser drum machine"),
  placed("acrylblends.photo-gallery", "Photo Gallery", "official", "Media", "Graphics", "A gallery of pictures"),
  placed("acryl.aos", "ACRYL AOS", "official", "System", "Agentic operating systems", "A desktop for apps"),
  placed("inboxxobni.team-notes", "Team Notes", "community", "Application", "Productivity", "Multi-user notes"),
];

describe("store search in the URL", () => {
  test("reads the four parameters, defaulting a missing or unknown origin", () => {
    expect(readStoreSearch(new URLSearchParams("q=music&origin=official&cat=media&sub=music"))).toEqual({ q: "music", origin: "official", cat: "media", sub: "music" });
    expect(readStoreSearch(new URLSearchParams("origin=private"))).toEqual({ q: "", origin: "all", cat: "", sub: "" });
    expect(readStoreSearch(new URLSearchParams())).toEqual(EMPTY_STORE_SEARCH);
  });

  test("writes only what is set and keeps the query's spaces", () => {
    expect(storeSearchParams({ ...EMPTY_STORE_SEARCH }).toString()).toBe("");
    expect(storeSearchParams({ q: "music app", origin: "community", cat: "media", sub: "music" }).toString()).toBe("q=music+app&origin=community&cat=media&sub=music");
    expect(storeSearchParams({ ...EMPTY_STORE_SEARCH, q: "   ", origin: "all" }).toString()).toBe("");
  });
});

describe("store categories", () => {
  test("counts used categories and subcategories in taxonomy order", () => {
    const categories = storeCategories(items);
    expect(categories.map((category) => [category.name, category.count])).toEqual([["System", 1], ["Application", 1], ["Media", 3]]);
    const media = categories.find((category) => category.name === "Media")!;
    expect(media.slug).toBe("media");
    expect(media.subs).toEqual([{ slug: "graphics", name: "Graphics", count: 1 }, { slug: "music", name: "Music", count: 2 }]);
  });

  test("maps placement names to their taxonomy slugs", () => {
    expect(placeSlugs({ category: "Media", subcategory: "Music" })).toEqual({ category: "media", subcategory: "music" });
    expect(placeSlugs({ category: "Media" })).toEqual({ category: "media", subcategory: "" });
    expect(placeSlugs(undefined)).toEqual({ category: "", subcategory: "" });
  });
});

describe("store filters", () => {
  test("combines origin, category, subcategory and search across name, id and description", () => {
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, q: "drum" }).map((item) => item.entry.id)).toEqual(["acryl.beatmaker"]);
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, q: "gallery" }).map((item) => item.entry.id)).toEqual(["acrylblends.photo-gallery"]);
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, origin: "community" }).map((item) => item.entry.id)).toEqual(["inboxxobni.team-notes"]);
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, cat: "media", sub: "music" }).map((item) => item.entry.id)).toEqual(["acrylblends.daw", "acryl.beatmaker"]);
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, origin: "official", cat: "media", sub: "music", q: "studio" }).map((item) => item.entry.id)).toEqual(["acrylblends.daw"]);
  });

  test("ignores an unknown category and only narrows by subcategory under a valid category", () => {
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, cat: "nope" })).toHaveLength(items.length);
    expect(filterStoreItems(items, { ...EMPTY_STORE_SEARCH, sub: "music" })).toHaveLength(items.length);
  });
});

describe("WebBoxes deep link", () => {
  test("sends official Blends by id and community Blends by repository", () => {
    expect(webboxesStartUrl({ id: "acrylblends.daw", origin: "official", runtime: "acrylblends" })).toBe("https://webboxes.ai/dashboard/webboxes?blend=acrylblends.daw");
    expect(webboxesStartUrl({ id: "inboxxobni.team-notes", origin: "community", runtime: "acrylblends", repository: "https://github.com/inboxxobni/team-notes" }))
      .toBe("https://webboxes.ai/dashboard/webboxes?github=https%3A%2F%2Fgithub.com%2Finboxxobni%2Fteam-notes");
  });

  test("is absent when WebBoxes cannot start the entry", () => {
    expect(webboxesStartUrl({ id: "acrylblends.daw", origin: "official", runtime: "acryl" })).toBeUndefined();
    expect(webboxesStartUrl({ id: "acrylblends.daw", origin: "official", runtime: "acrylblends", status: "converting" })).toBeUndefined();
    expect(webboxesStartUrl({ id: "inboxxobni.team-notes", origin: "community", runtime: "acrylblends" })).toBeUndefined();
    expect(webboxesStartUrl({ id: "not-an-id", origin: "official", runtime: "acrylblends" })).toBeUndefined();
  });
});
