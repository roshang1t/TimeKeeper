import { Counter } from "@/types/counter";
import { bestRunMs } from "@/utils/runs";
import { DAY_MS, MILESTONES } from "@/utils/time";
import {
  differenceInCalendarDays,
  format,
  intervalToDuration,
  isSameDay,
} from "date-fns";

// --- Marks: the numbers a count-up passes that are worth noticing ---

type Unit = "days" | "hours" | "minutes" | "seconds";

const UNIT_MS: Record<Unit, number> = {
  days: DAY_MS,
  hours: 60 * 60 * 1000,
  minutes: 60 * 1000,
  seconds: 1000,
};

// Besides the day milestones, a count-up also passes numbers nobody plans for
// (1,000 hours, a million seconds, 111 days). They land at irregular gaps, which is
// the point: the next one is never quite where you'd expect.
const SURPRISES: Record<Unit, number[]> = {
  days: [111, 222, 333, 444, 555, 777, 888, 999, 1111, 1234, 2222, 3333],
  hours: [100, 500, 1000, 2500, 5000, 10_000, 25_000, 50_000, 100_000],
  minutes: [10_000, 100_000, 500_000, 1_000_000, 5_000_000],
  seconds: [1_000_000, 10_000_000, 100_000_000, 500_000_000, 1_000_000_000],
};

// Surprises closer than this to a milestone (or to each other) are dropped
const MIN_MARK_GAP_MS = 2 * DAY_MS;

export type Mark = {
  at: number; // Timestamp (ms) the count-up reaches it
  value: number;
  unit: Unit;
  headline: boolean; // A day milestone, rather than a surprise
  best?: boolean; // The moment the current run passes the counter's longest earlier run
};

export const formatNumber = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const markLabel = (mark: Pick<Mark, "value" | "unit">) =>
  `${formatNumber(mark.value)} ${mark.unit}`;

// Every mark a count-up passes, soonest first. Countdowns have none.
export function marksFor(
  counter: Pick<Counter, "type" | "createdAt" | "runs">
): Mark[] {
  if (counter.type !== "countup") return [];

  const headlines: Mark[] = MILESTONES.map((value) => ({
    at: counter.createdAt + value * DAY_MS,
    value,
    unit: "days",
    headline: true,
  }));

  const surprises: Mark[] = [];
  (Object.keys(SURPRISES) as Unit[])
    .flatMap((unit) =>
      SURPRISES[unit].map((value) => ({
        at: counter.createdAt + value * UNIT_MS[unit],
        value,
        unit,
        headline: false,
      }))
    )
    .filter((mark) =>
      headlines.every((h) => Math.abs(h.at - mark.at) >= MIN_MARK_GAP_MS)
    )
    .sort((a, b) => a.at - b.at)
    .forEach((mark) => {
      const last = surprises[surprises.length - 1];
      if (!last || mark.at - last.at >= MIN_MARK_GAP_MS) surprises.push(mark);
    });

  // A counter that has been started over also has its own record to pass
  const best = bestRunMs(counter);
  const record: Mark[] =
    best >= DAY_MS
      ? [
          {
            at: counter.createdAt + best,
            value: Math.floor(best / DAY_MS),
            unit: "days",
            headline: true,
            best: true,
          },
        ]
      : [];

  return [...headlines, ...surprises, ...record].sort((a, b) => a.at - b.at);
}

// The marks from today onward, labelled for the home screen widget. The widget redraws
// without the app, so it gets a list to pick from by its own clock.
export function widgetMarks(
  counter: Pick<Counter, "type" | "createdAt" | "runs">,
  now: number,
  limit = 8
): { at: number; label: string }[] {
  const today = new Date(now).setHours(0, 0, 0, 0);
  return marksFor(counter)
    .filter((mark) => mark.at >= today)
    .slice(0, limit)
    .map((mark) => ({
      at: mark.at,
      label: mark.best ? "NEW BEST RUN" : markLabel(mark).toUpperCase(),
    }));
}

// --- Moments: one-line facts about a counter, a different one each day ---

// Three kinds, and the label says which: something landing today, something about to
// land, or another way of reading the count.
export type MomentKicker = "Today" | "Coming up" | "By the numbers";

export type Moment = {
  id: string; // Stable per counter and kind, so the day's order doesn't jump around
  counterId: string;
  kicker: MomentKicker;
  text: string; // "No sugar: 100 hours on Wednesday."
  fact: string; // The same without the name, for the counter's own screen
  big: boolean; // Something lands today: shown larger and always first
};

const ROUND_DAYS_LEFT = [7, 10, 30, 50, 100, 200, 365, 500, 1000];

const plural = (n: number, word: string) =>
  `${formatNumber(n)} ${n === 1 ? word : `${word}s`}`;

// How many times `weekday` (0 = Sunday) falls after `from`, up to and including `to`.
function countWeekday(from: number, to: number, weekday: number): number {
  const days = differenceInCalendarDays(to, from);
  if (days <= 0) return 0;
  const startDay = new Date(from).getDay();
  let count = Math.floor(days / 7);
  for (let i = 1; i <= days % 7; i++) {
    if ((startDay + i) % 7 === weekday) count++;
  }
  return count;
}

// "1 year, 2 months and 3 days": the calendar way of saying a long stretch.
function spanPhrase(from: number, to: number): string {
  const { years = 0, months = 0, days = 0 } = intervalToDuration({
    start: from,
    end: to,
  });
  const parts = [
    years > 0 ? plural(years, "year") : "",
    months > 0 ? plural(months, "month") : "",
    days > 0 ? plural(days, "day") : "",
  ].filter((part) => part !== "");
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
    : (parts[0] ?? "");
}

// "tomorrow", "on Wednesday" or "in a week", for a date up to a week ahead.
function dayPhrase(at: number, now: number): string {
  const gap = differenceInCalendarDays(at, now);
  if (gap <= 1) return gap === 1 ? "tomorrow" : "today";
  return gap >= 7 ? "in a week" : `on ${format(at, "EEEE")}`;
}

// Every line starts with the counter's name and a colon. A name is whatever the user
// typed ("No sugar", "Mum", "Exam"), and it only reads right when it isn't made the
// subject of a sentence.
export function momentsFor(counter: Counter, now: number): Moment[] {
  if (counter.completed) return [];
  const moments: Moment[] = [];
  const add = (kind: string, kicker: MomentKicker, text: string, big = false) =>
    moments.push({
      id: `${counter.id}:${kind}`,
      counterId: counter.id,
      kicker,
      text: `${counter.name}: ${text}`,
      fact: `${text.charAt(0).toUpperCase()}${text.slice(1)}`,
      big,
    });

  if (counter.type === "countdown") {
    const left = counter.createdAt - now;
    if (left <= 0) return [];
    const days = Math.floor(left / DAY_MS);
    const nights = differenceInCalendarDays(counter.createdAt, now);
    const weekends = countWeekday(now, counter.createdAt, 6);

    if (isSameDay(counter.createdAt, now)) {
      add("today", "Today", "it's today.", true);
    } else if (ROUND_DAYS_LEFT.includes(days)) {
      add("round", "Today", `${days} days to go.`, true);
    }
    if (nights >= 2 && nights <= 60) {
      add("sleeps", "By the numbers", `${nights} sleeps to go.`);
    }
    if (weekends >= 1 && days <= 400) {
      add("weekends", "By the numbers", `${plural(weekends, "weekend")} to go.`);
    }
    if (nights >= 2) {
      add(
        "weekday",
        "By the numbers",
        `it falls on a ${format(counter.createdAt, "EEEE")}.`
      );
    }
    // Monday to Friday, which is what a deadline is really measured in
    const working =
      nights - weekends - countWeekday(now, counter.createdAt, 0);
    if (working >= 1 && nights >= 3 && days <= 400) {
      add(
        "working",
        "By the numbers",
        `${plural(working, "working day")} to go.`
      );
    }
    if (days >= 60) {
      add(
        "span",
        "By the numbers",
        `${spanPhrase(now, counter.createdAt)} to go.`
      );
    }
    if (counter.startedAt && counter.startedAt < now) {
      const percent = Math.round(
        ((now - counter.startedAt) / (counter.createdAt - counter.startedAt)) *
          100
      );
      if (percent >= 5 && percent <= 95) {
        add("progress", "By the numbers", `${percent}% of the wait is done.`);
      }
    }
    return moments;
  }

  const elapsed = now - counter.createdAt;
  if (elapsed <= 0) return [];
  const days = Math.floor(elapsed / DAY_MS);
  const marks = marksFor(counter);

  // The run to beat, once the counter has been started over at least once
  const best = bestRunMs(counter);
  if (best >= DAY_MS) {
    const bestDays = plural(Math.floor(best / DAY_MS), "day");
    if (elapsed <= best) {
      const toGo = Math.ceil((best - elapsed) / DAY_MS);
      add(
        "best-ahead",
        "Coming up",
        `${plural(toGo, "day")} to pass your best run of ${bestDays}.`
      );
    } else if (isSameDay(counter.createdAt + best, now)) {
      add("best-today", "Today", `past your best run of ${bestDays}.`, true);
    } else {
      add("best-now", "By the numbers", "your longest run yet.");
    }
  }

  marks
    .filter((mark) => !mark.best && isSameDay(mark.at, now))
    .forEach((mark) =>
      add(
        `mark-${mark.unit}-${mark.value}`,
        "Today",
        `${markLabel(mark)} today.`,
        true
      )
    );

  const upcoming = marks.find(
    (mark) => !mark.best && mark.at > now && !isSameDay(mark.at, now)
  );
  if (upcoming && differenceInCalendarDays(upcoming.at, now) <= 7) {
    add(
      "upcoming",
      "Coming up",
      `${markLabel(upcoming)} ${dayPhrase(upcoming.at, now)}.`
    );
  }
  if (days >= 14) {
    const weeks = Math.floor(days / 7);
    const rest = days % 7;
    add(
      "weeks",
      "By the numbers",
      `${plural(weeks, "week")}${rest > 0 ? ` and ${plural(rest, "day")}` : " exactly"}.`
    );
    add(
      "weekends",
      "By the numbers",
      `${plural(countWeekday(counter.createdAt, now, 6), "weekend")} so far.`
    );
  }
  if (days >= 60) {
    add("span", "By the numbers", `${spanPhrase(counter.createdAt, now)}.`);
  }
  return moments;
}

// FNV-1a: a cheap, stable string hash
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Orders moments so anything landing today comes first and the rest fall in an order
// that changes every day but stays put within one.
export function orderForDay(moments: Moment[], now: number): Moment[] {
  const day = format(now, "yyyy-MM-dd");
  const rank = (moment: Moment) => hash(`${day}:${moment.id}`);
  return [...moments].sort(
    (a, b) => Number(b.big) - Number(a.big) || rank(a) - rank(b)
  );
}

export function dailyMoments(counters: Counter[], now: number): Moment[] {
  return orderForDay(
    counters
      .filter((c) => !c.isArchived && !c.completed)
      .flatMap((c) => momentsFor(c, now)),
    now
  );
}

// --- Stats: what the user has built up by keeping time here ---

// When the app started keeping this counter. Counters from before `startedAt` existed
// fall back to their ID, which is the creation timestamp.
function trackedSince(counter: Counter, now: number): number {
  if (counter.startedAt) return counter.startedAt;
  const fromId = Number(counter.id.split("-")[0]);
  return fromId > 1_500_000_000_000 && fromId <= now ? fromId : now;
}

// Days kept needed for each level
const LEVELS = [0, 7, 30, 100, 365, 1000, 2500, 5000, 10_000];

export type TimeStats = {
  daysKept: number; // Days of counting done in the app, summed over every counter
  milestones: number; // Day milestones passed by count-ups
  finished: number; // Countdowns that reached their date
  level: number; // 1-based
  nextLevelAt: number | null; // Days kept needed for the next level; null at the top
  fraction: number; // Progress through the current level
};

export function timeStats(counters: Counter[], now: number): TimeStats {
  let keptMs = 0;
  let milestones = 0;
  for (const counter of counters) {
    const start = trackedSince(counter, now);
    const end =
      counter.type === "countdown" ? Math.min(now, counter.createdAt) : now;
    keptMs += Math.max(0, end - start);
    if (counter.type === "countup") {
      const days = (now - counter.createdAt) / DAY_MS;
      milestones += MILESTONES.filter((m) => m <= days).length;
    }
  }
  const daysKept = Math.floor(keptMs / DAY_MS);

  let index = 0;
  LEVELS.forEach((at, i) => {
    if (daysKept >= at) index = i;
  });
  const next = LEVELS[index + 1];
  return {
    daysKept,
    milestones,
    finished: counters.filter((c) => c.completed).length,
    level: index + 1,
    nextLevelAt: next ?? null,
    fraction:
      next === undefined
        ? 1
        : (daysKept - LEVELS[index]) / (next - LEVELS[index]),
  };
}
