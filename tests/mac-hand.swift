// A hand and an eye for tests/leaks-mac.mjs: presses keys as a keyboard would, and tells what is on the screen.
// One command a line on stdin, one line of JSON back.
//   key MS CODE...     presses the keys in this order, holds them, and lets go
//   aux TYPE           a volume, brightness or play key
//   move X Y | click X Y
//   volume N           sets the level, 0 to 1
//   see                what a leaking shortcut would change
import AppKit
import CoreAudio

let flags: [CGKeyCode: CGEventFlags] = [
  55: .maskCommand, 56: .maskShift, 58: .maskAlternate, 59: .maskControl, 63: .maskSecondaryFn,
]
let source = CGEventSource(stateID: .hidSystemState)
var held: CGEventFlags = []
func press(_ code: CGKeyCode, _ down: Bool) {
  let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)!
  if let flag = flags[code] {
    if down { held.insert(flag) } else { held.remove(flag) }
    event.type = .flagsChanged
  }
  event.flags = held
  event.post(tap: .cghidEventTap)
  usleep(12_000)
}
func aux(_ type: Int) {
  for state in [0x0a, 0x0b] {
    NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: UInt(state << 8)), timestamp: 0,
                       windowNumber: 0, context: nil, subtype: 8, data1: type << 16 | state << 8, data2: -1)?.cgEvent?.post(tap: .cghidEventTap)
    usleep(20_000)
  }
}
func output() -> AudioObjectID {
  var id = AudioObjectID(0), size = UInt32(4)
  var address = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0)
  AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &id)
  return id
}
func volume(_ to: Float32? = nil) -> Float32? {
  let device = output()
  var found: Float32?
  for element: UInt32 in [0, 1, 2] {
    var address = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyVolumeScalar, mScope: kAudioObjectPropertyScopeOutput, mElement: element)
    guard AudioObjectHasProperty(device, &address) else { continue }
    if var to { AudioObjectSetPropertyData(device, &address, 0, nil, 4, &to) }
    var now = Float32(0), size = UInt32(4)
    if AudioObjectGetPropertyData(device, &address, 0, nil, &size, &now) == noErr { found = found ?? now }
  }
  return found
}
func see() -> [String: Any] {
  RunLoop.current.run(until: Date().addingTimeInterval(0.02)) // or the workspace keeps its old answer
  let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
  let shown = windows.filter { ($0[kCGWindowAlpha as String] as? Double ?? 1) > 0 }.map { window -> String in
    let box = window[kCGWindowBounds as String] as? [String: Double] ?? [:]
    return "\(window[kCGWindowOwnerName as String] ?? "?")/\(window[kCGWindowLayer as String] ?? "?") \(Int(box["Width"] ?? 0))x\(Int(box["Height"] ?? 0))"
  }
  let at = CGEvent(source: nil)?.location ?? .zero
  return ["front": NSWorkspace.shared.frontmostApplication?.localizedName ?? "none", "windows": shown.sorted(),
          "volume": volume().map { Double(($0 * 100).rounded()) } ?? -1, "mouse": [Int(at.x), Int(at.y)],
          "apps": NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }.compactMap(\.localizedName).sorted(),
          "caps": CGEventSource.flagsState(.hidSystemState).contains(.maskAlphaShift)]
}
while let line = readLine() {
  let words = line.split(separator: " ").map(String.init), numbers = words.dropFirst().compactMap(Double.init)
  var answer: [String: Any] = [:]
  switch words.first {
  case "key":
    let codes = numbers.dropFirst().map { CGKeyCode($0) }
    codes.forEach { press($0, true) }
    usleep(UInt32(numbers[0] * 1000))
    codes.reversed().forEach { press($0, false) }
  case "aux": aux(Int(numbers[0]))
  case "move", "click":
    let at = CGPoint(x: numbers[0], y: numbers[1])
    for type: CGEventType in words[0] == "move" ? [.mouseMoved] : [.mouseMoved, .leftMouseDown, .leftMouseUp] {
      CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
      usleep(20_000)
    }
  case "volume": _ = volume(Float32(numbers[0]))
  case "see": answer = see()
  case "may": answer = ["post": CGPreflightPostEventAccess(), "trusted": AXIsProcessTrusted()]
  default: answer = ["error": line]
  }
  print(String(data: try! JSONSerialization.data(withJSONObject: answer, options: .sortedKeys), encoding: .utf8)!)
  fflush(stdout)
}
