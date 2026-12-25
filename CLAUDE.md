# Knattra

Start with the newest entry in the devlog, then the dossier and the spec. They are in
`~/vaults/Longhi-Westerling/CLAUDETE/knattra/`. Add a devlog entry for each session, and change the
spec when the design changes.

- The GitHub repository, `kallewesterling/knattra`, is private. Do not make it public unless Kalle asks.
- The app is not safe for a child until `knattra-lock` exists and `docs/LEAKS.md` is filled in.
- Never cancel key events in Electron's main process: Chromium then drops the key-ups, and tapping
  Q and later P can unlock the app. The page cancels them.
- After any change to keys, state or the ways out, run `npm test`, `npm run typecheck` and
  `npm run storm`. The README has the switches for a machine with no screen.
- The preview check: `node tests/browser.mjs URL CHROMIUM`.
