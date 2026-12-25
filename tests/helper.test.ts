// Runs the real lock/hyprland/knattra-lock against a pretend desktop, so what it saves, changes and
// puts back can be checked without taking over a screen. tests/leaks.py tries it on a real one.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TOOLS: Record<string, string> = {
  hyprctl: `case "$1" in
  eval) printf '%s\\n' "$2" >>"$DESK/lua"
    [[ $2 == *"submap('knattra')"* ]] && echo knattra >"$DESK/submap"
    [[ $2 == *"submap('reset')"* ]] && echo default >"$DESK/submap"
    options=$(sed -n "s/.*kb_options = '\\([^']*\\)'.*/\\1/p" <<<"$2" | head -1)
    [[ $2 == *kb_options* ]] && echo "$options" >"$DESK/options"; exit 0 ;;
  submap) cat "$DESK/submap" ;;
  devices) cat "$DESK/devices" ;;
  getoption) if [[ $2 == input:kb_options ]]; then [[ $* == *-j* ]] && echo "{\\"str\\":\\"$(cat "$DESK/options")\\"}" || echo "str: $(cat "$DESK/options")"; else echo 'no such option'; fi ;;
  switchxkblayout) echo "$3" >"$DESK/layout" ;;
esac`,
  wpctl: `id=\${2/@DEFAULT_AUDIO_SINK@/$(cat "$DESK/sink")}
case "$1" in
  inspect) echo "id $id, type PipeWire:Interface:Node" ;;
  get-volume) echo "Volume: $(cat "$DESK/volume-$id")" ;;
  set-volume) echo "$3" >"$DESK/volume-$id" ;;
esac`,
  'omarchy-shell': `case "$2" in isDnd) cat "$DESK/dnd" ;; setDnd) echo "$3" >"$DESK/dnd" ;; count) echo 0 ;; esac`,
};
const START = { submap: 'default', options: 'compose:caps,grp:ctrls_toggle', layout: '1', dnd: 'off', sink: '54', 'volume-54': '0.80', 'volume-61': '0.90' };
const MOUSE = `Kalle's "mouse" \\ x`;

describe.runIf(process.platform === 'linux')('the lock helper', () => {
  let dir = '', helper = '', running: ChildProcess[] = [];
  const env = (): NodeJS.ProcessEnv => ({ ...process.env, DESK: dir, XDG_STATE_HOME: join(dir, 'state'), PATH: `${join(dir, 'bin')}:${process.env.PATH}` });
  const read = (name: string): string => readFileSync(join(dir, name), 'utf8').trim();
  const desk = (): Record<string, string> => Object.fromEntries(Object.keys(START).map((name) => [name, read(name)]));
  const saved = (): boolean => existsSync(join(dir, 'state/knattra/lock.state'));
  const run = (...args: string[]): string => spawnSync(helper, args, { env: env() }).stdout.toString().trim();
  const start = (command: string, ...args: string[]): ChildProcess => {
    const child = spawn(command, args, { env: env(), stdio: ['pipe', 'pipe', 'inherit'] });
    running.push(child);
    return child;
  };
  const hold = async (app = process.pid, ...more: string[]): Promise<ChildProcess> => {
    const child = start(helper, 'hold', String(app), '0.35', ...more);
    const said = await new Promise<string>((done) => child.stdout!.once('data', (text: Buffer) => done(text.toString().trim())));
    expect(said).toBe('locked');
    return child;
  };
  const ended = (child: ChildProcess): Promise<void> => vi.waitFor(() => expect(child.exitCode ?? child.signalCode).not.toBeNull(), 5000);

  beforeEach(() => {
    mkdirSync(join(homedir(), '.cache'), { recursive: true });
    dir = mkdtempSync(join(homedir(), '.cache/knattra-helper-')); // not in memory, as /tmp can be
    mkdirSync(join(dir, 'bin'));
    for (const [name, script] of Object.entries(TOOLS)) {
      writeFileSync(join(dir, 'bin', name), `#!/bin/bash\n${script}\n`);
      chmodSync(join(dir, 'bin', name), 0o755);
    }
    for (const [name, value] of Object.entries(START)) writeFileSync(join(dir, name), value);
    writeFileSync(join(dir, 'devices'), JSON.stringify({
      mice: [{ name: MOUSE }, { name: 'some Touchpad' }], touch: [{ name: 'finger' }], tablets: [{ name: 'pen' }, {}],
      keyboards: [{ main: true, active_layout_index: 1 }],
    }));
    // A folder with a name that would break a careless script.
    helper = join(dir, "it's here", 'knattra-lock');
    mkdirSync(join(dir, "it's here"));
    copyFileSync('lock/hyprland/knattra-lock', helper);
    chmodSync(helper, 0o755);
  });
  afterEach(() => {
    for (const child of running) child.kill('SIGKILL');
    running = [];
    rmSync(dir, { recursive: true, force: true });
  });

  it('locks, and puts everything back when the app is gone', async () => {
    const child = await hold();
    expect(desk()).toMatchObject({ submap: 'knattra', options: 'srvrkeys:none', dnd: 'on', 'volume-54': '0.35' });
    for (const name of [`Kalle\\'s "mouse" \\\\ x`, 'some Touchpad', 'finger', 'pen']) expect(read('lua')).toContain(`{ name = '${name}', enabled = false }`);
    // The shortcuts are gone before anything else happens.
    expect(read('lua').indexOf("submap('knattra')")).toBeLessThan(read('lua').indexOf('enabled = false'));
    child.stdin!.end();
    await ended(child);
    expect(desk()).toEqual(START);
    for (const name of [`Kalle\\'s "mouse" \\\\ x`, 'some Touchpad', 'finger', 'pen']) expect(read('lua')).toContain(`{ name = '${name}', enabled = true }`);
    expect(saved()).toBe(false);
  });

  it('leaves the touchpad on for turning the world', async () => {
    await hold(process.pid, 'touchpad');
    expect(read('lua')).not.toContain('some Touchpad');
  });

  it('ends for good, with nothing lost, when "restore" is run during play', async () => {
    const child = await hold();
    run('restore');
    await ended(child);
    await new Promise((done) => setTimeout(done, 1500));
    expect(desk()).toEqual(START);
  });

  it('ends an app of any name, and only that, with the emergency key', async () => {
    const app = start('sleep', '60'), other = start('sleep', '60');
    const child = await hold(app.pid);
    run('emergency');
    await ended(app);
    await ended(child);
    expect(other.exitCode ?? other.signalCode).toBeNull();
    expect(desk()).toEqual(START);
    // A saved lock whose app has long been replaced by another process with the same number.
    mkdirSync(join(dir, 'state/knattra'), { recursive: true });
    writeFileSync(join(dir, 'state/knattra/lock.state'), `pid=${other.pid}\npid_born=1\nholder=${other.pid}\nholder_born=1\n`);
    run('emergency');
    await new Promise((done) => setTimeout(done, 200));
    expect(other.exitCode ?? other.signalCode).toBeNull();
  });

  it('ends the right app with the emergency key after an earlier lock was killed', async () => {
    const app = start('sleep', '60');
    const first = await hold();
    first.kill('SIGKILL');
    await ended(first);
    await hold(app.pid);
    run('emergency');
    await ended(app);
    expect(desk()).toEqual(START);
  });

  it('can be put right after it was killed', async () => {
    const child = await hold();
    child.kill('SIGKILL');
    await ended(child);
    expect(read('submap')).toBe('knattra');
    run('restore');
    expect(desk()).toEqual(START);
  });

  it('locks again after a config reload, and sets the volume of new headphones', async () => {
    const child = await hold();
    writeFileSync(join(dir, 'options'), 'compose:caps');
    writeFileSync(join(dir, 'sink'), '61');
    await vi.waitFor(() => expect(desk()).toMatchObject({ options: 'srvrkeys:none', 'volume-61': '0.35' }), 6000);
    child.stdin!.end();
    await ended(child);
    expect(desk()).toEqual({ ...START, sink: '61' });
  }, 10_000);

  it('says what is missing', () => {
    // Only what is linked here, as the computer that runs this can have the real ones.
    const which = (tool: string): string => spawnSync('which', [tool]).stdout.toString().trim();
    for (const tool of ['bash', 'jq', 'awk', 'realpath']) symlinkSync(which(tool), join(dir, 'bin', tool));
    const check = (): string => spawnSync(helper, ['check'], { env: { ...env(), PATH: join(dir, 'bin') } }).stdout.toString().trim();
    expect(check()).toBe('ready');
    rmSync(join(dir, 'bin/omarchy-shell'));
    expect(check()).toBe('partial');
    rmSync(join(dir, 'bin/hyprctl'));
    expect(check()).toBe('failed');
  });
});
