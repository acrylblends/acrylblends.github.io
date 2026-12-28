// The checks on an app entry's two small files, shared by registry-index.ts (an entry in registry/blends/) and sync-blends.ts (a community Blend in its own repository).

/** The file that marks an entry as an app for acrylblends (create-acrylblends makes it). */
export const MARKER = "acryl.template.json";
const LIFECYCLE = ["preinstall", "install", "postinstall", "prepublish", "preprepare", "prepare", "postprepare"];

/** Everything wrong with an acryl.template.json's text; empty when it is sound. */
export function templateProblems(text: string): string[] {
  try {
    const manifest = JSON.parse(text) as Record<string, unknown>;
    const problems: string[] = [];
    if (typeof manifest.name !== "string" || manifest.name.trim() === "") problems.push(`${MARKER} needs a "name"`);
    if (typeof manifest.description !== "string") problems.push(`${MARKER} needs a "description"`);
    const plugins = manifest.plugins ?? [];
    if (!Array.isArray(plugins) || plugins.some(p => typeof p !== "string" || !/^[a-z][a-z0-9-]*$/.test(p))) problems.push(`"plugins" in ${MARKER} is a list of plugin names`);
    if (manifest.edition !== undefined && manifest.edition !== "core") problems.push(`"edition" in ${MARKER} is "core" or left out`);
    return problems;
  } catch {
    return [`${MARKER} is not valid JSON`];
  }
}

/** An ACRYL CORE app: its marker says `"edition": "core"` (no built-in agent, chat or frame). Undefined for the full edition and an unreadable marker. */
export function editionOf(text: string): "core" | undefined {
  try {
    return (JSON.parse(text) as Record<string, unknown>).edition === "core" ? "core" : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Everything wrong with a package.json's text. A reviewed official entry (registry/blends/) may define an install script: create lists it and runs
 * nothing; npm install in the app the person made is what runs it. A community listing, found without review, may not.
 */
export function packageProblems(text: string, options: { allowInstallScripts?: boolean } = {}): string[] {
  try {
    const pkg = JSON.parse(text) as { scripts?: Record<string, string> };
    if (options.allowInstallScripts === true) return [];
    return LIFECYCLE.filter(script => typeof pkg.scripts?.[script] === "string").map(script => `package.json defines the install script "${script}"; a registry entry may not`);
  } catch {
    return ["package.json is not valid JSON"];
  }
}
