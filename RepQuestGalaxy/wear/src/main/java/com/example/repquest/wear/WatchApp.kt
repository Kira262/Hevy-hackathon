package com.example.repquest.wear

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.Text
import com.example.repquest.shared.RepExercise
import com.example.repquest.shared.RepRoutine
import kotlinx.coroutines.delay
import androidx.compose.runtime.LaunchedEffect
import kotlin.math.abs
import kotlin.math.sqrt

private val sampleRoutine = RepRoutine(
    id = "sample",
    title = "Full Body Quest",
    exercises = listOf(
        RepExercise("1", "Bench Press", 3, "8"),
        RepExercise("2", "Back Squat", 3, "8"),
        RepExercise("3", "Lat Pulldown", 3, "10"),
    ),
)

private enum class WatchMode {
    START,
    SET,
    REST,
    COMPLETE,
}

@Composable
fun WatchApp(routineState: MutableState<RepRoutine?>) {
    val context = LocalContext.current
    var mode by remember { mutableStateOf(WatchMode.START) }
    val routine = routineState.value ?: sampleRoutine
    var exerciseIndex by remember { mutableIntStateOf(0) }
    var setNumber by remember { mutableIntStateOf(1) }
    var repCount by remember { mutableIntStateOf(0) }
    var score by remember { mutableIntStateOf(0) }
    var restLeft by remember { mutableIntStateOf(20) }
    var motionStatus by remember { mutableStateOf("Tap fallback") }
    val exercise = routine.exercises.getOrNull(exerciseIndex)

    fun reset() {
        mode = WatchMode.START
        exerciseIndex = 0
        setNumber = 1
        repCount = 0
        score = 0
        restLeft = 20
        motionStatus = "Tap fallback"
    }

    fun completeRep() {
        val current = exercise ?: return
        if (mode != WatchMode.SET) return

        repCount += 1
        score += 10
        if (repCount >= current.targetReps) {
            score += 50
            if (setNumber < current.sets) {
                setNumber += 1
                repCount = 0
                restLeft = 20
                mode = WatchMode.REST
            } else if (exerciseIndex < routine.exercises.lastIndex) {
                exerciseIndex += 1
                setNumber = 1
                repCount = 0
                restLeft = 20
                mode = WatchMode.REST
            } else {
                mode = WatchMode.COMPLETE
            }
        }
    }

    if (mode == WatchMode.REST) {
        LaunchedEffect(restLeft) {
            if (restLeft <= 0) {
                mode = WatchMode.SET
            } else {
                delay(1000)
                restLeft -= 1
            }
        }
    }

    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        when (mode) {
            WatchMode.START -> Column(
                modifier = Modifier.padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("REP QUEST", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFFDFFF3F))
                Text(routine.title, fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                Text(
                    if (routineState.value == null) "Sample mode" else "Hevy routine",
                    fontSize = 11.sp,
                    color = Color(0xFFAEB6C2),
                )
                Button(onClick = {
                    repCount = 0
                    mode = WatchMode.SET
                    motionStatus = "Motion ready"
                }) {
                    Text("Start", fontSize = 12.sp)
                }
            }

            WatchMode.SET -> {
                val current = exercise
                if (current != null) {
                    if (current.isChestExercise) {
                        ChestMotionCounter(
                            context = context,
                            onRep = ::completeRep,
                            onStatus = { motionStatus = it },
                        )
                    }

                    Button(
                        onClick = ::completeRep,
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(3.dp),
                            modifier = Modifier.padding(8.dp),
                        ) {
                            Text("${exerciseIndex + 1}/${routine.exercises.size}", fontSize = 9.sp)
                            Text(current.title, fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                            ProgressRing(repCount = repCount, target = current.targetReps)
                            Text("SET $setNumber/${current.sets}", fontSize = 9.sp)
                            Text(
                                if (current.isChestExercise) motionStatus else "TAP FOR REP",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFDFFF3F),
                            )
                        }
                    }
                }
            }

            WatchMode.REST -> Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Text("RECOVER", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFFFF7A45))
                Text("$restLeft", fontSize = 42.sp, fontWeight = FontWeight.Bold)
                Text("Set $setNumber ready", fontSize = 11.sp)
                Button(onClick = { mode = WatchMode.SET }) { Text("Skip") }
            }

            WatchMode.COMPLETE -> Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("QUEST COMPLETE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFFDFFF3F))
                Text("$score pts", fontSize = 26.sp, fontWeight = FontWeight.Bold)
                Text("${routine.exercises.size} moves cleared", fontSize = 11.sp)
                Button(onClick = ::reset) { Text("Again") }
            }
        }
    }
}

@Composable
private fun ProgressRing(repCount: Int, target: Int) {
    val progress = (repCount.toFloat() / target.coerceAtLeast(1)).coerceIn(0f, 1f)
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(96.dp)) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawArc(
                color = Color(0xFF343A46),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                style = Stroke(width = 8.dp.toPx(), cap = StrokeCap.Round),
            )
            drawArc(
                color = Color(0xFFDFFF3F),
                startAngle = -90f,
                sweepAngle = progress * 360f,
                useCenter = false,
                style = Stroke(width = 8.dp.toPx(), cap = StrokeCap.Round),
            )
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("$repCount", fontSize = 34.sp, fontWeight = FontWeight.Bold)
            Text("/ $target", fontSize = 9.sp)
        }
    }
}

@Composable
private fun ChestMotionCounter(
    context: Context,
    onRep: () -> Unit,
    onStatus: (String) -> Unit,
) {
    DisposableEffect(Unit) {
        val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION)
            ?: sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

        if (accelerometer == null) {
            onStatus("Tap fallback")
            onDispose { }
        } else {
            var baseline = 0f
            var armed = false
            var lastRepAt = 0L

            val listener = object : SensorEventListener {
                override fun onSensorChanged(event: SensorEvent) {
                    val magnitude = sqrt(
                        event.values[0] * event.values[0] +
                            event.values[1] * event.values[1] +
                            event.values[2] * event.values[2],
                    )
                    baseline = if (baseline == 0f) magnitude else baseline * 0.94f + magnitude * 0.06f
                    val deviation = abs(magnitude - baseline)
                    val now = System.currentTimeMillis()

                    if (deviation > 0.18f && now - lastRepAt > 650) {
                        armed = true
                    } else if (armed && deviation < 0.06f && now - lastRepAt > 650) {
                        armed = false
                        lastRepAt = now
                        onRep()
                    }
                }

                override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
            }

            onStatus("Motion counting")
            sensorManager.registerListener(
                listener,
                accelerometer,
                SensorManager.SENSOR_DELAY_GAME,
            )

            onDispose {
                sensorManager.unregisterListener(listener)
            }
        }
    }
}
