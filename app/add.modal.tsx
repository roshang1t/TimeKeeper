import CounterForm from "@/components/counter.form";
import { defaultColorFor, PALETTE_KEYS, surfaceFor } from "@/constants/theme";
import { useCounterContext } from "@/context/counterContext";
import { NEW_COUNTER_REMINDERS } from "@/services/notifications";
import { CounterColor, CounterType, RepeatInterval } from "@/types/counter";
import { DEFAULT_REPEAT_DAYS } from "@/utils/repeat";
import {
  defaultCountdownDate,
  guessEmoji,
  learnedDefaults,
  Suggestion,
  suggestionsFor,
} from "@/utils/suggestions";
import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useTheme } from "react-native-paper";

type Type = "countup" | "countdown";

const isType = (value: unknown): value is Type =>
  value === "countup" || value === "countdown";

// Every field starts on a value that works, so "Create counter" can be pressed straight
// away: the type and reminders the user chose last time, a date a week out, a name
// made from the date. Route params (from a suggestion, a filter, or a finished
// countdown) override those starting values.
export default function AddModalScreen() {
  const router = useRouter();
  const s = surfaceFor(useTheme().dark);
  const { counters, addCounter } = useCounterContext();
  const params = useLocalSearchParams<{
    name?: string;
    emoji?: string;
    type?: string;
    color?: string;
  }>();
  const [learned] = useState(() => learnedDefaults(counters));
  const initialType = isType(params.type) ? params.type : learned.type;

  const [name, setName] = useState<string>(params.name ?? "");
  const [type, setType] = useState<Type>(initialType);
  const [emoji, setEmoji] = useState<string | undefined>(params.emoji);
  // Until the user picks an emoji themselves, it follows the name
  const [emojiPicked, setEmojiPicked] = useState(Boolean(params.emoji));
  const [pickedColor, setPickedColor] = useState<CounterColor | null>(
    PALETTE_KEYS.includes(params.color as CounterColor)
      ? (params.color as CounterColor)
      : null
  );
  const [date, setDate] = useState<Date>(() =>
    initialType === "countdown" ? defaultCountdownDate() : new Date()
  );
  const [reminders, setReminders] = useState<number[]>(
    learned.reminders ?? NEW_COUNTER_REMINDERS
  );
  const [repeat, setRepeat] = useState<RepeatInterval>("none");
  const [repeatDays, setRepeatDays] = useState(DEFAULT_REPEAT_DAYS);
  const [markAlerts, setMarkAlerts] = useState(learned.markAlerts);
  const [error, setError] = useState<string>("");
  const [openedAt] = useState(() => new Date());

  // Until the user picks one, the color follows the type
  const color = pickedColor ?? defaultColorFor(type);

  const changeName = (text: string) => {
    setName(text);
    if (!emojiPicked) setEmoji(guessEmoji(text));
  };

  // Switching type keeps the chosen date only if it's valid for the new type
  const applyType = useCallback((nextType: Type) => {
    setDate((prev) => {
      const current = new Date();
      if (
        nextType === CounterType.COUNTUP &&
        prev.getTime() > current.getTime()
      ) {
        return current;
      }
      if (
        nextType === CounterType.COUNTDOWN &&
        prev.getTime() < current.getTime()
      ) {
        return defaultCountdownDate(current);
      }
      return prev;
    });
    setType(nextType);
    setError("");
  }, []);

  // Fills the form from a ready-made counter; the date too, when it can be worked out
  const applySuggestion = (suggestion: Suggestion) => {
    setName(suggestion.name);
    setEmoji(suggestion.emoji);
    setEmojiPicked(true);
    if (suggestion.date) setDate(suggestion.date(new Date()));
    if (suggestion.type === "countdown") {
      setRepeat(suggestion.repeat ?? "none");
      if (suggestion.reminders) setReminders(suggestion.reminders);
    }
    setError("");
  };

  const handleAddCounter = () => {
    if (type === CounterType.COUNTDOWN && date < new Date()) {
      setError("Pick a date in the future for a countdown.");
      return;
    }
    if (type === CounterType.COUNTUP && date > new Date()) {
      setError("Pick a date in the past for a count up.");
      return;
    }

    addCounter({
      // A name is optional: the date stands in for one
      name:
        name.trim() ||
        (type === CounterType.COUNTDOWN
          ? format(date, "EEEE, MMM d")
          : `Since ${format(date, "MMM d")}`),
      createdAt: date.getTime(),
      type,
      color,
      emoji,
      ...(type === CounterType.COUNTDOWN && {
        reminders,
        repeat,
        ...(repeat === "custom" && { repeatDays }),
      }),
      ...(type === CounterType.COUNTUP && { markAlerts }),
    });
    router.back();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: s.background }}
    >
      <CounterForm
        title="New counter"
        type={type}
        onTypeChange={applyType}
        name={name}
        onNameChange={changeName}
        suggestions={name.trim() ? [] : suggestionsFor(counters, type, 5)}
        onSuggestionPick={applySuggestion}
        emoji={emoji}
        onEmojiChange={(next) => {
          setEmoji(next);
          setEmojiPicked(true);
        }}
        color={color}
        onColorChange={setPickedColor}
        date={date}
        onDateChange={setDate}
        minimumDate={type === "countdown" ? openedAt : undefined}
        maximumDate={type === "countup" ? new Date() : undefined}
        reminders={reminders}
        onRemindersChange={setReminders}
        repeat={repeat}
        onRepeatChange={setRepeat}
        repeatDays={repeatDays}
        onRepeatDaysChange={setRepeatDays}
        markAlerts={markAlerts}
        onMarkAlertsChange={setMarkAlerts}
        error={error}
        submitLabel="Create counter"
        onSubmit={handleAddCounter}
        onClose={() => router.back()}
      />
    </KeyboardAvoidingView>
  );
}
