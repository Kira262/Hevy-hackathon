package com.example.repquest.shared

import kotlinx.serialization.Serializable

@Serializable
data class RepExercise(
    val id: String,
    val title: String,
    val sets: Int,
    val target: String,
    val templateId: String? = null,
) {
    val targetReps: Int
        get() = Regex("\\d+").find(target)?.value?.toIntOrNull()?.takeIf { it > 0 } ?: 8

    val isChestExercise: Boolean
        get() {
            val title = title.lowercase()
            return listOf(
                "bench press",
                "chest press",
                "chest fly",
                "chest",
                "pec deck",
                "push up",
                "push-up",
            ).any(title::contains)
        }
}

@Serializable
data class RepRoutine(
    val id: String,
    val title: String,
    val exercises: List<RepExercise>,
)
