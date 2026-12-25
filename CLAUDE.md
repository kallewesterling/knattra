# Knattra

Start with the newest entry in the devlog, then the dossier and the spec. They are in
`CLAUDETE/knattra/` in the Longhi-Westerling vault (`~/vaults/` on herdr, `~/Documents/` on the laptop). Add a devlog entry for each session, and change the
spec when the design changes.

- The GitHub repository, `kallewesterling/knattra`, is private. Do not make it public unless Kalle asks.
  The browser version is public at westerling.nu/knattra. Run `pages.yml` only when Kalle asks for it.
- The app is safe for a child only on a system whose table in `docs/LEAKS.md` is filled in.
- The page must keep working from a subfolder of a site: no address that starts with `/`.
- After any change to `lock/` or `app/main/lock.ts`, run `npm test` on Linux and `npm run leaks` on the laptop. It takes over
  the screen, so say so first.
- ElevenLabs costs credits: `tools/make-audio.mts` skips files that exist, and has `--dry-run`.
- Never cancel key events in Electron's main process: Chromium then drops the key-ups, and tapping
  Q and later P can unlock the app. The page cancels them.
- After any change to keys, state or the ways out, run `npm test`, `npm run typecheck` and
  `npm run storm`. The README has the switches for a machine with no screen.
- The preview check: `node tests/browser.mjs URL CHROMIUM`. For Ord also `node tests/storm.mjs words`.
- The felt look is a patch on every `MeshStandardMaterial` in `app/renderer/world/felt.ts`, so new models get it by themselves. `KNATTRA_LOOK=filt` runs `tests/storm.mjs` in it.
- After a change to the lock or to turning with the touchpad, also run `python3 tests/leaks.py` (it takes over the screen for four minutes) and `tests/flash.mjs URL CHROMIUM vrid`.
- Weather: `KNATTRA_WEATHER=aska` (moln, regn, hagel, aska, sno) brings one at once; in the preview `?weather=aska`.
- Run `tests/storm.mjs` alone: a second window takes the keyboard focus.
- A new word needs a line in `app/shared/content.ts`, a model in `app/renderer/world/words.ts` and a voice
  file; `npm test` says which is missing. `npm run models` shows every picture.
