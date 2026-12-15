# ACRYL Beat Maker

A browser drum machine you play by talking to it: four synthesized tracks (kick, snare, clap, tom), 8 or 16 steps, tempo,
ready-made styles and saved patterns. No audio files; the drum machine is the app, and it changes as the agent works.

It is an ACRYL Blend: a Cordis app whose every part is a plugin, with the ACRYL agent built in. **It opens on the
drum machine** - the instrument is the first screen, not a starter page.

![ACRYL Beat Maker: the drum machine with a pattern set](docs/screenshot.png)

## What it does

- **Four tracks**: kick, snare, clap and tom, each synthesized in the page with WebAudio (no samples, no audio files).
- **8 or 16 steps**: switch the length; going longer repeats the old steps, going shorter keeps the first ones.
- **Tempo**: 40-240 bpm, dragged live while the pattern plays.
- **Ready-made styles**: techno, house, hip-hop and breakbeat, each a 16-step pattern at its usual tempo.
- **Saved patterns**: name the current pattern, load it again, delete it.
- **Play live**: Play/Stop (Space toggles), step lights, beat ruler, keyboard and screen-reader labels on every cell.

## The agent

The ACRYL chat drives the same JSON routes the page uses, and the page picks up every change within a moment while the
pattern keeps playing. Routes under `/beatmaker`: `GET /state`, `GET /describe`; `POST /pattern`, `/style`, `/tempo`,
`/steps`, `/beats`, `/step`, `/track`, `/clear`, `/save`, `/load`, `/delete`.

For example:

- `POST /beatmaker/style` with `{"style":"techno"}` sets a 128 bpm techno beat;
- `POST /beatmaker/beats` with `{"track":"snare","beats":"2, 4"}` puts the snare on beats 2 and 4;
- `POST /beatmaker/tempo` with `{"bpm":90}` slows it down.

A refused change answers 422 with `{ "error": "..." }`.

The rules live in `plugins/beatmaker/lib/domain.js` (pure, tested); the pattern and the saved patterns live in
`beatmaker.json` in the app's home.

## Run it

```sh
npm install
npm run dev     # the ACRYL frame at its printed URL, the app under /app, the agent on the right
npm start       # the app alone, at /
npm test        # the app's tests
npm run check   # type-check
npm run lock    # rewrite blend.lock.json (the app's lock)
```

Data lives in `~/.acryl/apps/<id>/data/`. Node 22.19 or newer, no build step (TypeScript is run directly). React 18
(MIT) is served by the app from its `node_modules`.

## Licence

MIT. React 18 (MIT) draws the page; the drum sounds and the sequencer are the app's own code.
