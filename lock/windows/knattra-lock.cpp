// Keeps Windows away from the keyboard and mouse while Knattra is locked (spec §7.3).
//
//   knattra-lock check              ready, partial if there is no sound to set, or failed
//   knattra-lock hold PID [VOLUME [touchpad]]
//                                   lock, and stay locked until stdin closes, then restore;
//                                   with "touchpad" movements reach the app, for turning the world
//   knattra-lock restore            put back what a lock that was killed had changed
//
// It needs no administrator rights. It sees every key and click before the system does, and passes on plain keys only.
// The hooks end with this process. What outlives it is written down first, so that a later run can put it back: the
// volume, and the shortcuts for Sticky, Toggle and Filter Keys, which are off only until the user logs out anyway.
//
// Windows lets no program hold back Ctrl+Alt+Del.
#define NOMINMAX
#include <windows.h>
#include <initguid.h>
#include <endpointvolume.h>
#include <knownfolders.h>
#include <mmdeviceapi.h>
#include <propsys.h>
#include <shellapi.h>
#include <shlobj.h>
#include <tlhelp32.h>
#include <atomic>
#include <cmath>
#include <fstream>
#include <map>
#include <string>
#include <thread>

static void say(const char *text) {
  DWORD done;
  std::string line = std::string(text) + "\n";
  WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), line.data(), (DWORD)line.size(), &done, nullptr);
}

// --- What must be put back -------------------------------------------------------------------------------------------

struct Sound { float level; int mute; };
struct Saved {
  bool keys = false;
  DWORD sticky = 0, toggle = 0, filter = 0;
  std::map<std::wstring, Sound> sounds; // for each output that has been used
};
static Saved saved;

static std::wstring folder() {
  PWSTR found = nullptr;
  std::wstring path;
  if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &found))) path = std::wstring(found) + L"\\Knattra";
  CoTaskMemFree(found);
  return path;
}
static std::wstring file() { return folder() + L"\\lock.txt"; }

/** Never leaves half a file. The names of outputs are plain ASCII. */
static bool save() {
  CreateDirectoryW(folder().c_str(), nullptr);
  std::wstring fresh = file() + L".new";
  {
    std::wofstream out(fresh.c_str(), std::ios::trunc);
    out << saved.keys << L' ' << saved.sticky << L' ' << saved.toggle << L' ' << saved.filter << L'\n';
    for (auto &[id, sound] : saved.sounds) out << sound.level << L' ' << sound.mute << L' ' << id << L'\n';
    if (!out.flush()) return false;
  }
  return MoveFileExW(fresh.c_str(), file().c_str(), MOVEFILE_REPLACE_EXISTING) != 0;
}

// --- Sound -----------------------------------------------------------------------------------------------------------

template <class T> struct Com {
  T *it = nullptr;
  ~Com() { if (it) it->Release(); }
  T *operator->() const { return it; }
  explicit operator bool() const { return it != nullptr; }
};
/** The output with this name, or the one in use now. */
static bool output(const wchar_t *name, Com<IAudioEndpointVolume> &volume, std::wstring *id = nullptr) {
  Com<IMMDeviceEnumerator> all;
  Com<IMMDevice> device;
  if (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all.it)))) return false;
  if (FAILED(name ? all->GetDevice(name, &device.it) : all->GetDefaultAudioEndpoint(eRender, eMultimedia, &device.it))) return false;
  if (id) {
    LPWSTR text = nullptr;
    if (FAILED(device->GetId(&text))) return false;
    *id = text;
    CoTaskMemFree(text);
  }
  return SUCCEEDED(device->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_ALL, nullptr, (void **)&volume.it));
}
/** Sets the volume, and writes down first what it was. */
static void loudness(float to) {
  Com<IAudioEndpointVolume> volume;
  std::wstring id;
  float level = 0;
  BOOL mute = FALSE;
  if (!output(nullptr, volume, &id) || FAILED(volume->GetMasterVolumeLevelScalar(&level)) || FAILED(volume->GetMute(&mute))) return;
  if (!saved.sounds.count(id)) {
    saved.sounds[id] = {level, mute};
    if (!save()) return;
  }
  if (std::fabs(level - to) > 0.005f) volume->SetMasterVolumeLevelScalar(to, nullptr);
  if (mute) volume->SetMute(FALSE, nullptr);
}

// --- Sticky, Toggle and Filter Keys ----------------------------------------------------------------------------------
// Five presses of Shift, or Shift held for eight seconds, is something a toddler does.

static STICKYKEYS sticky{sizeof(STICKYKEYS), 0};
static TOGGLEKEYS toggle{sizeof(TOGGLEKEYS), 0};
static FILTERKEYS filter{sizeof(FILTERKEYS), 0, 0, 0, 0, 0};
static void readKeys() {
  SystemParametersInfoW(SPI_GETSTICKYKEYS, sizeof sticky, &sticky, 0);
  SystemParametersInfoW(SPI_GETTOGGLEKEYS, sizeof toggle, &toggle, 0);
  SystemParametersInfoW(SPI_GETFILTERKEYS, sizeof filter, &filter, 0);
}
static void writeKeys(DWORD s, DWORD t, DWORD f) {
  readKeys(); // the filter's times are kept
  sticky.dwFlags = s;
  toggle.dwFlags = t;
  filter.dwFlags = f;
  SystemParametersInfoW(SPI_SETSTICKYKEYS, sizeof sticky, &sticky, 0);
  SystemParametersInfoW(SPI_SETTOGGLEKEYS, sizeof toggle, &toggle, 0);
  SystemParametersInfoW(SPI_SETFILTERKEYS, sizeof filter, &filter, 0);
}

static void restore() {
  std::wifstream in(file().c_str());
  if (!in) return;
  Saved was;
  in >> was.keys >> was.sticky >> was.toggle >> was.filter;
  if (in && was.keys) writeKeys(was.sticky, was.toggle, was.filter);
  Sound sound;
  std::wstring id;
  while (in >> sound.level >> sound.mute && in.get() && std::getline(in, id)) {
    Com<IAudioEndpointVolume> volume;
    if (!output(id.c_str(), volume)) continue;
    volume->SetMasterVolumeLevelScalar(sound.level, nullptr);
    volume->SetMute(sound.mute, nullptr);
  }
  in.close();
  DeleteFileW(file().c_str());
}

// --- Keys and clicks -------------------------------------------------------------------------------------------------

/** Marks the keys that this program presses itself. */
static const ULONG_PTR OURS = 0x4B4E4154;
static const UINT PRESS = WM_APP + 1;
/** Keys that Windows has given to nothing (0x97 to 0x9B), at the places of F13 to F17 on a keyboard. The real F13 to F17
    can be shortcuts in other programs. The app sees a key it knows no place for, and answers it like any other. */
enum : WORD { AS_SHIFT = 0x97, AS_CTRL, AS_ALT, AS_WIN, AS_OTHER };
static const WORD F13_PLACE = 0x64;

static HHOOK keyHook, mouseHook;
static bool touchpad;
static HANDLE app;
static DWORD appPid, mainThread;
/** Keys and buttons whose press was held back, so that the release is too. */
static bool taken[256];
static unsigned takenButtons;
static bool shift[2], ctrl[2], alt[2], escape;
static UINT_PTR emergency;

static void press(WORD key, bool down) {
  INPUT one{};
  one.type = INPUT_KEYBOARD;
  one.ki.wVk = key;
  one.ki.wScan = key >= AS_SHIFT && key <= AS_OTHER ? (WORD)(F13_PLACE + key - AS_SHIFT) : (WORD)MapVirtualKeyW(key, MAPVK_VK_TO_VSC);
  one.ki.dwFlags = down ? 0 : KEYEVENTF_KEYUP;
  one.ki.dwExtraInfo = OURS;
  SendInput(1, &one, sizeof one);
}
/** Letters, digits, signs and the like, which do nothing in the system when no modifier is down. */
static bool plain(DWORD key) {
  return (key >= '0' && key <= '9') || (key >= 'A' && key <= 'Z') || (key >= VK_NUMPAD0 && key <= VK_F12 && key != VK_SEPARATOR) ||
         (key >= VK_PRIOR && key <= VK_DOWN) || (key >= VK_OEM_1 && key <= 0xC2) || (key >= VK_OEM_4 && key <= VK_OEM_8) ||
         key == VK_BACK || key == VK_TAB || key == VK_CLEAR || key == VK_RETURN || key == VK_ESCAPE || key == VK_SPACE ||
         key == VK_INSERT || key == VK_DELETE || key == VK_OEM_102;
}
static WORD standIn(DWORD key) {
  switch (key) {
    case VK_SHIFT: case VK_LSHIFT: case VK_RSHIFT: return AS_SHIFT;
    case VK_CONTROL: case VK_LCONTROL: case VK_RCONTROL: return AS_CTRL;
    case VK_MENU: case VK_LMENU: case VK_RMENU: return AS_ALT;
    case VK_LWIN: case VK_RWIN: return AS_WIN;
    default: return AS_OTHER;
  }
}
/** Ctrl, Alt, Shift and Escape for three seconds: the way out if the app hangs. */
static void watch(DWORD key, bool down) {
  if (key == VK_LSHIFT || key == VK_RSHIFT) shift[key - VK_LSHIFT] = down;
  else if (key == VK_LCONTROL || key == VK_RCONTROL) ctrl[key - VK_LCONTROL] = down;
  else if (key == VK_LMENU || key == VK_RMENU) alt[key - VK_LMENU] = down;
  else if (key == VK_ESCAPE) escape = down;
  else return;
  bool held = (shift[0] || shift[1]) && (ctrl[0] || ctrl[1]) && (alt[0] || alt[1]) && escape;
  if (held && !emergency) {
    emergency = SetTimer(nullptr, 0, 3000, [](HWND, UINT, UINT_PTR, DWORD) { TerminateProcess(app, 1); });
  } else if (!held && emergency) {
    KillTimer(nullptr, emergency);
    emergency = 0;
  }
}
static LRESULT CALLBACK onKey(int code, WPARAM what, LPARAM about) {
  auto &one = *(KBDLLHOOKSTRUCT *)about;
  if (code != HC_ACTION || one.dwExtraInfo == OURS) return CallNextHookEx(nullptr, code, what, about);
  bool down = !(one.flags & LLKHF_UP);
  DWORD key = one.vkCode & 0xFF;
  watch(key, down);
  if (plain(key)) return CallNextHookEx(nullptr, code, what, about);
  if (!down && !taken[key]) return CallNextHookEx(nullptr, code, what, about); // pressed before the lock
  // Pressing it from here would hold up every other key.
  if (taken[key] != down) PostThreadMessageW(mainThread, PRESS, standIn(key), down);
  taken[key] = down;
  return 1;
}
static LRESULT CALLBACK onMouse(int code, WPARAM what, LPARAM about) {
  if (code != HC_ACTION) return CallNextHookEx(nullptr, code, what, about);
  auto &one = *(MSLLHOOKSTRUCT *)about;
  bool pass = false;
  auto button = [&](unsigned bit, bool down) {
    pass = !down && !(takenButtons & bit);
    takenButtons = down ? takenButtons | bit : takenButtons & ~bit;
  };
  switch (what) {
    case WM_LBUTTONDOWN: case WM_LBUTTONUP: button(1, what == WM_LBUTTONDOWN); break;
    case WM_RBUTTONDOWN: case WM_RBUTTONUP: button(2, what == WM_RBUTTONDOWN); break;
    case WM_MBUTTONDOWN: case WM_MBUTTONUP: button(4, what == WM_MBUTTONDOWN); break;
    case WM_XBUTTONDOWN: case WM_XBUTTONUP: button(8u << HIWORD(one.mouseData), what == WM_XBUTTONDOWN); break;
    default: pass = touchpad; // movement and scrolling
  }
  return pass ? CallNextHookEx(nullptr, code, what, about) : 1;
}
/** Also done again and again: Windows takes away a hook that has been slow, without a word, and the newest goes first. */
static bool hook() {
  HINSTANCE self = GetModuleHandleW(nullptr);
  HHOOK keys = SetWindowsHookExW(WH_KEYBOARD_LL, onKey, self, 0), mouse = SetWindowsHookExW(WH_MOUSE_LL, onMouse, self, 0);
  if (keyHook) UnhookWindowsHookEx(keyHook);
  if (mouseHook) UnhookWindowsHookEx(mouseHook);
  keyHook = keys;
  mouseHook = mouse;
  return keys && mouse;
}

// --- The app's window ------------------------------------------------------------------------------------------------

static HWND window() {
  static HWND found;
  DWORD pid = 0;
  if (found && GetWindowThreadProcessId(found, &pid) && pid == appPid) return found;
  found = nullptr;
  EnumWindows([](HWND one, LPARAM) -> BOOL {
    DWORD owner = 0;
    GetWindowThreadProcessId(one, &owner);
    if (owner != appPid || !IsWindowVisible(one) || GetWindow(one, GW_OWNER)) return TRUE;
    found = one;
    return FALSE;
  }, 0);
  return found;
}
/** Swipes from the edge of a touchscreen open the system's panels. A fullscreen window may say no to them. */
static void edges(HWND to, bool off) {
  static const PROPERTYKEY noSwipes = {{0x32CE38B2, 0x2C9A, 0x41B1, {0x9B, 0xC5, 0xB3, 0x78, 0x43, 0x94, 0xAA, 0x44}}, 2};
  Com<IPropertyStore> store;
  if (!to || FAILED(SHGetPropertyStoreForWindow(to, IID_PPV_ARGS(&store.it)))) return;
  PROPVARIANT value{};
  value.vt = VT_BOOL;
  value.boolVal = off ? VARIANT_TRUE : VARIANT_FALSE;
  if (SUCCEEDED(store->SetValue(noSwipes, value))) store->Commit();
}
/** Gives the keyboard back to the app if something else has taken it. */
static void focus() {
  HWND front = GetForegroundWindow(), to = window();
  DWORD pid = 0;
  if (!front || !to) return; // nothing is in front while the computer is locked or asks for a password
  DWORD thread = GetWindowThreadProcessId(front, &pid);
  if (pid == appPid) return;
  DWORD self = GetCurrentThreadId();
  AttachThreadInput(self, thread, TRUE);
  BringWindowToTop(to);
  BOOL done = SetForegroundWindow(to);
  AttachThreadInput(self, thread, FALSE);
  if (done && GetForegroundWindow() == to) return;
  // Windows lets a program take the front only just after a key press.
  press(VK_MENU, true);
  press(VK_MENU, false);
  SetForegroundWindow(to);
}

static void note(const char *what);
/** Win+G, Win+Alt+R and their like bring up the Xbox Game Bar, over the app and with the keyboard. It hears them even
    when they are held back here, and turning it off in the registry does not help. But it needs a second to start, so
    it is ended before it has drawn anything. */
static void noGameBar() {
  HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (all == INVALID_HANDLE_VALUE) return;
  PROCESSENTRY32W one{};
  one.dwSize = sizeof one;
  for (BOOL more = Process32FirstW(all, &one); more; more = Process32NextW(all, &one)) {
    if (_wcsicmp(one.szExeFile, L"GameBar.exe")) continue;
    if (HANDLE process = OpenProcess(PROCESS_TERMINATE, FALSE, one.th32ProcessID)) {
      note(TerminateProcess(process, 0) ? "ended the Game Bar" : "could not end the Game Bar");
      CloseHandle(process);
    } else {
      note("could not reach the Game Bar");
    }
  }
  CloseHandle(all);
}

/** For finding out what is slow: KNATTRA_LOCK_LOG=1 */
static void note(const char *what) {
  static const bool wanted = GetEnvironmentVariableW(L"KNATTRA_LOCK_LOG", nullptr, 0) > 0;
  static const ULONGLONG start = GetTickCount64();
  if (!wanted) return;
  std::string line = "lock helper " + std::to_string(GetTickCount64() - start) + " ms: " + what + "\n";
  DWORD done;
  WriteFile(GetStdHandle(STD_ERROR_HANDLE), line.data(), (DWORD)line.size(), &done, nullptr);
}

static int hold(float volume, bool sets) {
  note("begins");
  mainThread = GetCurrentThreadId();
  app = OpenProcess(SYNCHRONIZE | PROCESS_TERMINATE, FALSE, appPid);
  restore();
  note("restored");
  readKeys();
  saved.keys = true;
  saved.sticky = sticky.dwFlags;
  saved.toggle = toggle.dwFlags;
  saved.filter = filter.dwFlags;
  // A slow hook lets keys through.
  SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
  note("keys read");
  // The app writes down how this ended.
  int why = !app ? 10 : !save() ? 11 : 0;
  // Before the hooks: Windows passes every key to them first, and would wait for this thread while it waits for Windows.
  if (!why) writeKeys(saved.sticky & ~SKF_HOTKEYACTIVE, saved.toggle & ~TKF_HOTKEYACTIVE, saved.filter & ~FKF_HOTKEYACTIVE);
  note("keys set");
  if (!why && !hook()) why = 12;
  if (why) {
    restore();
    say("failed");
    return why;
  }
  note("hooked");
  // A modifier that is down since before the lock would make shortcuts of the child's keys.
  bool first = true;
  for (WORD key : std::initializer_list<WORD>{VK_LSHIFT, VK_RSHIFT, VK_LCONTROL, VK_RCONTROL, VK_LMENU, VK_RMENU, VK_LWIN, VK_RWIN}) {
    if (!(GetAsyncKeyState(key) & 0x8000)) continue;
    if (first) { press(AS_OTHER, true); press(AS_OTHER, false); } // or letting go of Win alone opens the Start menu
    first = false;
    press(key, false);
  }
  note("modifiers up");
  // However the app ends, its end of stdin closes.
  std::thread([] {
    char bytes[64];
    DWORD got;
    while (ReadFile(GetStdHandle(STD_INPUT_HANDLE), bytes, sizeof bytes, &got, nullptr) && got) {}
    PostThreadMessageW(mainThread, WM_QUIT, 20, 0);
  }).detach();
  std::thread([] {
    WaitForSingleObject(app, INFINITE);
    PostThreadMessageW(mainThread, WM_QUIT, 21, 0);
  }).detach();
  // Sound and windows can be slow to answer, so they are kept away from the hooks.
  static std::atomic<bool> over{false};
  std::thread helper([=] {
    if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return;
    if (sets) loudness(volume);
    edges(window(), true);
    for (int i = 1; !over; i++) {
      Sleep(100);
      if (over) break;
      focus();
      if (sets && i % 10 == 0) loudness(volume);
    }
    edges(window(), false);
    CoUninitialize();
  });
  // By itself, as taking the front from a program that does not answer can take long.
  std::thread games([] {
    for (; !over; Sleep(100)) noGameBar();
  });
  SetTimer(nullptr, 0, 2000, [](HWND, UINT, UINT_PTR, DWORD) { if (!hook()) PostQuitMessage(13); });
  note("ready");
  say("locked");
  MSG message;
  while (GetMessageW(&message, nullptr, 0, 0) > 0) {
    if (message.message == PRESS) press((WORD)message.wParam, message.lParam != 0);
    else DispatchMessageW(&message);
  }
  if (keyHook) UnhookWindowsHookEx(keyHook);
  if (mouseHook) UnhookWindowsHookEx(mouseHook);
  for (WORD key = AS_SHIFT; key <= AS_OTHER; key++) if (GetAsyncKeyState(key) & 0x8000) press(key, false);
  over = true;
  helper.join();
  games.join();
  restore();
  return (int)message.wParam;
}

static const char *check() {
  if (!hook()) return "failed";
  UnhookWindowsHookEx(keyHook);
  UnhookWindowsHookEx(mouseHook);
  Com<IAudioEndpointVolume> volume;
  return output(nullptr, volume) ? "ready" : "partial";
}

int wmain(int count, wchar_t **words) {
  std::wstring command = count > 1 ? words[1] : L"";
  if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return 1;
  int result = 0;
  if (command == L"check") {
    say(check());
  } else if (command == L"restore") {
    restore();
  } else if (command == L"hold" && count > 2 && (appPid = (DWORD)_wtoi(words[2])) != 0) {
    for (int i = 4; i < count; i++) touchpad = touchpad || std::wstring(words[i]) == L"touchpad";
    result = hold(count > 3 ? (float)_wtof(words[3]) : 0, count > 3);
  } else {
    result = 2;
  }
  ExitProcess(result); // two threads may still be waiting
}
