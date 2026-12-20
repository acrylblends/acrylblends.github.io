#!/usr/bin/env bun
// check-sites: the guard against drift. It reads the registry (registry/catalog.json and placement.json, the one source), then opens the three live
// /blends pages in a browser and compares what each SHOWS with what the registry SAYS: every Blend the registry places must be on every site, with
// its version, and every category must be there with its number. It fails with a plain list of what differs and on which site.
//
// A site that follows the registry on its own schedule (webboxes.ai keeps the registry ten minutes) gets one more look after a pause before a
// difference counts, so a Blend published a minute ago is not reported.
//
//   bun scripts/check-sites.ts                           the check, as the hourly workflow runs it
//   bun scripts/check-sites.ts --pretend-extra-blend     adds a Blend to what the registry says that no site shows: the run must go red
import { chromium, type Page } from "playwright";

export const REGISTRY = "https://acrylblends.github.io/registry";
export const SITES = [
  { name: "acrylblends.github.io", base: "https://acrylblends.github.io", kind: "spa" },
  { name: "acryl.dev", base: "https://acryl.dev", kind: "spa" },
  { name: "webboxes.ai", base: "https://webboxes.ai", kind: "categories" },
] as const;

export interface Expected {
  /** Every Blend the registry places in the taxonomy, with the version it lists and the category it places it in. */
  blends: Map<string, { version: string; category: string }>;
  /** Every category, by its address segment: its number and name. */
  categories: Map<string, { number: number; name: string }>;
}
export interface Seen {
  blends: Map<string, string>;
  categories: Map<string, number>;
  /** A site that was only asked about some pages cannot be blamed for a Blend it never had a chance to show. */
  complete: boolean;
}

/** What the registry says, from its catalog.json document. */
export function expectedFrom(catalog: unknown): Expected {
  const doc = catalog as { entries?: unknown[]; taxonomy?: unknown[] };
  const blends = new Map<string, { version: string; category: string }>();
  const categories = new Map<string, { number: number; name: string }>();
  for (const raw of doc.entries ?? []) {
    const e = raw as { id?: string; version?: string; placement?: { category?: string } | null };
    if (typeof e.id === "string" && e.placement) blends.set(e.id, { version: String(e.version ?? ""), category: String(e.placement.category ?? "") });
  }
  for (const raw of doc.taxonomy ?? []) {
    const c = raw as { slug?: string; number?: number; name?: string };
    if (typeof c.slug === "string") categories.set(c.slug, { number: Number(c.number), name: String(c.name ?? c.slug) });
  }
  return { blends, categories };
}

/** The registry's two taxonomy lists must agree with each other (catalog.json and placement.json are both published). */
export function registryProblems(catalog: unknown, placement: unknown): string[] {
  const a = expectedFrom(catalog).categories;
  const b = new Map<string, number>();
  for (const raw of ((placement as { taxonomy?: unknown[] }).taxonomy ?? []) as { slug?: string; number?: number }[]) if (typeof raw.slug === "string") b.set(raw.slug, Number(raw.number));
  const problems: string[] = [];
  for (const [slug, { number, name }] of a) if (b.get(slug) !== number) problems.push(`registry: ${name} is number ${number} in catalog.json and ${b.get(slug) ?? "missing"} in placement.json`);
  for (const slug of b.keys()) if (!a.has(slug)) problems.push(`registry: category ${slug} is in placement.json but not in catalog.json`);
  return problems;
}

/** What differs between the registry and one site, in plain sentences. */
export function compare(site: string, expected: Expected, seen: Seen): string[] {
  const problems: string[] = [];
  for (const [slug, { number, name }] of expected.categories) {
    const shown = seen.categories.get(slug);
    if (shown === undefined) problems.push(`${site}: category ${name} (${slug}) is missing; the registry numbers it ${number}`);
    else if (shown === 0) problems.push(`${site}: category ${name} shows no number; the registry numbers it ${number}`);
    else if (shown !== number) problems.push(`${site}: category ${name} is numbered ${shown}; the registry numbers it ${number}`);
  }
  for (const slug of seen.categories.keys()) if (!expected.categories.has(slug)) problems.push(`${site}: shows category ${slug}, which the registry does not list`);
  for (const [id, { version, category }] of expected.blends) {
    const shown = seen.blends.get(id);
    if (shown === undefined) {
      if (seen.complete) problems.push(`${site}: Blend ${id} (${category}) is missing; the registry lists ${version}`);
    } else if (shown !== version) problems.push(`${site}: Blend ${id} shows version ${shown}; the registry lists ${version}`);
  }
  if (seen.complete) for (const id of seen.blends.keys()) if (!expected.blends.has(id)) problems.push(`${site}: shows Blend ${id}, which the registry does not list`);
  return problems;
}

const json = async (url: string) => {
  const response = await fetch(url, { headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
};

async function collectCategories(page: Page, selector: string): Promise<Map<string, number>> {
  const found = await page.$$eval(selector, (nodes) => nodes.map((n) => ({ slug: n.getAttribute("data-category") ?? "", number: n.querySelector('[data-test="category-number"]')?.textContent?.trim() ?? "" })));
  // a card with no readable number is 0: no category is numbered 0
  return new Map(found.filter((c) => c.slug !== "").map((c) => [c.slug, Number.parseInt(c.number, 10) || 0]));
}

const collectBlends = async (page: Page): Promise<Map<string, string>> =>
  new Map(await page.$$eval("[data-blend]", (nodes) => nodes.map((n) => [n.getAttribute("data-blend") ?? "", n.getAttribute("data-version") ?? ""] as [string, string])));

/** The /blends store views (the store site and acryl.dev): every category card, and every Blend card after showing them all. */
async function readStore(page: Page, base: string): Promise<Seen> {
  await page.goto(`${base}/blends`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForSelector('[data-test="taxonomy-category"]', { timeout: 30_000 });
  await page.waitForSelector('[data-test="blend-store-card"]', { timeout: 30_000 });
  for (let more = page.locator('[data-test="blend-store-more"]'); (await more.count()) > 0; more = page.locator('[data-test="blend-store-more"]')) {
    await more.first().click();
    await page.waitForTimeout(150);
  }
  return { categories: await collectCategories(page, '[data-test="taxonomy-category"]'), blends: await collectBlends(page), complete: true };
}

/** webboxes.ai: the category cards on /blends, and the Blends on the page of each category the registry puts a Blend in. */
async function readCategoryPages(page: Page, base: string, expected: Expected): Promise<Seen> {
  await page.goto(`${base}/blends`, { waitUntil: "networkidle", timeout: 60_000 });
  const categories = await collectCategories(page, 'a[data-category]');
  const blends = new Map<string, string>();
  const used = new Set([...expected.blends.values()].map((b) => b.category));
  for (const [slug, { name }] of expected.categories) {
    if (!used.has(name)) continue;
    await page.goto(`${base}/blends/c/${slug}`, { waitUntil: "networkidle", timeout: 60_000 });
    for (const [id, version] of await collectBlends(page)) blends.set(id, version);
  }
  return { categories, blends, complete: true };
}

async function look(expected: Expected, channel: string | undefined): Promise<string[]> {
  const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  const problems: string[] = [];
  try {
    for (const site of SITES) {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      try {
        const seen = site.kind === "spa" ? await readStore(page, site.base) : await readCategoryPages(page, site.base, expected);
        problems.push(...compare(site.name, expected, seen));
      } catch (cause) {
        problems.push(`${site.name}: could not be read (${cause instanceof Error ? cause.message.split("\n")[0] : String(cause)})`);
      } finally {
        await page.context().close();
      }
    }
  } finally {
    await browser.close();
  }
  return problems;
}

async function expectedNow(pretend: boolean): Promise<{ expected: Expected; problems: string[] }> {
  const [catalog, placement] = await Promise.all([json(`${REGISTRY}/catalog.json`), json(`${REGISTRY}/placement.json`)]);
  const expected = expectedFrom(catalog);
  if (expected.blends.size === 0) throw new Error("the registry lists no placed Blend: nothing to compare against");
  // a Blend the registry "lists" that no site has ever shown: the run must fail on every site
  if (pretend) expected.blends.set("drift.test-extra-blend", { version: "9.9.9", category: "AI" });
  return { expected, problems: registryProblems(catalog, placement) };
}

if (import.meta.main) {
  const pretend = process.argv.includes("--pretend-extra-blend");
  const pauseMinutes = Number(process.env.DRIFT_RECHECK_MINUTES ?? "11");
  const channel = process.env.DRIFT_BROWSER_CHANNEL || undefined;
  let { expected, problems: registry } = await expectedNow(pretend);
  let problems = [...registry, ...(await look(expected, channel))];
  if (problems.length > 0 && pauseMinutes > 0) {
    console.log(`first look: ${problems.length} difference(s); looking again in ${pauseMinutes} minutes (a site may still be catching up with a fresh registry)`);
    await new Promise((done) => setTimeout(done, pauseMinutes * 60_000));
    ({ expected, problems: registry } = await expectedNow(pretend));
    problems = [...registry, ...(await look(expected, channel))];
  }
  const summary = problems.length === 0
    ? `Blends drift check: all ${SITES.length} sites match the registry (${expected.blends.size} Blends, ${expected.categories.size} categories).`
    : `Blends drift check FAILED: ${problems.length} difference(s) between the registry and the sites.\n\n${problems.map((p) => `- ${p}`).join("\n")}\n\nFix: the registry (https://github.com/acrylblends/acrylblends.github.io) is the one source; a site that differs is not following it. Do not edit a site's list by hand.`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await Bun.write(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  process.exit(problems.length === 0 ? 0 : 1);
}
