import { expect, test } from "bun:test";
import { compare, expectedFrom, registryProblems, type Seen } from "./check-sites.ts";

const catalog = {
  entries: [
    { id: "a.one", version: "1.0.0", placement: { category: "Healthcare" } },
    { id: "a.two", version: "0.2.0", placement: { category: "Gaming" } },
    { id: "a.loose", version: "1.0.0", placement: null },
  ],
  taxonomy: [{ slug: "healthcare", number: 23, name: "Healthcare" }, { slug: "gaming", number: 41, name: "Gaming" }],
};
const expected = expectedFrom(catalog);
const same = (): Seen => ({ blends: new Map([["a.one", "1.0.0"], ["a.two", "0.2.0"]]), categories: new Map([["healthcare", 23], ["gaming", 41]]), complete: true });

test("the registry says what is placed: an unplaced Blend is not expected on any site", () => {
  expect([...expected.blends.keys()]).toEqual(["a.one", "a.two"]);
});

test("a site that matches the registry has nothing to report", () => {
  expect(compare("site", expected, same())).toEqual([]);
});

test("a missing Blend, another version, a Blend the registry does not list, another number and a missing category are each named", () => {
  const seen = same();
  seen.blends.delete("a.two");
  seen.blends.set("a.one", "0.9.0");
  seen.blends.set("a.ghost", "1.0.0");
  seen.categories.set("healthcare", 21);
  seen.categories.delete("gaming");
  expect(compare("webboxes.ai", expected, seen)).toEqual([
    "webboxes.ai: category Healthcare is numbered 21; the registry numbers it 23",
    "webboxes.ai: category Gaming (gaming) is missing; the registry numbers it 41",
    "webboxes.ai: Blend a.one shows version 0.9.0; the registry lists 1.0.0",
    "webboxes.ai: Blend a.two (Gaming) is missing; the registry lists 0.2.0",
    "webboxes.ai: shows Blend a.ghost, which the registry does not list",
  ]);
});

test("a category card without a number says so, not that the number is wrong", () => {
  const seen = same();
  seen.categories.set("healthcare", 0);
  expect(compare("acryl.dev", expected, seen)).toEqual(["acryl.dev: category Healthcare shows no number; the registry numbers it 23"]);
});

test("a site that was only asked about some pages is not blamed for the Blends it was not asked for", () => {
  const seen = same();
  seen.blends.delete("a.two");
  seen.complete = false;
  expect(compare("site", expected, seen)).toEqual([]);
});

test("the registry's own two taxonomy files must agree on every number", () => {
  expect(registryProblems(catalog, { taxonomy: [{ slug: "healthcare", number: 23 }, { slug: "gaming", number: 41 }] })).toEqual([]);
  expect(registryProblems(catalog, { taxonomy: [{ slug: "healthcare", number: 21 }, { slug: "gaming", number: 41 }] })).toEqual([
    "registry: Healthcare is number 23 in catalog.json and 21 in placement.json",
  ]);
});
