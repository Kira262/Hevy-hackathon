package com.example.repquest.wear

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.mutableStateOf
import androidx.core.content.ContextCompat
import com.example.repquest.shared.RepRoutine

class MainActivity : ComponentActivity() {
    private val routineState = mutableStateOf<RepRoutine?>(null)
    private lateinit var connectivity: WatchConnectivity

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        connectivity = WatchConnectivity(this) { routine -> routineState.value = routine }
        connectivity.start()

        if (
            ContextCompat.checkSelfPermission(this, Manifest.permission.BODY_SENSORS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.BODY_SENSORS,
                    Manifest.permission.ACTIVITY_RECOGNITION,
                ),
            )
        }

        setContent {
            WatchApp(routineState)
        }
    }

    override fun onDestroy() {
        connectivity.stop()
        super.onDestroy()
    }
}
