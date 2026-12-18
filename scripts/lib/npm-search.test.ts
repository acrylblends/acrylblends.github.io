import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { githubRepositoryOf, npmSearchHits } from "./discover-blends.ts";

const here = dirname(fileURLToPath(import.meta.url));

test("githubRepositoryOf reads the repository forms npm packages use", () => {
  expect(githubRepositoryOf("git+https://github.com/example/community-notes.git")).toBe("example/community-notes");
  expect(githubRepositoryOf("https://github.com/example/recipe-blend")).toBe("example/recipe-blend");
  expect(githubRepositoryOf("https://github.com/example/recipe-blend/")).toBe("example/recipe-blend");
  expect(githubRepositoryOf("git@github.com:example/recipe-blend.git")).toBe("example/recipe-blend");
  expect(githubRepositoryOf("github:example/recipe-blend")).toBe("example/recipe-blend");
  expect(githubRepositoryOf({ type: "git", url: "git+https://github.com/example/recipe-blend.git" })).toBe("example/recipe-blend");
  expect(githubRepositoryOf("https://gitlab.com/example/other-host-blend")).toBeUndefined();
  expect(githubRepositoryOf(undefined)).toBeUndefined();
});

test("the npm keyword channel resolves the recorded search response to GitHub repositories", () => {
  const recorded = JSON.parse(readFileSync(join(here, "fixtures/npm-search-acrylblends-blend.json"), "utf8"));
  expect(npmSearchHits(recorded)).toEqual([
    { name: "community-notes-blend", repository: "example/community-notes" },
    { name: "@example/recipe-blend", repository: "example/recipe-blend" },
    { name: "no-repository-blend" },
    { name: "other-host-blend" },
  ]);
});

test("an npm search answer without an objects list is refused", () => {
  expect(() => npmSearchHits({ total: 0 })).toThrow(/invalid search result/);
  expect(() => npmSearchHits(null)).toThrow(/invalid search result/);
});
