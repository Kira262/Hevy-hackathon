import Foundation
import WatchConnectivity

@MainActor
final class WatchRoutineStore: NSObject, ObservableObject, WCSessionDelegate {
    @Published var routine: RepRoutine?

    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    private func decodeRoutine(from context: [String: Any]) {
        guard let data = context["routine"] as? Data,
              let routine = try? JSONDecoder().decode(RepRoutine.self, from: data) else {
            return
        }
        self.routine = routine
    }

    nonisolated func session(
        _ session: WCSession,
        activationDidCompleteWith activationState: WCSessionActivationState,
        error: (any Error)?
    ) {
        Task { @MainActor in
            decodeRoutine(from: session.receivedApplicationContext)
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveApplicationContext applicationContext: [String : Any]
    ) {
        Task { @MainActor in
            decodeRoutine(from: applicationContext)
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveUserInfo userInfo: [String : Any] = [:]
    ) {
        Task { @MainActor in
            decodeRoutine(from: userInfo)
        }
    }
}
