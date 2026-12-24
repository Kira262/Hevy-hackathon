# Rep Quest for Apple Watch

Native iOS companion plus watchOS game.

## Architecture

- The iPhone app stores the Hevy API key in the Keychain.
- The iPhone app fetches read-only routines from `https://api.hevyapp.com/v1/routines`.
- WCSession sends the selected routine to Apple Watch.
- The watch app counts reps and runs the rest timer.
- Chest exercises use `CMMotionManager` for motion-based rep counting.
- Other exercises and unsupported motion sensors use the watch tap button.

## Generate in Xcode

This folder is an XcodeGen specification:

```bash
brew install xcodegen
cd RepQuestApple
xcodegen generate
open RepQuest.xcodeproj
```

In Xcode:

1. Select the `RepQuest` scheme.
2. Set a unique bundle identifier in Signing & Capabilities.
3. Select an iPhone and paired Apple Watch as the run destination.
4. Enter your personal Hevy API key in the iPhone app and load routines.
5. Send one routine to the watch.

The Hevy key remains in the iPhone Keychain and is never embedded in source code.
