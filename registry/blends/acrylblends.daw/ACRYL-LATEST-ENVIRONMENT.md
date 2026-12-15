# ACRYLDAW: moving to the current ACRYL environment

Written 2026-12-15 for the agent working in this folder. Paths prefixed `acryl:` are in the ACRYL repository (`acryldev/acryl`, `origin/main` on 2026-12-15); paths with no prefix, and `this folder`, are in `13-acryl-daw`. Package versions are the ones installed here or published on npm on that date.

Short version: this app is already on `@acryldev/blends@1.7.52`, but its `blend.yaml` and `plugins/` still carry the old **agent template** (its own `agent`, `tools`, `agent-panel`, `tasks`, `model`, `builder`, ...). The old right-hand "Agent" panel with the `<select>`, the x, the textarea "What should the app do?" and Send/Stop is `plugins/agent-panel/client/main.ts:267-280` (this folder). The current environment is the ACRYL frame already installed in `node_modules`: `@acryldev/blends-frame@0.5.1` draws the side panels and the DSH frame chat (the same chat ACRYL IDE uses), and the app gives the agent tools by registering `defineTool` tools on DSH's `tools` registry. The frame packages need no version bump. Remove the old agent stack, rewrite `daw-tools` to `defineTool`, regenerate the frame rows, and run `npm run dev` (the frame), not `npm start` or `dev.sh`.

## 1. What this folder has now, and why it looks old

- **Versions are current, not old.** `package.json:31-47` (this folder) asks for `@acryldev/blends ^1.7.52`, `@acryldev/blends-frame ^0.5.1`, `@acryldev/app-shell ^0.3.0`, `@acryldev/app-context ^0.2.5`, `@acryldev/system-prompt ^0.3.1`, `@acryldev/web ^0.3.2` and the rest of the frame set. `node_modules/@acryldev/blends/package.json` and `package-lock.json` resolve `@acryldev/blends@1.7.52`, `@acryldev/blends-frame@0.5.1` and `@acryldev/app-shell@0.3.0`; those are the current published versions (`acryl:framework/frame/packages.json:27-90`, npm view on 2026-12-15). `@acryldev/blends@1.7.52` only keeps an app's existing DSH profile name during an upgrade (`acryl:framework/docs/release-notes/blends-1.7.52.md:3-6`). It is not the old panel's cause.
- **The old panel comes from the agent template's own plugin, copied into this folder.** The copied plugin is `plugins/agent-panel/`; its README names it `@acryldev/agent-panel` (`plugins/agent-panel/README.md:1-3`) and `plugins/library.json:4` lists it as a library copy. Its client builds the exact old UI: the "Ask the agent" button and a `<section>` with `<strong>Agent</strong>`, `<select aria-label="Agent">` filled from `session.drivers`, the close `x`, a textarea with placeholder `What should the app do?`, and the `Send` and `Stop` buttons (`plugins/agent-panel/client/main.ts:267-280`). The host half (this folder `plugins/agent-panel/index.ts:49-53, 95-102`) injects `agent`, `extensions` and `appInstance`, appends `/api/agent-panel/panel.js` to every HTML page and serves `/api/agent-panel/*`.
- **It is mounted by the old template's rows.** `blend.yaml:26-42` mounts `tasks`, `model`, `tools`, `memory` and `agent`; `blend.yaml:52-55` mounts `state` and `sandbox`; `blend.yaml:60-61` mounts `builder`; `blend.yaml:64-65` mounts `save`; `blend.yaml:66-68` mounts `agent-panel`. `src/app.ts:6-8, 21, 24-27` imports those old plugins and `src/app.ts:31-49` puts them in `registry` (`tasks`, `model`, `tools`, `memory`, `agent`, `builder`, `save`, `sandbox`, `acryl-state`, `agent-panel`). `src/main.ts:4, 15-16` reads the old `ACRYLBLENDS_MODEL_*` / `model.json` model for that old agent. `src/routes.ts:2-6, 99-133` mounts the old `/ask`, `/tasks*` and `/extensions*` routes behind `ctx.inject(['agent', 'extensions', 'tasks'])`.
- **That is the `agent` template, which the framework keeps only for old apps.** The current agent template has the same rows (`acryl:framework/packages/cli/templates/agent/blend.yaml:23-61`), and the project plan records that its panel is frozen and replaced by the frame for every app; nothing more is built on it (`acryl:framework/docs/plans/ide-port.md:11`, `acryl:framework/docs/plans/ide-port-status.md:19, 32, 48`). The clean current template is `blank`: its rows are only `router`, `home`, `routes`, `extensions`, `plugin-share`, `server`, `acryl-door` (`acryl:framework/packages/cli/templates/blank/blend.yaml:15-37`), and its library copies list has no `agent`, `agent-panel`, `builder`, `openai`, `sandbox`, `state` or `tasks` (`acryl:framework/packages/cli/templates/blank/template.json:1-14`).
- **Why you see the panel in daily use.** The quick start and the launcher use standalone modes with no ACRYL frame: `npm start` runs `src/main.ts` (`package.json:18`), README says `npm start` (`README.md:24-29`), and `dev.sh:32-39` starts the Python backend plus the Vite dev server on port 5173. In those modes `blend.yaml` mounts `agent-panel` and the panel is shown on the page. Inside the frame it hides itself in Build view and appears only in Preview as a production Assistant (`plugins/agent-panel/client/frame.ts:43-50`), which is why the current frame already has its own chat instead. `npm run dev` is the frame command (`package.json:19` runs `scripts/ide-host.mjs`).
- **The frame itself is already installed and current.** `cordis.patch.yml:21-48` already mounts `@acryldev/web` (`acryl-web-service`), `@acryldev/app-shell`, `@acryldev/blends-frame` (with `appPage: /app`), `@acryldev/app-context`, `@acryldev/support`, `@acryldev/sign-in` and the rest; this matches `acryl:framework/packages/cli/src/ide-profile.ts:59-93` and `99-101`. `scripts/ide-host.mjs` (this folder) is the current 1.7.52 launcher: its `DRIVER_ROWS` (`66-126`), `clientRows` (`152-308`) and `acryl-blends` agent preset (`309-383`) match `acryl:framework/packages/cli/src/ide-profile.ts:169-244, 252-322, 338-393`. What is missing is not the frame; it is removing the old app-side agent stack.
- **One stale part: the copied framework plugins in `plugins/`.** The installed library is `@acryldev/blends@1.7.52`, but several copies in this folder's `plugins/` differ from that package's library copies (for example `plugins/door/src/host/http.ts`, `plugins/node-server/src/adapter/conninfo.ts`, `plugins/page/src/index.ts`, `plugins/web-server/src/index.ts`, `plugins/extensions/index.ts`, `plugins/plugin-share/index.ts`, `plugins/state/src/service.ts` compared with `node_modules/@acryldev/blends/plugins/...`). `node_modules/.bin/acrylblends upgrade --dry-run --diff` shows them. Note: `npm run upgrade` (`package.json:24`) is the old Blueprint lineage upgrade (`plugins/manifest/upgrade-cli.ts:1-6`), not the library upgrade; use `node_modules/.bin/acrylblends upgrade`.

## 2. The current environment: what replaces it

### The frame, the side panels and the chat

- `@acryldev/blends-frame@0.5.1` owns the page's `root` slot and draws the workbench: top bar (left toggle, app name/version, Build/Preview, Settings, right toggle), left panel (branches, chats, versions), center app canvas at `/app`, and right panel with the agents as tabs and the chat's History (`acryl:plugins/blends-frame/README.md:1-13`; `acryl:plugins/blends-frame/src/client/BlendsFrame.tsx:1-5, 251-329`; `acryl:plugins/blends-frame/src/client/RightPanel.tsx:1-5, 109`). It owns `root` instead of the IDE workbench `@acryldev/workspace`, never beside it (`acryl:plugins/blends-frame/README.md:28-30`; root registration `acryl:plugins/blends-frame/src/client/index.ts:606-662`). `cordis.patch.yml:29-32` already mounts it with `appPage: /app`.
- The right panel is the IDE chat: tabs for Chat (DSH conversation), Claude Code, Codex and Pi (real PTYs), Terminal, Files, Git and DSH's right sidebar as the Panel tab (`acryl:plugins/blends-frame/README.md:5-10, 44-47`; `acryl:plugins/blends-frame/src/client/RightPanel.tsx:1-4`). The chat is DSH's own conversation UI and session engine, composed by the frame's launcher: host rows `DRIVER_ROWS` (sessions, agent-loop, tools, system-prompt, commands, jobs, subprocess, workspace-changes, ui state rows) and client rows `CLIENT_ROWS` (`ui-conversation`, `ui-chat`, `ui-tool`, `ui-approval`, `ui-model-selection`, `ui-permission`, `ui-agent-preset`, `ui-plan`, `ui-deliverables`, ...) (`acryl:framework/packages/cli/src/ide-profile.ts:169-244, 338-393`; this folder `scripts/ide-host.mjs:66-126, 152-308`). The chat model is connected in **Settings > Models** once (`acryl:plugins/blends-frame/README.md:12-13`); `ACRYLBLENDS_MODEL_*` and `.acryl`'s `model.json` belong to the old agent and are not used by it. The agent preset is `acryl-blends` (shell, file tools, jobs, skills, plan mode, compaction, user questions) (`acryl:framework/packages/cli/src/ide-profile.ts:247-322`; this folder `scripts/ide-host.mjs:309-383`).
- Do not add a second agent column inside the Vue page. The frame already has the collapsible right panel. If DAW later becomes a native React client surface instead of a page in the canvas, `@acryldev/app-shell@0.3.0` provides the three-column shell: `applyAdvancedShell` claims `root` and the `desktop.main` / `desktop.sidebar` slots (`acryl:plugins/app-shell/src/client/advanced-shell.ts:44-98`; `acryl:plugins/app-shell/README.md:1-46`; `acryl:plugins/app-shell/src/client/AdvancedFrame.tsx:91-160`; slot contract `acryl:plugins/app-shell/src/client/contracts.ts:4-8, 48-54`). For that case `AgentPanel` from `@acryldev/app-shell/client` is the right column: it collapses to a 44 px rail and opens again, keeps the conversation mounted while collapsed, and remembers the state per `storageKey` (`acryl:plugins/app-shell/src/client/AgentPanel.tsx:13-86`; export `acryl:plugins/app-shell/src/client/index.ts:50`; test `acryl:plugins/app-shell/tests/agent-panel.spec.tsx:8-25`). Use it with `renderConversation` from `DesktopMainOwnerProps`; do not mix it with `blends-frame` on the same page, because `root` is a single slot.

### The element picker

- **In the frame, for the app page: the built-in Select control.** The Select button in the frame bar turns clicks on the app canvas into picks: it outlines the element under the pointer, captures the click, and Escape cancels (`acryl:plugins/blends-frame/src/client/canvas/picker.ts:1-122`; `acryl:plugins/blends-frame/src/client/canvas/AppCanvas.tsx:6, 10-48`; button `acryl:plugins/blends-frame/src/client/BlendsFrame.tsx:289-301`). The picked element's label, page and CSS selector become the "Selected: ..." chip at the left of the chat composer; the send gesture hands them to the Host as context on the next message (`acryl:plugins/blends-frame/README.md:7-9`; `acryl:plugins/blends-frame/src/client/SelectionChip.tsx:1-6, 91-107`; `acryl:plugins/blends-frame/src/client/selection.ts:1-15`; `acryl:plugins/blends-frame/src/client/index.ts:555-594`; Host context `acryl:plugins/blends-frame/src/selection-context.ts:1-11, 61-79`). This works on the DAW page in the frame with no code change.
- **In ACRYL IDE and on the frame itself: `@acryldev/mount-anchors@0.1.0`.** It registers Cmd/Ctrl+Shift+. (`Period` + `primary`, `shift`) on every surface, in page, editable and terminal regions (`acryl:plugins/mount-anchors/src/client/index.ts:17-41`), and mounts a standalone overlay on `document.body`; its host side is a no-op (`acryl:plugins/mount-anchors/src/client/index.ts:51-70`; `acryl:plugins/mount-anchors/src/index.ts:1-14`). It resolves ACRYL's own UI elements to Cordis slots and source files (`acryl:plugins/mount-anchors/package.json:2-4`; README `acryl:plugins/mount-anchors/README.md:1-5`). It is not in the default Blends frame row list (`acryl:framework/packages/cli/src/ide-profile.ts:59-93`), so it must be added as a dependency and a row (step 4). Use the frame's Select for the DAW canvas; use mount-anchors for ACRYL's own UI.

### How the agent drives the app and its tools

- **The door is already in the frame.** `cordis.patch.yml:5-9` mounts `acryl-door` with `hostIndex: false` and `appBase: /app`, the generated config from `acryl:framework/packages/cli/src/ide-profile.ts:820-831`. The door injects its page script into the app canvas page, keeps a same-origin channel to it, and, when DSH's `tools` registry is up, registers every door verb there as `door_<verb>`: `door_look`, `door_act`, `door_frame`, `door_plugin_add`, ... (`acryl:plugins/door/src/index.ts:302-310`; `acryl:plugins/door/src/host/chat-tools.ts:45-75`; verb list `acryl:plugins/door/src/host/verbs.ts:10-12, 34-91, 169-170`). `door_act` covers click, type, select, press, scroll, wait, reload and navigate (`acryl:plugins/door/src/host/verbs.ts:53-77`); `door_frame` opens, closes or toggles the left/right panels, opens Settings, and switches Build/Preview (`acryl:plugins/door/src/host/verbs.ts:79-91`; `acryl:plugins/blends-frame/src/client/frame-control.ts:52-99`). The CLI is `.acryl/bin/acryl look | act | frame | ...` (`acryl:plugins/door/README.md:20-58, 65-82`). Once the old agent-panel and old `tools` row are gone, DSH's `tools` is the host registry and the door registers its tools there automatically; no extra row or code is needed for door tools.
- **App tools use DSH's `tools` registry and `defineTool`.** A plugin injects `tools` and registers a definition from `@deepseek-ai/dsh-tools` (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:1-24`; verified examples `acryl:plugins/plugin-context/example-plugins/packages/tool-basic/index.js:8-24` and `acryl:examples/acryl-organizer/index.js:8-57`). Arguments are validated from a small per-property DSL (`parameters: { id: { type: 'integer', required: true } }`), `execute(args, exec)` returns one JSON-serializable value matching `output.schema`, and `output.render` gives the text the model reads; registration is an effect and disappears with the plugin (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:20-24`; `acryl:framework/packages/cli/src/ide-profile.ts:205` puts DSH `tools` in the frame host; this folder has `@deepseek-ai/dsh-tools@0.2.0-rc.2` installed from the frame's DSH `0.2.0-rc.2` pin, `acryl:framework/frame/packages.json:4`). `@acryldev/app-context@0.2.5` also exposes `acrylTools` as a thin port over that same `tools` registry for ACRYL-style plugins (`acryl:plugins/app-context/src/acryl-tools.ts:1-32`; `acryl:plugins/app-context/src/index.ts:68-71`).
- **`@acryldev/agent-control@0.1.2` is the ACRYL IDE capability.** It registers `ui_snapshot`, `ui_click`, `ui_type`, `ui_select`, `ui_press`, `ui_scroll` and `ui_wait` on that tools port (`acryl:plugins/agent-control/src/host/tools.ts:1-4, 17-34, 161-254`), adds the "Agent is driving" indicator with Stop and Escape kill switch (`acryl:plugins/agent-control/src/client/index.ts:36-92`; `acryl:plugins/agent-control/src/client/Indicator.tsx:16-45`), asks the user before every mutating call by default, and has an optional loopback, secret-gated JSON/MCP gateway for outside agents (`acryl:plugins/agent-control/src/index.ts:47-110`; config defaults `acryl:plugins/agent-control/src/host/config.ts:5-39`; gateway routes `acryl:plugins/agent-control/src/tools-contract.ts:1-34`). Its page driver works on the document it runs in (`acryl:plugins/door/src/page/driver/driver.ts:1-6, 70-79`), and `collect` walks element children of that document (`acryl:plugins/door/src/page/driver/snapshot.ts:35-68`), not an iframe's contents. In the Blends frame that document is the frame page, so the DAW page in the canvas is driven by the door; agent-control's `ui_*` tools drive the frame window and add the approval indicator. Its row is optional but recommended to match ACRYL IDE (step 4).

## 3. Remove the old agent template stack

### 3a. `blend.yaml`

Remove the old rows: `tasks`, `model`, `tools`, `memory`, `agent`, `state`, `builder`, `save`, `agent-panel` (`blend.yaml:26-42, 52-53, 60-61, 64-68`). Remove the parameters only they used (`steps`, `taskStore`, `approval`; keep `hostname`). Keep `sandbox`: it is not only the old agent template's row; `extensions` requires the `sandbox` library plugin (`acryl:plugins/extensions/plugin.json:5` requires `sandbox`; `acryl:plugins/extensions/index.ts:31` imports `@acryldev/sandbox`, rewritten to the copied `plugins/sandbox` when copied), and its row gives the `sandbox` service that tool packages generated by `extensions` inject (`acryl:plugins/extensions/index.ts:510-564`). Keep the DAW rows and the frame-era app rows. The target row set is:

```yaml
  rows:
    - id: router
      name: acryl-router
    - id: home
      name: home
    - id: sandbox
      name: sandbox
    - id: daw-backend
      name: daw-backend
    - id: extensions
      name: extensions
    - id: plugin-share
      name: plugin-share
    - id: daw-tools
      name: daw-tools
    - id: routes
      name: routes
    - id: server
      name: acryl-node-server
      config:
        hostname: "{{parameters.hostname}}"
    - id: acryl-door
      name: acryl-door
    - id: daw
      name: daw
```

`daw` stays last: its `/api/*` is a catch-all and must come after every row that answers under `/api` (this folder `blend.yaml:82-84`). The shape matches the blank template's rows (`acryl:framework/packages/cli/templates/blank/blend.yaml:15-37`) plus `sandbox` (which the blank template's `extensions` requires and copies; `acryl:framework/packages/cli/templates/blank/template.json:1-14` lists `extensions` and `acryl:plugins/extensions/plugin.json:5` requires `sandbox`) and DAW's own `daw-backend`, `daw-tools`, `routes` and `daw`.

### 3b. Plugins and library list

Delete the old copied plugins this app no longer uses: `plugins/agent`, `plugins/agent-panel`, `plugins/builder`, `plugins/drivers`, `plugins/openai`, `plugins/state`, `plugins/tasks`. Remove their names from `plugins/library.json` (this folder `plugins/library.json:2-20`). Keep `plugins/sandbox` (required by `extensions`; `acryl:plugins/extensions/plugin.json:5`), `plugins/save` (for the `npm run save` / `share` CLI scripts at `package.json:16-17`; blank template keeps it in its library list with no row, `acryl:framework/packages/cli/templates/blank/template.json:2-14`), and keep `router`, `node-server`, `page`, `web-server`, `home`, `extensions`, `plugin-share`, `door`, `manifest`. Do not delete `plugins/daw`, `plugins/daw-backend` or `plugins/daw-tools`: they are the app.

### 3c. `src/app.ts`, `src/main.ts`, `src/routes.ts`, `src/door.ts`

- `src/app.ts`: reduce it to the blank template's composition (`acryl:framework/packages/cli/templates/blank/src/app.ts:1-160`). Remove the imports of the old plugins (`src/app.ts:6-8, 21, 24-27`), the `tasks/model/tools/memory/agent/builder/save/sandbox/state/agent-panel` entries in `registry` (`src/app.ts:31-49`), the old Assistant and model block (`src/app.ts:89-100, 136-192`), the old `agent`/`builder`/`save` config branches (`src/app.ts:203-260`), and the `model` option in `createApp` (`src/app.ts:274-294`). Keep `composeInto` exported: the generated `frame/app-plugins.mjs` imports it (`frame/app-plugins.mjs:4, 37`). Add `src/door.ts` with `doorEnabled()` exactly as `acryl:framework/packages/cli/templates/blank/src/door.ts:1-8` shows, and use it in `composeInto` as the blank template does (`acryl:framework/packages/cli/templates/blank/src/app.ts:108-113`). The new registry is `'acryl-router'`, `'acryl-node-server'`, `'acryl-door'`, `home`, `extensions`, `'plugin-share'`, `routes`.
- `src/main.ts`: use the blank template's 20 lines (`acryl:framework/packages/cli/templates/blank/src/main.ts:1-20`). Drop the `plugins/openai` import and the `ACRYLBLENDS_MODEL_*` / `model.json` reading (`src/main.ts:4, 15-16`); the frame chat gets its model in Settings > Models.
- `src/routes.ts`: keep the app pages and `/health`, `/settings`, `/appearance.js` and the prefix mount (`src/routes.ts:61-95`); remove the old `ctx.inject(['agent', 'extensions', 'tasks'], ...)` block with `/ask`, `/tasks`, `/tasks/cancel`, `/extensions`, `/extensions/approve`, `/extensions/deny` (`src/routes.ts:96-133`) and its type imports (`src/routes.ts:2-6`). The blank template's routes show the current shape (`acryl:framework/packages/cli/templates/blank/src/routes.ts:53-79`). Settings > Plugins in the frame replaces the old `/extensions` page.
- `plugins/daw/index.ts:94-101`: the `prefixBootstrap` list of host paths that must not get `/app` prefixed currently names `/api/state/`, `/api/agent-panel/`, `/api/acryl-door/`, `/api/tasks`, `/api/extensions`. Keep `/api/acryl-door/` (the door page script and channel must stay at the host root); drop `/api/agent-panel/` (the panel is gone) and the old state/tasks/extensions entries.

### 3d. `cordis.yml` and `cordis.patch.yml`

- `cordis.yml` is `[]` (this folder `cordis.yml:1`) and stays `[]`: it is the empty root entry list the launcher boots from (`scripts/ide-host.mjs:439`). Do not put app rows or frame rows there.
- `cordis.patch.yml` is the frame layer, generated by acrylblends from the installed tool (`acryl:framework/packages/cli/src/ide-profile.ts:797-888, 934, 992-1001`). Its frame rows (`cordis.patch.yml:21-48`) already match the current `FRAME_PACKAGES` (`acryl:framework/packages/cli/src/ide-profile.ts:59-93`) and `FRAME_PLUGINS` (`99-101`). The one line that must change is the `app-plugins` row's `isolate` map (`cordis.patch.yml:12`), because it lists the services the app's old rows provided: remove `agent`, `memory`, `model`, `state`, `tasks` and `tools`; keep `sandbox` (it stays a row and must stay isolated from the frame host's own DSH `sandbox` row, `acryl:framework/packages/cli/src/ide-profile.ts:216`). The target value is:
  `isolate: {"extensions":true,"home":true,"sandbox":true}`
  (the services the remaining app rows, `extensions`, `home` and `sandbox`, provide; `acryl:framework/packages/cli/src/frame-rows.ts:33-37, 114-142, 155-174` derives this list from the app's rows and sources). `node_modules/.bin/acrylblends upgrade` regenerates this line, `frame/app-plugins.mjs` and the other generated files; run it after the row and folder changes (with `--dry-run` first). If the upgrade refuses because you edited `src/app.ts`, `src/main.ts` or `src/routes.ts`, do not use `--force` over your app files; run the upgrade for the library plugins only (for example `node_modules/.bin/acrylblends upgrade door node-server page web-server extensions plugin-share sandbox`) and update the generated `isolate` line by hand as above.
- Removing `"tools": true` from `isolate` matters: the app's subtree must see the host's DSH `tools` service, so `daw-tools` can register its tools in the frame chat. With the old entry still there, the app subtree has its own isolated `tools` binding and does not get the host registry (`acryl:framework/packages/cli/src/frame-rows.ts:39-43, 50-52`; `acryl:framework/packages/cli/test/frame-rows.test.ts:103-123`).

## 4. Rows to add for the full ACRYL IDE tooling (optional, recommended)

The frame's chat and side panels need no new row. To also get ACRYL IDE's agent-control tools and the mount-anchor inspector in the frame:

1. Install the two published packages (versions current on 2026-12-15):

   ```
   npm install @acryldev/agent-control@0.1.2 @acryldev/mount-anchors@0.1.0
   ```

   `@acryldev/agent-control@0.1.2` and `@acryldev/mount-anchors@0.1.0` are published (`acryl:plugins/agent-control/package.json:2-3`; `acryl:plugins/mount-anchors/package.json:2-3`). Agent-control declares dependencies `@acryldev/ui@0.4.0`, `@acryldev/blends@^1.7.35`, `@acryldev/control@0.3.1`, `@acryldev/loopback-http@0.2.1`; mount-anchors declares `@acryldev/ui@0.4.0`. npm may install a nested `@acryldev/ui@0.4.0` next to the frame's `@acryldev/ui@0.5.0` (`acryl:framework/frame/packages.json:28-30`).

2. Add the rows inside the `- insert:` list of `cordis.patch.yml` (before the `- id: connection` entry at line 49). Example, exposing the DAW tools to outside agents (Claude Code / Codex workers) through agent-control's MCP gateway:

   ```yaml
       - id: acryl-agent-control
         name: '@acryldev/agent-control'
         config:
           online: true
           tools:
             expose:
               - daw_status
               - daw_projects
               - daw_project
               - daw_create_project
               - daw_rename_project
               - daw_tracks
               - daw_jobs
               - daw_generate
               - daw_sketch
               - daw_set_tempo
               - daw_open_editor
       - id: acryl-mount-anchors
         name: '@acryldev/mount-anchors'
   ```

   The `tools.expose` list is the gateway allowlist and replaces the default list of extension tools; omit `tools` to keep the defaults, or include both DAW tool names and the defaults you want (`acryl:plugins/agent-control/src/tools-contract.ts:10-34`; `acryl:plugins/agent-control/src/host/config.ts:21-25, 59-68`). `online: true` turns on the loopback, secret-gated `/api/acryl-agent-control/online/tools` and `/mcp` routes; it is off by default (`acryl:plugins/agent-control/src/host/config.ts:13-18, 29-39`; `acryl:plugins/agent-control/src/index.ts:81-92`). ACRYL's own surfaces insert `acryl-agent-control` with `config: { online: true }` (`acryl:plugins/coding-capabilities/src/index.ts:230-237`).

   `cordis.patch.yml` says it is generated (`cordis.patch.yml:1`), and `acrylblends upgrade` rewrites generated files (`acryl:framework/packages/cli/src/upgrade.ts:193-197`); re-add these two rows after an upgrade, or keep them as an app-owned patch step.

## 5. Rewrite `daw-tools` with `defineTool` and add DAW action tools

This folder's `plugins/daw-tools/index.ts` registers the old framework agent's `Tool` shape (`description`, `parameters`, `run`) as `ctx.tools.register(name, tool)` (`plugins/daw-tools/index.ts:9-11, 290-314`; old `Tool` shape `plugins/agent/tools.ts:9-16`; old registry `plugins/agent/tools.ts:18-28`). With the old `tools` row removed, DSH's registry takes `defineTool` definitions instead (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:3-24`; verified examples `acryl:plugins/plugin-context/example-plugins/packages/tool-basic/index.js:8-24`; `acryl:examples/acryl-organizer/index.js:8-57`).

Convert the existing nine tools (`daw_status`, `daw_projects`, `daw_project`, `daw_create_project`, `daw_rename_project`, `daw_tracks`, `daw_jobs`, `daw_generate`, `daw_sketch`):

- `parameters` becomes a per-property map (`{ id: { type: 'integer', required: true, description: '...' } }`), not the old JSON Schema `OBJECT(...)` wrapper. The DSL has no `minimum`/`maximum`; validate ranges in `execute` (`@deepseek-ai/dsh-tools@0.2.0-rc.2`).
- `run(input)` becomes `async execute(args, exec)`, and `exec.signal` is passed to `dawJson(..., { signal: exec.signal })` and `fetch(..., { signal: exec.signal })` (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:20-23`; `plugins/daw/api.ts:48-69` accepts `signal`).
- Return a string with `output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] }` (the pattern used in `acryl:plugins/app-context/src/snapshot-tools.ts:25-66` and `acryl:examples/acryl-organizer/index.js:15-33`). Throw for a failure; DSH turns a throw into a tool error (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:20-22`).
- Keep the plugin's name `daw-tools`, inject `['tools']`, and keep registration inside `ctx.effect` so it unregisters when the plugin unloads (`acryl:plugins/plugin-context/docs/extending/tool-plugin.md:22-23`; `acryl:examples/acryl-organizer/index.js:57`).

Working shape for the new `plugins/daw-tools/index.ts`:

```ts
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { apiBase, dawJson, engineUp } from '../daw/api.ts'
import { sketch, type SketchInput } from './sketch.ts'

export const name = 'daw-tools'
export const inject = ['tools']

const output = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

async function callEngine(
  run: (url: string, signal: AbortSignal) => Promise<unknown>,
  signal: AbortSignal,
): Promise<string> {
  const url = apiBase()
  if (!(await engineUp(url))) {
    return JSON.stringify({
      error: 'The ACRYLDAW engine is not running.',
      hint: 'Start it with backend/run.sh or npm start, which starts it when backend/.venv exists.',
    })
  }
  return JSON.stringify(await run(url, signal))
}

export function apply(ctx: Context): void {
  const tools = [
    defineTool({
      name: 'daw_status',
      description: 'The studio at a glance: engine up or not, engines installed and ready, GPU and RAM, queue counts.',
      parameters: {},
      output,
      async execute(_args, exec) {
        return callEngine(async (url) => {
          const [engines, resources, jobs] = await Promise.all([
            dawJson<{ engines: Record<string, { ready?: boolean; status?: string; on_disk?: number }> }>(url, '/api/engines', { signal: exec.signal }),
            dawJson<{ ram?: { total?: number } | null; vram?: { total?: number; used?: number; name?: string } | null }>(url, '/api/system/resources', { signal: exec.signal }),
            dawJson<{ jobs: Array<{ status: string }> }>(url, '/api/jobs', { signal: exec.signal }),
          ])
          const counts: Record<string, number> = {}
          for (const job of jobs.jobs) counts[job.status] = (counts[job.status] ?? 0) + 1
          return {
            engine: { up: true, url },
            engines: Object.fromEntries(
              Object.entries(engines.engines).map(([name, state]) => [name, { ready: state.ready ?? false, status: state.status ?? 'stopped' }]),
            ),
            gpu: resources.vram ? { name: resources.vram.name, totalMb: resources.vram.total === undefined ? null : Math.round(resources.vram.total / 1048576), usedMb: resources.vram.used === undefined ? null : Math.round(resources.vram.used / 1048576) } : null,
            ramTotalMb: resources.ram?.total === undefined ? null : Math.round(resources.ram.total / 1048576),
            jobs: counts,
          }
        }, exec.signal)
      },
    }),
    // Existing daw_projects, daw_project, daw_create_project, daw_rename_project, daw_tracks,
    // daw_jobs, daw_generate and daw_sketch follow the same pattern. Keep their descriptions and
    // engine calls; turn each old `parameters: OBJECT({...}, [...])` into the per-property map.
  ]
  for (const tool of tools) ctx.effect(() => ctx.tools.register(tool), `daw-tools: ${tool.name}`)
}
```

Add write and action tools the old plugin did not have. The backend already supports updating a project's data, and the editor keeps its tempo in that data:

- Project update: `GET /api/projects/{id}` and `PUT /api/projects/{id}` with `name` and/or `data` (`backend/app/api/routes_projects.py:41-54`). The `bpm` field is part of the project data the editor reads and writes (`frontend/src/audio/timelineTypes.ts:43`; `frontend/src/views/editor/EditorPage.vue:1320-1329`).
- `daw_set_tempo`:

```ts
defineTool({
  name: 'daw_set_tempo',
  description: 'Set the tempo of a timeline project (bpm 40 to 240) and save it to the studio engine.',
  parameters: {
    project: { type: 'integer', required: true, description: 'Project id from daw_projects or daw_create_project.' },
    bpm: { type: 'integer', required: true, description: 'Tempo in beats per minute, 40 to 240.' },
  },
  output,
  async execute(args, exec) {
    const bpm = Number(args.bpm)
    if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240) throw new Error('bpm must be an integer from 40 to 240')
    return callEngine(async (url) => {
      const current = await dawJson<{ id: number; name: string; data: Record<string, unknown> }>(url, `/api/projects/${args.project}`, { signal: exec.signal })
      const saved = await dawJson<{ id: number; name: string; data: unknown }>(url, `/api/projects/${args.project}`, {
        method: 'PUT',
        body: { data: { ...current.data, bpm } },
        signal: exec.signal,
      })
      return { id: saved.id, name: saved.name, bpm, open: `/editor/${saved.id}` }
    }, exec.signal)
  },
})
```

- `daw_open_editor`: the frame's door has the `act` verb with `op: 'navigate'` and a `path` (`acryl:plugins/door/src/host/verbs.ts:53-77`), and the door service is provided on the context (`acryl:plugins/door/src/index.ts:311-313`). A tool can ask the door to open the editor path, with a fallback to returning the path when no page is open:

```ts
defineTool({
  name: 'daw_open_editor',
  description: 'Open a timeline project in the studio editor in the open app page.',
  parameters: { project: { type: 'integer', required: true, description: 'Project id.' } },
  output,
  async execute(args, exec) {
    const path = `/editor/${args.project}`
    const door = ctx.get('door') as { run(verb: string, args: unknown, signal: AbortSignal): Promise<{ text: string }> } | undefined
    if (door === undefined) return JSON.stringify({ open: path, note: `Open the app at ${path}` })
    const answer = await door.run('act', { op: 'navigate', path }, exec.signal)
    return JSON.stringify({ open: path, answer: answer.text })
  },
})
```

- **Playback is client-side.** `EditorPage.vue` plays audio in the browser (`frontend/src/views/editor/EditorPage.vue:335-345`); the transport button toggles Play/Pause (`frontend/src/views/editor/EditorPage.vue:1300-1305`) and the backend has no playback route (`backend/app/api/routes_projects.py:1-60`). Use the frame chat's door tools to press it (`door_look`, then `door_act` with `op: 'click'` and the button's ref), or have the page follow a saved project setting. Do not add a `daw_play` server endpoint that pretends to play.
- **Exposing DAW tools to outside agents:** with `@acryldev/agent-control@0.1.2` added and `online: true`, list the DAW tool names in `tools.expose` (step 4). The gateway then offers those names over the loopback MCP route `/api/acryl-agent-control/mcp` and the JSON tool route (`acryl:plugins/agent-control/src/tools-contract.ts:1-34`; `acryl:plugins/agent-control/src/index.ts:81-92`). Without that, the tools are still visible to the frame chat because they are registered in DSH's `tools` registry.

## 6. Update tests and docs

- Remove or rewrite the old agent tests: `test/agent.test.ts` (calls `/ask`, this folder `test/agent.test.ts:29-44`), `test/model.test.ts` (old model config), `test/builder.test.ts` (old builder through `/ask`; `test/builder.test.ts:18-24`).
- Update `test/daw.test.ts:85-103`: it reads `app.root.tools.list()`, the old framework registry's method. DSH's registry has `schemas()` (`acryl:plugins/door/src/host/door.ts:110-127`) and `daw-tools` is `PENDING` in a standalone `createApp` because no DSH `tools` service is mounted there (`acryl:framework/packages/cli/src/ide-profile.ts:205` is the frame host row; `acryl:plugins/plugin-context/docs/start-here/this-runtime.md:34-36` says a missing hard `inject` stays PENDING). Test the tool definitions with a small fake `tools` service in a plugin, or assert them through the frame (`npm run dev` + the checks below). Keep `test/app.test.ts` page/health tests; drop the old `/ask`, `/tasks`, `/extensions` assertions (`test/app.test.ts:118-139`) or replace them with "these routes are not mounted" if you keep them.
- Update `README.md:61-67` (old panel description), the rows table (`README.md:75-82`), and the stale `docs/screenshots/agent.png` / `docs/screenshots.json` caption after the new frame screenshot is taken.
- Run the library upgrade after the removals: `node_modules/.bin/acrylblends upgrade --dry-run --diff`, review it, then `node_modules/.bin/acrylblends upgrade` (this updates the stale copies in `plugins/`; see section 1). If it refuses on edited scaffold files, run it for the library plugins only as described in section 3d. Then `npm run lock` writes `blend.lock.json` for the new rows (`package.json:22`).

## 7. Verify

1. **Composition is active.** `npm run dev -- --check` runs `scripts/ide-host.mjs --check` and must print `every row active (...)`, `no DSH web row mounted`, and `PENDING on provider removal, active on restore, two reloads clean` (`scripts/ide-host.mjs:41, 532-571`). It fails on any pending or failed row.
2. **Type and tests.** `npm test` and `npm run check` pass (`package.json:20-21`; the verify rule is `acryl:plugins/app-context/docs/start-here/verify-before-done.md:3-9`).
3. **Run the frame, not the standalone modes.** `npm run dev` (`package.json:19`) prints the frame URL. Open it: the old "Agent" panel with the `<select>` and "What should the app do?" is gone from the DAW page; the frame shows the left panel (branches, versions), the DAW page in the center canvas, and the right panel with the agents tabs (`acryl:plugins/blends-frame/README.md:5-13`). Connect a model in Settings > Models once (`acryl:plugins/blends-frame/README.md:12-13`). In Build view the old panel's script must not appear (`plugins/agent-panel` is deleted); in Preview no old panel either.
4. **The door looks at the page and the frame.** With the frame open, `.acryl/bin/acryl look` shows the DAW page as text (`acryl:plugins/door/README.md:20-58`), and `.acryl/bin/acryl frame state` reports the left/right panels and Build/Preview state (`acryl:plugins/door/README.md:80-82`).
5. **The frame chat has the DAW tools.** In a frame chat, ask: "Call daw_status, create a project called Tempo Test, set its tempo to 128 and open its editor." Expect calls to `daw_status`, `daw_create_project`, `daw_set_tempo`, `daw_open_editor` (or `door_act` navigate), the editor at `/app/editor/<id>`, and 128 in the tempo field (`frontend/src/views/editor/EditorPage.vue:1320-1329`). Ask it to play: it uses `door_look` then `door_act` click on the Play/Listen control (`acryl:plugins/door/src/host/verbs.ts:53-77`; `frontend/src/views/editor/EditorPage.vue:1300-1305`).
6. **The picker works.** Click **Select** in the frame bar, click an element of the DAW page; the "Selected: ..." chip appears in the composer and the next message carries the page and selector (`acryl:plugins/blends-frame/src/client/canvas/picker.ts:1-122`; `acryl:plugins/blends-frame/src/client/SelectionChip.tsx:1-6`; `acryl:plugins/blends-frame/README.md:7-9`). If you added `@acryldev/mount-anchors`, Cmd/Ctrl+Shift+. toggles its overlay on the ACRYL frame (`acryl:plugins/mount-anchors/src/client/index.ts:17-41, 51-70`).
7. **Standalone production still works.** `npm start` serves the DAW page and `/health`, with no old agent panel and no `/ask` route; `daw-tools` stays PENDING there because there is no DSH `tools` service in a standalone app (this is expected; see section 6). The production page still needs no model; the frame is the development surface (`acryl:framework/packages/cli/templates/blank/src/app.ts:123-144`; `acryl:framework/packages/cli/templates/blank/src/main.ts:1-20`).

## References for the current API

- ACRYL plugin guide: `acryl:plugins/plugin-context/docs/README.md:1-60`; verified examples `acryl:plugins/plugin-context/example-plugins/README.md:1-40`.
- App plugin guide for Blends apps: `acryl:plugins/app-context/docs/README.md:1-34`, `acryl:plugins/app-context/docs/start-here/this-app.md:1-98`, `acryl:plugins/app-context/docs/extending/feature-plugin.md:1-62`.
- Tool plugin contract: `acryl:plugins/plugin-context/docs/extending/tool-plugin.md:1-24`; full cookbook `acryl:plugins/plugin-context/docs/reference/cookbook/adding-a-tool.md:1-80`.
- Frame: `acryl:plugins/blends-frame/README.md:1-59`; `@acryldev/blends-frame@0.5.1`.
- Shell and AgentPanel: `acryl:plugins/app-shell/README.md:1-50`; `acryl:plugins/app-shell/src/client/AgentPanel.tsx:1-86`; `@acryldev/app-shell@0.3.0`.
- Door: `acryl:plugins/door/README.md:1-118`; `@acryldev/door@0.1.3`.
- Agent Control: `acryl:plugins/agent-control/README.md`; `@acryldev/agent-control@0.1.2`.
- Mount anchors: `acryl:plugins/mount-anchors/README.md:1-5`; `@acryldev/mount-anchors@0.1.0`.
