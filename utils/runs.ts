import { Counter, CounterRun } from "@/types/counter";

// A count-up can be started over. Each earlier run is kept, so the counter carries its
// history and a best run to beat instead of being deleted and re-added.

export const runLength = (run: CounterRun) => Math.max(0, run.end - run.start);

// The longest earlier run in ms; 0 when the counter has never been started over.
export function bestRunMs(counter: Pick<Counter, "runs">): number {
  return Math.max(0, ...(counter.runs ?? []).map(runLength));
}

// "41 days", or hours/minutes for a run shorter than a day.
export function runLabel(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const [value, unit] =
    days > 0 ? [days, "day"] : hours > 0 ? [hours, "hour"] : [minutes, "minute"];
  return `${value} ${value === 1 ? unit : `${unit}s`}`;
}

// The changes that end the current run at `now` and start a new one.
export function restartUpdates(
  counter: Pick<Counter, "createdAt" | "runs">,
  now: number = Date.now()
): Pick<Counter, "createdAt" | "runs"> {
  return {
    createdAt: now,
    runs: [...(counter.runs ?? []), { start: counter.createdAt, end: now }],
  };
}
