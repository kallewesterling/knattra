# Leak matrix

`npm run leaks` tries each shortcut on the locked app with a virtual keyboard in the kernel, so the
desktop cannot tell it from a real one. Run it again after any system upgrade.
> **To run again.** The lock script was rewritten on 2026-12-25 after these results: the shortcuts now go before the
> pointers, names are quoted, touchscreens and tablets are switched off, and `restore` ends a lock that is held. That
> has been tried only against a pretend desktop (`tests/helper.test.ts`).

Results: **held** (nothing happened), **leaked** (say what happened), or **–** (not tried).

## Linux, Hyprland (ThinkPad 21CG, Omarchy)

2026-12-25, Hyprland 0.57.2, Electron 45. A control press of a volume key before locking did change
the volume, so the test can see a leak.

| Try | Result |
|---|---|
| All of the desktop's own keyboard shortcuts, as listed by Hyprland | held |
| Super alone, Alt+Tab, Alt+F4, F11, Ctrl+W, Ctrl+Q, Ctrl+R, Ctrl+Alt+Delete | held |
| Ctrl+Alt+F1 to F12 (text console) | held |
| Both Ctrl keys (layout switch) | held |
| Volume, brightness, media and touchpad keys, Print Screen, the power key as a key press | held |
| Mouse movement | held |
| With "Vrid världen med styrplattan" on: a virtual touchpad that moves, clicks and scrolls, also just after Escape | reaches nothing outside the app; other pointers stay off |
| A notification from before the lock, and a normal one during it | not shown |
| An urgent notification during the lock | shown for a second at most, then kept in the history |
| Emergency key: Ctrl+Alt+Shift+Escape, three seconds | works, and not before the time is up |
| The real touchpad, with swipes of three and four fingers | – (switched off the same way as the test mouse, unless the choice above is on: then swipes set up in Hyprland would work. This computer has none) |
| A shortcut in the moment between Starta and the lock | – (play now waits for the lock) |
| A touchscreen or a pen tablet | – (switched off the same way as a mouse. This computer has none) |
| Closing the lid, holding the power button | – (cannot be blocked; spec §7.3) |
| A mouse plugged in during play | – (it is not switched off, but clicks do nothing in the app) |

### Restored afterwards

Shortcuts, keymap, layout, volume, mute, pointer and notifications were as before after each of these:

| After | Restored in |
|---|---|
| Exit word, then Escape in the dark | 0.3 s after Escape; locked until then |
| Exit word twice | 0.3 s |
| Two-key hold | 0.1 s |
| App crash (SIGSEGV) | 1.6 s |
| `kill -9` on the app | 0.3 s |
| `kill -9` on the lock script | 0.3 s, and the app goes back to the start panel |
| Hyprland config reload during play | locks again within about a second; 0.3 s after the exit word twice |
| Emergency key | 0.1 s |

## macOS and Windows 11

Milestone M6. Not tried, and there is no lock for them yet.
