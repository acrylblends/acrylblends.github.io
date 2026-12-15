import { expect, test } from "bun:test";
import official from "../../official-owners.json";
import { blockedReason, keywordPlacement, originOf, placementOf, reservedIdReason, usesDefaultBranchHead } from "./discover-blends.ts";

test("origin comes from the owner id, never the login", () => {
  expect(originOf(329572928, official)).toBe("official");
  expect(originOf(1, official)).toBe("community");
  expect(originOf(undefined, official)).toBe("community");
});

test("a community id may not use one of our prefixes", () => {
  expect(reservedIdReason("acrylblends.notes", official)).toContain("acrylblends.");
  expect(reservedIdReason("Acryl.x", official)).toContain("acryl.");
  expect(reservedIdReason("inboxxobni.notes", official)).toBeUndefined();
});

test("the blocklist matches an owner or one repository, any case", () => {
  const blocklist = { owners: ["Bad"], repositories: ["someone/Evil-Blend"] };
  expect(blockedReason("bad/x", blocklist)).toContain("owner bad");
  expect(blockedReason("Someone/evil-blend", blocklist)).toBe("it is on the blocklist");
  expect(blockedReason("someone/good", blocklist)).toBeUndefined();
});

test("placement from package.json keywords, checked against the taxonomy", () => {
  expect(keywordPlacement(["acrylblends-blend", "acrylblends-category-gaming", "acrylblends-subcategory-games"])).toEqual({ category: "Gaming", subcategory: "Games" });
  expect(keywordPlacement(["acrylblends-category-business"])).toEqual({ category: "Business" });
  expect(keywordPlacement(["acrylblends-category-gaming", "acrylblends-subcategory-crm"])).toContain("not a subcategory of Gaming");
  expect(keywordPlacement(["acrylblends-category-cooking"])).toContain("not one of the categories");
  expect(keywordPlacement(["notes"])).toBeUndefined();
  expect(keywordPlacement(undefined)).toBeUndefined();
});

test("placement: category by address or name, subcategory from a topic", () => {
  expect(placementOf("gaming", ["acrylblends-blend", "games"])).toEqual({ category: "Gaming", subcategory: "Games" });
  expect(placementOf("Gaming", ["acrylblends-blend"])).toEqual({ category: "Gaming" });
  expect(placementOf("productivity", [])).toContain("not one of the categories");
  expect(placementOf(undefined, [])).toContain("no metadata.category");
});

test("only an official owner's repository may be listed at its default branch commit", () => {
  expect(usesDefaultBranchHead("official", false)).toBe(true);
  expect(usesDefaultBranchHead("official", true)).toBe(false);
  expect(usesDefaultBranchHead("community", false)).toBe(false);
});
