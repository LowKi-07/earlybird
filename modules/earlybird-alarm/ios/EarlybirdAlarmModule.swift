import ExpoModulesCore
import SwiftUI
#if canImport(AlarmKit)
import AlarmKit
import AppIntents
#endif

// Earlybird's bridge to AlarmKit. On iOS 26+ it schedules real system alarms: they ring full screen over
// other apps and on the lock screen, like the Clock app. Both alarm buttons open Earlybird, where the wake
// mission (scan the TV) still has to be done; the app keeps follow-up alarms scheduled until then.

#if canImport(AlarmKit)
@available(iOS 26.0, *)
struct EarlybirdAlarmMeta: AlarmMetadata {}

// Runs when the alarm's Stop or "Open Earlybird" button is pressed: opens the app.
@available(iOS 26.0, *)
public struct OpenEarlybirdIntent: LiveActivityIntent {
  public static var title: LocalizedStringResource = "Open Earlybird"
  public static var description = IntentDescription("Opens Earlybird to finish the wake-up mission")
  public static var openAppWhenRun: Bool = true

  @Parameter(title: "alarmId")
  public var alarmId: String

  public init() {}
  public init(alarmId: String) { self.alarmId = alarmId }

  public func perform() async throws -> some IntentResult {
    EarlybirdAlarmModule.openedBy = alarmId
    return .result()
  }
}
#endif

public class EarlybirdAlarmModule: Module {
  static var openedBy: String? = nil

  public func definition() -> ModuleDefinition {
    Name("EarlybirdAlarm")

    // true when this iPhone can use AlarmKit (iOS 26 or later).
    Function("isAvailable") { () -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) { return true }
      #endif
      return false
    }

    // "authorized", "denied" or "notDetermined"; asks the user the first time.
    AsyncFunction("requestAuthorization") { () async -> String in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        var state = AlarmManager.shared.authorizationState
        if state == .notDetermined {
          state = (try? await AlarmManager.shared.requestAuthorization()) ?? .denied
        }
        switch state {
        case .authorized: return "authorized"
        case .denied: return "denied"
        default: return "notDetermined"
        }
      }
      #endif
      return "unavailable"
    }

    // Schedule one alarm at a fixed time. `id` must be a UUID string. Returns false if it failed.
    AsyncFunction("schedule") { (id: String, epochSeconds: Double, title: String, buttonLabel: String) async -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: id) else { return false }
        let stop = AlarmButton(text: LocalizedStringResource(stringLiteral: "Stop"), textColor: .white, systemImageName: "stop.circle")
        let open = AlarmButton(text: LocalizedStringResource(stringLiteral: buttonLabel), textColor: .white, systemImageName: "camera.viewfinder")
        let alert = AlarmPresentation.Alert(
          title: LocalizedStringResource(stringLiteral: title),
          stopButton: stop,
          secondaryButton: open,
          secondaryButtonBehavior: .custom
        )
        let attributes = AlarmAttributes<EarlybirdAlarmMeta>(
          presentation: AlarmPresentation(alert: alert),
          metadata: EarlybirdAlarmMeta(),
          tintColor: Color(red: 0.37, green: 0.36, blue: 0.90)
        )
        let config = AlarmManager.AlarmConfiguration<EarlybirdAlarmMeta>(
          countdownDuration: nil,
          schedule: .fixed(Date(timeIntervalSince1970: epochSeconds)),
          attributes: attributes,
          stopIntent: OpenEarlybirdIntent(alarmId: id),
          secondaryIntent: OpenEarlybirdIntent(alarmId: id),
          sound: .default
        )
        do {
          _ = try await AlarmManager.shared.schedule(id: uuid, configuration: config)
          return true
        } catch {
          print("[EarlybirdAlarm] schedule failed: \(error)")
          return false
        }
      }
      #endif
      return false
    }

    // Cancel one alarm (scheduled or ringing).
    Function("cancel") { (id: String) -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: id) else { return false }
        do {
          try AlarmManager.shared.cancel(id: uuid)
          return true
        } catch {
          return false
        }
      }
      #endif
      return false
    }

    // Stop an alarm that is ringing right now.
    Function("stop") { (id: String) -> Bool in
      #if canImport(AlarmKit)
      if #available(iOS 26.0, *) {
        guard let uuid = UUID(uuidString: id) else { return false }
        return (try? AlarmManager.shared.stop(id: uuid)) != nil
      }
      #endif
      return false
    }

    // The alarm id whose button opened the app, once (then cleared).
    Function("takeOpenedBy") { () -> String? in
      let id = EarlybirdAlarmModule.openedBy
      EarlybirdAlarmModule.openedBy = nil
      return id
    }
  }
}
