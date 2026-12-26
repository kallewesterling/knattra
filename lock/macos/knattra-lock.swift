// Keeps macOS away from the keyboard and mouse while Knattra is locked (spec §7.3).
//
//   knattra-lock check              ready, or permission if the adult has not allowed it yet
//   knattra-lock ask                show the system's question about the Accessibility permission
//   knattra-lock hold PID [VOLUME [touchpad]]
//                                   lock, and stay locked until stdin closes, then restore;
//                                   with "touchpad" movements reach the app, for turning the world
//   knattra-lock restore            put back what a lock that was killed had changed
//
// The app itself hides the Dock and the menu bar and stops app switching, force quit and logging out (Electron's
// kiosk mode). This program takes the rest: it sees every event before the system does, and passes on plain keys
// only. macOS allows that with the Accessibility permission. Without it this only sets the volume, and many shortcuts
// still work (docs/LEAKS.md). An app from the App Store lives in a sandbox and can never have that permission.
//
// Nothing outlives this process but the volume and Caps Lock. They are written down, so that a later run can put them back.
import AppKit
import CoreAudio
import IOKit.hid

let arguments = CommandLine.arguments
let sandboxed = ProcessInfo.processInfo.environment["APP_SANDBOX_CONTAINER_ID"] != nil
let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Knattra")
let file = folder.appendingPathComponent("lock.json")

func say(_ text: String) {
  print(text)
  fflush(stdout)
}

// MARK: Sound

func property(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope, _ element: UInt32 = 0) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: element)
}
func get<T: BitwiseCopyable>(_ object: AudioObjectID, _ address: AudioObjectPropertyAddress, _ start: T) -> T? {
  var address = address, value = start, size = UInt32(MemoryLayout<T>.size)
  guard AudioObjectHasProperty(object, &address) else { return nil }
  return AudioObjectGetPropertyData(object, &address, 0, nil, &size, &value) == noErr ? value : nil
}
@discardableResult
func set<T: BitwiseCopyable>(_ object: AudioObjectID, _ address: AudioObjectPropertyAddress, _ to: T) -> Bool {
  var address = address, value = to, may = DarwinBoolean(false)
  guard AudioObjectHasProperty(object, &address), AudioObjectIsPropertySettable(object, &address, &may) == noErr, may.boolValue else { return false }
  return AudioObjectSetPropertyData(object, &address, 0, nil, UInt32(MemoryLayout<T>.size), &value) == noErr
}
let system = AudioObjectID(kAudioObjectSystemObject)
func output() -> AudioObjectID? {
  get(system, property(kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal), AudioObjectID(0)).flatMap { $0 == 0 ? nil : $0 }
}
func uid(_ device: AudioObjectID) -> String? {
  let found = get(device, property(kAudioDevicePropertyDeviceUID, kAudioObjectPropertyScopeGlobal), UInt(0)) ?? 0
  return UnsafeRawPointer(bitPattern: found).map { Unmanaged<CFString>.fromOpaque($0).takeRetainedValue() as String }
}
func device(named name: String) -> AudioObjectID? {
  var address = property(kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal), size = UInt32(0)
  guard AudioObjectGetPropertyDataSize(system, &address, 0, nil, &size) == noErr else { return nil }
  var all = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
  guard AudioObjectGetPropertyData(system, &address, 0, nil, &size, &all) == noErr else { return nil }
  return all.first { uid($0) == name }
}
/// Some outputs have one level, others one for each side. A screen's loudspeakers often have none.
let elements: [UInt32] = [kAudioObjectPropertyElementMain, 1, 2]
func levels(_ device: AudioObjectID) -> [String: Float32] {
  var found: [String: Float32] = [:]
  for element in elements { found[String(element)] = get(device, property(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput, element), Float32(0)) }
  return found
}
func mute(_ device: AudioObjectID) -> UInt32? { get(device, property(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput), UInt32(0)) }

// MARK: What must be put back

struct Saved: Codable {
  struct Sound: Codable { var levels: [String: Float32]; var mute: UInt32? }
  var sounds: [String: Sound] = [:]
  var capsLock: Bool?
}
var saved = Saved()
func save() {
  try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  try? JSONEncoder().encode(saved).write(to: file, options: .atomic)
}

/// Caps Lock is kept by the keyboard driver, so a press that is swallowed still switches it.
func capsLock(_ to: Bool? = nil) -> Bool? {
  let service = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching(kIOHIDSystemClass))
  guard service != 0 else { return nil }
  defer { IOObjectRelease(service) }
  var connection: io_connect_t = 0
  guard IOServiceOpen(service, mach_task_self_, UInt32(kIOHIDParamConnectType), &connection) == KERN_SUCCESS else { return nil }
  defer { IOServiceClose(connection) }
  if let to { IOHIDSetModifierLockState(connection, Int32(kIOHIDCapsLockState), to) }
  var on = false
  return IOHIDGetModifierLockState(connection, Int32(kIOHIDCapsLockState), &on) == KERN_SUCCESS ? on : nil
}

/// Sets the volume of the output in use, and remembers what it was. Called again now and then: headphones that are
/// connected during play are another output with a level of their own.
func loudness(_ volume: Float32) {
  guard let device = output(), let name = uid(device), saved.sounds[name] == nil else { return }
  saved.sounds[name] = Saved.Sound(levels: levels(device), mute: mute(device))
  save()
  for element in elements { set(device, property(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput, element), volume) }
  set(device, property(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput), UInt32(0))
}
func restore() {
  guard let data = try? Data(contentsOf: file) else { return }
  if let before = try? JSONDecoder().decode(Saved.self, from: data) {
    for (name, sound) in before.sounds {
      guard let device = device(named: name) else { continue }
      for (element, level) in sound.levels {
        set(device, property(kAudioDevicePropertyVolumeScalar, kAudioObjectPropertyScopeOutput, UInt32(element) ?? 0), level)
      }
      if let mute = sound.mute { set(device, property(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput), mute) }
    }
    if let on = before.capsLock, capsLock() != on { _ = capsLock(on) }
  }
  try? FileManager.default.removeItem(at: file)
}

// MARK: Keys

/// Keys that do something in macOS by themselves: Mission Control, Launchpad, Spotlight, Dictation, Do Not Disturb,
/// Globe, and brightness on older keyboards.
let systemKeys: Set<Int64> = [160, 130, 131, 177, 176, 178, 179, 144, 145, 107, 113]
/// Nothing in macOS listens for F16 to F20. The app sees a key it knows no place for, and answers it like any other.
let plain: Int64 = 90
let modifiers: [Int64: (flag: CGEventFlags, becomes: Int64)] = [
  56: (.maskShift, 106), 60: (.maskShift, 106), 59: (.maskControl, 64), 62: (.maskControl, 64),
  58: (.maskAlternate, 79), 61: (.maskAlternate, 79), 55: (.maskCommand, 80), 54: (.maskCommand, 80), 63: (.maskSecondaryFn, 90),
]
let escape: Int64 = 53
let all: CGEventFlags = [.maskShift, .maskControl, .maskAlternate]

final class Lock {
  let pid: pid_t, touchpad: Bool
  var tap: CFMachPort?
  var emergency: DispatchWorkItem?
  init(pid: pid_t, touchpad: Bool) { (self.pid, self.touchpad) = (pid, touchpad) }

  /// What the system and the app get to see of an event: nil for nothing.
  func pass(_ event: CGEvent, _ type: CGEventType) -> CGEvent? {
    let code = event.getIntegerValueField(.keyboardEventKeycode)
    switch type {
    case .keyDown, .keyUp:
      if code == escape { watch(type == .keyDown && event.flags.contains(all)) }
      if systemKeys.contains(code) { event.setIntegerValueField(.keyboardEventKeycode, value: plain) }
      event.flags = [] // no shortcut is left, neither the system's nor the app's, and every key tells when it comes up
      return event
    case .flagsChanged:
      if !event.flags.contains(all) { watch(false) }
      let (down, becomes) = modifiers[code].map { (event.flags.contains($0.flag), $0.becomes) } ?? (true, plain)
      guard modifiers[code] != nil || code == 57 else { return nil }
      if code == 57 { return key(plain, down: true) } // Caps Lock tells of a press only
      return key(becomes, down: down)
    case .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged, .scrollWheel:
      return touchpad ? event : nil
    default:
      // Volume, brightness and playing: the press is in the high bits, and is answered like a key.
      guard type.rawValue == 14, let other = NSEvent(cgEvent: event), other.subtype.rawValue == 8 else {
        // Clicks, and gestures with several fingers (18 to 20 and 29 to 34). What is left is no input.
        return [1, 2, 3, 4, 14, 18, 19, 20, 25, 26, 29, 30, 31, 32, 33, 34].contains(type.rawValue) ? nil : event
      }
      return key(plain, down: (other.data1 >> 8) & 0xff == 0x0a)
    }
  }
  private func key(_ code: Int64, down: Bool) -> CGEvent? {
    let made = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: down)
    made?.flags = []
    return made
  }
  /// Ctrl, Alt, Shift and Escape for three seconds: the way out if the app hangs.
  private func watch(_ held: Bool) {
    if !held {
      emergency?.cancel()
      emergency = nil
    } else if emergency == nil {
      let end = DispatchWorkItem { [pid] in
        kill(pid, SIGKILL)
        finish()
      }
      emergency = end
      DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: end)
    }
  }
  func engage() -> Bool {
    let callback: CGEventTapCallBack = { _, type, event, info in
      let lock = Unmanaged<Lock>.fromOpaque(info!).takeUnretainedValue()
      if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
        if let tap = lock.tap { CGEvent.tapEnable(tap: tap, enable: true) }
        return nil
      }
      guard let kept = lock.pass(event, type) else { return nil }
      return kept === event ? Unmanaged.passUnretained(event) : Unmanaged.passRetained(kept)
    }
    // Everything, before anything else in the system sees it.
    tap = CGEvent.tapCreate(tap: .cghidEventTap, place: .headInsertEventTap, options: .defaultTap, eventsOfInterest: ~0,
                            callback: callback, userInfo: Unmanaged.passUnretained(self).toOpaque())
    guard let tap else { return false }
    CFRunLoopAddSource(CFRunLoopGetMain(), CFMachPortCreateRunLoopSource(nil, tap, 0), .commonModes)
    CGEvent.tapEnable(tap: tap, enable: true)
    return CGEvent.tapIsEnabled(tap: tap)
  }
}

func finish() -> Never {
  restore()
  exit(0)
}

func check() -> String {
  !sandboxed && AXIsProcessTrusted() ? "ready" : "permission"
}

func hold(_ pid: pid_t, _ volume: Float32?, _ touchpad: Bool) -> Never {
  restore()
  let lock = Lock(pid: pid, touchpad: touchpad)
  saved.capsLock = sandboxed ? nil : capsLock()
  save()
  if check() == "ready", !lock.engage() {
    say("failed")
    finish()
  }
  if let volume { loudness(volume) }
  // However the app ends, its end of stdin closes.
  let input = DispatchSource.makeReadSource(fileDescriptor: STDIN_FILENO, queue: .main)
  input.setEventHandler {
    var bytes = [UInt8](repeating: 0, count: 64)
    if read(STDIN_FILENO, &bytes, 64) <= 0 { finish() }
  }
  input.resume()
  let signals = [SIGTERM, SIGINT, SIGHUP].map { number in
    signal(number, SIG_IGN)
    let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
    source.setEventHandler { finish() }
    source.resume()
    return source
  }
  let clock = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
    if let volume { loudness(volume) }
    // Without its permission the lock is gone, and the app must know.
    if let tap = lock.tap, !CGEvent.tapIsEnabled(tap: tap) {
      CGEvent.tapEnable(tap: tap, enable: true)
      if !CGEvent.tapIsEnabled(tap: tap) { finish() }
    }
  }
  say("locked")
  withExtendedLifetime((lock, input, signals, clock)) { CFRunLoopRun() }
  finish()
}

@main
enum Knattra {
  static func main() {
    switch arguments.dropFirst().first {
    case "check": say(check())
    case "ask":
      _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
      say(check())
    case "hold":
      guard arguments.count > 2, let pid = pid_t(arguments[2]) else { exit(2) }
      hold(pid, arguments.count > 3 ? Float32(arguments[3]) : nil, arguments.dropFirst(4).contains("touchpad"))
    case "restore": restore()
    default:
      FileHandle.standardError.write(Data("knattra-lock check | ask | hold PID [VOLUME [touchpad]] | restore\n".utf8))
      exit(2)
    }
  }
}
