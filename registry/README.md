# The Blends registry

Starting points people published. Each official entry is a folder under `blends/<id>/`, and `index.json` lists them all with the **runtime** each one is for:

| Runtime | What the entry is | How to start from it |
| --- | --- | --- |
| `acrylblends` | A whole app for `acrylblends`: `blend.yaml`, `plugins/`, `src/`, `package.json`, `README.md`, and an `acryl.template.json`. | `npm create acrylblends@latest my-app -- --from <id>` |
| `acryl` | A starter for the earlier ACRYL app (a Blueprint whose rows are ACRYL plugins). It runs only inside that app, and `create-acrylblends` refuses it. **The store has none**: an entry that has this runtime is listed as `status: converting` and offered no start command. | Use an `acrylblends` entry. |

A project started from any of them is its owner's, in their own repository: the new app is private, named after its folder, and carries none of the starter's id or licence.

```bash
npm create acrylblends@latest my-notes -- --from acrylblends.notes-desktop    # npm needs the -- before the options
cd my-notes && npm install && npm run dev
```

`--registry github:owner/repo` (or a folder) reads another registry with this same layout, a team's or a workshop's.

## ACRYL CORE entries

An app without the frame, chat or built-in agent, driven by the person's own coding agent, says `"edition": "core"` in its `acryl.template.json`. The index carries it as `edition`, the stores mark it ACRYL CORE, and its command ends with `--bare`. Example: `acrylblends.small-crm-core`.

## Official entries in this folder

`registry/blends/<id>/` holds the **official** starters and apps, the ones ACRYL maintains and ships. CI refuses an entry that: is private or has no licence; lives in another folder than its id; repeats an id; has an `acryl.template.json` that is not valid or an app without `package.json` or `src/`; holds a link, a `node_modules/` or `.git/`; is over 64 MB or 5000 files; or holds what looks like a key. An official entry may define an install script (`preinstall`, `install`, `postinstall`, `prepare`, ...) when its app needs one: the Control Center applies its DeepSeek Harness patch with `postinstall`. `create-acrylblends` prints the scripts an entry defines and runs nothing itself; `npm install` runs them in the app the person made. It also makes the app with `create-acrylblends` (nothing is installed or run) and fails when `index.json` is not what `scripts/registry-index.ts` writes: run `bun scripts/registry-index.ts registry` after changing an entry.

## Publish a Blend (community)

Three ways, all listed as **Community** with a link to the author's repository and tagged **Official** only when the repository belongs to one of ACRYL's organizations (`official-owners.json`):

1. **Pull request** in [acrylblends/acrylblends](https://github.com/acrylblends/acrylblends): add one file, `blends/<id>.yaml`, naming your public GitHub repository, its tag or full commit sha, and its category (and optional subcategory). CI validates the repository, ref, manifest and category; after the pull request is merged, the next hourly sync lists it, marked as a reviewed listing (its code is not audited). See that repository's README and CONTRIBUTING.md.
2. **Your own GitHub repository**: keep the Blend in a public GitHub repository with the topic `acrylblends-blend` and the package.json keywords ACRYL's Share writes (`acrylblends-blend`, `acrylblends-category-<slug>`, optionally `acrylblends-subcategory-<slug>`). At its latest release (else its newest tag), it holds `blend.yaml` with `visibility: public`, a `license`, a `description` and optionally a `category`, an `acryl.template.json`, and a `package.json` without install scripts. People start from it with `npm create acrylblends@latest my-app -- --from github:you/repo#<tag>`. Listed within the hour, automatically, with no review of its code.
3. **npm**: publish the Blend's package to npm with the keyword `acrylblends-blend` (and the placement keywords above) and a GitHub `repository` field. npm's search reads package.json keywords, so the sync finds the package through its repository and validates that GitHub repository exactly as in way 2. Listed within the hour, automatically, with no review of its code.

A community Blend's id may not start with `acryl.`, `acrylblends.`, `acryldev.` or `cordisplugins.`. A repository that does not pass is left out with its reason in the Pages workflow's log. `blocklist.json` removes an owner or a repository at the next sync. The found entries are in `registry/discovered.json`, written by `scripts/sync-blends.ts` on each deploy and every hour; it also reads every public repository of the `acrylblends` organization, one whose `blend.yaml` and `acryl.template.json` are on its default branch being listed as official even without the topic or a release tag (pinned to that branch's commit).

## Starters for the earlier ACRYL app

No new ones: an entry without an `acryl.template.json` is a starter for the earlier ACRYL app, and the index marks it `status: converting` so no listing offers it. Make an acrylblends app instead (above).

## Keeping a starter private

Needs no registry at all: people start from its git repository (`npm create acrylblends@latest my-app -- --from github:you/starter`, a repository with an `acryl.template.json`). A company's own registry is this same layout in its own repository: `--registry github:company/registry`.

## The files

`index.json` is written by `scripts/registry-index.ts`: [`@acryl/blends-core`](https://github.com/acryldev/acryl/tree/main/runtime/blends-core)'s index (validation of every `blend.yaml`) plus the `runtime` of each entry. It is served as it is at <https://acrylblends.github.io/registry/index.json>.

`catalog.json` is written before every build and dev run by `scripts/build-catalog.ts`: `index.json` and `discovered.json` merged with each Blend's place in the taxonomy, plus the page, `blend.yaml` and screenshot addresses and the taxonomy itself. Both acrylblends.github.io and acryl.dev read it (this site at build time, acryl.dev live at <https://acrylblends.github.io/registry/catalog.json>); it is generated, not committed, and the build fails if either list cannot be read.

The taxonomy in `catalog.json` and in `placement.json` (the same list, built by `src/lib/taxonomy-doc.ts`) gives every category its `number` (its place in the list: 13 Media, 23 Healthcare), its `slug`, its `page` and its `icon`: `{ "name": "heart-pulse", "nodes": [["path", { "d": "..." }], ...] }`, the shapes of a 24 by 24 outline pictogram (Lucide, ISC licence), kept in `src/lib/category-icons.json` and drawn by every site that shows the taxonomy: acrylblends.github.io, acryl.dev and webboxes.ai keep no list of categories, numbers, placements or icons of their own. A category with no icon is drawn with a neutral one. `.github/workflows/drift-check.yml` opens the three sites every hour and fails when one of them differs from these files (`scripts/check-sites.ts`).
