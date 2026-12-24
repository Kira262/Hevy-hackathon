# Rep Quest for Samsung Watches

Wear OS companion app for Samsung Galaxy watches.

## Architecture

- The Android phone app loads routines read-only through the Hevy API.
- The phone stores the personal API key in SharedPreferences for this prototype.
- The phone sends the selected routine to the watch with Wearable DataClient.
- The watch runs the circular workout game and rest timer.
- Chest exercises count reps from the watch accelerometer / linear acceleration.
- The watch tap button remains an immediate fallback.

## Open in Android Studio

1. Open the `RepQuestGalaxy` folder as a Gradle project.
2. Add a Samsung Galaxy watch or Wear OS emulator run configuration.
3. Install the `phone` and `wear` run targets on the paired devices.
4. Enter your personal Hevy API key in the phone app.
5. Load routines, select one, and start it on the watch.

The Hevy key must remain private and should be moved to Android Keystore or
EncryptedSharedPreferences before production use.
