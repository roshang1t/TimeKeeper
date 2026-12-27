import ProgressBar from "@/components/progress.bar";
import { radius, spacing, surfaceFor, textStyles } from "@/constants/theme";
import { formatNumber, TimeStats } from "@/utils/moments";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, useTheme } from "react-native-paper";

// What the user has built up by keeping time here: the days their counters have been
// running, a level that grows with them, and what those counters have reached. It all
// lives on the device, hence the backup link.
export default function StatsCard({
  stats,
  onBackup,
}: {
  stats: TimeStats;
  onBackup: () => void;
}) {
  const s = surfaceFor(useTheme().dark);
  const toNext =
    stats.nextLevelAt === null ? 0 : stats.nextLevelAt - stats.daysKept;

  const figure = (value: number, label: string) => (
    <View style={styles.figure}>
      <Text style={[textStyles.number, styles.figureValue, { color: s.text }]}>
        {formatNumber(value)}
      </Text>
      <Text style={[styles.figureLabel, { color: s.muted }]}>{label}</Text>
    </View>
  );

  return (
    <View
      style={[styles.card, { backgroundColor: s.card, borderColor: s.border }]}
    >
      <View style={styles.levelBlock}>
        <Text style={[textStyles.label, { color: s.muted }]}>
          Time kept · Level {stats.level}
        </Text>
        <Text style={[textStyles.number, styles.total, { color: s.text }]}>
          {formatNumber(stats.daysKept)} {stats.daysKept === 1 ? "day" : "days"}
        </Text>
        <ProgressBar
          fraction={stats.fraction}
          color={s.text}
          trackColor={s.track}
          height={3}
        />
        <Text style={[styles.caption, { color: s.muted }]}>
          Every day a counter runs here adds one.
          {stats.nextLevelAt === null
            ? ""
            : ` ${formatNumber(toNext)} more to level ${stats.level + 1}.`}
        </Text>
      </View>

      <View style={styles.figures}>
        {figure(
          stats.milestones,
          stats.milestones === 1 ? "milestone reached" : "milestones reached"
        )}
        {figure(
          stats.finished,
          stats.finished === 1 ? "countdown finished" : "countdowns finished"
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onBackup}
        style={({ pressed }) => [
          styles.backup,
          { borderColor: s.border, opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <Icon source="cloud-upload-outline" size={16} color={s.muted} />
        <Text style={[styles.backupText, { color: s.muted }]}>
          This lives only on this phone. Back it up
        </Text>
        <Icon source="chevron-right" size={16} color={s.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md + spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.md + spacing.xs,
  },
  levelBlock: {
    gap: spacing.sm,
  },
  total: {
    fontSize: 36,
    lineHeight: 40,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
  },
  figures: {
    flexDirection: "row",
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureValue: {
    fontSize: 28,
    lineHeight: 31,
  },
  figureLabel: {
    fontSize: 12,
  },
  backup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  backupText: {
    flex: 1,
    fontSize: 13,
  },
});
