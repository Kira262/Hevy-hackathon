import Foundation

final class HevyClient {
    private let apiKey: String
    private let session: URLSession

    init(apiKey: String, session: URLSession = .shared) {
        self.apiKey = apiKey
        self.session = session
    }

    func routines() async throws -> [RepRoutine] {
        guard var components = URLComponents(string: "https://api.hevyapp.com/v1/routines") else {
            throw URLError(.badURL)
        }
        components.queryItems = [
            URLQueryItem(name: "page", value: "1"),
            URLQueryItem(name: "pageSize", value: "5"),
        ]
        guard let url = components.url else { throw URLError(.badURL) }

        var request = URLRequest(url: url)
        request.setValue(apiKey, forHTTPHeaderField: "api-key")
        request.timeoutInterval = 10

        let (data, response) = try await session.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse,
              (200...299).contains(httpResponse.statusCode) else {
            throw URLError(.badServerResponse)
        }

        let payload = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        guard let rawRoutines = payload?["routines"] as? [[String: Any]] else {
            return []
        }

        return rawRoutines.compactMap { rawRoutine in
            let id: String?
            if let stringId = rawRoutine["id"] as? String {
                id = stringId
            } else if let numberId = rawRoutine["id"] as? NSNumber {
                id = numberId.stringValue
            } else {
                id = nil
            }
            guard let id, let title = rawRoutine["title"] as? String else {
                return nil
            }
            let rawExercises = rawRoutine["exercises"] as? [[String: Any]] ?? []
            let exercises = rawExercises.enumerated().compactMap { index, rawExercise -> RepExercise? in
                let exerciseTitle = rawExercise["title"] as? String ?? "Unknown exercise"
                let templateId = rawExercise["exercise_template_id"] as? String
                let sets = rawExercise["sets"] as? [[String: Any]] ?? []
                let repValues = sets.compactMap { set -> String? in
                    if let reps = set["reps"] as? Int { return String(reps) }
                    if let range = set["rep_range"] as? [String: Any],
                       let start = range["start"] as? Int,
                       let end = range["end"] as? Int {
                        return "\(start)-\(end)"
                    }
                    if let seconds = set["duration_seconds"] as? Int { return "\(seconds)s" }
                    return nil
                }
                let target = Set(repValues).count == 1 ? (repValues.first ?? "Open") : (repValues.isEmpty ? "Open" : repValues.joined(separator: " / "))

                return RepExercise(
                    id: "\(id)-\(index)",
                    title: exerciseTitle,
                    sets: max(sets.count, 1),
                    target: target,
                    templateId: templateId
                )
            }
            return RepRoutine(id: id, title: title, exercises: exercises)
        }
    }
}
