package com.example.repquest.wear

import android.content.Context
import com.example.repquest.shared.RepRoutine
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.tasks.Tasks
import android.net.Uri
import kotlinx.serialization.json.Json

class WatchConnectivity(
    context: Context,
    private val onRoutine: (RepRoutine) -> Unit,
) : DataClient.OnDataChangedListener {
    private val dataClient = Wearable.getDataClient(context)
    private val json = Json { ignoreUnknownKeys = true }

    fun start() {
        dataClient.addListener(this)
    }

    fun stop() {
        dataClient.removeListener(this)
    }

    override fun onDataChanged(events: DataEventBuffer) {
        events.forEach { event ->
            if (event.type != DataEvent.TYPE_CHANGED) return@forEach
            val item = event.dataItem
            if (item.uri.path != "/repquest/routine") return@forEach
            val bytes = DataMapItem.fromDataItem(item).dataMap
                .getByteArray("routine") ?: return@forEach
            val routine = json.decodeFromString<RepRoutine>(bytes.decodeToString())
            onRoutine(routine)
        }
    }
}
