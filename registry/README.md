# The Blends registry

Starting points other people published. Each entry is a folder under `blends/<id>/`, and `index.json` lists them all with the **runtime** each one is for:

| Runtime | What the entry is | How to start from it |
| --- | --- | --- |
| `acrylblends` | A whole app for the `acrylblends` framework: `blend.yaml`, `plugins/`, `src/`, `package.json`, `README.md`, and an `acryl.template.json`. | `npm create acrylblends@latest my-app -- --from <id>` |
| `acryl` | A starter for the earlier ACRYL app (a Blueprint whose rows are ACRYL plugins). It runs only inside that app, and `create-acrylblends` refuses it. **The store has none**: an entry that has this runtime is listed as `status: converting` and offered no start command. | Use an `acrylblends` entry. |

A project started from any of them is its owner's, in their own repository: the new app is private, named after its folder, and carries none of the starter's id or licence.

```bash
npm create acrylblends@latest my-notes -- --from acrylblends.notes-desktop    # npm needs the -- before the options
cd my-notes && npm install && npm run dev
```

`--registry github:owner/repo` (or a folder) reads another registry with this same layout, a team's or a workshop's.

## Publish a starter for acrylblends

Open a pull request that adds `blends/<id>/`, where `<id>` is a dotted id you own (`yourlogin.thing`). The folder is your app as it stands, without `node_modules/`, `dist/`, `data/`, and without `docs/framework/` (create adds those back):

- `blend.yaml`: `kind: Blueprint`, and in `metadata` the `id` (the same as the folder name), `name`, `version`, `license` (an SPDX id), `visibility: public`, a `category` and a one-line `description`. Your app made by `acrylblends init` has `visibility: private` and no licence; change them in the entry, not in your own app.
- `acryl.template.json`: `{ "name": "...", "description": "...", "plugins": [] }`. **This file is what marks the entry as an app for acrylblends.** `plugins` lists library plugins the app still needs (added with `npx acrylblends add`); an app that carries its `plugins/` folder lists none.
- `package.json` (its dependencies come with the starter, a desktop starter brings `electron`), `src/`, `plugins/`, `gitignore` (named without the dot), `README.md`: what it is and how to start from it.

CI refuses an entry that: is private or has no licence; lives in another folder than its id; repeats an id; has an `acryl.template.json` that is not valid or an app without `package.json` or `src/`; defines an install script (`preinstall`, `install`, `postinstall`, `prepare`, ...); holds a link, a `node_modules/` or `.git/`; is over 20 MB or 5000 files; or holds what looks like a key. It also makes the app with `create-acrylblends` (nothing is installed or run) and fails when `index.json` is not what `scripts/registry-index.ts` writes: run `bun scripts/registry-index.ts registry` after adding your folder.

## Publish from your own repository (community)

No pull request needed: keep the Blend in your own public GitHub repository and it is listed on <https://acrylblends.github.io/blends> within the hour.

- The repository has the topic `acrylblends-blend`, and optionally the address of a subcategory as a second topic (`productivity`, `games`).
- At its latest release (else its newest tag), it holds the same files as an app entry above: a `blend.yaml` with `visibility: public`, a `license`, a `description` and a `category` that is one of the categories on /blends by its address (`application`, `gaming`), an `acryl.template.json`, and a `package.json` without install scripts.
- People start from it with `npm create acrylblends@latest my-app -- --from github:you/repo#<tag>`.

The listing reads these files and never runs them. It is labelled **Community**, names you as the author, and says that we have not reviewed the code; only repositories owned by the project's organisations (`official-owners.json`) are **Official**, and a community Blend's id may not start with one of their prefixes (`acryl.`, `acrylblends.`, ...). A repository that does not pass is left out with its reason in the Pages workflow's log. `blocklist.json` removes an owner or a repository at the next sync. The list is `registry/discovered.json`, written by `scripts/sync-blends.ts` on each deploy and every hour. The same sync also reads every public repository of the `acrylblends` organization: one whose `blend.yaml` and `acryl.template.json` are on its default branch is listed as official even without the topic or a release tag (pinned to that branch's commit); the design-only repositories without a `blend.yaml` are left out.

## Starters for the earlier ACRYL app

No new ones: an entry without an `acryl.template.json` is a starter for the earlier ACRYL app, and the index marks it `status: converting` so no listing offers it. Make an acrylblends app instead (above).

## Keeping a starter private

Needs no registry at all: people start from its git repository (`npm create acrylblends@latest my-app -- --from github:you/starter`, a repository with an `acryl.template.json`). A company's own registry is this same layout in its own repository: `--registry github:company/registry`.

## The files

`index.json` is written by `scripts/registry-index.ts`: [`@acryl/blends-core`](https://github.com/acryldev/acryl/tree/main/runtime/blends-core)'s index (validation of every `blend.yaml`) plus the `runtime` of each entry. It is served as it is at <https://acrylblends.github.io/registry/index.json>.

`catalog.json` is written before every build and dev run by `scripts/build-catalog.ts`: `index.json` and `discovered.json` merged with each Blend's place in the taxonomy, plus the page, `blend.yaml` and screenshot addresses and the taxonomy itself. Both acrylblends.github.io and acryl.dev read it (this site at build time, acryl.dev live at <https://acrylblends.github.io/registry/catalog.json>); it is generated, not committed, and the build fails if either list cannot be read.
