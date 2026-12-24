package com.example.repquest.phone

import com.example.repquest.shared.RepExercise
import com.example.repquest.shared.RepRoutine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.Request

class HevyClient(private val apiKey: String) {
    private val client = OkHttpClient()
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun routines(): List<RepRoutine> = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("https://api.hevyapp.com/v1/routines?page=1&pageSize=5")
            .header("api-key", apiKey)
            .build()

        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IllegalStateException("Hevy returned ${response.code}")
            val root = json.parseToJsonElement(response.body?.string().orEmpty()).jsonObject
            root["routines"]?.jsonArray?.mapNotNull { routineElement ->
                val routine = routineElement.jsonObject
                val id = routine["id"]?.jsonPrimitive?.content ?: return@mapNotNull null
                val title = routine["title"]?.jsonPrimitive?.content ?: "Untitled routine"
                val exerciseElements = routine["exercises"]?.jsonArray ?: return@mapNotNull RepRoutine(id, title, emptyList())

                val exercises = exerciseElements.mapIndexed { index, exerciseElement ->
                    val exercise = exerciseElement.jsonObject
                    val exerciseTitle = exercise["title"]?.jsonPrimitive?.content ?: "Unknown exercise"
                    val templateId = exercise["exercise_template_id"]?.jsonPrimitive?.content
                    val sets = exercise["sets"]?.jsonArray.orEmpty()
                    val targetValues = sets.mapNotNull { setElement ->
                        val set = setElement.jsonObject
                        set["reps"]?.jsonPrimitive?.content
                            ?: set["duration_seconds"]?.jsonPrimitive?.content?.plus("s")
                            ?: set["rep_range"]?.jsonObject?.let { range ->
                                val start = range["start"]?.jsonPrimitive?.content
                                val end = range["end"]?.jsonPrimitive?.content
                                if (start != null && end != null) "$start-$end" else null
                            }
                    }.distinct()
                    val target = if (targetValues.size == 1) targetValues.first() else
                        targetValues.joinToString(" / ").ifEmpty { "Open" }

                    RepExercise(
                        id = "$id-$index",
                        title = exerciseTitle,
                        sets = sets.size.coerceAtLeast(1),
                        target = target,
                        templateId = templateId,
                    )
                }
                RepRoutine(id, title, exercises)
            }.orEmpty()
        }
    }
}
