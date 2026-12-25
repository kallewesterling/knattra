# Knattra

A fullscreen toy for a one- to three-year-old sitting at a laptop with an adult. Every key press
makes one gentle thing happen, and no key press should reach the rest of the computer.

**Status:** M1 to M5 are built. On Hyprland the lock works and has been tested with real key events
([docs/LEAKS.md](docs/LEAKS.md)). On other systems nothing holds back the desktop's own shortcuts, and
the start panel says so. No child has tried it yet.

## Run

Needs Node 22.18 or newer. The first start downloads Electron (about 275 MB unpacked).

| For | Also needed |
|---|---|
| The lock | Hyprland with `hyprctl eval` (tested on 0.57.2), `jq`, `awk` and `realpath`. With `wpctl` it can set the volume, and with `omarchy-shell` hold back notifications; the start panel says if one is missing |
| `npm run leaks` | Python 3, access to `/dev/uinput`, `notify-send`, `brightnessctl`, `pidof` |
| `tools/make-audio.mts` | `ffmpeg` with libopus, and a login: `npx elevenlabs auth login` |

```
npm install
npm start
```

- **Lock and unlock:** hold Q and P for two seconds.
- **End the play:** type `vuxen`. The sun sets, everyone falls asleep, and the screen goes dark. It stays
  locked. Then press Escape for the start panel (it does not count within a second of other keys).
- **Quit:** Avsluta in the start panel, or type `vuxen` twice. The ways out are shown faintly in the top right corner during play.
- **Emergency** (Hyprland, if the app hangs): hold Ctrl, Alt, Shift and Escape for three seconds.

If the desktop is ever left locked, run `lock/hyprland/knattra-lock restore`. During play it ends the lock.
The app also does this each time it starts.

## Play

| Scene | A key press |
|---|---|
| **Hagen** | One of eight farm animals hops and makes its sound |
| **Havet** | One of eight sea animals |
| **Vägen** | A car, bus, train, boat, plane... |
| **Speldosan** | A bell rings. Space plays a whole tune, one note a press |
| **Ord** | A moving picture, its letter and its Swedish word; up to four words a letter |

Two looks: animated, or felt and fabric filmed like stop-motion. Summer, autumn or winter. Now and then
clouds, rain, hail, thunder or snow come for a minute or two, or one of them stays if you choose it. The
touchpad can turn the world and show it from above; that is off unless you switch it on. The sun sets after 5, 10, 15 or 20 minutes, or never. The start panel has a
page for recording your own voice over the built-in one. Settings and recordings are kept in
`~/.config/knattra/`.

## Preview in a browser

```
npm run preview -- --host ADDRESS --port 8810
```

The same scenes, sounds and two ways out, on any system with a browser. Nothing is locked: the
computer's own shortcuts work, Escape leaves fullscreen, and `vuxen` goes back to the start panel. On a
touchscreen a tap is a key, and a finger held for two seconds on the tip in the corner goes back.

## Publish on a web site

```
npm run web        # makes dist/web, about 3.5 MB
```

Copy what is in `dist/web/` to a folder on the site, for instance `/knattra/`. Every address in it is
relative, so it works under any path and nothing needs to be built again if it moves. It is plain files:
no server code, no cookies, no other sites. The adult's choices stay in the browser.

- **The address must end with a slash** (`/knattra/`). Most hosts send visitors from `/knattra` to there; if
  yours does not, add that redirect, or the page finds none of its files.
- **Use HTTPS.** Browsers warn about pages without it.
- **If the site sends its own Content-Security-Policy,** it must allow `script-src`, `style-src`, `font-src` and
  `connect-src` from `'self'`, and `img-src` from `'self' data: blob:`. To keep others from framing the page, send
  `Content-Security-Policy: frame-ancestors 'self'`; a page cannot ask for that itself.
- **Caching:** files in `assets/` have a new name each time they change and can be kept for a year. `index.html` and
  `audio/` keep their names, so let browsers ask again.
- **Browsers:** needs WebGL 2. Safari before 18.4 may not play the sound files; the notes still work.
- **Before the first time:** the voice and animal sounds are made with ElevenLabs. Check that the plan they were made
  on allows publishing. `licenses.md` and `licenses-font.txt` belong to the page and must stay with it.

Recording a voice, the volume and the desktop lock are only in the app.

## Test

```
npm test           # logic, and on Linux the lock script against a pretend desktop
npm run typecheck
npm run storm      # drives the real app: both ways out, a hung page, 100,000 random keys
```

`npm run storm` takes check names (`hold`, `hung`, `sigterm`, `crash`, `record`, `words`, `storm`), and
`KNATTRA_SCENE` picks the scene. It runs without the desktop lock. With no screen, set
`KNATTRA_ELECTRON_ARGS="--ozone-platform=headless --ozone-override-screen-size=1536,960"`. `words` needs a real
graphics card.

```
npm run leaks      # Hyprland: takes over the screen for about four minutes
```

This one uses the real lock and a virtual keyboard in the kernel. It presses every shortcut the
desktop has, then ends the lock in every way there is. Run it after each system upgrade.

`node tests/flash.mjs URL CHROMIUM` looks for flashing, and `node tests/browser.mjs URL CHROMIUM`
checks the web version; give it the address of a subfolder to try that too. `KNATTRA_TIME_SCALE=30 npm start` runs a five-minute session in ten seconds.

## Layout

- `app/main/` — the Electron window; it watches for the ways out, so they work even if the page hangs
- `app/renderer/` — the page: `core/` keys and sound, `world/` models and light, `scenes/`, `setup/`
  (`npm run models` shows every model on one page)
- `app/assets/audio/` — voice and animal sounds, made once by `tools/make-audio.mts` with ElevenLabs
- `lock/hyprland/knattra-lock` — keeps the desktop away from the keyboard and touchpad
- `app/shared/` — the state machine, the two ways out, settings, words and voice lines, used by Electron and the browser preview
- `tests/`, `docs/`

The spec, dossier and devlog are in the Longhi-Westerling vault under `CLAUDETE/knattra/`.
