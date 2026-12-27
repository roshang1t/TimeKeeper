import { Counter } from "@/types/counter";
import { markLabel, marksFor } from "@/utils/moments";
import { DEFAULT_REPEAT_DAYS } from "@/utils/repeat";
import { addDays } from "date-fns";
import * as Notifications from "expo-notifications";

export const REMINDER_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "At time" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 24 * 60, label: "1 day before" },
  { minutes: 7 * 24 * 60, label: "1 week before" },
];

// Counters saved without a reminder choice
export const DEFAULT_REMINDERS = [0];

// What the add screen starts with: on the day, plus a heads-up the day before
export const NEW_COUNTER_REMINDERS = [0, 24 * 60];

// Count-ups get a notification at each of this many upcoming marks (milestones and
// surprise numbers). They're one-shot, and topped up whenever the app starts.
const MARKS_AHEAD = 2;

// Custom intervals have no repeating OS trigger, so this many upcoming occurrences are scheduled
// one-shot, and topped up whenever the counter rolls forward or the app starts.
const CUSTOM_OCCURRENCES_AHEAD = 4;

// Whether an active counter schedules anything: a countdown with reminders, or a count-up
// with its mark alerts on. Decides when to ask for notification permission.
export const wantsNotifications = (counter: Counter) =>
  !counter.completed &&
  !counter.isArchived &&
  (counter.type === "countdown"
    ? (counter.reminders ?? DEFAULT_REMINDERS).length > 0
    : counter.markAlerts !== false);

export async function ensureNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") return true;
  const request = await Notifications.requestPermissionsAsync();
  return request.status === "granted";
}

// Reminders say how close it is ("Tomorrow.") rather than describing the notification
// ("Coming up 1 day before"), and stay plain: the same words go out for a holiday and
// for an exam.
const REMINDER_BODIES: Record<number, string> = {
  60: "One hour to go.",
  [24 * 60]: "Tomorrow.",
  [7 * 24 * 60]: "One week to go.",
};

function reminderBody(counter: Counter, minutes: number): string {
  if (minutes === 0) {
    return counter.repeat && counter.repeat !== "none"
      ? "It's today."
      : "It's time.";
  }
  return REMINDER_BODIES[minutes] ?? `${minutes} minutes to go.`;
}

// Worded plainly on purpose: a count-up can mark a loss as easily as a streak.
const MARK_BODIES = [
  (label: string) => `${label} today.`,
  (label: string) => `${label}, to the minute.`,
];

const titleFor = (counter: Counter) =>
  counter.emoji ? `${counter.name} ${counter.emoji}` : counter.name;

// One notification for each of a count-up's next few marks, unless the counter has them off.
async function scheduleMarkNotifications(counter: Counter): Promise<string[]> {
  if (counter.markAlerts === false) return [];
  const now = Date.now();
  const upcoming = marksFor(counter)
    .filter((mark) => mark.at > now)
    .slice(0, MARKS_AHEAD);

  const ids: string[] = [];
  for (const mark of upcoming) {
    const body = mark.best
      ? `Past your best run of ${markLabel(mark)}.`
      : MARK_BODIES[mark.value % MARK_BODIES.length](markLabel(mark));
    try {
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: {
            title: titleFor(counter),
            body,
            data: { counterId: counter.id, notificationType: "mark" },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(mark.at),
          },
        })
      );
    } catch (error) {
      console.error(`Failed to schedule a mark for ${counter.name}`, error);
    }
  }
  return ids;
}

function buildTrigger(
  counter: Counter,
  triggerTime: number
): Notifications.SchedulableNotificationTriggerInput | null {
  const date = new Date(triggerTime);
  const time = { hour: date.getHours(), minute: date.getMinutes() };

  switch (counter.repeat ?? "none") {
    case "daily":
      return {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        ...time,
      };
    case "weekly":
      return {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: date.getDay() + 1, // 1 = Sunday
        ...time,
      };
    case "monthly":
      return {
        type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
        day: date.getDate(),
        ...time,
      };
    case "yearly":
      return {
        type: Notifications.SchedulableTriggerInputTypes.YEARLY,
        month: date.getMonth(),
        day: date.getDate(),
        ...time,
      };
    default:
      if (triggerTime <= Date.now()) return null;
      return { type: Notifications.SchedulableTriggerInputTypes.DATE, date };
  }
}

// Schedules an active counter's notifications (a countdown's reminders, or a count-up's
// next marks) and returns the new notification IDs.
export async function scheduleCounterNotifications(
  counter: Counter
): Promise<string[]> {
  if (counter.completed || counter.isArchived) {
    return [];
  }
  if (counter.type === "countup") {
    return scheduleMarkNotifications(counter);
  }

  const targets =
    counter.repeat === "custom"
      ? Array.from({ length: CUSTOM_OCCURRENCES_AHEAD }, (_, i) =>
          addDays(
            counter.createdAt,
            i * Math.max(1, counter.repeatDays ?? DEFAULT_REPEAT_DAYS)
          ).getTime()
        )
      : [counter.createdAt];

  const ids: string[] = [];
  for (const minutes of counter.reminders ?? DEFAULT_REMINDERS) {
    for (const target of targets) {
      const trigger = buildTrigger(counter, target - minutes * 60_000);
      if (!trigger) continue;
      try {
        ids.push(
          await Notifications.scheduleNotificationAsync({
            content: {
              title: titleFor(counter),
              body: reminderBody(counter, minutes),
              data: {
                counterId: counter.id,
                notificationType: minutes === 0 ? "exactTime" : "reminder",
              },
            },
            trigger,
          })
        );
      } catch (error) {
        console.error(`Failed to schedule reminder for ${counter.name}`, error);
      }
    }
  }
  return ids;
}

export async function cancelCounterNotifications(counter: Counter) {
  const ids = [
    ...(counter.notificationIds ?? []),
    counter.notificationId,
    counter.todayNotificationId,
  ].filter((id): id is string => Boolean(id));

  await Promise.all(
    ids.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    )
  );
}

// Clears everything scheduled and reschedules from the counters, so the OS state always matches the app data.
export async function resyncAllNotifications(
  counters: Counter[]
): Promise<Counter[]> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  return Promise.all(
    counters.map(async (counter) => ({
      ...counter,
      notificationId: undefined,
      todayNotificationId: undefined,
      notificationIds: await scheduleCounterNotifications(counter),
    }))
  );
}
