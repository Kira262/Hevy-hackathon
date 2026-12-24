import Foundation
import SwiftUI

extension Color {
    static let lime = Color(red: 223 / 255, green: 255 / 255, blue: 63 / 255)
}

struct RepExercise: Identifiable, Codable, Equatable {
    let id: String
    let title: String
    let sets: Int
    let target: String
    let templateId: String?

    var targetReps: Int {
        Int(target.components(separatedBy: CharacterSet.decimalDigits.inverted).first ?? "") ?? 8
    }

    var isChestExercise: Bool {
        let title = title.lowercased()
        return ["bench press", "chest press", "chest fly", "chest", "pec deck", "push up", "push-up"]
            .contains { title.contains($0) }
    }
}

struct RepRoutine: Identifiable, Codable, Equatable {
    let id: String
    let title: String
    let exercises: [RepExercise]
}
