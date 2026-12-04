// App entry. Background tasks must be defined before anything else runs: when Android wakes the app
// for one (no UI), expo-router never renders, so app/_layout.tsx and everything it imports never
// load. A task that isn't defined by then gets unregistered by expo-task-manager.
import "./services/widget";

import "expo-router/entry";
