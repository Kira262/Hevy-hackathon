import SwiftUI

@main
struct RepQuestApp: App {
    @StateObject private var companion = CompanionConnectivity.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
