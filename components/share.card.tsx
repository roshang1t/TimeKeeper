import { colorFor, radius, spacing, surfaces, textStyles } from "@/constants/theme";
import { Counter } from "@/types/counter";
import { dateRange, formatCounterValue } from "@/utils/time";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

export const SHARE_CARD_WIDTH = 360;

// The picture that gets shared for a counter: its number, name and dates on a dark card,
// the same in either theme so it looks alike wherever it ends up. Rendered off screen
// and captured as an image (see app/details.tsx).
export default function ShareCard({
  ref,
  counter,
  now,
  fact,
}: {
  ref?: React.Ref<React.ComponentRef<typeof View>>;
  counter: Counter;
  now: number;
  fact?: string; // What the counter reached today, if anything
}) {
  const s = surfaces.dark;
  const { value, unit } = formatCounterValue(counter, now);
  const isCountdown = counter.type === "countdown";

  return (
    // collapsable={false}: Android must keep this as a real view for it to be captured
    <View
      ref={ref}
      collapsable={false}
      style={[styles.card, { backgroundColor: s.background }]}
    >
      <View style={styles.tagRow}>
        <View style={[styles.dot, { backgroundColor: colorFor(counter) }]} />
        <Text style={[textStyles.label, { color: s.muted }]}>
          {isCountdown ? "Counting down" : "Counting up"}
        </Text>
      </View>

      <View>
        <Text
          style={[textStyles.number, styles.value, { color: s.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
        <Text style={[textStyles.number, styles.unit, { color: s.text }]}>
          {unit} {isCountdown ? "to go" : "so far"}
        </Text>
      </View>

      <View style={styles.titleBlock}>
        <Text style={[styles.name, { color: s.text }]} numberOfLines={2}>
          {counter.name}
          {counter.emoji ? ` ${counter.emoji}` : ""}
        </Text>
        <Text style={[styles.meta, { color: s.muted }]}>
          {fact ?? dateRange(counter, now)}
        </Text>
      </View>

      <Text style={[textStyles.label, { color: s.muted }]}>TimeKeeper</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    padding: spacing.xl,
    gap: spacing.lg,
    borderRadius: radius.xl,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  value: {
    fontSize: 132,
    lineHeight: 144,
  },
  unit: {
    fontSize: 40,
    lineHeight: 46,
  },
  titleBlock: {
    gap: spacing.xs,
  },
  name: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700",
  },
  meta: {
    fontSize: 15,
    lineHeight: 21,
  },
});
