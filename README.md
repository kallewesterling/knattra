# Knattra

A fullscreen toy for a one- to three-year-old sitting at a laptop with an adult. Every key press
makes one gentle thing happen, and no key press should reach the rest of the computer.

**Status:** M0 done, M1 in progress. The app window, the keyboard model and both ways out work.
**The system lock (`knattra-lock`) does not exist yet, so desktop shortcuts still work.** Do not
hand the laptop to a child yet.

## Run

Needs Node 22.12 or newer. The first start downloads Electron (about 275 MB unpacked).

```
npm install
npm start
```

- **Lock and unlock:** hold Q and P for two seconds.
- **Quit:** type `vuxen`.

## Preview in a browser

```
npm run preview -- --host ADDRESS --port 8810
```

The same scene and the same two ways out, on any system with a browser. It is for looking at the
toy, not for a child: nothing is locked, Escape leaves fullscreen, and `vuxen` goes back to the
start panel.

## Test

```
npm test           # logic
npm run typecheck
npm run storm      # drives the real app: both ways out, a hung page, 100,000 random keys
```

`npm run storm` takes check names (`hold`, `hung`, `sigterm`, `storm`). With no screen, set
`KNATTRA_ELECTRON_ARGS="--ozone-platform=headless --ozone-override-screen-size=1536,960"`.
It sends keys into the app's own window, so it says nothing about desktop shortcuts. Those are
tested by hand and recorded in [docs/LEAKS.md](docs/LEAKS.md).

## Layout

- `app/main/` — the Electron window; it watches for the ways out, so they work even if the page hangs
- `app/renderer/` — the page: keyboard model, sound, and a placeholder scene until Hagen (M2)
- `app/shared/` — the state machine and the two ways out, used by Electron and the browser preview
- `tests/`, `docs/`

The spec, dossier and devlog are in the Longhi-Westerling vault under `CLAUDETE/knattra/`.
