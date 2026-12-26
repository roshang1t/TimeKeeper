import * as Haptics from "expo-haptics";

// Haptics are a garnish: a device without them, or with them switched off, just stays quiet.
const quietly = (feedback: Promise<void>) => {
  feedback.catch(() => {});
};

// A light tick for a small action landing: dealing another moment, a one-tap add.
export const tick = () => quietly(Haptics.selectionAsync());

// The fuller "done" pattern, kept for the days a counter reaches something.
export const success = () =>
  quietly(
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  );
