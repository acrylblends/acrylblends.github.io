#!/usr/bin/env bun
// sync-blends: write registry/discovered.json, the Blends that live in their own public repositories. Three automatic channels are read:
//   - pull requests: blends/*.yaml in acrylblends/acrylblends (one file per Blend: repository, ref, category, subcategory);
//   - GitHub: every repository with the topic `acrylblends-blend`, and every repository in the acrylblends organization that holds a Blend;
//   - npm: every package the npm registry search finds under the keyword `acrylblends-blend`, through its repository link to its GitHub repository.
// Every candidate's blend.yaml, at its listed ref (a pull request's tag or commit; else the latest release, else the newest tag, else for an
// official owner's repository its default branch's commit), passes the same checks as an entry in registry/blends/ (@acryl/blends-core's
// validation, public, licensed) and is an app create-blends can start from (`--from github:owner/repo#ref`). Each is marked official or
// community by its owner (official-owners.json), minus blocklist.json. Anything that cannot be listed is left out with its reason in the log;
// the site never breaks because of one repository. An entry in registry/blends/ wins over a listed or discovered one with the same id; a
// pull-request listing wins over a discovered one. Runs in the Pages workflow on each push, by hand and every hour: the hour is how a Blend
// published anywhere appears here without anyone pushing to this repository. BLENDS_CORE points at blends-core's src (CI checks it out into
// .acryl/). BLENDS_LISTINGS_REF overrides the branch of acrylblends/acrylblends read in a branch build (default main).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { MARKER, packageProblems, templateProblems } from "./lib/entry-checks.ts";
import { blockedReason, keywordPlacement, npmSearchHits, originOf, placementOf, reservedIdReason, usesDefaultBranchHead, type Blocklist, type Official } from "./lib/discover-blends.ts";
import { checkListing } from "./lib/listings.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const core = process.env.BLENDS_CORE ?? join(root, ".acryl", "runtime", "blends-core", "src");
const { buildRegistryIndex } = (await import(join(core, "registry.ts"))) as {
  buildRegistryIndex(sources: { path: string; manifestText: string }[]): { index: { entries: Record<string, unknown>[] }; problems: { path: string; message: string }[] };
};
const read = <T>(file: string): T => JSON.parse(readFileSync(join(root, file), "utf8")) as T;
const official = read<Official>("official-owners.json");
const blocklist = read<Blocklist>("blocklist.json");
const listed = new Set(read<{ entries: { id: string }[] }>("registry/index.json").entries.map(entry => entry.id));

const TOPIC = "acrylblends-blend";
const headers: Record<string, string> = {
  Accept: "application/vnd.github+json",
  "User-Agent": "acrylblends-sync (+https://acrylblends.github.io)",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

async function get(url: string, json = true): Promise<unknown> {
  const response = await fetch(url, { headers: json ? headers : { "User-Agent": headers["User-Agent"] as string }, signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return json ? response.json() : response.text();
}

interface Repository { full_name: string; html_url: string; fork: boolean; topics?: string[]; default_branch?: string; owner: { login: string; id: number } }

const entries: Record<string, unknown>[] = [];
let skipped = 0;
const skipNamed = (name: string, reason: string) => {
  skipped += 1;
  console.warn(`skipped ${name}: ${reason}`);
};
const skip = (repository: Repository, reason: string) => skipNamed(repository.full_name, reason);

// The pull-request channel: blends/*.yaml in acrylblends/acrylblends, each validated like a discovered Blend at the ref its listing pins.
const LISTINGS_REPO = "acrylblends/acrylblends";
const LISTINGS_REF = process.env.BLENDS_LISTINGS_REF ?? "main";
const reader = { json: (url: string) => get(url), text: (url: string) => get(url, false) as Promise<string | null> };
const listingIds = new Set<string>();
const listingFiles = (await get(`https://api.github.com/repos/${LISTINGS_REPO}/contents/blends?ref=${encodeURIComponent(LISTINGS_REF)}`)) as { name?: unknown; type?: unknown }[] | null;
if (listingFiles !== null && !Array.isArray(listingFiles)) throw new Error(`${LISTINGS_REPO} blends/ did not answer with a list`);
for (const file of (listingFiles ?? []).filter(entry => entry.type === "file" && typeof entry.name === "string").sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
  const name = String(file.name);
  if (name === "README.md" || name.startsWith("_")) continue;
  if (!name.endsWith(".yaml")) { skipNamed(`${LISTINGS_REPO}/blends/${name}`, "blends/ holds only <id>.yaml files, _example.yaml and README.md"); continue; }
  const id = name.slice(0, -".yaml".length);
  const text = await reader.text(`https://raw.githubusercontent.com/${LISTINGS_REPO}/${encodeURIComponent(LISTINGS_REF)}/blends/${encodeURIComponent(name)}`);
  if (text === null) { skipNamed(`listing ${name}`, "cannot be read"); continue; }
  const checked = await checkListing(id, text, { read: reader, buildRegistryIndex, official, blocklist, listed });
  if ("reason" in checked) { skipNamed(`listing ${name}`, checked.reason); continue; }
  if (entries.some(entry => entry.id === id)) { skipNamed(`listing ${name}`, `${id} is already listed`); continue; }
  entries.push(checked.entry);
  listingIds.add(id);
}

const repositories: Repository[] = [];
const seenRepositories = new Set<string>();
async function add(repository: Repository): Promise<void> {
  const key = repository.full_name.toLowerCase();
  if (seenRepositories.has(key)) return;
  seenRepositories.add(key);
  repositories.push(repository);
}
async function search(query: string): Promise<void> {
  for (let page = 1; page <= 10; page += 1) {
    const result = (await get(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=100&page=${page}`)) as { items?: Repository[] } | null;
    if (!Array.isArray(result?.items)) throw new Error("GitHub returned an invalid search result");
    for (const repository of result.items) await add(repository);
    if (result.items.length < 100) break;
  }
}
// Every repository in our organization is ours to list, topic or not: the design placeholders without a blend.yaml are left out below.
await search(`topic:${TOPIC} is:public archived:false`);
await search("org:acrylblends is:public archived:false");
// The npm channel: npm search reads package.json keywords, which GitHub repository search cannot, so a Blend published to npm with the
// keyword acrylblends-blend is found here through its repository link, with no topic needed. Its repository then runs the same checks.
for (let from = 0, page = 1; page <= 10; page += 1, from += 250) {
  const result = await get(`https://registry.npmjs.org/-/v1/search?text=keywords:${encodeURIComponent(TOPIC)}&size=250&from=${from}`);
  const hits = npmSearchHits(result);
  for (const hit of hits) {
    if (hit.repository === undefined) { skipNamed(`npm ${hit.name}`, "names no GitHub repository"); continue; }
    if (seenRepositories.has(hit.repository.toLowerCase())) continue;
    const repository = (await get(`https://api.github.com/repos/${hit.repository}`)) as Repository | null;
    if (repository === null) { skipNamed(`npm ${hit.name}`, `its repository ${hit.repository} does not exist or is not public`); continue; }
    await add(repository);
  }
  if (hits.length < 250) break;
}

for (const repository of repositories) {
  try {
    const name = repository.full_name;
    const blocked = blockedReason(name, blocklist);
    if (blocked !== undefined) { skip(repository, blocked); continue; }
    const origin = originOf(repository.owner.id, official);
    const rawAt = (at: string, file: string) => get(`https://raw.githubusercontent.com/${name}/${encodeURIComponent(at)}/${file}`, false) as Promise<string | null>;
    // An official owner's repository is read at its default branch first: one already in registry/blends costs no GitHub API call, and one
    // without a manifest there is not a Blend yet (a design placeholder).
    if (origin === "official" && repository.default_branch !== undefined) {
      const atBranch = await rawAt(repository.default_branch, "blend.yaml");
      if (atBranch === null) {
        if (!(repository.topics ?? []).includes(TOPIC)) { skip(repository, `no blend.yaml on ${repository.default_branch}`); continue; }
      } else {
        const earlyId = String(((parse(atBranch) as { metadata?: Record<string, unknown> } | null)?.metadata ?? {}).id ?? "");
        if (listed.has(earlyId)) { skip(repository, `${earlyId} is already in registry/blends`); continue; }
      }
    }
    // A release names the version people start from; a tag is enough. A fork has neither of its own until its owner makes one.
    const release = (await get(`https://api.github.com/repos/${name}/releases/latest`)) as { tag_name: string; published_at?: string } | null;
    const tags = release === null ? ((await get(`https://api.github.com/repos/${name}/tags?per_page=1`)) as { name: string }[] | null) : null;
    let ref = release?.tag_name ?? tags?.[0]?.name;
    let published = release?.published_at?.slice(0, 10);
    if (ref === undefined) {
      if (usesDefaultBranchHead(origin, repository.fork) && repository.default_branch !== undefined) {
        // An official owner's repository without a release or tag: its default branch's commit is the immutable release.
        const head = (await get(`https://api.github.com/repos/${name}/commits/${encodeURIComponent(repository.default_branch)}`)) as { sha?: string; commit?: { committer?: { date?: string } } } | null;
        if (head?.sha === undefined) { skip(repository, "no release, tag or default branch commit"); continue; }
        ref = head.sha;
        published ??= head.commit?.committer?.date?.slice(0, 10);
      } else {
        skip(repository, repository.fork ? "a fork without its own release or tag" : "no release or tag");
        continue;
      }
    }
    const raw = (file: string) => rawAt(ref as string, file);
    const manifestText = await raw("blend.yaml");
    if (manifestText === null) { skip(repository, `no blend.yaml at ${ref}`); continue; }
    const metadata = (parse(manifestText) as { metadata?: Record<string, unknown> } | null)?.metadata ?? {};
    const id = String(metadata.id ?? "");
    const { index, problems } = buildRegistryIndex([{ path: `blends/${id}`, manifestText }]);
    const entry = index.entries[0];
    if (problems.length > 0 || entry === undefined) { skip(repository, `blend.yaml at ${ref}: ${problems.map(p => p.message).join("; ")}`); continue; }
    if (metadata.visibility !== "public") { skip(repository, "its blend.yaml is not visibility: public"); continue; }
    if (typeof metadata.description !== "string") { skip(repository, "its blend.yaml has no metadata.description"); continue; }
    const reserved = origin === "community" ? reservedIdReason(id, official) : undefined;
    if (reserved !== undefined) { skip(repository, reserved); continue; }
    if (listed.has(id)) { skip(repository, `${id} is already in registry/blends`); continue; }
    if (listingIds.has(id)) { skip(repository, `${id} is listed in blends/ of ${LISTINGS_REPO}`); continue; }
    if (entries.some(e => e.id === id)) { skip(repository, `${id} is already listed from another repository`); continue; }
    const template = await raw(MARKER);
    if (template === null) { skip(repository, `no ${MARKER} at ${ref}, so create-acrylblends cannot start from it`); continue; }
    const pkg = await raw("package.json");
    const appProblems = [...templateProblems(template), ...(pkg === null ? ["has no package.json"] : packageProblems(pkg))];
    if (appProblems.length > 0) { skip(repository, appProblems.join("; ")); continue; }
    // The place ACRYL's share writes into package.json wins; blend.yaml's category with a subcategory topic is the older way, still read.
    const placement = keywordPlacement((JSON.parse(pkg as string) as { keywords?: unknown }).keywords)
      ?? placementOf(typeof metadata.category === "string" ? metadata.category : undefined, repository.topics ?? []);
    if (typeof placement === "string") { skip(repository, placement); continue; }
    entries.push({
      ...entry,
      runtime: "acrylblends",
      origin,
      publisher: repository.owner.login,
      repository: repository.html_url,
      ref,
      source: `github:${name}#${ref}`,
      placement,
      ...(published ? { published } : {}),
    });
  } catch (cause) {
    skip(repository, cause instanceof Error ? cause.message : String(cause));
  }
}
entries.sort((a, b) => String(a.id).localeCompare(String(b.id)));
writeFileSync(join(root, "registry", "discovered.json"), `${JSON.stringify({ generatedAt: new Date().toISOString(), topic: TOPIC, searched: repositories.length, entries }, null, 2)}\n`);
const count = (origin: string) => entries.filter(e => e.origin === origin).length;
console.log(`${entries.length} Blends among ${repositories.length} repositories searched (topic ${TOPIC}, org acrylblends and npm keyword search) (${count("official")} official, ${count("community")} community, ${listingIds.size} by pull request, ${skipped} skipped)`);
