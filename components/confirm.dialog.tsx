import PillButton from "@/components/pill.button";
import { layout, radius, spacing, surfaceFor } from "@/constants/theme";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";

export type Confirmation = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean; // Deletes something: the confirm button turns red
  notice?: boolean; // Nothing to decide, just something to read: one button
  onConfirm?: () => void;
};

// The app's own confirmation dialog, in place of the system alert (whose colors and
// type come from the OS, not from this app). Pass null to hide it.
export default function ConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  const s = surfaceFor(useTheme().dark);

  return (
    <Modal
      visible={confirmation !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel="Cancel"
        style={styles.backdrop}
        onPress={onClose}
      >
        {/* Swallows taps on the card so only the backdrop dismisses */}
        <Pressable
          accessibilityRole="alert"
          style={[
            styles.card,
            { backgroundColor: s.card, borderColor: s.border },
          ]}
        >
          <View style={styles.text}>
            <Text style={[styles.title, { color: s.text }]}>
              {confirmation?.title}
            </Text>
            <Text style={[styles.message, { color: s.muted }]}>
              {confirmation?.message}
            </Text>
          </View>
          <View style={styles.buttons}>
            {!confirmation?.notice && (
              <PillButton
                variant="option"
                label="Cancel"
                onPress={onClose}
                style={styles.button}
              />
            )}
            <PillButton
              label={confirmation?.confirmLabel ?? ""}
              onPress={() => {
                confirmation?.onConfirm?.();
                onClose();
              }}
              style={[
                styles.button,
                confirmation?.destructive && { backgroundColor: s.danger },
              ]}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: layout.gutter,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  card: {
    borderRadius: radius.xl,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  text: {
    gap: spacing.sm,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  button: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
});
