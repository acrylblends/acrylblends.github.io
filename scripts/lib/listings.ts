// The pull-request way to list a Blend: one file per Blend, blends/<id>.yaml, in acrylblends/acrylblends. It names the Blend's own repository,
// the tag or commit it is listed at, and its taxonomy placement; the Blend itself (blend.yaml, acryl.template.json, package.json) stays in
// the author's repository and is read at that ref. scripts/sync-blends.ts checks every file the same way on each deploy and every hour.
import { parse } from "yaml";
import { categories } from "../../src/lib/content.ts";
import { blockedReason, originOf, reservedIdReason, type Blocklist, type Official, type Placement } from "./discover-blends.ts";
import { MARKER, packageProblems, templateProblems } from "./entry-checks.ts";

export interface Listing {
  readonly repository: string;
  readonly ref: string;
  readonly category: string;
  readonly subcategory?: string;
}

const FIELDS = ["repository", "ref", "category", "subcategory"];
const REPOSITORY = /^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/u;
const COMMIT = /^[0-9a-f]{40}$/u;

/** Parse and schema-check one blends/<id>.yaml; `{ listing }` or the reason it cannot be read. */
export function parseListing(text: string): { listing: Listing } | { reason: string } {
  let doc: unknown;
  try {
    doc = parse(text);
  } catch {
    return { reason: "is not valid YAML" };
  }
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) return { reason: "must be a YAML mapping with repository, ref and category" };
  const record = doc as Record<string, unknown>;
  const extra = Object.keys(record).filter(key => !FIELDS.includes(key));
  if (extra.length > 0) return { reason: `has unknown field${extra.length > 1 ? "s" : ""} ${extra.join(", ")}: only repository, ref, category and subcategory are read` };
  const { repository, ref, category, subcategory } = record;
  if (typeof repository !== "string" || !REPOSITORY.test(repository)) return { reason: "needs repository as owner/repo" };
  if (typeof ref !== "string" || ref.trim() === "" || /\s/u.test(ref)) return { reason: "needs ref as a tag or a full commit sha" };
  if (typeof category !== "string" || category.trim() === "") return { reason: "needs a category" };
  if (subcategory !== undefined && (typeof subcategory !== "string" || subcategory.trim() === "")) return { reason: "subcategory must be a category or subcategory name or address" };
  return { listing: { repository, ref, category, ...(subcategory === undefined ? {} : { subcategory }) } };
}

/** The taxonomy placement a listing names, category and optional subcategory by address or name. A string is why it cannot be placed. */
export function listingPlacement(listing: Pick<Listing, "category" | "subcategory">): Placement | string {
  const wanted = listing.category.trim().toLowerCase();
  const found = categories.find(c => c.slug === wanted || c.name.toLowerCase() === wanted);
  if (found === undefined) return `its category ${listing.category} is not one of the categories on acrylblends.github.io/blends (use the last part of a category's address, such as gaming)`;
  if (listing.subcategory === undefined) return { category: found.name };
  const subWanted = listing.subcategory.trim().toLowerCase();
  const sub = found.subs.find(s => s.slug === subWanted || s.name.toLowerCase() === subWanted);
  if (sub === undefined) return `its subcategory ${listing.subcategory} is not a subcategory of ${found.name}`;
  return { category: found.name, subcategory: sub.name };
}

export interface GitHubReader {
  json(url: string): Promise<unknown>;
  text(url: string): Promise<string | null>;
}

export interface ListingCheck {
  readonly read: GitHubReader;
  readonly buildRegistryIndex: (sources: { path: string; manifestText: string }[]) => {
    index: { entries: Record<string, unknown>[] };
    problems: { path: string; message: string }[];
  };
  readonly official: Official;
  readonly blocklist: Blocklist;
  /** The ids already in registry/blends/ (registry/index.json): an official entry wins over a listing with the same id. */
  readonly listed: ReadonlySet<string>;
}

interface Repository { full_name: string; html_url: string; private?: boolean; archived?: boolean; owner: { login: string; id: number } }

/** Why ref is not a tag or a full commit sha in the repository; undefined when it is. */
async function refProblem(read: GitHubReader, name: string, ref: string): Promise<string | undefined> {
  if (COMMIT.test(ref)) {
    const commit = await read.json(`https://api.github.com/repos/${name}/commits/${ref}`);
    return commit === null ? `no commit ${ref} in ${name}` : undefined;
  }
  const refs = (await read.json(`https://api.github.com/repos/${name}/git/matching-refs/tags/${encodeURIComponent(ref)}`)) as { ref?: string }[] | null;
  const found = Array.isArray(refs) && refs.some(item => item.ref === `refs/tags/${ref}`);
  return found ? undefined : `no tag "${ref}" in ${name}: ref must be a tag or a full 40-character commit sha (a branch is not accepted)`;
}

/** The catalog entry one blends/<id>.yaml listing makes, or the reason it cannot be listed. */
export async function checkListing(fileId: string, text: string, deps: ListingCheck): Promise<{ entry: Record<string, unknown> } | { reason: string }> {
  const parsed = parseListing(text);
  if ("reason" in parsed) return parsed;
  const { listing } = parsed;
  const blocked = blockedReason(listing.repository, deps.blocklist);
  if (blocked !== undefined) return { reason: blocked };
  let repository: Repository | null;
  try {
    repository = (await deps.read.json(`https://api.github.com/repos/${listing.repository}`)) as Repository | null;
  } catch (cause) {
    return { reason: cause instanceof Error ? cause.message : String(cause) };
  }
  if (repository === null) return { reason: `repository ${listing.repository} does not exist or is not public` };
  if (repository.private === true) return { reason: `repository ${repository.full_name} is private` };
  if (repository.archived === true) return { reason: `repository ${repository.full_name} is archived` };
  const name = repository.full_name;
  const origin = originOf(repository.owner.id, deps.official);
  const ref = await refProblem(deps.read, name, listing.ref);
  if (ref !== undefined) return { reason: ref };
  const rawAt = (file: string) => deps.read.text(`https://raw.githubusercontent.com/${name}/${encodeURIComponent(listing.ref)}/${file}`);
  const manifestText = await rawAt("blend.yaml");
  if (manifestText === null) return { reason: `no blend.yaml at ${name}#${listing.ref}` };
  let metadata: Record<string, unknown> = {};
  try {
    metadata = ((parse(manifestText) as { metadata?: Record<string, unknown> } | null)?.metadata) ?? {};
  } catch {
    metadata = {};
  }
  if (typeof metadata.id === "string" && metadata.id !== fileId) return { reason: `blend.yaml names id "${metadata.id}", but this file is blends/${fileId}.yaml` };
  const { index, problems } = deps.buildRegistryIndex([{ path: `blends/${fileId}`, manifestText }]);
  const entry = index.entries[0];
  if (problems.length > 0 || entry === undefined) return { reason: `blend.yaml at ${listing.ref}: ${problems.map(p => p.message).join("; ")}` };
  if (metadata.visibility !== "public") return { reason: "its blend.yaml is not visibility: public" };
  if (typeof metadata.description !== "string") return { reason: "its blend.yaml has no metadata.description" };
  const reserved = origin === "community" ? reservedIdReason(fileId, deps.official) : undefined;
  if (reserved !== undefined) return { reason: reserved };
  if (deps.listed.has(fileId)) return { reason: `${fileId} is already an official entry in registry/blends` };
  const template = await rawAt(MARKER);
  if (template === null) return { reason: `no ${MARKER} at ${listing.ref}, so create-blends cannot start from it` };
  const pkg = await rawAt("package.json");
  const appProblems = [...templateProblems(template), ...(pkg === null ? ["has no package.json"] : packageProblems(pkg))];
  if (appProblems.length > 0) return { reason: appProblems.join("; ") };
  const placement = listingPlacement(listing);
  if (typeof placement === "string") return { reason: placement };
  return {
    entry: {
      ...entry,
      runtime: "acrylblends",
      origin,
      publisher: repository.owner.login,
      repository: repository.html_url,
      ref: listing.ref,
      source: `github:${name}#${listing.ref}`,
      placement,
      listing: "pull-request",
    },
  };
}
