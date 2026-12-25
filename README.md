# Knattra

A fullscreen toy for a one- to three-year-old sitting at a laptop with an adult. Every key press
makes one gentle thing happen, and no key press should reach the rest of the computer.

**Status:** M1 to M5 are built. On Hyprland the lock works and has been tested with real key events
([docs/LEAKS.md](docs/LEAKS.md)). On other systems nothing holds back the desktop's own shortcuts, and
the start panel says so. No child has tried it yet.

## Download

For Linux on an ordinary PC (x64): `Knattra.AppImage` from the [newest release](https://github.com/kallewesterling/knattra/releases/latest).
Make it executable and open it:

```
chmod +x Knattra.AppImage
./Knattra.AppImage
```

The desktop lock works on Hyprland only, and needs the tools in the table below. When the start panel opens, the
app asks GitHub if there is a newer version. If there is, the panel offers it. Nothing is fetched until you press
Uppdatera, and never during play. There is no download for macOS or Windows, as there is no lock for them yet.

## Run from the code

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

The same scenes, voices and ways out, on any system with a browser. It is not a safe lock. In
fullscreen, Chrome and Edge give the page most shortcuts, and holding Escape gets out. In Firefox and
Safari nothing is held back and Escape leaves fullscreen. You cannot record your own voice there.

On a phone or tablet each tap is a key press, and a finger held for two seconds on the hint in the top
right corner opens the start panel. The start panel says that the whole toy is the desktop app.

## On the web

The browser version is published at <https://westerling.nu/knattra/>, open to anyone. A push does not change the site. To publish what is on `main`:

```
gh workflow run pages.yml
```

It can lie in any folder on any site: `npx vite build` puts it in `dist/renderer/`, and every address in
it is relative. The address of the page must end with a slash. Send the licences along, as `pages.yml` does.

## Release

1. Raise the version: `npm version 0.2.0 --no-git-tag-version`, commit, and push `main`.
2. `git tag v0.2.0 && git push origin v0.2.0` (admins only). `release.yml` builds and tests the app and makes a draft release.
3. Look at the draft on GitHub, try its file, and publish it. From then on it is the download, and the installed apps offer it. A published release cannot be changed: mend a mistake with a new version.

`gh workflow run release.yml` builds and tests without making a release, and `npm run package` does it here, in `release/`.
Then `node tests/package.mjs release/Knattra.AppImage` tries the finished app.

### For a Mac, to try only

`mac.yml` builds the app on one of GitHub's Macs, for pull requests that touch the app's main process, the lock or
the packaging, and with `gh workflow run mac.yml`. The file is under Artifacts on the run's page for a week. It is for
Apple silicon and is not signed by Apple, so macOS warns about it. **There is no lock for macOS yet: do not give it to a
child.** On a Mac, `npm run package:mac` does the same.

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
desktop has, then ends the lock in every way there is. Run it after each system upgrade. To try the finished app
instead of the code: `KNATTRA_APP=release/Knattra.AppImage python3 tests/leaks.py`.

`node tests/flash.mjs URL CHROMIUM` looks for flashing, and `node tests/browser.mjs URL CHROMIUM`
checks the web version; give it the address of a subfolder to try that too. `KNATTRA_TIME_SCALE=30 npm start` runs a five-minute session in ten seconds.

## Layout

- `app/main/` — the Electron window; it watches for the ways out, so they work even if the page hangs
- `app/renderer/` — the page: `core/` keys and sound, `world/` models and light, `scenes/`, `setup/`
  (`npm run models` shows every model on one page)
- `app/assets/audio/` — voice and animal sounds, made once by `tools/make-audio.mts` with ElevenLabs
- `lock/hyprland/knattra-lock` — keeps the desktop away from the keyboard and touchpad. One for macOS would be
  `lock/macos/knattra-lock`; `app/main/lock.ts` says what it must do
- `app/shared/` — the state machine, the two ways out, settings, words and voice lines, used by Electron and the browser preview
- `electron-builder.yml`, `build/` — how the download is made, and its icon
- `tests/`, `docs/`

The spec, dossier and devlog are in the Longhi-Westerling vault under `CLAUDETE/knattra/`.
