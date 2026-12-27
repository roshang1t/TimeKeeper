import { radius, spacing, surfaceFor } from "@/constants/theme";
import { Suggestion } from "@/utils/suggestions";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, useTheme } from "react-native-paper";

// Ready-made counters as tappable chips. A plus marks the ones a single tap creates;
// the rest open the add screen to ask for a date.
export default function SuggestionChips({
  suggestions,
  onPick,
  centered,
  fillsForm,
}: {
  suggestions: Suggestion[];
  onPick: (suggestion: Suggestion) => void;
  centered?: boolean;
  fillsForm?: boolean; // Inside the add form a chip fills fields rather than creating
}) {
  const s = surfaceFor(useTheme().dark);

  return (
    <View style={[styles.row, centered && styles.centered]}>
      {suggestions.map((suggestion) => (
        <Pressable
          key={suggestion.name}
          accessibilityRole="button"
          accessibilityLabel={
            fillsForm
              ? `Use ${suggestion.name}`
              : suggestion.date
                ? `Add ${suggestion.name}`
                : `Set up ${suggestion.name}`
          }
          onPress={() => onPick(suggestion)}
          style={({ pressed }) => [
            styles.chip,
            {
              backgroundColor: pressed ? s.chip : s.card,
              borderColor: s.border,
            },
            fillsForm && styles.plain,
          ]}
        >
          <Text style={styles.emoji}>{suggestion.emoji}</Text>
          <Text style={[styles.label, { color: s.text }]}>
            {suggestion.name}
          </Text>
          {!fillsForm && (
            <Icon
              source={suggestion.date ? "plus" : "chevron-right"}
              size={16}
              color={s.muted}
            />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  centered: {
    justifyContent: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm - 2, // optical: emoji glyphs carry their own side bearing
    height: 40,
    paddingLeft: spacing.md - spacing.xs,
    paddingRight: spacing.sm + 2,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  // No trailing icon: even out the side padding
  plain: {
    paddingRight: spacing.md - spacing.xs,
  },
  emoji: {
    fontSize: 16,
    lineHeight: 22,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
});
