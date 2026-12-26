import ConfirmDialog, { Confirmation } from "@/components/confirm.dialog";
import CounterCard, { CardAction } from "@/components/counter.card";
import MomentCard from "@/components/moment.card";
import PillButton from "@/components/pill.button";
import StatsCard from "@/components/stats.card";
import SuggestionChips from "@/components/suggestion.chips";
import {
  layout,
  radius,
  spacing,
  surfaceFor,
  textStyles,
  tint,
} from "@/constants/theme";
import { useCounterContext } from "@/context/counterContext";
import { useThemeContext } from "@/context/ThemeContext";
import { NEW_COUNTER_REMINDERS } from "@/services/notifications";
import { Counter } from "@/types/counter";
import { dailyMoments, formatNumber, timeStats } from "@/utils/moments";
import { restartUpdates, runLabel } from "@/utils/runs";
import {
  sinceCounter,
  Suggestion,
  suggestionsFor,
} from "@/utils/suggestions";
import { DAY_MS } from "@/utils/time";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { format } from "date-fns";
import { LinearGradient } from "expo-linear-gradient";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Directions,
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import { Icon, Snackbar, useTheme } from "react-native-paper";
import { runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type themeModeType = "light" | "dark" | "system";
type Filter = "all" | "upcoming" | "since" | "archive";

const FILTERS: Filter[] = ["all", "upcoming", "since", "archive"];
const FILTER_LABELS: Record<Filter, string> = {
  all: "All",
  upcoming: "Upcoming",
  since: "Since",
  archive: "Archive",
};

// The type a filter shows, for its suggestions and the add screen's starting type
const FILTER_TYPE: Partial<Record<Filter, Counter["type"]>> = {
  upcoming: "countdown",
  since: "countup",
};

const ADD_BUTTON_HEIGHT = 60;

// Ready-made counters help fill a short list; past this many they're just in the way
const SUGGEST_UNTIL = 3;

const EMPTY_STATES: Record<
  Filter,
  { icon: string; title: string; body: string }
> = {
  all: {
    icon: "timer-sand",
    title: "Nothing to count yet",
    body: "Count down to something ahead, or count up from a fresh start.",
  },
  upcoming: {
    icon: "calendar-clock",
    title: "No countdowns",
    body: "Add a trip, a birthday or a deadline.",
  },
  since: {
    icon: "history",
    title: "No count-ups",
    body: "Track a streak or how long since something began.",
  },
  archive: {
    icon: "archive-outline",
    title: "Archive is empty",
    body: "Finished and archived counters end up here.",
  },
};

export default function Index() {
  const { themeMode, toggleTheme, setTheme } = useThemeContext();
  const theme = useTheme(); // Access theme colors
  const s = surfaceFor(theme.dark);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const {
    counters,
    addCounter,
    updateCounter,
    deleteCounter,
    markCounterCompleted,
    widgetCounterId,
    setWidgetCounterId,
  } = useCounterContext();

  const [filter, setFilter] = useState<Filter>("all");
  const [now, setNow] = useState(() => Date.now());
  const [snackbar, setSnackbar] = useState<{
    message: string;
    action?: { label: string; onPress: () => void };
  } | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [openedAt] = useState(() => Date.now());
  const [announcedIds, setAnnouncedIds] = useState<string[]>([]);

  const active = counters.filter((c) => !c.isArchived);
  const byFilter: Record<Filter, Counter[]> = {
    all: active,
    upcoming: active.filter((c) => c.type === "countdown"),
    since: active.filter((c) => c.type === "countup"),
    archive: counters.filter((c) => c.isArchived),
  };
  // The soonest countdown gets the large "Up next" card
  const hero =
    filter === "all" || filter === "upcoming"
      ? byFilter.upcoming
          .filter((c) => !c.completed && c.createdAt > now)
          .sort((a, b) => a.createdAt - b.createdAt)[0]
      : undefined;
  const listCounters = byFilter[filter].filter((c) => c.id !== hero?.id);
  const tileWidth = (width - layout.gutter * 2 - layout.gap) / 2;

  // Facts and stats read fine a minute stale, so they skip the per-second tick
  const minute = Math.floor(now / 60_000) * 60_000;
  const moments = useMemo(() => {
    if (filter === "archive") return [];
    const type = FILTER_TYPE[filter];
    return dailyMoments(
      type ? counters.filter((c) => c.type === type) : counters,
      minute
    );
  }, [counters, filter, minute]);
  const stats = useMemo(() => timeStats(counters, minute), [counters, minute]);
  const suggestions =
    filter === "archive"
      ? []
      : suggestionsFor(counters, FILTER_TYPE[filter], 4);

  // Counters (CounterProvider) are loaded once this screen mounts
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    const themesetter = async () => {
      const storedTheme = await AsyncStorage.getItem("theme");
      if (storedTheme) setTheme(storedTheme as themeModeType);
    };
    themesetter();
  }, []);

  // Tick every second while any card shows hours/minutes/seconds, otherwise every minute
  useEffect(() => {
    const needsSeconds = counters.some(
      (c) => !c.isArchived && Math.abs(Date.now() - c.createdAt) < DAY_MS
    );
    const intervalId = setInterval(
      () => setNow(Date.now()),
      needsSeconds ? 1000 : 60_000
    );
    return () => clearInterval(intervalId);
  }, [counters]);

  // --- Complete (or roll forward, if repeating) countdowns whose date has passed ---
  useEffect(() => {
    counters
      .filter(
        (c) =>
          c.type === "countdown" &&
          !c.completed &&
          !c.isArchived &&
          c.createdAt <= now
      )
      .forEach((c) => markCounterCompleted(c.id));
  }, [counters, now, markCounterCompleted]);

  // A countdown that finished this session moved to the archive; offer to keep counting
  // from its date rather than let it end there.
  const arrived = counters.find(
    (c) =>
      c.completed &&
      (c.completedAt ?? 0) >= openedAt &&
      !announcedIds.includes(c.id)
  );
  const notice =
    snackbar ??
    (arrived
      ? {
          message: `"${arrived.name}" reached zero`,
          action: {
            label: "Keep counting",
            onPress: () => {
              addCounter(sinceCounter(arrived));
            },
          },
        }
      : null);
  const dismissNotice = () => {
    if (snackbar) setSnackbar(null);
    else if (arrived) setAnnouncedIds((ids) => [...ids, arrived.id]);
  };

  // --- Tapping a notification opens its counter ---
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const counterId = lastResponse?.notification.request.content.data?.counterId;
    if (!counterId) return;
    // Cleared so the same tap isn't replayed on the next launch
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: "/details", params: { id: String(counterId) } });
  }, [lastResponse, router]);

  // Swipe to the next/previous filter
  const stepFilter = (direction: 1 | -1) => {
    setFilter((current) => {
      const next = FILTERS.indexOf(current) + direction;
      return FILTERS[Math.min(FILTERS.length - 1, Math.max(0, next))];
    });
  };

  const flingRightGesture = Gesture.Fling()
    .direction(Directions.RIGHT)
    .onStart(() => {
      runOnJS(stepFilter)(-1);
    });

  const flingLeftGesture = Gesture.Fling()
    .direction(Directions.LEFT)
    .onStart(() => {
      runOnJS(stepFilter)(1);
    });

  // Starts on the type of the filter being viewed
  const handleAdd = () => {
    const type = FILTER_TYPE[filter];
    router.push({ pathname: "/add.modal", params: type ? { type } : {} });
  };

  // One tap creates the counter when its date is known; otherwise the add screen
  // opens with the name and emoji filled in.
  const handleSuggestion = async (suggestion: Suggestion) => {
    if (!suggestion.date) {
      router.push({
        pathname: "/add.modal",
        params: {
          name: suggestion.name,
          emoji: suggestion.emoji,
          type: suggestion.type,
        },
      });
      return;
    }
    const id = await addCounter({
      name: suggestion.name,
      emoji: suggestion.emoji,
      type: suggestion.type,
      createdAt: suggestion.date(new Date()).getTime(),
      ...(suggestion.type === "countdown" && {
        reminders: suggestion.reminders ?? NEW_COUNTER_REMINDERS,
        repeat: suggestion.repeat ?? "none",
      }),
    });
    setSnackbar({
      message: `Added "${suggestion.name}"`,
      action: { label: "Undo", onPress: () => deleteCounter(id) },
    });
  };

  const handleDeleteCounter = (counter: Counter) => {
    // Say what goes with it: a count-up's history can't be recreated by adding it again
    const days = Math.floor((now - counter.createdAt) / DAY_MS);
    const loss =
      counter.type === "countup" && days >= 1
        ? ` You'll lose ${formatNumber(days)} ${days === 1 ? "day" : "days"} of history.`
        : "";
    setConfirmation({
      title: `Delete "${counter.name}"?`,
      message: `${loss} This can't be undone.`.trim(),
      confirmLabel: "Delete",
      destructive: true,
      onConfirm: () => deleteCounter(counter.id),
    });
  };

  const handleArchiveToggle = (counter: Counter) => {
    const nextIsArchived = !counter.isArchived;
    // Archived countdowns stop sending reminders; restoring one reschedules them.
    updateCounter(counter.id, { isArchived: nextIsArchived });
    setSnackbar({
      message: `"${counter.name}" ${nextIsArchived ? "archived" : "restored"}`,
      action: {
        label: "Undo",
        onPress: () =>
          updateCounter(counter.id, { isArchived: !nextIsArchived }),
      },
    });
  };

  // Ends a count-up's current run and starts a new one; the finished run stays in its history
  const handleRestart = (counter: Counter) =>
    setConfirmation({
      title: `Start "${counter.name}" over?`,
      message: `It counts from now again. This run of ${runLabel(now - counter.createdAt)} stays in its history.`,
      confirmLabel: "Start over",
      onConfirm: () => {
        updateCounter(counter.id, restartUpdates(counter));
        setSnackbar({
          message: `"${counter.name}" started over`,
          action: {
            label: "Undo",
            onPress: () =>
              updateCounter(counter.id, {
                createdAt: counter.createdAt,
                runs: counter.runs,
              }),
          },
        });
      },
    });

  const actionsFor = (counter: Counter): CardAction[] => {
    const actions: CardAction[] = [];
    if (!counter.completed) {
      if (counter.type === "countup" && !counter.isArchived) {
        actions.push({
          title: "Start over",
          icon: "restart",
          onPress: () => handleRestart(counter),
        });
      }
      if (Platform.OS === "android" && !counter.isArchived) {
        const isOnWidget = widgetCounterId === counter.id;
        actions.push({
          title: isOnWidget ? "Remove from widget" : "Show on widget",
          icon: isOnWidget ? "widgets" : "widgets-outline",
          onPress: () => setWidgetCounterId(isOnWidget ? null : counter.id),
        });
      }
      actions.push({
        title: counter.isArchived ? "Restore" : "Archive",
        icon: counter.isArchived
          ? "archive-arrow-up-outline"
          : "archive-outline",
        onPress: () => handleArchiveToggle(counter),
      });
    }
    actions.push({
      title: "Delete",
      icon: "delete-outline",
      destructive: true,
      onPress: () => handleDeleteCounter(counter),
    });
    return actions;
  };

  const openDetails = (counter: Counter) =>
    // Details reads the rest from context, so edits show up immediately
    router.push({ pathname: "/details", params: { id: counter.id } });

  const empty = EMPTY_STATES[filter];

  const headerButton = (
    icon: string,
    label: string,
    onPress: () => void,
    color: string = s.text
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.headerButton,
        {
          backgroundColor: pressed ? s.chip : "transparent",
          borderColor: s.border,
        },
      ]}
    >
      <Icon source={icon} size={20} color={color} />
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: s.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <View>
          <Text style={[styles.today, { color: s.muted }]}>
            {format(now, "EEEE, d MMMM")}
          </Text>
          <Text style={[textStyles.title, { color: s.text }]}>TimeKeeper</Text>
        </View>
        <View style={styles.headerActions}>
          {headerButton("cloud-upload-outline", "Backup", () =>
            router.push("/backup")
          )}
          {Platform.OS === "android" &&
            headerButton("widgets-outline", "Widget settings", () =>
              router.push("/widget-settings")
            )}
          {headerButton(
            themeMode === "dark" ? "white-balance-sunny" : "weather-night",
            "Toggle dark mode",
            toggleTheme
          )}
        </View>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {FILTERS.map((key) => {
            const selected = key === filter;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setFilter(key)}
                style={[
                  styles.filterChip,
                  { backgroundColor: selected ? s.inverse : "transparent" },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: selected ? s.onInverse : s.muted },
                  ]}
                >
                  {FILTER_LABELS[key]}
                  {byFilter[key].length > 0 ? `  ${byFilter[key].length}` : ""}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <GestureDetector
        gesture={Gesture.Simultaneous(flingRightGesture, flingLeftGesture)}
      >
        <View style={{ flex: 1 }}>
          <FlatList
            key={filter} // reset scroll position per filter
            data={listCounters}
            keyExtractor={(item) => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={{ width: tileWidth }}>
                <CounterCard
                  counter={item}
                  now={now}
                  variant="tile"
                  isOnWidget={widgetCounterId === item.id}
                  actions={actionsFor(item)}
                  onPress={() => openDetails(item)}
                />
              </View>
            )}
            contentContainerStyle={[
              styles.listContent,
              // room for the add button
              {
                paddingBottom:
                  insets.bottom + ADD_BUTTON_HEIGHT + spacing.md + spacing.lg,
              },
            ]}
            ListHeaderComponent={
              hero || listCounters.length > 0 ? (
                <View style={styles.listHeader}>
                  <MomentCard
                    moments={moments}
                    onOpen={(id) =>
                      router.push({ pathname: "/details", params: { id } })
                    }
                  />
                  {hero && (
                    <CounterCard
                      counter={hero}
                      now={now}
                      variant="hero"
                      isOnWidget={widgetCounterId === hero.id}
                      actions={actionsFor(hero)}
                      onPress={() => openDetails(hero)}
                    />
                  )}
                  {listCounters.length > 0 && (
                    <Text
                      style={[
                        textStyles.label,
                        styles.sectionLabel,
                        { color: s.muted },
                      ]}
                    >
                      {filter === "upcoming" ? "Later" : "Your counters"}
                    </Text>
                  )}
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              hero ? undefined : (
                <View style={styles.empty}>
                  <View
                    style={[
                      styles.emptyIcon,
                      { borderColor: s.border, backgroundColor: s.card },
                    ]}
                  >
                    <Icon source={empty.icon} size={32} color={s.muted} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: s.text }]}>
                    {empty.title}
                  </Text>
                  <Text style={[styles.emptyBody, { color: s.muted }]}>
                    {empty.body}
                  </Text>
                  {/* No dead ends: an empty list always offers the next step */}
                  {filter === "archive" ? (
                    <PillButton
                      size="sm"
                      variant="option"
                      label="Back to your counters"
                      onPress={() => setFilter("all")}
                      style={styles.emptyAction}
                    />
                  ) : (
                    suggestions.length > 0 && (
                      <View style={styles.emptySuggestions}>
                        <Text style={[textStyles.label, { color: s.muted }]}>
                          Or start with one tap
                        </Text>
                        <SuggestionChips
                          centered
                          suggestions={suggestions}
                          onPick={handleSuggestion}
                        />
                      </View>
                    )
                  )}
                </View>
              )
            }
            ListFooterComponent={
              filter !== "archive" && (hero || listCounters.length > 0) ? (
                <View style={styles.listFooter}>
                  {suggestions.length > 0 &&
                    byFilter[filter].length < SUGGEST_UNTIL && (
                    <View style={styles.footerSection}>
                      <Text style={[textStyles.label, { color: s.muted }]}>
                        Count something else
                      </Text>
                      <SuggestionChips
                        suggestions={suggestions.slice(0, 3)}
                        onPick={handleSuggestion}
                      />
                    </View>
                  )}
                  {filter === "all" && (
                    <StatsCard
                      stats={stats}
                      onBackup={() => router.push("/backup")}
                    />
                  )}
                </View>
              ) : undefined
            }
          />
        </View>
      </GestureDetector>

      {/* The list fades out behind the add button instead of showing through around it */}
      {filter !== "archive" && (
        <LinearGradient
          pointerEvents="none"
          colors={[tint(s.background, 0), s.background]}
          locations={[0, 0.6]}
          style={[
            styles.addFade,
            {
              height:
                insets.bottom + ADD_BUTTON_HEIGHT + spacing.md + spacing.xl,
            },
          ]}
        />
      )}
      {filter !== "archive" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add counter"
          onPress={handleAdd}
          style={({ pressed }) => [
            styles.addButton,
            {
              backgroundColor: s.inverse,
              bottom: insets.bottom + spacing.md,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Icon source="plus" size={24} color={s.onInverse} />
          <Text style={[styles.addLabel, { color: s.onInverse }]}>
            New counter
          </Text>
        </Pressable>
      )}

      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />

      <Snackbar
        visible={notice !== null}
        onDismiss={dismissNotice}
        duration={4000}
        action={notice?.action}
        wrapperStyle={{
          // Sits above the add button rather than over it
          bottom:
            insets.bottom +
            (filter === "archive" ? 0 : ADD_BUTTON_HEIGHT + spacing.md),
        }}
      >
        {notice?.message}
      </Snackbar>
    </View>
  );
}

// --- Styles ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: layout.gutter,
    paddingBottom: spacing.lg,
  },
  today: {
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 2, // optical: tucks the date against the title
  },
  headerActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  headerButton: {
    width: layout.iconButton,
    height: layout.iconButton,
    borderRadius: layout.iconButton / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  filters: {
    paddingHorizontal: layout.gutter - spacing.md + spacing.xs, // chip text sits on the gutter
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  filterChip: {
    paddingHorizontal: spacing.md - spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  filterText: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  listContent: {
    paddingHorizontal: layout.gutter,
    gap: layout.gap,
    flexGrow: 1,
  },
  gridRow: {
    gap: layout.gap,
  },
  listHeader: {
    gap: layout.gap,
  },
  sectionLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  emptyAction: {
    marginTop: spacing.md,
  },
  emptySuggestions: {
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
    marginHorizontal: -spacing.xl, // chips use the full list width
  },
  listFooter: {
    gap: spacing.lg,
    marginTop: spacing.lg,
  },
  footerSection: {
    gap: spacing.md,
  },
  addFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  // The one action that matters: full width, at the thumb
  addButton: {
    position: "absolute",
    left: layout.gutter,
    right: layout.gutter,
    height: ADD_BUTTON_HEIGHT,
    borderRadius: radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  addLabel: {
    fontSize: 17,
    fontWeight: "700",
  },
});
