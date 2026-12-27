# Knattra

A fullscreen toy for a one- to three-year-old sitting at a laptop with an adult. Every key press
makes one gentle thing happen, and no key press should reach the rest of the computer.

**Status:** M1 to M5 are built. The lock works on Hyprland, macOS and Windows
([docs/LEAKS.md](docs/LEAKS.md)). On other systems nothing holds back the desktop's own shortcuts, and
the start panel says so. No child has tried it yet.

## Download

### Mac

`Knattra.dmg` from the [newest release](https://github.com/kallewesterling/knattra/releases/latest), for macOS 13 or newer, Apple
silicon and Intel. Open it and drag Knattra to Applications.

The first time, press **Tillåt låset** in the start panel and switch Knattra on under Privacy & Security, Accessibility.
macOS lets no app hold back the system's own shortcuts without that. Until it is on, the panel says that the lock is
missing its permission: do not leave a child alone with it then.

It is not in the App Store. Apps there may not have that permission, and without it a child can open Notes, Control
Centre and the question about logging out in the middle of play.

### Windows

`Knattra-Setup.exe` from the same page, for Windows 10 or 11 on an ordinary PC (x64). Open it: it installs in your own folder and
starts. It never asks for an administrator. Remove it like any other app, under Installed apps.

It is not signed, so Windows says that it protected your PC. Press More info, then Run anyway. A computer with Smart App
Control, or one that a school or workplace looks after, may refuse it altogether.

**Touchpads:** swipes with three or four fingers belong to Windows and have not been tried. Switch them off before a child
plays: Settings, Bluetooth & devices, Touchpad.

### Linux

For Linux on an ordinary PC (x64): `Knattra.AppImage` from the [newest release](https://github.com/kallewesterling/knattra/releases/latest).
Make it executable and open it:

```
chmod +x Knattra.AppImage
./Knattra.AppImage
```

On Linux the lock works on Hyprland only, and needs the tools in the table below.

### Updates

When the start panel opens, the app asks GitHub if there is a newer version. If there is, the panel offers it. Nothing is fetched until you press
Uppdatera, and never during play. 

## Run from the code

Needs Node 22.18 or newer. The first start downloads Electron (about 275 MB unpacked).

| For | Also needed |
|---|---|
| The lock | Hyprland with `hyprctl eval` (tested on 0.57.2), `jq`, `awk` and `realpath`. With `wpctl` it can set the volume, and with `omarchy-shell` hold back notifications; the start panel says if one is missing |
| The lock on a Mac | Xcode's command line tools, which compile it |
| The lock on Windows | Visual Studio's build tools with C++, which compile it |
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
- **Emergency** (if the app hangs): hold Ctrl, Alt (Option on a Mac), Shift and Escape for three seconds.
  On a Mac this needs the permission too.

If the desktop is ever left locked on Hyprland, run `lock/hyprland/knattra-lock restore`. During play it ends the lock.
The app also does this each time it starts. On a Mac nothing of the lock outlives the app but the volume.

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

The Linux and Windows files in the draft are always the ones that the workflow built and tested, also when the draft was made by
hand first. GitHub keeps a signed note of which commit and workflow they came from. To check a download made after version 0.3.0:

```
gh attestation verify Knattra.AppImage --repo kallewesterling/knattra
```

### The Mac download

GitHub cannot make it, as it is signed with a certificate that is on Mario's Mac. Check out the tag and run
`tools/release-mac.sh`, which also installs the packages. Then put `release/Knattra.dmg`, `release/Knattra.zip` and `release/latest-mac.yml` in the draft
release, before it is published. Without the last two, installed Mac apps are not offered the new version.

### The Windows download

`release.yml` makes it too, on one of GitHub's Windows computers, after the leak test there has passed.

### Checks for the Mac and Windows

`mac.yml` and `windows.yml` build and try the app on GitHub's computers, for pull requests that touch the main process, the
lock or the packaging. They run the leak test (on the Mac with and without the permission) and keep pictures of each shortcut
for a week. `windows.yml` also installs the app without administrator rights, updates it from an older version and removes it.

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
npm run leaks:mac  # a Mac: about five minutes; what runs it needs the Accessibility permission. GitHub runs it too
npm run leaks:windows  # Windows: about five minutes. GitHub runs it too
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
- `lock/hyprland/knattra-lock` — keeps the desktop away from the keyboard and touchpad. `lock/macos/knattra-lock.swift` does it on a Mac,
  and `lock/windows/knattra-lock.cpp` on Windows.
  `app/main/lock.ts` says what a lock helper must do
- `app/shared/` — the state machine, the two ways out, settings, words and voice lines, used by Electron and the browser preview
- `electron-builder.yml`, `build/` — how the download is made, and its icon
- `tests/`, `docs/`

The spec, dossier and devlog are in the Longhi-Westerling vault under `CLAUDETE/knattra/`.
