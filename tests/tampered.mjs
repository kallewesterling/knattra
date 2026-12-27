// Changes the code inside the finished app and sees that it refuses to run it, then puts it back. For a Mac and Windows:
// Electron cannot check this on Linux. Usage: node tests/tampered.mjs release/mac-arm64/Knattra.app/Contents/MacOS/Knattra
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const program = resolve(process.argv[2]);
const archive = join(dirname(program), process.platform === 'darwin' ? '../Resources' : 'resources', 'app.asar');
mkdirSync(join(homedir(), '.cache'), { recursive: true });
const profile = mkdtempSync(join(homedir(), '.cache/knattra-test-'));
const mark = join(profile, 'ran');

// As long as the comment it replaces, so that everything else in the archive stays in its place.
const before = readFileSync(archive);
const comment = '// Both ways out are detected here, not in the page, so they keep working when the page hangs.';
const at = before.indexOf(comment);
assert.ok(at > 0, 'the comment to replace is not in app/main/main.ts any more');
const code = "require('fs').writeFileSync(process.env.KNATTRA_MARK, '');";
const after = Buffer.from(before);
after.write(code.padEnd(comment.length), at);

let app;
try {
  writeFileSync(archive, after);
  app = spawn(program, [`--user-data-dir=${profile}`, ...(process.env.KNATTRA_ELECTRON_ARGS?.split(' ') ?? [])],
    { env: { ...process.env, KNATTRA_NO_LOCK: '1', KNATTRA_MARK: mark }, stdio: 'inherit' });
  const ended = await Promise.race([
    new Promise((done) => app.once('exit', () => done(true))),
    new Promise((done) => setTimeout(() => done(false), 30_000)),
  ]);
  assert.equal(existsSync(mark), false, 'the app ran code that was changed');
  assert.equal(ended, true, 'the app did not end');
} finally {
  if (app && app.exitCode === null && app.signalCode === null) {
    app.kill('SIGKILL');
    await new Promise((done) => app.once('exit', done));
  }
  writeFileSync(archive, before);
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
console.log('ok tampered');
