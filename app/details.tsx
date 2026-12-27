import Badge from "@/components/badge";
import ConfirmDialog, { Confirmation } from "@/components/confirm.dialog";
import DotGrid from "@/components/dot.grid";
import EditModal from "@/components/edit.modal";
import MomentCard from "@/components/moment.card";
import PillButton from "@/components/pill.button";
import ShareCard from "@/components/share.card";
import {
  colorFor,
  layout,
  radius,
  spacing,
  surfaceFor,
  textStyles,
  tint,
} from "@/constants/theme";
import { useCounterContext } from "@/context/counterContext";
import { success } from "@/services/haptics";
import { REMINDER_OPTIONS } from "@/services/notifications";
import { formatNumber, momentsFor, orderForDay } from "@/utils/moments";
import { bestRunMs, restartUpdates, runLabel, runLength } from "@/utils/runs";
import { repeatLabel as labelForRepeat } from "@/utils/repeat";
import { sinceCounter } from "@/utils/suggestions";
import {
  counterProgress,
  dateRange,
  DAY_MS,
  formatCounterValue,
  MILESTONES,
  splitDuration,
} from "@/utils/time";
import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Directions,
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import { Icon, useTheme } from "react-native-paper";
import { runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

// A round button in the top bar; `active` fills it (the counter is on the widget).
function RoundButton({
  icon,
  label,
  onPress,
  active = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const s = surfaceFor(useTheme().dark);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.roundButton,
        {
          borderColor: s.border,
          backgroundColor: active ? s.inverse : pressed ? s.chip : s.card,
        },
      ]}
    >
      <Icon source={icon} size={20} color={active ? s.onInverse : s.text} />
    </Pressable>
  );
}

export default function Details() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const s = surfaceFor(useTheme().dark);
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    counters,
    addCounter,
    updateCounter,
    widgetCounterId,
    setWidgetCounterId,
  } = useCounterContext();
  // Read from context (not route params) so edits show up immediately
  const counter = counters.find((c) => c.id === id);

  const [now, setNow] = useState(() => Date.now());
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Shows another counter in place, so moving on doesn't stack screens
  const showCounter = (nextId: string) => router.setParams({ id: nextId });
  // Each counter starts at the top of its page
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [id]);

  // A counter created from this screen is shown once it has reached the context
  const [createdId, setCreatedId] = useState<string | null>(null);
  const shownCreatedId = useRef<string | null>(null);
  const createdIsReady =
    createdId !== null && counters.some((c) => c.id === createdId);
  useEffect(() => {
    if (!createdIsReady || !createdId) return;
    if (shownCreatedId.current === createdId) return; // only the first time
    shownCreatedId.current = createdId;
    router.setParams({ id: createdId });
  }, [createdIsReady, createdId, router]);

  // Facts read fine a minute stale, so they skip the per-second tick
  const minute = Math.floor(now / 60_000) * 60_000;
  const facts = useMemo(
    () => (counter ? orderForDay(momentsFor(counter, minute), minute) : []),
    [counter, minute]
  );

  // Opening a counter on a day it reaches something gets a buzz, once per counter
  const reachedToday = facts.find((fact) => fact.big);
  const buzzedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!reachedToday || buzzedFor.current === id) return;
    buzzedFor.current = id;
    success();
  }, [reachedToday, id]);

  // The off-screen card that gets captured as the picture to share
  const shareRef = useRef<React.ComponentRef<typeof View>>(null);
  const shareCounter = async () => {
    try {
      const uri = await captureRef(shareRef, { format: "png", quality: 1 });
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: "Share counter",
      });
    } catch (e) {
      console.error("Failed to share the counter", e);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  // A widget can still link to a counter deleted since its last redraw: fall back to the home screen.
  const isMissing = !counter;
  useEffect(() => {
    if (!isMissing) return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [isMissing, router]);

  if (!counter) {
    return null;
  }

  const accent = colorFor(counter);
  const isCountdown = counter.type === "countdown";
  const { value, unit } = formatCounterValue(counter, now);
  const { hours, minutes, seconds } = splitDuration(
    isCountdown ? counter.createdAt - now : now - counter.createdAt
  );
  const progress = counterProgress(counter, now);
  const isOnWidget = widgetCounterId === counter.id;
  const repeatLabel = labelForRepeat(counter.repeat, counter.repeatDays);
  const reminderLabels = isCountdown
    ? (counter.reminders ?? [0]).map(
        (m) => REMINDER_OPTIONS.find((o) => o.minutes === m)?.label ?? `${m}m`
      )
    : [];

  // Dot timeline: the whole wait for a countdown, or the run up to the next milestone
  const elapsedDays = isCountdown
    ? (now - (counter.startedAt ?? now)) / DAY_MS
    : (now - counter.createdAt) / DAY_MS;
  const totalDays =
    isCountdown && counter.startedAt
      ? (counter.createdAt - counter.startedAt) / DAY_MS
      : !isCountdown && progress?.caption
        ? Number(progress.caption.replace(/\D/g, ""))
        : 0;
  const showTimeline = !counter.completed && totalDays >= 2;

  // The shelf of milestones a count-up has passed (the latest few), and what's next
  const reached = isCountdown ? [] : MILESTONES.filter((m) => m <= elapsedDays);
  const nextMilestone = isCountdown
    ? undefined
    : MILESTONES.find((m) => m > elapsedDays);

  // A count-up's earlier runs (newest first) and the longest of them
  const runs = isCountdown ? [] : [...(counter.runs ?? [])].reverse();
  const bestMs = bestRunMs(counter);
  const currentMs = Math.max(0, now - counter.createdAt);

  const confirmRestart = () =>
    setConfirmation({
      title: `Start "${counter.name}" over?`,
      message: `It counts from now again. This run of ${runLabel(currentMs)} stays in its history.`,
      confirmLabel: "Start over",
      onConfirm: () => {
        updateCounter(counter.id, restartUpdates(counter));
      },
    });

  // There's always somewhere to go from here: the counter after this one
  const active = counters.filter((c) => !c.isArchived && !c.completed);
  const following =
    active[(active.findIndex((c) => c.id === counter.id) + 1) % active.length];
  const nextCounter = following?.id === counter.id ? undefined : following;

  // Swiping sideways steps through the active counters, wrapping at either end
  const stepCounter = (direction: 1 | -1) => {
    if (active.length === 0) return;
    const index = active.findIndex((c) => c.id === counter.id);
    const from = index === -1 && direction === -1 ? 0 : index;
    const target =
      active[(from + direction + active.length) % active.length];
    if (target.id !== counter.id) showCounter(target.id);
  };
  const swipe = Gesture.Simultaneous(
    Gesture.Fling()
      .direction(Directions.LEFT)
      .onStart(() => {
        runOnJS(stepCounter)(1);
      }),
    Gesture.Fling()
      .direction(Directions.RIGHT)
      .onStart(() => {
        runOnJS(stepCounter)(-1);
      })
  );
  const nextValue = nextCounter
    ? formatCounterValue(nextCounter, now)
    : undefined;

  return (
    <View style={[styles.container, { backgroundColor: s.background }]}>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.offscreen}
      >
        <ShareCard
          ref={shareRef}
          counter={counter}
          now={now}
          fact={reachedToday?.fact}
        />
      </View>

      <GestureDetector gesture={swipe}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.md,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
      >
        <View style={styles.topBar}>
          <RoundButton
            icon="arrow-left"
            label="Back"
            onPress={() => router.back()}
          />
          {!counter.completed && (
            <View style={styles.topActions}>
              <RoundButton
                icon="share-variant-outline"
                label="Share"
                onPress={shareCounter}
              />
              {Platform.OS === "android" && !counter.isArchived && (
                <RoundButton
                  icon={isOnWidget ? "widgets" : "widgets-outline"}
                  label={isOnWidget ? "Remove from widget" : "Show on widget"}
                  onPress={() =>
                    setWidgetCounterId(isOnWidget ? null : counter.id)
                  }
                  active={isOnWidget}
                />
              )}
              <RoundButton
                icon="pencil-outline"
                label="Edit counter"
                onPress={() => setIsVisible(true)}
              />
            </View>
          )}
        </View>

        <View style={styles.hero}>
          <View style={styles.tagRow}>
            <View style={[styles.dot, { backgroundColor: accent }]} />
            <Text style={[textStyles.label, { color: s.muted }]}>
              {counter.completed
                ? "Completed"
                : isCountdown
                  ? "Counting down"
                  : "Counting up"}
            </Text>
          </View>

          {counter.completed ? (
            <Icon source="check-circle-outline" size={120} color={s.muted} />
          ) : (
            <View>
              <Text
                style={[textStyles.number, styles.value, { color: s.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {value}
              </Text>
              <Text style={[textStyles.number, styles.unit, { color: s.text }]}>
                {unit}
              </Text>
            </View>
          )}

          <View style={styles.titleBlock}>
            <Text style={[styles.name, { color: s.text }]} numberOfLines={3}>
              {counter.name}
              {counter.emoji ? ` ${counter.emoji}` : ""}
            </Text>
            <Text style={[styles.meta, { color: s.muted }]}>
              {dateRange(counter, now)} ·{" "}
              {format(new Date(counter.createdAt), "h:mm a")}
            </Text>
            {!counter.completed && (
              <Text style={[styles.clock, { color: s.muted }]}>
                {hours}h {minutes}m {seconds}s{" "}
                {isCountdown ? "on top" : "and counting"}
              </Text>
            )}
          </View>
        </View>

        {/* A finished countdown isn't the end: keep counting from it, or go again */}
        {counter.completed && (
          <View style={styles.actions}>
            <PillButton
              label="Count the days since"
              onPress={async () =>
                setCreatedId(await addCounter(sinceCounter(counter)))
              }
            />
            <PillButton
              variant="option"
              label="Count down again"
              onPress={() =>
                router.push({
                  pathname: "/add.modal",
                  params: {
                    name: counter.name,
                    emoji: counter.emoji,
                    color: counter.color,
                    type: "countdown",
                  },
                })
              }
            />
          </View>
        )}

        {/* A countdown's wait, or a count-up's milestones: the run up to the next one as
            dots, then the ones already reached */}
        {(showTimeline || reached.length > 0) && (
          <View
            style={[
              styles.card,
              { backgroundColor: s.card, borderColor: s.border },
            ]}
          >
            <Text style={[textStyles.label, { color: s.muted }]}>
              {isCountdown
                ? "The wait"
                : reached.length > 0
                  ? `Milestones · ${reached.length} reached`
                  : "Toward the first milestone"}
            </Text>
            {showTimeline && (
              <DotGrid
                totalDays={totalDays}
                elapsedDays={elapsedDays}
                color={accent}
                emptyColor={s.track}
              />
            )}
            {isCountdown
              ? progress && (
                  <Text style={[styles.caption, { color: s.text }]}>
                    {Math.round(progress.fraction * 100)}% of the wait done
                  </Text>
                )
              : (reached.length > 0 || nextMilestone) && (
                  <View style={styles.shelf}>
                    {reached.slice(-8).map((m) => (
                      <View
                        key={m}
                        style={[
                          styles.milestone,
                          { backgroundColor: tint(accent) },
                        ]}
                      >
                        <Text style={[styles.milestoneText, { color: s.text }]}>
                          {formatNumber(m)} days
                        </Text>
                      </View>
                    ))}
                    {nextMilestone && (
                      <View
                        style={[
                          styles.milestone,
                          styles.milestoneNext,
                          { borderColor: s.muted },
                        ]}
                      >
                        <Text
                          style={[styles.milestoneText, { color: s.muted }]}
                        >
                          Next: {formatNumber(nextMilestone)} days
                        </Text>
                      </View>
                    )}
                  </View>
                )}
          </View>
        )}

        {!isCountdown && !counter.completed && (
          <View
            style={[
              styles.card,
              { backgroundColor: s.card, borderColor: s.border },
            ]}
          >
            <View style={styles.runHeader}>
              <View style={styles.runHeading}>
                <Text style={[textStyles.label, { color: s.muted }]}>
                  {runs.length > 0 ? `Run ${runs.length + 1}` : "This run"}
                </Text>
                <Text style={[styles.caption, { color: s.text }]}>
                  {bestMs === 0
                    ? "Start over any time. Each run is kept."
                    : currentMs > bestMs
                      ? `Your longest yet. Before: ${runLabel(bestMs)}`
                      : `Best so far: ${runLabel(bestMs)}`}
                </Text>
              </View>
              {!counter.isArchived && (
                <PillButton
                  size="sm"
                  variant="option"
                  label="Start over"
                  onPress={confirmRestart}
                />
              )}
            </View>
            {runs.slice(0, 5).map((run) => (
              <View
                key={run.start}
                style={[styles.runRow, { borderColor: s.border }]}
              >
                <Text style={[styles.meta, { color: s.muted }]}>
                  {format(run.start, "MMM d, yyyy")} →{" "}
                  {format(run.end, "MMM d, yyyy")}
                </Text>
                <Text style={[styles.runValue, { color: s.text }]}>
                  {runLabel(runLength(run))}
                  {runLength(run) === bestMs ? "  ★" : ""}
                </Text>
              </View>
            ))}
          </View>
        )}

        <MomentCard moments={facts} />

        {!counter.completed &&
          (repeatLabel ||
            reminderLabels.length > 0 ||
            isOnWidget ||
            !isCountdown) && (
            <View style={styles.badges}>
              {!isCountdown && (
                <Badge
                  icon={
                    counter.markAlerts === false
                      ? "bell-off-outline"
                      : "bell-outline"
                  }
                  label={
                    counter.markAlerts === false
                      ? "Milestone alerts off"
                      : "Milestone alerts"
                  }
                />
              )}
              {repeatLabel && <Badge icon="repeat" label={repeatLabel} />}
              {reminderLabels.map((label) => (
                <Badge key={label} icon="bell-outline" label={label} />
              ))}
              {isOnWidget && <Badge icon="widgets-outline" label="On widget" />}
            </View>
          )}

        {nextCounter && nextValue ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Next: ${nextCounter.name}`}
            onPress={() => showCounter(nextCounter.id)}
            style={({ pressed }) => [
              styles.card,
              styles.nextCard,
              {
                backgroundColor: pressed ? s.chip : s.card,
                borderColor: s.border,
              },
            ]}
          >
            <View style={styles.nextText}>
              <Text style={[textStyles.label, { color: s.muted }]}>Next</Text>
              <Text
                style={[styles.nextName, { color: s.text }]}
                numberOfLines={1}
              >
                {nextCounter.name}
                {nextCounter.emoji ? ` ${nextCounter.emoji}` : ""}
              </Text>
              <Text style={[styles.meta, { color: s.muted }]}>
                {nextValue.value} {nextValue.label.toLowerCase()}
              </Text>
            </View>
            <Icon source="arrow-right" size={20} color={s.text} />
          </Pressable>
        ) : (
          <PillButton
            variant="option"
            label="Count something else"
            onPress={() => router.push("/add.modal")}
          />
        )}
      </ScrollView>
      </GestureDetector>

      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />

      {isVisible && (
        <EditModal
          isVisible={isVisible}
          onClose={() => setIsVisible(false)}
          counter={counter}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: layout.gutter,
    gap: spacing.xl,
  },
  // Laid out but out of view: it only exists to be captured
  offscreen: {
    position: "absolute",
    left: -10000,
    top: 0,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  topActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  roundButton: {
    width: layout.iconButton,
    height: layout.iconButton,
    borderRadius: layout.iconButton / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    gap: spacing.md,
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
    fontSize: 168,
    lineHeight: 180,
  },
  unit: {
    fontSize: 64,
    lineHeight: 70,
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
    fontSize: 14,
  },
  clock: {
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  card: {
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md + spacing.xs,
    gap: spacing.md,
  },
  caption: {
    fontSize: 14,
    fontWeight: "600",
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
  runHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  runHeading: {
    flex: 1,
    gap: spacing.xs,
  },
  runRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  runValue: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  shelf: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  milestone: {
    paddingHorizontal: spacing.md - spacing.xs,
    paddingVertical: spacing.sm - 2, // optical: 30dp chip around 13px text
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  milestoneNext: {
    borderStyle: "dashed",
    borderWidth: 1,
  },
  milestoneText: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  nextCard: {
    flexDirection: "row",
    alignItems: "center",
  },
  nextText: {
    flex: 1,
    gap: spacing.xs,
  },
  nextName: {
    fontSize: 17,
    fontWeight: "600",
  },
});
