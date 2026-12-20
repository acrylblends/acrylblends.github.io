import { expect, test } from "bun:test";
import { categories } from "../src/lib/content.ts";
import { categoryIcon, FALLBACK_ICON, iconSlugs } from "../src/lib/category-icons.ts";
import { taxonomyDocument } from "../src/lib/taxonomy-doc.ts";

test("every category has a pictogram of its own, and none is kept for a category that is gone", () => {
  expect(categories.filter((c) => !iconSlugs.includes(c.slug)).map((c) => c.slug)).toEqual([]);
  expect(iconSlugs.filter((slug) => !categories.some((c) => c.slug === slug))).toEqual([]);
});

test("a category without a pictogram gets the neutral one, never nothing", () => {
  expect(categoryIcon("no-such-category")).toBe(FALLBACK_ICON);
  expect(FALLBACK_ICON.nodes.length).toBeGreaterThan(0);
});

test("the published taxonomy numbers the categories from 1, in order, and carries each icon", () => {
  const doc = taxonomyDocument(categories, "https://example.test");
  expect(doc.map((c) => c.number)).toEqual(categories.map((_, index) => index + 1));
  expect(doc.find((c) => c.slug === "healthcare")?.icon.name).toBe("heart-pulse");
  expect(doc.every((c) => c.icon.nodes.length > 0)).toBe(true);
});
