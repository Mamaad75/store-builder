# پیامک‌رسان (SMS Forwarder)

Standalone Android app (Java, no runtime dependencies, Android 6.0+) that forwards incoming SMS
to chosen numbers, by sender and/or text. Unrelated to the store builder; it is not part of the pnpm workspace.

- `Rule` / `TextMatch`: matching, tolerant of Persian/Arabic letters and digits and of +98/0098/0 prefixes.
- `SmsReceiver` → `Forwarder` → `SentReceiver`: receive, send from the same SIM, record the result.
- Rules and history stay on the device. The app has no internet permission.

## Build

Needs JDK 17+ and the Android SDK (`ANDROID_HOME`, platform 35).

```bash
./gradlew testDebugUnitTest assembleRelease
```

Release signing needs an untracked `keystore.properties` (`storeFile`, `storePassword`, `keyAlias`) next to
this file; without it the release APK is unsigned. Updates must be signed with the same key as the
installed version, otherwise Android requires uninstalling first.
