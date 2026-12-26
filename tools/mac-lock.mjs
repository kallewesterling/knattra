// Compiles the Mac's lock helper, for both kinds of Mac. Does nothing on other systems.
import { execFileSync } from 'node:child_process';
import { rmSync, statSync } from 'node:fs';

const source = 'lock/macos/knattra-lock.swift', made = 'lock/macos/knattra-lock';
const age = (path) => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
if (process.platform === 'darwin' && age(made) < age(source)) {
  const parts = ['arm64', 'x86_64'].map((arch) => {
    const part = `${made}-${arch}`;
    execFileSync('swiftc', ['-O', '-parse-as-library', '-target', `${arch}-apple-macos13`, '-o', part, source], { stdio: 'inherit' });
    return part;
  });
  execFileSync('lipo', ['-create', '-output', made, ...parts]);
  for (const part of parts) rmSync(part);
}
