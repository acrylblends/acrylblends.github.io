import { expect, test } from "bun:test";
import { packageProblems } from "./entry-checks.ts";

test("a community listing may not define an install script; a reviewed official entry may", () => {
  const text = JSON.stringify({ scripts: { postinstall: "node scripts/patch-dependencies.mjs" } });
  expect(packageProblems(text)).toEqual(['package.json defines the install script "postinstall"; a registry entry may not']);
  expect(packageProblems(text, { allowInstallScripts: true })).toEqual([]);
  expect(packageProblems("not json", { allowInstallScripts: true })).toEqual(["package.json is not valid JSON"]);
});
