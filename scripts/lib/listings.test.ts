import { expect, test } from "bun:test";
import { checkListing, listingPlacement, parseListing, type GitHubReader, type ListingCheck } from "./listings.ts";
import type { Blocklist, Official } from "./discover-blends.ts";

const official: Official = { owners: [{ id: 329572928, login: "acrylblends" }], reservedIdPrefixes: ["acryl.", "acrylblends.", "acryldev.", "cordisplugins."] };
const blocklist: Blocklist = { owners: [], repositories: [] };

test("a listing is repository, ref, category and optional subcategory, nothing else", () => {
  expect(parseListing("repository: inboxxobni/test-blend\nref: v0.1.0\ncategory: Application\nsubcategory: Productivity\n")).toEqual({
    listing: { repository: "inboxxobni/test-blend", ref: "v0.1.0", category: "Application", subcategory: "Productivity" },
  });
  expect(parseListing("repository: inboxxobni/test-blend\nref: v0.1.0\ncategory: application\n")).toEqual({
    listing: { repository: "inboxxobni/test-blend", ref: "v0.1.0", category: "application" },
  });
  expect("reason" in parseListing("- a\n- list\n")).toBe(true);
  expect(parseListing("repository: inboxxobni/test-blend\nref: v0.1.0\ncategory: Application\nname: Extra\n")).toEqual({
    reason: 'has unknown field name: only repository, ref, category and subcategory are read',
  });
  expect(parseListing("repository: test-blend\nref: v0.1.0\ncategory: Application\n")).toEqual({ reason: "needs repository as owner/repo" });
  expect(parseListing("repository: inboxxobni/test-blend\nref: ''\ncategory: Application\n")).toEqual({ reason: "needs ref as a tag or a full commit sha" });
  expect(parseListing("repository: inboxxobni/test-blend\nref: v0.1.0\n")).toEqual({ reason: "needs a category" });
  expect("reason" in parseListing("repository: inboxxobni/test-blend\nref: v0.1.0\ncategory: Application\nsubcategory: ''\n")).toBe(true);
});

test("the listing places a Blend by category address or name and an optional subcategory of it", () => {
  expect(listingPlacement({ category: "Application", subcategory: "Productivity" })).toEqual({ category: "Application", subcategory: "Productivity" });
  expect(listingPlacement({ category: "application", subcategory: "productivity" })).toEqual({ category: "Application", subcategory: "Productivity" });
  expect(listingPlacement({ category: "gaming" })).toEqual({ category: "Gaming" });
  expect(listingPlacement({ category: "cooking" })).toContain("not one of the categories");
  expect(listingPlacement({ category: "application", subcategory: "games" })).toContain("not a subcategory of Application");
});

const manifest = (overrides: Record<string, string> = {}) => {
  const metadata: Record<string, string> = {
    id: "inboxxobni.test-blend",
    name: "Test Blend",
    version: "0.1.0",
    license: "MIT",
    visibility: "public",
    description: "A test Blend.",
    category: "application",
    ...overrides,
  };
  return `kind: Blueprint\nmetadata:\n${Object.entries(metadata).filter(([, value]) => value !== "").map(([key, value]) => `  ${key}: ${JSON.stringify(value)}`).join("\n")}\n`;
};

const repo = { full_name: "inboxxobni/test-blend", html_url: "https://github.com/inboxxobni/test-blend", private: false, archived: false, owner: { login: "inboxxobni", id: 208256370 } };
const listing = "repository: inboxxobni/test-blend\nref: v0.1.0\ncategory: Application\nsubcategory: Productivity\n";
const RAW = "https://raw.githubusercontent.com/inboxxobni/test-blend/v0.1.0/";

function deps(routes: Record<string, unknown>, extra: Partial<ListingCheck> = {}): ListingCheck {
  const read: GitHubReader = {
    json: async (url) => (url in routes ? routes[url] : null),
    text: async (url) => (typeof routes[url] === "string" ? (routes[url] as string) : null),
  };
  const buildRegistryIndex: ListingCheck["buildRegistryIndex"] = (sources) => {
    const prefix = "blends/";
    const id = sources[0].path.slice(prefix.length);
    const problems = /license:/.test(sources[0].manifestText) ? [] : [{ path: sources[0].path, message: `${id} names no license (metadata.license)` }];
    const entries = problems.length > 0 ? [] : [{ id, name: "Test Blend", kind: "Blueprint", version: "0.1.0", path: sources[0].path, license: "MIT", description: "A test Blend." }];
    return { index: { entries }, problems };
  };
  return { read, buildRegistryIndex, official, blocklist, listed: new Set(), ...extra };
}

const goodRoutes = (): Record<string, unknown> => ({
  "https://api.github.com/repos/inboxxobni/test-blend": repo,
  "https://api.github.com/repos/inboxxobni/test-blend/git/matching-refs/tags/v0.1.0": [{ ref: "refs/tags/v0.1.0" }],
  [`${RAW}blend.yaml`]: manifest(),
  [`${RAW}acryl.template.json`]: JSON.stringify({ name: "Test Blend", description: "A test Blend.", plugins: [] }),
  [`${RAW}package.json`]: JSON.stringify({ name: "test-blend", version: "0.1.0" }),
});

test("a sound listing becomes a community entry with listing pull-request and its placement", async () => {
  const result = await checkListing("inboxxobni.test-blend", listing, deps(goodRoutes()));
  expect("entry" in result).toBe(true);
  if ("entry" in result) {
    expect(result.entry).toMatchObject({
      id: "inboxxobni.test-blend",
      runtime: "acrylblends",
      origin: "community",
      publisher: "inboxxobni",
      repository: "https://github.com/inboxxobni/test-blend",
      ref: "v0.1.0",
      source: "github:inboxxobni/test-blend#v0.1.0",
      placement: { category: "Application", subcategory: "Productivity" },
      listing: "pull-request",
    });
  }
});

test("a listing pinned to a full commit sha is accepted", async () => {
  const sha = "a".repeat(40);
  const routes = goodRoutes();
  const commitListing = listing.replace("v0.1.0", sha);
  routes[`https://api.github.com/repos/inboxxobni/test-blend/commits/${sha}`] = { sha };
  routes[`https://raw.githubusercontent.com/inboxxobni/test-blend/${sha}/blend.yaml`] = manifest();
  routes[`https://raw.githubusercontent.com/inboxxobni/test-blend/${sha}/acryl.template.json`] = routes[`${RAW}acryl.template.json`];
  routes[`https://raw.githubusercontent.com/inboxxobni/test-blend/${sha}/package.json`] = routes[`${RAW}package.json`];
  const result = await checkListing("inboxxobni.test-blend", commitListing, deps(routes));
  expect("entry" in result && result.entry.ref).toBe(sha);
});

test("a branch, an unknown repository, a broken manifest, no license or the wrong category are refused with the reason", async () => {
  const branch = { ...goodRoutes(), "https://api.github.com/repos/inboxxobni/test-blend/git/matching-refs/tags/main": [] };
  expect(await checkListing("inboxxobni.test-blend", listing.replace("v0.1.0", "main"), deps(branch))).toEqual({
    reason: 'no tag "main" in inboxxobni/test-blend: ref must be a tag or a full 40-character commit sha (a branch is not accepted)',
  });

  expect(await checkListing("inboxxobni.test-blend", listing, deps({ ...goodRoutes(), "https://api.github.com/repos/inboxxobni/test-blend": null }))).toEqual({
    reason: "repository inboxxobni/test-blend does not exist or is not public",
  });

  expect(await checkListing("inboxxobni.test-blend", listing, deps({ ...goodRoutes(), [`${RAW}blend.yaml`]: manifest({ id: "inboxxobni.other-blend" }) }))).toEqual({
    reason: 'blend.yaml names id "inboxxobni.other-blend", but this file is blends/inboxxobni.test-blend.yaml',
  });

  expect(await checkListing("inboxxobni.test-blend", listing, deps({ ...goodRoutes(), [`${RAW}blend.yaml`]: manifest({ license: "" }) }))).toEqual({
    reason: "blend.yaml at v0.1.0: inboxxobni.test-blend names no license (metadata.license)",
  });

  expect(await checkListing("inboxxobni.test-blend", listing, deps({ ...goodRoutes(), [`${RAW}blend.yaml`]: manifest({ visibility: "private" }) }))).toEqual({
    reason: "its blend.yaml is not visibility: public",
  });

  expect(await checkListing("inboxxobni.test-blend", listing, deps({ ...goodRoutes(), [`${RAW}package.json`]: JSON.stringify({ scripts: { postinstall: "node x.js" } }) }))).toEqual({
    reason: 'package.json defines the install script "postinstall"; a registry entry may not',
  });

  expect(await checkListing("inboxxobni.test-blend", listing.replace("category: Application", "category: Cooking"), deps(goodRoutes()))).toEqual({
    reason: "its category Cooking is not one of the categories on acrylblends.github.io/blends (use the last part of a category's address, such as gaming)",
  });
});

test("a community id may not use a reserved prefix and may not repeat an official entry", async () => {
  const acl = manifest({ id: "acryl.test-blend" });
  const reservedRoutes = { ...goodRoutes(), "https://api.github.com/repos/inboxxobni/test-blend": repo, [`${RAW}blend.yaml`]: acl };
  const result = await checkListing("acryl.test-blend", listing, deps(reservedRoutes));
  expect(result).toEqual({ reason: "its id acryl.test-blend starts with acryl., which only official repositories may use" });

  expect(await checkListing("inboxxobni.test-blend", listing, deps(goodRoutes(), { listed: new Set(["inboxxobni.test-blend"]) }))).toEqual({
    reason: "inboxxobni.test-blend is already an official entry in registry/blends",
  });
});
