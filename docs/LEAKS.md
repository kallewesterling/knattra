# Leak matrix

`npm run leaks` tries each shortcut on the locked app with a virtual keyboard in the kernel, so the
desktop cannot tell it from a real one. Run it again after any system upgrade.

Results: **held** (nothing happened), **leaked** (say what happened), or **–** (not tried).

## Linux, Hyprland (ThinkPad 21CG, Omarchy)

2026-12-25, with the rewritten lock script, Hyprland 0.57.2, Electron 45. Tried twice, started from the code
and as the finished app (`KNATTRA_APP=release/Knattra.AppImage`), with the same results. A control press of a volume key before locking did change
the volume, so the test can see a leak.

2026-12-26, version 0.2.0, whose lock code is shared with macOS: the same results, from the code and from the
finished app in the draft release. The desktop was as before after both.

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
| Exit word, then Escape in the dark | 0.4 s after Escape; locked until then |
| Exit word twice | 0.3 s |
| Two-key hold | 0.1 s |
| App crash (SIGSEGV) | 1.7 to 2.7 s |
| `kill -9` on the app | 0.4 s |
| `kill -9` on the lock script | 0.3 s, and the app goes back to the start panel |
| Hyprland config reload during play | locks again within about a second; 0.3 s after the exit word twice |
| Emergency key | 0.1 s |

## macOS

2026-12-26, macOS 26.7.3 on GitHub's Macs (Apple silicon), Electron 45, `npm run leaks:mac`. The key presses are made by a
program, at the place where a keyboard's come in. While nothing was locked, between 20 and 34 of the 45 that could be tried
did something the test can see, differently from run to run.

| Try | With the permission | Without it (as an app from the App Store would be) |
|---|---|---|
| Cmd+Space, Cmd+Alt+Space, the Spotlight key | held | held |
| Cmd+Tab, Cmd+`, Ctrl and the arrows, Mission Control, Launchpad, F11 | held | held |
| Cmd+H, Cmd+M, Cmd+W, Cmd+Q, Cmd+R, Cmd+Ctrl+F, Cmd+Alt+Escape | held | held |
| Clicks, and a screen corner that shows the desktop | held | held |
| Globe+Q | held | **leaked: opens Notes, with the Dock and the menu bar** |
| Globe+C, Globe+A, Ctrl+F2, Ctrl+F3 | held | **leaked: Control Centre, the Dock, the menu bar** |
| Globe+E | held | **leaked: emoji** |
| Ctrl twice | held | **leaked: Dictation** |
| Cmd+Shift+3, 4 and 5 | held | **leaked: pictures of the screen** |
| Cmd+F5 | held | **leaked: VoiceOver** |
| Cmd+Shift+Q | held | **leaked: asks about logging out** |
| Volume and mute keys | held | **leaked: change the volume** |
| Emergency key: Ctrl+Option+Shift+Escape, three seconds | works, and not before the time is up | – (needs the permission) |
| The signed app 0.2.0 tried by hand on a Mac mini, macOS 27.2.1 | held (which keys were pressed is not written down) | – |
| Trackpad gestures with three and four fingers | – (taken away like a mouse, but no program can make one) | – |
| Touch ID, the power key, closing the lid | – (cannot be blocked; spec §7.3) | – |
| Notifications during play | – (not held back) | – |

The volume was back after the two-key hold, `kill -9` on the app, `kill -9` on the lock helper (the app then goes to the start
panel), and the emergency key.

## Windows 11

2026-12-26, version 0.3.0, Electron 45, `npm run leaks:windows` on GitHub's computers: Windows 11 Enterprise 25H2 (on ARM, where the
x64 lock helper is emulated) and Windows Server 2025 (x64). The key presses are made by a program and come in where a keyboard's do. Each
of the two systems gets 76 tries. While nothing was locked, 43 of the 67 that could be tried did something the test can see.

| Try | Result |
|---|---|
| The Windows key alone, and with every letter that does something, 1, Tab, the arrows, Home, full stop, plus and Space | held |
| Win+Ctrl+D, Enter and O, Win+Shift+S, the Office and Copilot keys | held |
| Win+G, Win+Alt+R and Win+Alt+Print Screen (Xbox Game Bar) | held: Windows starts the Game Bar whatever is held back, and the lock ends it before it is seen |
| Alt+Tab, Alt+Escape, Alt+Space, Alt+F4, Ctrl+Escape, Ctrl+Shift+Escape (Task Manager), F10, F11, the menu key | held |
| Ctrl+W, Ctrl+R, Ctrl+Shift+I | held |
| Print Screen, also with Alt | held |
| Sticky, Filter, Toggle and Mouse Keys, high contrast, Caps Lock, Num Lock | held |
| The volume, play, browser, mail and calculator keys | held. Whether the volume is set and put back is not tried: these computers have no sound |
| Clicks, also at the taskbar and in the corner that shows the desktop | held |
| Win+L made by a program | held |
| Emergency key: Ctrl+Alt+Shift+Escape, three seconds | works, and not before the time is up |
| Win+L on a real keyboard | – (Windows may lock the screen all the same; spec §7.3) |
| Ctrl+Alt+Del | – (cannot be blocked; spec §7.3) |
| Touchpad gestures with three and four fingers, swipes on a touchscreen | – (no program can make one. README: switch the gestures off) |
| The power key, closing the lid | – (cannot be blocked) |
| Notifications during play | – (not held back) |
| Windows 10 | – |

On a computer without a graphics card, keys can be slow for some seconds after each Game Bar shortcut, the exit word too: up to 11 seconds in
24 tries on GitHub's computers, and once more than 30. With the drawing stopped it was a third of a second at most.
Typed 236 times there, the exit word was missed 7 times, each time because the computer let more than two seconds pass between two letters.
Typed again, it works.

The shortcut for Sticky Keys was back, and shortcuts worked again, after the two-key hold, `kill -9` on the app, `kill -9` on the lock helper (the
app then goes to the start panel), and the emergency key.
