<p align="center"><img src="assets/logo/acryldaw-logo-512.png" width="140" alt="ACRYLDAW"></p>

# ACRYLDAW

**The studio an agent can play.**

A local-first music studio that runs as an [ACRYL Blend](https://acrylblends.github.io/blends/media/music): generate songs with models on your own machine, arrange them on a timeline, mix, score, and let an agent read and drive the whole session. No cloud, no account, no upload.

![The ACRYLDAW editor: two lanes, a pad and a drum loop, on the timeline](docs/screenshots/editor.png)

## What it is

Two parts that ship together:

| | |
| --- | --- |
| **The studio** | A Vue 3 interface served by the blend: Create, Library, Editor, Models, Notes. |
| **The engine** | A local FastAPI process (`backend/`) that keeps projects, stores audio, runs the generation queue and starts the model engines. |

The blend is the app: `blend.yaml` lists the plugins, `npm start` runs them on one port, and the studio's pages and its `/api` are served by the `daw` plugin. The engine is optional in the sense that the interface still loads without it — it says the engine is offline — and required for generating and for the project library.

## Quick start

```sh
git clone https://github.com/acrylblends/13-acryl-daw.git
cd 13-acryl-daw
npm install
npm start
```

Open the address it prints. On first run the studio starts the engine by itself when `backend/.venv` exists; to make it:

```sh
backend/run.sh          # creates backend/.venv, installs requirements, serves on 127.0.0.1:9123
```

The engine can also run on its own (`backend/run.sh`, or `prod_run.sh` which builds the interface and serves everything from the engine's port); the blend finds it at `ACRYLDAW_API` (default `http://127.0.0.1:9123`).

## Models

The engines are not bundled: each one downloads its weights from Hugging Face, on demand, and only when you ask.

* **Models and settings** (`/models`) has a page per engine with its parts, sizes and a download button; downloads run in the background and one at a time.
* **ACE-Step 1.5** — songs and instrumentals from a description, fast, covers and repaint.
* **YuE2-3B** — whole songs with vocals, and the notes they sing.
* **Stable Audio 3** — sounds, loops and fill-ins, on the GPU or the CPU (the Samples panel in the editor goes through the CPU build, so a kick does not unload the model that is loaded).
* **ACE Music V1 Flash** — songs up to ten minutes, notes, covers.
* **Demucs** — stems for any track.
* **Covers** — album art drawn locally.

A GPU is strongly recommended (CUDA or Apple Metal); the header shows what is free and what each engine is holding. Everything except generation — the editor, the mixer, the library, uploading your own audio — works without any model at all.

## The studio

* **Create** — one prompt, or lyrics and a style. Pick the engine, length, takes and tempo; the queue runs locally and the takes land in the library.
* **Library** — every track: generated, uploaded, from the editor. Favourites, collections, tags, search, trash.
* **Editor** — a multitrack timeline: cut, trim, split, duplicate and erase clips; snap, loop, tempo, warp; stems; the AI arranger writes new parts into the project; a channel strip and a master with EQ, compressor, filter, drive, chorus, delay, reverb and bitcrush; export WAV/MP3 and stems.
* **Notes** — the score YuE2 and ACE Music sing, editable, exported as MIDI or MusicXML.
* **Models and settings** — what is installed, what is downloading, downloads and deletions, the assistant's model, the interface language.

## The agent

The app is built to be driven. An agent gets:

* **tools** — `daw_status`, `daw_projects`, `daw_project`, `daw_create_project`, `daw_rename_project`, `daw_tracks`, `daw_jobs`, `daw_generate`, `daw_sketch`: read the engine, create and rename arrangements, search the library, watch the queue, submit an ACE-Step request, and write a whole arrangement from one sentence (no model needed);
* **the door** — `.acryl/bin/acryl look` and `act`, which read the open page as text and click, type and navigate it like a person;
* **the panel** — the chat beside the app (`Ask the agent`), which runs the app's own agent and can change the app while it runs.

`daw_sketch` is the writing one: “dark 8-bar intro, night train” becomes A minor at 84 BPM, `i–VI–III–VII`, three MIDI lanes — a chord pad, a bass and a melody — in a saved project the editor opens and plays. It needs no engine and no model, so it works before anything is downloaded.

A new project the agent creates opens with two lanes, a master and a tempo, so it is a real arrangement and not a blank page.

## The blend

| Row | What it does |
| --- | --- |
| `daw-backend` | Starts the Python engine when it is not answering, stops it with the app. |
| `daw` | Serves the built interface and forwards `/api/*` to the engine. |
| `daw-tools` | The agent's tools above. |
| `agent`, `tools`, `tasks`, `model`, `memory` | The agent and its run records. |
| `acryl-state`, `sandbox`, `extensions`, `builder`, `plugin-share`, `save` | Live state, installable plugins, versions. |
| `agent-panel`, `routes`, `acryl-node-server`, `acryl-door` | The chat panel, the app's routes, the server, the door. |

## Development

```sh
npm run dev        # the app in the ACRYL frame at /app (chat, panels, Settings)
npm test           # node:test, including the studio row and the agent's tools
npm run check      # tsc --noEmit
npm run lock       # record what the app is built from

cd frontend && npm run build   # rebuild the interface into frontend/dist
```

`frontend/dist` is built, not committed. The studio row serves it and says what to run when it is missing.

## License

MIT — see [LICENSE](LICENSE).
