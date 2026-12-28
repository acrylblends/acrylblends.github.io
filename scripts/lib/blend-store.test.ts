import { describe, expect, test } from "bun:test";
import {
  EMPTY_STORE_SEARCH,
  filterStoreItems,
  placeSlugs,
  readStoreSearch,
  storeCategories,
  storeSearchParams,
  webboxesStartUrl,
  armControlCenterFallback,
  controlCenterLinkUrl,
  CONTROL_CENTER_DOWNLOAD,
  type ProtocolLaunchScope,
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
    expect(webboxesStartUrl({ id: "acrylblends.small-crm-core", origin: "official", runtime: "acrylblends", edition: "core" })).toBeUndefined();
    expect(webboxesStartUrl({ id: "not-an-id", origin: "official", runtime: "acrylblends" })).toBeUndefined();
  });
});

describe("Open in Control Center (T111)", () => {
  const entry = (over: Partial<{ id: string; origin: "official" | "community"; runtime?: string; repository?: string; status?: string }> = {}) => ({
    id: "acrylblends.daw",
    origin: "official" as const,
    runtime: "acrylblends",
    ...over,
  });

  test("builds acryl://blend/<registry id> only for entries Control Center can start", () => {
    expect(controlCenterLinkUrl(entry())).toBe("acryl://blend/acrylblends.daw");
    expect(controlCenterLinkUrl(entry({ id: "acrylblends.dental-clinic" }))).toBe("acryl://blend/acrylblends.dental-clinic");
    expect(controlCenterLinkUrl(entry({ origin: "community", id: "inboxxobni.team-notes", repository: "https://github.com/inboxxobni/team-notes" }))).toBe("acryl://blend/inboxxobni.team-notes");
    // Entries the app cannot start, or ids its strict parser refuses, are hidden.
    expect(controlCenterLinkUrl(entry({ runtime: "acryl" }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ runtime: undefined }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ status: "converting" }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ id: "Bad Id" }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ id: "-leading" }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ id: "a".repeat(129) }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ origin: "community", repository: undefined }))).toBeUndefined();
    expect(controlCenterLinkUrl(entry({ origin: "community", repository: "https://gitlab.com/a/b" }))).toBeUndefined();
  });

  function fakeScope(active = true) {
    const blur = new Set<() => void>();
    const hidden = new Set<() => void>();
    const state = { went: [] as string[], timeoutMs: 0, timer: undefined as (() => void) | undefined, cancelTimer: false };
    const scope: ProtocolLaunchScope = {
      onBlur: (listener) => { blur.add(listener); return () => { blur.delete(listener); }; },
      onHidden: (listener) => { hidden.add(listener); return () => { hidden.delete(listener); }; },
      isActive: () => active,
      go: (url) => { state.went.push(url); },
      setTimer: (fn, ms) => { state.timeoutMs = ms; state.timer = fn; return () => { state.cancelTimer = true; }; },
    };
    return {
      scope,
      state,
      fireBlur: () => { for (const listener of [...blur]) listener(); },
      fireHidden: () => { for (const listener of [...hidden]) listener(); },
      fireTimer: () => { if (!state.cancelTimer) state.timer?.(); },
      listeners: () => blur.size + hidden.size,
    };
  }

  test("falls back to Control Center's download page only when the page is still focused after the timeout", () => {
    const idle = fakeScope();
    armControlCenterFallback(idle.scope);
    expect(idle.state.timeoutMs).toBe(3000);
    idle.fireTimer();
    expect(idle.state.went).toEqual([CONTROL_CENTER_DOWNLOAD]);
    expect(CONTROL_CENTER_DOWNLOAD).toBe("https://acrylblends.github.io/blends/b/acryl.control-center");
    expect(idle.listeners()).toBe(0);

    // A blur means the browser handed the link to Control Center: no fallback.
    const blurred = fakeScope();
    armControlCenterFallback(blurred.scope);
    blurred.fireBlur();
    blurred.fireTimer();
    expect(blurred.state.went).toEqual([]);

    // A hidden page means the handler took over too.
    const hidden = fakeScope();
    armControlCenterFallback(hidden.scope);
    hidden.fireHidden();
    hidden.fireTimer();
    expect(hidden.state.went).toEqual([]);

    // Already unfocused: nothing to redirect.
    const unfocused = fakeScope(false);
    armControlCenterFallback(unfocused.scope);
    unfocused.fireTimer();
    expect(unfocused.state.went).toEqual([]);

    // Cancelled before the timeout: no fallback and no leftover listeners.
    const cancelled = fakeScope();
    const cancel = armControlCenterFallback(cancelled.scope);
    cancel();
    expect(cancelled.state.cancelTimer).toBe(true);
    expect(cancelled.listeners()).toBe(0);
  });
});
