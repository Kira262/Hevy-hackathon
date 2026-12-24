import SwiftUI

struct ContentView: View {
    @State private var apiKey = APIKeyStorage.get() ?? ""
    @State private var routines: [RepRoutine] = []
    @State private var status = "Sample mode"
    @State private var isLoading = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Hevy") {
                    SecureField("Personal API key", text: $apiKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Button(isLoading ? "Loading..." : "Load routines") {
                        loadRoutines()
                    }
                    .disabled(apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isLoading)

                    if status != "Sample mode" {
                        Text(status)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Routines") {
                    if routines.isEmpty {
                        Text("No routines loaded")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(routines) { routine in
                        Button {
                            CompanionConnectivity.shared.send(routine)
                            status = "Sent \(routine.title) to Apple Watch"
                        } label: {
                            VStack(alignment: .leading) {
                                Text(routine.title)
                                    .foregroundStyle(.primary)
                                Text("\(routine.exercises.count) exercises")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Rep Quest")
        }
    }

    private func loadRoutines() {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty else { return }

        APIKeyStorage.set(key)
        isLoading = true
        status = "Loading..."

        Task {
            do {
                let loaded = try await HevyClient(apiKey: key).routines()
                routines = loaded
                status = loaded.isEmpty ? "No routines returned" : "\(loaded.count) routines loaded"
            } catch {
                routines = []
                status = "Could not load Hevy routines"
            }
            isLoading = false
        }
    }
}
