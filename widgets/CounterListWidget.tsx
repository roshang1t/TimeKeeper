import {
  Box,
  Column,
  LazyColumn,
  Row,
  Spacer,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  padding,
  paddingAll,
  size,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

export type CounterListItem = {
  id: string;
  name: string;
  type: "countdown" | "countup";
  target: number; // Counter.createdAt
  repeat: "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
  repeatDays: number; // Days between occurrences when repeat is "custom"
  color: string; // Accent hex (see colorFor)
  tintColor: string; // Soft accent behind the emoji (see tint)
  emoji: string; // "" for none
  // Count-ups: upcoming marks (see widgetMarks), soonest first
  marks: { at: number; label: string }[];
};

export type CounterListWidgetProps = {
  items: CounterListItem[];
};

// Runs in the isolated widget runtime: everything it uses must be declared inside this function.
// Each row: tinted emoji, the number with its unit, then the name. The line under the name is
// the date range, or the row's "moment" when it has one: a mark landing within a week for a
// count-up, a different way of counting the wait for a countdown.
const CounterListWidget = (
  props: CounterListWidgetProps,
  environment: WidgetEnvironment
) => {
  "widget";
  const HOUR_MS = 60 * 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;
  // Props read by our expo-widgets patch (patches/): `widgetUrl` opens a deep link on tap, and
  // `widgetRefreshAt` on the root view is when the widget redraws next.
  const native = (widgetUrl: string, widgetRefreshAt = 0) =>
    ({ widgetUrl, widgetRefreshAt }) as object;
  const isDark = environment.colorScheme === "dark";
  const CARD = isDark ? "#161619" : "#FFFFFF";
  const ROW = isDark ? "#202024" : "#F6F6F4";
  const TEXT = isDark ? "#F2F2F3" : "#111111";
  const MUTED = isDark ? "#8E8E93" : "#86868B";
  const now = Date.now();
  const MONTHS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  // Calendar days from today to `t` (0 = today, 1 = tomorrow)
  const dayGap = (t: number) => Math.round((midnight(t) - midnight(now)) / DAY_MS);

  // Same math as the single counter widget, recomputed on every render
  const describe = (item: CounterListItem) => {
    const isCountdown = item.type === "countdown";
    let target = item.target;
    if (isCountdown && item.repeat !== "none") {
      while (target <= now) {
        const next = new Date(target);
        if (item.repeat === "daily") next.setDate(next.getDate() + 1);
        else if (item.repeat === "custom")
          next.setDate(next.getDate() + Math.max(1, item.repeatDays));
        else if (item.repeat === "weekly") next.setDate(next.getDate() + 7);
        else if (item.repeat === "monthly") next.setMonth(next.getMonth() + 1);
        else next.setFullYear(next.getFullYear() + 1);
        target = next.getTime();
      }
    }
    const date = new Date(target);
    const day = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
    let range = isCountdown ? `Today → ${day}` : `${day} → Today`;
    const diff = isCountdown ? target - now : now - target;
    const days = Math.floor(Math.max(0, diff) / DAY_MS);
    const hours = Math.floor(Math.max(0, diff) / HOUR_MS);
    if (!isCountdown) {
      const mark = (item.marks || []).find(
        (m) => dayGap(m.at) >= 0 && dayGap(m.at) <= 7
      );
      if (mark) {
        const gap = dayGap(mark.at);
        const WEEKDAYS = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ];
        const when =
          gap === 0
            ? "today"
            : gap === 1
              ? "tomorrow"
              : gap === 7
                ? "in a week"
                : `on ${WEEKDAYS[new Date(mark.at).getDay()]}`;
        // Labels arrive uppercase for the single widget: "100 HOURS" -> "100 hours"
        const label = mark.label.toLowerCase();
        range = `${label.charAt(0).toUpperCase()}${label.slice(1)} ${when}`;
      }
    } else if (diff > 0 && days >= 1) {
      const sleeps = dayGap(target);
      let weekends = Math.floor(sleeps / 7);
      for (let i = 1; i <= sleeps % 7; i++) {
        if ((new Date(now).getDay() + i) % 7 === 6) weekends++;
      }
      const facts = [range];
      if (sleeps >= 2 && sleeps <= 60) facts.push(`${sleeps} sleeps to go`);
      if (weekends >= 1 && sleeps <= 400) {
        facts.push(weekends === 1 ? "1 weekend left" : `${weekends} weekends left`);
      }
      // A different one each day, the date range among them
      range = facts[Math.round(midnight(now) / DAY_MS) % facts.length];
    }
    // Same boundaries as the single counter widget: every hour on the first/last day, every 24h
    // otherwise, +1s. A finished countdown never changes again.
    const step = days === 0 ? HOUR_MS : DAY_MS;
    const steps = Math.floor(Math.max(0, diff) / step);
    const refreshAt = !isCountdown
      ? target + (steps + 1) * step + 1000
      : diff > 0
        ? target - steps * step + 1000
        : 0;
    if (isCountdown && diff <= 0) {
      return { value: "Done", unit: "", range, refreshAt };
    }
    const direction = isCountdown ? "LEFT" : "SO FAR";
    if (days === 0) {
      const unit = hours <= 1 ? "HOUR" : "HOURS";
      return {
        value: hours === 0 ? "<1" : String(hours),
        unit: `${unit} ${direction}`,
        range,
        refreshAt,
      };
    }
    const unit = days === 1 ? "DAY" : "DAYS";
    return {
      value: String(days),
      unit: `${unit} ${direction}`,
      range,
      refreshAt,
    };
  };

  const rows = props.items.map((item) => ({ item, ...describe(item) }));
  const upcoming = rows.map((r) => r.refreshAt).filter((t) => t > 0);
  // The moment lines go by calendar days, so also redraw just after midnight
  const refreshAt =
    upcoming.length > 0
      ? Math.min(...upcoming, midnight(now) + DAY_MS + 1000)
      : 0;

  // Glance ignores `spacedBy`, so every gap below is an explicit Spacer or padding.
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background(CARD),
        cornerRadius(28),
        paddingAll(12),
      ]}
      {...native(
        props.items.length === 0
          ? "timekeeper://add.modal"
          : "timekeeper:///",
        refreshAt
      )}
    >
      {/* Inset to line up with the row content (row padding) */}
      <Text
        color={TEXT}
        modifiers={[padding(12, 4, 0, 0)]}
        style={{ fontSize: 14, fontWeight: "bold" }}
      >
        TimeKeeper
      </Text>
      <Spacer modifiers={[height(10)]} />
      {props.items.length === 0 ? (
        <Text
          color={MUTED}
          modifiers={[padding(12, 0, 12, 0)]}
          style={{ fontSize: 13 }}
        >
          No active counters. Tap to add one.
        </Text>
      ) : (
        <LazyColumn>
          {rows.map(({ item, value, unit, range }) => {
            return (
              <Box
                key={item.id}
                modifiers={[fillMaxWidth(), padding(0, 0, 0, 8)]}
              >
                <Row
                  modifiers={[
                    fillMaxWidth(),
                    background(ROW),
                    cornerRadius(18),
                    paddingAll(12),
                  ]}
                  verticalAlignment="center"
                  {...native(
                    `timekeeper://details?id=${encodeURIComponent(item.id)}`
                  )}
                >
                  <Box
                    modifiers={[
                      size(4, 32),
                      background(item.color),
                      cornerRadius(2),
                    ]}
                  />
                  <Spacer modifiers={[width(12)]} />
                  {/* Wide enough for "HOURS SO FAR" */}
                  <Column modifiers={[width(80)]}>
                    <Text
                      color={TEXT}
                      maxLines={1}
                      style={{
                        fontSize: value.length > 4 ? 16 : 22,
                        fontWeight: "bold",
                      }}
                    >
                      {value}
                    </Text>
                    {unit ? (
                      <Text
                        color={MUTED}
                        maxLines={1}
                        style={{ fontSize: 9, fontWeight: "bold" }}
                      >
                        {unit}
                      </Text>
                    ) : null}
                  </Column>
                  <Spacer modifiers={[width(8)]} />
                  <Column>
                    <Text
                      color={TEXT}
                      maxLines={1}
                      overflow="ellipsis"
                      style={{ fontSize: 14, fontWeight: "bold" }}
                    >
                      {item.emoji ? `${item.name} ${item.emoji}` : item.name}
                    </Text>
                    <Text color={MUTED} maxLines={1} style={{ fontSize: 11 }}>
                      {range}
                    </Text>
                  </Column>
                </Row>
              </Box>
            );
          })}
        </LazyColumn>
      )}
    </Column>
  );
};

export default createWidget<CounterListWidgetProps>(
  "CounterListWidget",
  CounterListWidget,
  { items: [] }
);
