// Presses keys as a keyboard would, and tells what is on the screen. For tests/leaks-windows.mjs, which writes one
// command on each line and gets one line of JSON back.
#include <windows.h>
#include <dwmapi.h>
#include <endpointvolume.h>
#include <mmdeviceapi.h>
#include <tlhelp32.h>
#include <cmath>
#include <iostream>
#include <set>
#include <sstream>
#include <string>
#include <vector>

static void send(WORD key, bool down) {
  INPUT one{};
  one.type = INPUT_KEYBOARD;
  one.ki.wVk = key;
  one.ki.wScan = (WORD)MapVirtualKeyW(key, MAPVK_VK_TO_VSC);
  static const std::set<WORD> extended = {VK_RCONTROL, VK_RMENU, VK_LWIN, VK_RWIN, VK_APPS, VK_LEFT, VK_RIGHT, VK_UP, VK_DOWN, VK_SNAPSHOT, VK_DELETE};
  one.ki.dwFlags = (down ? 0 : KEYEVENTF_KEYUP) | (extended.count(key) || key >= VK_BROWSER_BACK && key <= VK_LAUNCH_APP2 ? KEYEVENTF_EXTENDEDKEY : 0);
  SendInput(1, &one, sizeof one);
}
static void mouse(DWORD what, DWORD data = 0) {
  INPUT one{};
  one.type = INPUT_MOUSE;
  one.mi.dwFlags = what;
  one.mi.mouseData = data;
  SendInput(1, &one, sizeof one);
}
static void move(int x, int y) {
  INPUT one{};
  one.type = INPUT_MOUSE;
  one.mi.dwFlags = MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE;
  one.mi.dx = x * 65535 / (GetSystemMetrics(SM_CXSCREEN) - 1);
  one.mi.dy = y * 65535 / (GetSystemMetrics(SM_CYSCREEN) - 1);
  SendInput(1, &one, sizeof one);
}
static IAudioEndpointVolume *sound() {
  IMMDeviceEnumerator *all = nullptr;
  IMMDevice *device = nullptr;
  IAudioEndpointVolume *volume = nullptr;
  if (SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all))) &&
      SUCCEEDED(all->GetDefaultAudioEndpoint(eRender, eMultimedia, &device)))
    device->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_ALL, nullptr, (void **)&volume);
  return volume;
}
static std::string name(HWND window) {
  DWORD pid = 0, size = MAX_PATH;
  GetWindowThreadProcessId(window, &pid);
  char path[MAX_PATH] = "?", kind[200] = "";
  if (HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid)) {
    QueryFullProcessImageNameA(process, 0, path, &size);
    CloseHandle(process);
  }
  GetClassNameA(window, kind, sizeof kind);
  std::string program = path;
  std::string text = program.substr(program.find_last_of('\\') + 1) + "/" + kind, clean;
  for (char one : text) clean += one == '"' || one == '\\' || one < ' ' ? '_' : one;
  return clean;
}
/** The Game Bar's window is in none of the lists, but it runs only when it has been called. */
static bool gameBar() {
  PROCESSENTRY32W one{};
  one.dwSize = sizeof one;
  bool found = false;
  HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  for (BOOL more = Process32FirstW(all, &one); more && !found; more = Process32NextW(all, &one)) found = !_wcsicmp(one.szExeFile, L"GameBar.exe");
  CloseHandle(all);
  return found;
}
static std::string see() {
  std::ostringstream out;
  HWND front = GetForegroundWindow();
  int volume = -1;
  if (auto *one = sound()) {
    float level = 0;
    one->GetMasterVolumeLevelScalar(&level);
    volume = (int)std::lround(level * 100);
  }
  DWORD other = GetWindowThreadProcessId(front, nullptr);
  AttachThreadInput(GetCurrentThreadId(), other, TRUE);
  int toggles = (GetKeyState(VK_CAPITAL) & 1) | (GetKeyState(VK_NUMLOCK) & 1) << 1;
  AttachThreadInput(GetCurrentThreadId(), other, FALSE);
  STICKYKEYS sticky{sizeof(STICKYKEYS), 0};
  SystemParametersInfoW(SPI_GETSTICKYKEYS, sizeof sticky, &sticky, 0);
  out << "{\"front\":\"" << (front ? name(front) : "nothing") << "\",\"volume\":" << volume << ",\"toggles\":" << toggles << ",\"clipboard\":"
      << GetClipboardSequenceNumber() << ",\"stickyOn\":" << (sticky.dwFlags & SKF_STICKYKEYSON) << ",\"stickyKey\":" << (sticky.dwFlags & SKF_HOTKEYACTIVE)
      << ",\"gameBar\":" << gameBar() << ",\"windows\":[";
  // Not EnumWindows, which leaves out the Start menu and the other panels of the system.
  bool first = true;
  for (HWND one = nullptr; (one = FindWindowExW(nullptr, one, nullptr, nullptr)) != nullptr;) {
    DWORD cloaked = 0;
    RECT box;
    DwmGetWindowAttribute(one, DWMWA_CLOAKED, &cloaked, sizeof cloaked);
    if (!IsWindowVisible(one) || cloaked || !GetWindowRect(one, &box) || box.right - box.left < 8 || box.bottom - box.top < 8) continue;
    out << (first ? "" : ",") << "\"" << name(one) << " " << box.right - box.left << "x" << box.bottom - box.top << "\"";
    first = false;
  }
  out << "]}";
  return out.str();
}

int wmain() {
  if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return 1;
  SetProcessDPIAware();
  std::string line;
  while (std::getline(std::cin, line)) {
    std::istringstream in(line);
    std::string what, answer = "{}";
    in >> what;
    if (what == "key") {
      int ms, key;
      std::vector<WORD> keys;
      in >> ms;
      while (in >> key) keys.push_back((WORD)key);
      for (WORD one : keys) { send(one, true); Sleep(15); }
      Sleep(ms);
      for (size_t i = keys.size(); i--;) { send(keys[i], false); Sleep(15); }
    } else if (what == "click" || what == "right" || what == "move") {
      int x, y;
      in >> x >> y;
      move(x, y);
      Sleep(20);
      if (what == "click") { mouse(MOUSEEVENTF_LEFTDOWN); Sleep(30); mouse(MOUSEEVENTF_LEFTUP); }
      if (what == "right") { mouse(MOUSEEVENTF_RIGHTDOWN); Sleep(30); mouse(MOUSEEVENTF_RIGHTUP); }
    } else if (what == "volume") {
      float to;
      in >> to;
      if (auto *one = sound()) one->SetMasterVolumeLevelScalar(to, nullptr);
    } else if (what == "raw") {
      INPUT one{};
      one.type = INPUT_KEYBOARD;
      in >> one.ki.wVk >> one.ki.wScan;
      SendInput(1, &one, sizeof one);
      Sleep(40);
      one.ki.dwFlags = KEYEVENTF_KEYUP;
      SendInput(1, &one, sizeof one);
    } else if (what == "front") {
      // A program that a script starts stays behind the others, unlike one that somebody opens.
      std::string program;
      in >> program;
      for (HWND one = nullptr; (one = FindWindowExW(nullptr, one, nullptr, nullptr)) != nullptr;) {
        if (!IsWindowVisible(one) || name(one).rfind(program + "/Chrome_WidgetWin", 0) != 0) continue;
        send(VK_MENU, true);
        SetForegroundWindow(one);
        send(VK_MENU, false);
        break;
      }
    } else if (what == "consoles") {
      for (HWND one = nullptr; (one = FindWindowExW(nullptr, one, L"ConsoleWindowClass", nullptr)) != nullptr;) ShowWindowAsync(one, SW_HIDE);
    } else if (what == "see") {
      answer = see();
    }
    std::cout << answer << std::endl;
  }
  return 0;
}
