import SwiftUI

@main
struct RepQuestWatchApp: App {
    @StateObject private var store = WatchRoutineStore()

    var body: some Scene {
        WindowGroup {
            WatchContentView()
                .environmentObject(store)
        }
    }
}
