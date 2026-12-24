import Foundation
import WatchConnectivity

@MainActor
final class CompanionConnectivity: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = CompanionConnectivity()

    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    func send(_ routine: RepRoutine) {
        guard let data = try? JSONEncoder().encode(routine) else { return }
        WCSession.default.updateApplicationContext(["routine": data])
        WCSession.default.transferUserInfo(["routine": data])
    }

    nonisolated func session(
        _ session: WCSession,
        activationDidCompleteWith activationState: WCSessionActivationState,
        error: (any Error)?
    ) {}

    nonisolated func sessionDidBecomeInactive(_ session: WCSession) {}
    nonisolated func sessionDidDeactivate(_ session: WCSession) {}
}
