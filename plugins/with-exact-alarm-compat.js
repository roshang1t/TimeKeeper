// Reminders have to fire at the moment a countdown ends. Without an exact-alarm permission
// Android batches them, and they arrive minutes (up to an hour) late.
//
// USE_EXACT_ALARM (app.json, `android.permissions`) covers Android 13 and later, and is
// granted on install. It doesn't exist on Android 12 and 12L, so those two versions get
// SCHEDULE_EXACT_ALARM instead, which they grant by default. `maxSdkVersion` keeps it off
// newer versions, where it would need the user to switch it on in system settings.

const { withAndroidManifest } = require("expo/config-plugins");

const PERMISSION = "android.permission.SCHEDULE_EXACT_ALARM";

module.exports = function withExactAlarmCompat(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const permissions = (manifest["uses-permission"] ??= []);
    const existing = permissions.find(
      (item) => item.$["android:name"] === PERMISSION
    );
    if (existing) {
      existing.$["android:maxSdkVersion"] = "32";
    } else {
      permissions.push({
        $: { "android:name": PERMISSION, "android:maxSdkVersion": "32" },
      });
    }
    return config;
  });
};
