import SwiftUI
import CoreMotion

enum WatchMode {
    case start
    case set
    case rest
    case complete
}

private let sampleRoutine = RepRoutine(
    id: "sample",
    title: "Full Body Quest",
    exercises: [
        RepExercise(id: "1", title: "Bench Press", sets: 3, target: "8", templateId: nil),
        RepExercise(id: "2", title: "Back Squat", sets: 3, target: "8", templateId: nil),
        RepExercise(id: "3", title: "Lat Pulldown", sets: 3, target: "10", templateId: nil),
    ]
)

struct WatchContentView: View {
    @EnvironmentObject private var store: WatchRoutineStore
    @State private var mode: WatchMode = .start
    @State private var exerciseIndex = 0
    @State private var setNumber = 1
    @State private var repCount = 0
    @State private var score = 0
    @State private var restLeft = 20
    @State private var motionStatus = "Tap fallback"
    @State private var timer: Timer?

    private let motionManager = CMMotionManager()
    @State private var baseline = 0.0
    @State private var armed = false
    @State private var lastRepAt = Date.distantPast

    var routine: RepRoutine {
        store.routine ?? sampleRoutine
    }

    var exercise: RepExercise? {
        guard routine.exercises.indices.contains(exerciseIndex) else { return nil }
        return routine.exercises[exerciseIndex]
    }

    var body: some View {
        ZStack {
            switch mode {
            case .start:
                VStack(spacing: 6) {
                    Text("REP QUEST")
                        .font(.caption2.bold())
                        .foregroundStyle(.lime)
                    Text(routine.title)
                        .font(.title3.bold())
                        .multilineTextAlignment(.center)
                        .minimumScaleFactor(0.7)
                    Text(store.routine == nil ? "Sample mode" : "Hevy routine")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                    Button("Start Quest") {
                        startSet()
                    }
                    .buttonStyle(.borderedProminent)
                }
            case .set:
                if let exercise {
                    Button {
                        countRep()
                    } label: {
                        VStack(spacing: 5) {
                            Text("\(exerciseIndex + 1)/\(routine.exercises.count)")
                                .font(.caption2)
                            Text(exercise.title)
                                .font(.headline)
                                .lineLimit(2)
                                .minimumScaleFactor(0.65)
                            ZStack {
                                Circle()
                                    .stroke(Color.secondary.opacity(0.25), lineWidth: 8)
                                Circle()
                                    .trim(from: 0, to: progress)
                                    .stroke(.lime, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                                    .rotationEffect(.degrees(-90))
                                VStack(spacing: -2) {
                                    Text("\(repCount)")
                                        .font(.title.bold())
                                    Text("/ \(exercise.targetReps)")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .frame(width: 102, height: 102)
                            Text("SET \(setNumber)/\(exercise.sets)")
                                .font(.caption2.bold())
                            Text(exercise.isChestExercise ? motionStatus : "TAP FOR REP")
                                .font(.caption2.bold())
                                .foregroundStyle(.lime)
                        }
                    }
                    .buttonStyle(.plain)
                }
            case .rest:
                VStack(spacing: 5) {
                    Text("RECOVER")
                        .font(.caption2.bold())
                        .foregroundStyle(.orange)
                    ZStack {
                        Circle().stroke(.orange, lineWidth: 7)
                        Text("\(restLeft)")
                            .font(.title.bold())
                    }
                    .frame(width: 100, height: 100)
                    Text("Set \(setNumber) ready")
                        .font(.caption2)
                    Button("Skip") { advanceAfterRest() }
                        .font(.caption2.bold())
                }
            case .complete:
                VStack(spacing: 8) {
                    Image(systemName: "star.fill")
                        .font(.title)
                        .foregroundStyle(.lime)
                    Text("QUEST COMPLETE")
                        .font(.caption2.bold())
                    Text("\(score) pts")
                        .font(.title.bold())
                    Button("Play Again") { resetGame() }
                }
            }
        }
        .onDisappear {
            stopMotion()
            timer?.invalidate()
        }
    }

    var progress: CGFloat {
        guard let exercise else { return 0 }
        return min(CGFloat(repCount) / CGFloat(exercise.targetReps), 1)
    }

    private func startSet() {
        repCount = 0
        mode = .set
        if let exercise, exercise.isChestExercise {
            startMotionCounting()
        } else {
            stopMotion()
            motionStatus = "Tap for rep"
        }
    }

    private func countRep() {
        guard mode == .set, let exercise else { return }
        repCount += 1
        score += 10

        if repCount >= exercise.targetReps {
            score += 50
            stopMotion()
            if setNumber < exercise.sets {
                setNumber += 1
                startRest()
            } else if exerciseIndex < routine.exercises.count - 1 {
                exerciseIndex += 1
                setNumber = 1
                startRest()
            } else {
                mode = .complete
            }
        }
    }

    private func startRest() {
        repCount = 0
        restLeft = 20
        mode = .rest
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
            if restLeft > 1 {
                restLeft -= 1
            } else {
                timer?.invalidate()
                advanceAfterRest()
            }
        }
    }

    private func advanceAfterRest() {
        timer?.invalidate()
        startSet()
    }

    private func resetGame() {
        timer?.invalidate()
        stopMotion()
        mode = .start
        exerciseIndex = 0
        setNumber = 1
        repCount = 0
        score = 0
        restLeft = 20
        motionStatus = "Tap fallback"
    }

    private func startMotionCounting() {
        guard motionManager.isDeviceMotionAvailable else {
            motionStatus = "Tap fallback"
            return
        }

        motionStatus = "Motion counting"
        baseline = 0
        armed = false
        lastRepAt = .distantPast
        motionManager.deviceMotionUpdateInterval = 1.0 / 50.0
        motionManager.startDeviceMotionUpdates(to: .main) { motion, _ in
            guard let motion else { return }
            let acceleration = motion.userAcceleration
            let magnitude = sqrt(
                acceleration.x * acceleration.x +
                acceleration.y * acceleration.y +
                acceleration.z * acceleration.z
            )

            if baseline == 0 {
                baseline = magnitude
            } else {
                baseline = baseline * 0.94 + magnitude * 0.06
            }

            let deviation = abs(magnitude - baseline)
            let now = Date()

            if deviation > 0.18 && now.timeIntervalSince(lastRepAt) > 0.65 {
                armed = true
            } else if armed && deviation < 0.06 && now.timeIntervalSince(lastRepAt) > 0.65 {
                armed = false
                lastRepAt = now
                countRep()
            }
        }
    }

    private func stopMotion() {
        if motionManager.isDeviceMotionActive {
            motionManager.stopDeviceMotionUpdates()
        }
    }
}
