package com.example.repquest.phone

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.example.repquest.shared.RepRoutine
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Composable
fun CompanionScreen(
    initialKey: String,
    onKeyChange: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var apiKey by remember { mutableStateOf(initialKey) }
    var status by remember { mutableStateOf("Sample mode") }
    var routines by remember { mutableStateOf<List<RepRoutine>>(emptyList()) }
    val json = remember { Json { ignoreUnknownKeys = true } }

    fun sendToWatch(routine: RepRoutine) {
        val data = json.encodeToString(routine).toByteArray()
        val request = PutDataMapRequest.create("/repquest/routine").apply {
            dataMap.putByteArray("routine", data)
        }.asPutDataRequest().setUrgent()

        Wearable.getDataClient(context).putDataItem(request)
        status = "Sent ${routine.title} to watch"
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Rep Quest")
        OutlinedTextField(
            value = apiKey,
            onValueChange = {
                apiKey = it
                onKeyChange(it)
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Hevy personal API key") },
            visualTransformation = PasswordVisualTransformation(),
        )
        Button(
            onClick = {
                val key = apiKey.trim()
                if (key.isEmpty()) return@Button
                status = "Loading..."
                scope.launch {
                    try {
                        routines = HevyClient(key).routines()
                        status = "${routines.size} routines loaded"
                    } catch (error: Exception) {
                        routines = emptyList()
                        status = "Could not load Hevy routines"
                    }
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Load routines")
        }
        Text(status)

        routines.forEach { routine ->
            Button(
                onClick = { sendToWatch(routine) },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("${routine.title} · ${routine.exercises.size} exercises")
            }
        }
    }
}
