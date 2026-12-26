# Knattra

Start with the newest entry in the devlog, then the dossier and the spec. They are in
`CLAUDETE/knattra/` in the Longhi-Westerling vault (`~/vaults/` on herdr, `~/Documents/` on the laptop). Add a devlog entry for each session, and change the
spec when the design changes.

- The GitHub repository, `kallewesterling/knattra`, is public, with its issues, comments and build logs: keep
  personal details and keys out of all of them. The browser version is at westerling.nu/knattra. Run `pages.yml`
  only when Kalle asks for it.
- Releases: see the README. Push a `v*` tag or publish a release only when Kalle asks for it. The file names in `electron-builder.yml`
  stay as they are: installed apps look for them. The app may use the network for one thing, `app/main/update.ts`, and never while it is locked.
- Limits on the repository: `main` takes pull requests (admins may push) and its history cannot be rewritten; only
  admins make `v*` tags; a published release cannot be changed; workflows may use only GitHub's own actions,
  pinned to a full commit.
- The app is safe for a child only on a system whose table in `docs/LEAKS.md` is filled in.
- The page must keep working from a subfolder of a site: no address that starts with `/`.
- After any change to `lock/` or `app/main/lock.ts`, run `npm test` on Linux and `npm run leaks` on the laptop. It takes over
  the screen, so say so first.
- ElevenLabs costs credits: `tools/make-audio.mts` skips files that exist, and has `--dry-run`.
- After any change to `lock/macos/`, `app/main/` or Electron's version, see that `mac.yml` passes: it tries the Mac lock with
  49 shortcuts. The Mac download is signed on Mario's Mac with `tools/release-mac.sh`. It cannot be in the App Store: docs/LEAKS.md.
- After any change to `lock/windows/`, `app/main/` or Electron's version, see that `windows.yml` passes. The Xbox Game Bar hears Win+G
  whatever is held back, so the Windows lock ends it. `build/installer.nsh` keeps the installer away from PowerShell, which can take minutes.
- Never cancel key events in Electron's main process: Chromium then drops the key-ups, and tapping
  Q and later P can unlock the app. The page cancels them.
- After any change to keys, state or the ways out, run `npm test`, `npm run typecheck` and
  `npm run storm`. The README has the switches for a machine with no screen.
- The preview check: `node tests/browser.mjs URL CHROMIUM`. For Ord also `node tests/storm.mjs words`.
- The felt look is a patch on every `MeshStandardMaterial` in `app/renderer/world/felt.ts`, so new models get it by themselves. `KNATTRA_LOOK=filt` runs `tests/storm.mjs` in it.
- After a change to the lock or to turning with the touchpad, also run `python3 tests/leaks.py` (it takes over the screen for four minutes) and `tests/flash.mjs URL CHROMIUM vrid`.
- After a change to what moves when keys come fast, run `tests/flash.mjs URL CHROMIUM` with nothing else running: a low frame rate hides flashing.
- `overrides` in `package.json` pin safe versions for the packaging tools. Drop them when `npm audit` is clean without.
- Weather: `KNATTRA_WEATHER=aska` (moln, regn, hagel, aska, sno) brings one at once; in the preview `?weather=aska`.
- Run `tests/storm.mjs` alone: a second window takes the keyboard focus.
- A new word needs a line in `app/shared/content.ts`, a model in `app/renderer/world/words.ts` and a voice
  file; `npm test` says which is missing. `npm run models` shows every picture.
