import { Counter, NewCounter, RepeatInterval } from "@/types/counter";
import { addDays, addYears } from "date-fns";

// A ready-made counter. When the date can be worked out, one tap creates it;
// otherwise the add screen opens with the name and emoji filled in.
export type Suggestion = {
  name: string;
  emoji: string;
  type: Counter["type"];
  date: ((now: Date) => Date) | null; // Null when only the user knows the date
  repeat?: RepeatInterval;
  reminders?: number[]; // Countdowns only; defaults to NEW_COUNTER_REMINDERS
};

// The next time this month/day comes around, at midnight
const nextAnnual = (month: number, day: number) => (now: Date) => {
  const date = new Date(now.getFullYear(), month, day);
  return date > now ? date : addYears(date, 1);
};

// The coming Friday at 6 PM
const nextWeekend = (now: Date) => {
  const friday = addDays(
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18),
    (5 - now.getDay() + 7) % 7
  );
  return friday > now ? friday : addDays(friday, 7);
};

const startingNow = (now: Date) => now;

// Ordered so that the first few shown mix both types
export const SUGGESTIONS: Suggestion[] = [
  {
    name: "The weekend",
    emoji: "🏖️",
    type: "countdown",
    date: nextWeekend,
    repeat: "weekly",
    reminders: [0], // a day-before reminder every week would be noise
  },
  { name: "No sugar", emoji: "🍬", type: "countup", date: startingNow },
  {
    name: "New Year",
    emoji: "🎉",
    type: "countdown",
    date: nextAnnual(0, 1),
    repeat: "yearly",
  },
  { name: "Workout streak", emoji: "💪", type: "countup", date: startingNow },
  { name: "Birthday", emoji: "🎂", type: "countdown", date: null },
  { name: "Reading habit", emoji: "📚", type: "countup", date: startingNow },
  { name: "Trip", emoji: "✈️", type: "countdown", date: null },
  { name: "Together since", emoji: "❤️", type: "countup", date: null },
  {
    name: "Christmas",
    emoji: "🎄",
    type: "countdown",
    date: nextAnnual(11, 25),
    repeat: "yearly",
  },
  { name: "Smoke-free", emoji: "🚭", type: "countup", date: startingNow },
  {
    name: "Halloween",
    emoji: "🎃",
    type: "countdown",
    date: nextAnnual(9, 31),
    repeat: "yearly",
  },
  { name: "Meditation", emoji: "🧘", type: "countup", date: startingNow },
  {
    name: "Valentine's Day",
    emoji: "❤️",
    type: "countdown",
    date: nextAnnual(1, 14),
    repeat: "yearly",
  },
  { name: "No alcohol", emoji: "🍷", type: "countup", date: startingNow },
  { name: "New job", emoji: "💼", type: "countup", date: null },
];

// Suggestions the user doesn't already have, optionally of one type.
export function suggestionsFor(
  counters: Pick<Counter, "name">[],
  type?: Counter["type"],
  limit = 6
): Suggestion[] {
  const taken = new Set(counters.map((c) => c.name.trim().toLowerCase()));
  return SUGGESTIONS.filter(
    (s) => (!type || s.type === type) && !taken.has(s.name.toLowerCase())
  ).slice(0, limit);
}

const EMOJI_KEYWORDS: [RegExp, string][] = [
  [/\b(birthday|bday)/, "🎂"],
  [/\b(new year|party|celebrat)/, "🎉"],
  [/\b(trip|flight|fly|vacation|holiday|travel)/, "✈️"],
  [/\b(beach|weekend)/, "🏖️"],
  [/\b(christmas|xmas)/, "🎄"],
  [/\bhalloween/, "🎃"],
  [/\b(wedding|engag|anniversary|married)/, "💍"],
  [/\b(valentine|love|together|dating)/, "❤️"],
  [/\bgraduat/, "🎓"],
  [/\b(exam|test|study|school|book|reading)/, "📚"],
  [/\b(job|work|working|interview|office)\b/,"💼"],
  [/\b(moving|house|home|apartment)\b/,"🏠"],
  [/\b(baby|due date)/, "👶"],
  [/\b(dog|puppy)/, "🐶"],
  [/\b(run|running|marathon|race)\b/, "🏃"],
  [/\b(gym|workout|exercise|lifting)/, "💪"],
  [/\b(smok|cigarette|vape|vaping|nicotine)/, "🚭"],
  [/\b(alcohol|drink|sober|beer|wine)/, "🍷"],
  [/\b(sugar|candy|sweets|junk)/, "🍬"],
  [/\b(games?|gaming)\b/,"🎮"],
  [/\b(concert|music|gig|festival)/, "🎵"],
  [/\b(match|football|soccer|cricket)/, "⚽"],
  [/\b(payday|salary|saving|debt)/, "💰"],
  [/\b(meditat|yoga)/, "🧘"],
  [/\b(coffee|caffeine)/, "☕"],
  [/\b(car|driving|road trip)\b/,"🚗"],
  [/\b(hike|hiking|trek|mountain)/, "🏔️"],
];

// An emoji that fits the name, so most counters never need the icon picker.
export function guessEmoji(name: string): string | undefined {
  const text = name.toLowerCase();
  return EMOJI_KEYWORDS.find(([pattern]) => pattern.test(text))?.[1];
}

// Where a new countdown's date starts: a week out at 9 AM, so "Create" works untouched.
export function defaultCountdownDate(now: Date = new Date()): Date {
  const date = addDays(now, 7);
  date.setHours(9, 0, 0, 0);
  return date;
}

// A finished countdown carried on as a count-up from the day it arrived.
export const sinceCounter = (counter: Counter): NewCounter => ({
  name: counter.name,
  type: "countup",
  createdAt: counter.createdAt,
  emoji: counter.emoji,
  color: counter.color,
});

// The type and reminders the user chose last, used as the add screen's defaults.
export function learnedDefaults(counters: Counter[]): {
  type: Counter["type"];
  reminders: number[] | undefined;
  markAlerts: boolean;
} {
  const newestFirst = [...counters].sort(
    (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)
  );
  return {
    type: newestFirst[0]?.type ?? "countdown",
    reminders: newestFirst.find((c) => c.type === "countdown" && c.reminders)
      ?.reminders,
    markAlerts:
      newestFirst.find((c) => c.type === "countup")?.markAlerts !== false,
  };
}
