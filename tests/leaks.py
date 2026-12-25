#!/usr/bin/env python3
"""Fills in docs/LEAKS.md on Hyprland: tries the real lock with real key events.

It makes a virtual keyboard and mouse in the kernel (/dev/uinput), locks the app with Q and P, and
presses every shortcut Hyprland knows, plus the ones below it. After each it checks that the desktop
is as it was. Then it ends the lock in every way there is and checks that everything came back.

    npm run build && python3 tests/leaks.py [shortcuts] [endings] [touchpad] [reload]

With KNATTRA_APP=release/Knattra.AppImage it tries the finished app instead of the code.

Leave the computer alone for the minute it takes. It stops at the first leak, and it sends keys only
while Knattra has the keyboard.
"""
import fcntl, json, os, re, signal, struct, subprocess, sys, tempfile, time, shutil

REPO = os.path.realpath(os.path.join(os.path.dirname(__file__), '..'))
HELPER = f'{REPO}/lock/hyprland/knattra-lock'
FINISHED = os.environ.get('KNATTRA_APP') and os.path.realpath(os.environ['KNATTRA_APP'])
CODES = dict(ESCAPE=1, MINUS=12, EQUAL=13, BACKSPACE=14, TAB=15, RETURN=28, CTRL=29, SHIFT=42, SLASH=53,
             RSHIFT=54, COMMA=51, PERIOD=52, ALT=56, SPACE=57, CAPS=58, F35=0, RCTRL=97, PRINT=99, ALT_R=100,
             HOME=102, UP=103, LEFT=105, RIGHT=106, END=107, DOWN=108, DELETE=111, SUPER=125, MENU=127,
             XF86AUDIOMUTE=113, XF86AUDIOLOWERVOLUME=114, XF86AUDIORAISEVOLUME=115, XF86POWEROFF=116,
             XF86CALCULATOR=140, XF86EJECT=161, XF86AUDIONEXT=163, XF86AUDIOPLAY=164, XF86AUDIOPREV=165,
             XF86AUDIOPAUSE=201, XF86MONBRIGHTNESSDOWN=224, XF86MONBRIGHTNESSUP=225, XF86DISPLAY=227,
             XF86KBDLIGHTONOFF=228, XF86KBDBRIGHTNESSDOWN=229, XF86KBDBRIGHTNESSUP=230, XF86AUDIOMICMUTE=248,
             XF86TOUCHPADTOGGLE=530, XF86TOUCHPADON=531, XF86TOUCHPADOFF=532)
CODES.update({k: 2 + i for i, k in enumerate('1234567890')}, **{f'F{i}': 58 + i for i in range(1, 11)}, F11=87, F12=88)
for start, keys in ((16, 'QWERTYUIOP'), (30, 'ASDFGHJKL'), (44, 'ZXCVBNM')):
    CODES.update({k: start + i for i, k in enumerate(keys)})
MODS = {1: 'SHIFT', 2: 'CAPS', 4: 'CTRL', 8: 'ALT', 64: 'SUPER'}
EV_KEY, EV_REL = 1, 2


class Device:
    def __init__(self, name, keys, axes=()):
        self.fd = os.open('/dev/uinput', os.O_WRONLY | os.O_NONBLOCK)
        self.down = []
        fcntl.ioctl(self.fd, 0x40045564, EV_KEY)
        for key in keys: fcntl.ioctl(self.fd, 0x40045565, key)
        if axes: fcntl.ioctl(self.fd, 0x40045564, EV_REL)
        for axis in axes: fcntl.ioctl(self.fd, 0x40045566, axis)
        fcntl.ioctl(self.fd, 0x405c5503, struct.pack('4H80sI', 3, 0x1209, 1, 1, name.encode(), 0))
        fcntl.ioctl(self.fd, 0x5501)
    def emit(self, kind, code, value):
        for event in ((kind, code, value), (0, 0, 0)): os.write(self.fd, struct.pack('llHHi', 0, 0, *event))
    def press(self, *codes, held=0.012):
        try:
            for code in codes:
                self.down.append(code)
                self.emit(EV_KEY, code, 1)
            time.sleep(held)
        finally: self.release()
    def release(self):
        while self.down: self.emit(EV_KEY, self.down.pop(), 0)
    def close(self):
        self.release()
        fcntl.ioctl(self.fd, 0x5502)
        os.close(self.fd)


def run(*args): return subprocess.run(args, capture_output=True, text=True).stdout.strip()
def hypr(what): return json.loads(run('hyprctl', what, '-j') or 'null')
def submap(): return run('hyprctl', 'submap')
def volume(): return run('wpctl', 'get-volume', '@DEFAULT_AUDIO_SINK@')
def knattra(): return next((c for c in hypr('clients') if c['class'] == 'knattra'), None)
def keyboard_state():
    # The input method's virtual keyboard copies the keymap of the real ones, sometimes late.
    return [(k['name'], k['options'], k['active_layout_index']) for k in hypr('devices')['keyboards']
            if not k['name'].startswith('hl-virtual')]
def screen():
    """What a leaking shortcut would change."""
    layers = sorted(re.findall(r'"namespace": "([^"]*)"', run('hyprctl', 'layers', '-j')))
    return dict(windows=sorted((c['address'], str(c['workspace']), c['fullscreen'], str(c['size'])) for c in hypr('clients')),
                workspace=hypr('activeworkspace').get('name'), active=(hypr('activewindow') or {}).get('class'), layers=layers,
                submap=submap(), volume=volume(), mic=run('wpctl', 'get-volume', '@DEFAULT_AUDIO_SOURCE@'),
                light=run('brightnessctl', '-m').split(',')[2:3], console=open('/sys/class/tty/tty0/active').read().strip(),
                layout=[k[2] for k in keyboard_state()], locked=run('pidof', 'hyprlock'))
def desktop():
    """What the lock must put back."""
    return dict(submap=submap(), keyboards=keyboard_state(), volume=volume(), dnd=run('omarchy-shell', 'notifications', 'isDnd'),
                mouse=mouse_moves(), saved=os.path.exists(os.path.expanduser('~/.local/state/knattra/lock.state')))
def mouse_moves():
    before = run('hyprctl', 'cursorpos')
    mouse.emit(EV_REL, 0, 25)
    time.sleep(0.05)
    moved = run('hyprctl', 'cursorpos') != before
    mouse.emit(EV_REL, 0, -25)
    return moved
def until(check, seconds=6):
    end = time.time() + seconds
    while time.time() < end:
        if check(): return True
        time.sleep(0.1)
    return False
def toasts(): return run('omarchy-shell', 'notifications', 'count')
def unlocked(): until(lambda: not os.path.exists(os.path.expanduser('~/.local/state/knattra/lock.state')))
def differences(a, b): return {k: (a[k], b[k]) for k in a if a[k] != b[k]}


class App:
    def __init__(self):
        start = [FINISHED, f'--user-data-dir={profile}'] if FINISHED else [f'{REPO}/node_modules/electron/dist/electron', f'--user-data-dir={profile}', REPO]
        self.process = subprocess.Popen(start,
                                        cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        assert until(lambda: (hypr('activewindow') or {}).get('class') == 'knattra', 15), 'Knattra did not get the keyboard'
        time.sleep(1.5)
        self.toggle()
        assert until(lambda: submap() == 'knattra'), 'did not lock'
        time.sleep(0.8)
    def toggle(self): keyboard.press(CODES['Q'], CODES['P'], held=2.2)
    def word(self, times=2):
        for key in 'VUXEN' * times: keyboard.press(CODES[key], held=0.04); time.sleep(0.04)
    def gone(self, seconds=10):
        try: self.process.wait(seconds); return True
        except subprocess.TimeoutExpired: return False
    def end(self):
        if self.process.poll() is None: self.process.kill(); self.process.wait()


def control():
    """The same key press must be seen when nothing is locked, or the test proves nothing."""
    before = screen()
    keyboard.press(CODES['XF86AUDIORAISEVOLUME'])
    time.sleep(0.6)
    seen = differences(before, screen())
    run('wpctl', 'set-volume', '@DEFAULT_AUDIO_SINK@', before['volume'].split()[1])
    assert 'volume' in seen, f'the control failed: a volume key did nothing while unlocked ({seen})'
    print('control: while unlocked, a volume key changes', sorted(seen))
    time.sleep(2.5) # its display goes away


def shortcuts():
    control()
    wanted, skipped = [], set()
    for bind in hypr('binds'):
        if bind['submap']: continue
        code = bind['keycode'] - 8 if bind['keycode'] else CODES.get(bind['key'].upper())
        if not code: skipped.add(bind['key']); continue
        combo = [CODES[name] for bit, name in MODS.items() if bind['modmask'] & bit] + [code]
        wanted.append((bind['description'] or bind['key'], combo))
    c = CODES
    wanted += [('Super alone', [c['SUPER']]), ('both Ctrl keys', [c['CTRL'], c['RCTRL']]), ('Alt+F4', [c['ALT'], c['F4']]),
               ('Alt+Tab', [c['ALT'], c['TAB']]), ('Ctrl+Alt+Delete', [c['CTRL'], c['ALT'], c['DELETE']]),
               ('F11', [c['F11']]), ('Ctrl+Q', [c['CTRL'], c['Q']]), ('Ctrl+W', [c['CTRL'], c['W']]), ('Ctrl+R', [c['CTRL'], c['R']])]
    # Locking the session or the power menu would be the worst to let through, so they come last.
    late = re.compile('lock|power', re.I)
    wanted.sort(key=lambda w: bool(late.search(w[0])))
    subprocess.run(['notify-send', '-u', 'critical', 'Knattra test', 'Sent before the lock'])
    app = App()
    try:
        assert all(o == 'srvrkeys:none' for _, o, _ in keyboard_state()), f'keymap not changed: {keyboard_state()}'
        wanted += [(f'Ctrl+Alt+F{i}', [c['CTRL'], c['ALT'], c[f'F{i}']]) for i in range(1, 13)]
        before = screen()
        for name, combo in wanted:
            keyboard.press(*combo)
            time.sleep(0.03)
            after = screen()
            if changed := differences(before, after):
                if 'console' in changed: # back to the desktop's own console
                    keyboard.press(c['ALT'], c['F' + before['console'][3:]])
                raise AssertionError(f'LEAKED {name} {combo}: {changed}')
        time.sleep(1.5) # for whatever is slow to show
        assert not (changed := differences(before, screen())), f'LEAKED, one of them: {changed}'
        assert not mouse_moves(), 'the pointer moves'
        print(f'held: {len(wanted)} shortcuts, and the pointer. Not keys: {sorted(skipped)}')
        assert toasts() == '0', 'a notification from before the lock is still showing'
        for urgency in ('normal', 'critical'):
            subprocess.run(['notify-send', '-u', urgency, 'Knattra test', 'This must not be seen'])
            time.sleep(2)
            assert toasts() == '0', f'a {urgency} notification is showing'
        print('notifications, from before and during, normal and critical: none stays')
    finally: app.end()


def touchpad():
    """With the choice "Vrid världen med styrplattan" the touchpad stays on, and must reach nothing else."""
    settings = f'{profile}/settings.json'
    with open(settings, 'w') as file: json.dump({'trackpad': True}, file)
    pad = Device('knattra test touchpad', [272, 273, 274], [0, 1, 6, 8])
    app = None
    try:
        time.sleep(1)
        app = App()
        assert not mouse_moves(), 'another pointer moves too'
        before, start = screen(), run('hyprctl', 'cursorpos')
        for i in range(60):
            for axis, by in ((0, 90 if i % 20 < 10 else -90), (1, 70 if i % 14 < 7 else -70)): pad.emit(EV_REL, axis, by)
            if i % 4 == 0: pad.press(272 + i // 4 % 3)
            if i % 5 == 0: pad.emit(EV_REL, 8 if i % 2 else 6, 1)
            if i == 30: keyboard.press(CODES['ESCAPE']) # lets go of the pointer for a moment
            time.sleep(0.05)
        time.sleep(1)
        assert not (changed := differences(before, screen())), f'LEAKED from the touchpad: {changed}'
        assert app.process.poll() is None and submap() == 'knattra'
        app.word()
        assert app.gone(), 'the app is still running'
        unlocked()
        assert mouse_moves(), 'the mouse was not switched on again'
        print('held: the touchpad moves, clicks and scrolls, and reaches nothing. Other pointers are off')
    finally:
        if app: app.end()
        pad.close()
        os.path.exists(settings) and os.remove(settings)


def endings(only=''):
    def script(): return int(run('pgrep', '-f', 'hyprland/knattra-lock hold').split()[0]) # the finished app has its own copy
    def reload(app):
        run('hyprctl', 'reload')
        time.sleep(0.3)
        assert until(lambda: submap() == 'knattra' and keyboard_state()[0][1] == 'srvrkeys:none', 5), f'not locked again after a reload: {submap()} {keyboard_state()[0]}'
        time.sleep(0.5)
        assert not mouse_moves(), 'the pointer moves after a reload'
        app.word()
    def emergency(app):
        keys = [CODES[k] for k in ('CTRL', 'ALT', 'SHIFT', 'ESCAPE')]
        keyboard.press(*keys, held=1.5)
        time.sleep(2)
        assert app.process.poll() is None, 'the emergency key works after half the time'
        keyboard.press(*keys, held=3.4)
    def dark(app):
        app.word(1)
        time.sleep(13)
        assert submap() == 'knattra', 'the dark screen is not locked'
        keyboard.press(CODES['ESCAPE'])
    ways = {
        'exit word once, then Escape in the dark': (dark, False),
        'exit word twice': (App.word, True), 'two-key hold': (App.toggle, False),
        'app crash (SIGSEGV)': (lambda a: a.process.send_signal(signal.SIGSEGV), True),
        'kill -9 on the app': (lambda a: a.process.kill(), True),
        'kill -9 on the lock script': (lambda a: os.kill(script(), signal.SIGKILL), False),
        'config reload, then exit word': (reload, True), 'emergency key': (emergency, True)}
    unlocked()
    before = desktop()
    assert before['mouse'] and before['submap'] == 'default', before
    failed = False
    for name, (act, ends) in ways.items():
        if only not in name: continue
        app = App()
        try:
            locked = desktop()
            assert not locked['mouse'] and locked['dnd'] != 'off', f'not fully locked: {locked}'
            act(app)
            started = time.time()
            assert not ends or app.gone(), 'the app is still running'
            assert until(lambda: not differences(before, desktop()), 5), f'NOT RESTORED: {differences(before, desktop())}'
            print(f'restored after {name}, in {time.time() - started:.1f} s', flush=True)
        except AssertionError as error:
            failed = True
            print(f'FAILED {name}: {error}', flush=True)
        finally:
            app.end()
            unlocked()
    assert not failed, 'see above'


if knattra(): sys.exit('Knattra is already running.')
profile = tempfile.mkdtemp(prefix='knattra-test-', dir=os.path.expanduser('~/.cache'))
keyboard = Device('knattra test keyboard', [*range(1, 249), 530, 531, 532])
mouse = Device('knattra test mouse', [272], [0, 1])
try:
    time.sleep(1)
    for name in sys.argv[1:] or ['shortcuts', 'endings', 'touchpad']: {'shortcuts': shortcuts, 'endings': endings, 'touchpad': touchpad, 'reload': lambda: endings('reload'), 'dark': lambda: endings('dark')}[name]()
finally:
    keyboard.close()
    mouse.close()
    subprocess.run([HELPER, 'restore'])
    shutil.rmtree(profile, ignore_errors=True)
