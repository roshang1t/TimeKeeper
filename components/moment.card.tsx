import { layout, radius, spacing, surfaceFor, textStyles } from "@/constants/theme";
import { tick } from "@/services/haptics";
import { Moment } from "@/utils/moments";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, useTheme } from "react-native-paper";
import Animated, { FadeIn } from "react-native-reanimated";

// One fact about the user's counters, different every day. Something landing today
// (a milestone, a round number) takes over in inverse colors; the shuffle button
// deals another.
export default function MomentCard({
  moments,
  onOpen,
}: {
  moments: Moment[];
  // Omit on the counter's own screen: the lines then drop its name too
  onOpen?: (counterId: string) => void;
}) {
  const s = surfaceFor(useTheme().dark);
  const [dealt, setDealt] = useState(0);

  if (moments.length === 0) return null;
  const moment = moments[dealt % moments.length];
  const line = onOpen ? moment.text : moment.fact;
  const foreground = moment.big ? s.onInverse : s.text;
  const secondary = moment.big ? s.onInverse : s.muted;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: moment.big ? s.inverse : s.card,
          borderColor: s.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole={onOpen ? "button" : "text"}
        accessibilityLabel={`${moment.kicker}. ${line}`}
        disabled={!onOpen}
        onPress={() => onOpen?.(moment.counterId)}
        style={({ pressed }) => [styles.body, { opacity: pressed ? 0.7 : 1 }]}
      >
        {/* Keyed so each newly dealt moment fades in */}
        <Animated.View
          key={moment.id}
          entering={FadeIn.duration(220)}
          style={styles.text}
        >
          <View style={styles.kickerRow}>
            <Icon
              source={moment.big ? "star-four-points" : "star-four-points-outline"}
              size={12}
              color={secondary}
            />
            <Text style={[textStyles.label, { color: secondary }]}>
              {moment.kicker}
            </Text>
          </View>
          <Text
            style={[moment.big ? styles.bigText : styles.smallText, { color: foreground }]}
            numberOfLines={3}
          >
            {line}
          </Text>
        </Animated.View>
      </Pressable>
      {moments.length > 1 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show another"
          hitSlop={8}
          onPress={() => {
            tick();
            setDealt((n) => n + 1);
          }}
          style={({ pressed }) => [
            styles.shuffle,
            {
              backgroundColor: pressed
                ? moment.big
                  ? "transparent"
                  : s.chip
                : "transparent",
              borderColor: moment.big ? secondary : s.border,
            },
          ]}
        >
          <Icon source="shuffle-variant" size={18} color={foreground} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.md,
    paddingLeft: layout.gutter,
    paddingRight: spacing.md,
  },
  body: {
    flex: 1,
  },
  text: {
    gap: spacing.xs,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2, // optical: icon sits closer than the 8dp step
  },
  smallText: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "500",
  },
  bigText: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
  },
  shuffle: {
    width: layout.iconButton,
    height: layout.iconButton,
    borderRadius: layout.iconButton / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
});
