// Compiles the lock helper for Windows. Does nothing on other systems. Needs the C++ part of Visual Studio's build tools.
// Usage: node tools/windows-lock.mjs [SOURCE MADE], for another small program (tests/leaks-windows.mjs)
import { execFileSync, execSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [source = 'lock/windows/knattra-lock.cpp', made = 'lock/windows/knattra-lock.exe'] = process.argv.slice(2);
const age = (path) => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
if (process.platform === 'win32' && age(made) < age(source)) {
  const finder = join(process.env['ProgramFiles(x86)'], 'Microsoft Visual Studio/Installer/vswhere.exe');
  const studio = execFileSync(finder, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' }).trim();
  if (!studio) throw new Error('Visual Studio with C++ is not installed');
  const folder = mkdtempSync(join(tmpdir(), 'knattra-'));
  // /MT: it needs nothing that Windows does not have. Not a console program, or a black window would open.
  execSync(`"${join(studio, 'VC/Auxiliary/Build/vcvars64.bat')}" >nul && cl /nologo /std:c++20 /EHsc /O2 /MT /W4 /WX /DUNICODE /D_UNICODE ` +
    `/Fo"${folder}\\\\" /Fe"${resolve(made)}" "${resolve(source)}" /link /SUBSYSTEM:WINDOWS /ENTRY:wmainCRTStartup ` +
    'user32.lib ole32.lib shell32.lib uuid.lib dwmapi.lib', { stdio: 'inherit' });
  rmSync(folder, { recursive: true, force: true });
}
