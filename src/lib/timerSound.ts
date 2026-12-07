export type TimerCue = "none" | "tick" | "urgent" | "buzz";

export function timerCue(from: number, to: number): TimerCue {
  if (to === from || to > from) return "none";
  if (to === 0) return "buzz";
  if (to <= 3) return "urgent";
  if (to <= 10) return "tick";
  return "none";
}

/** Bubbly ticks climb from ~600Hz to ~800Hz, in the range phone speakers play loudly, then hand off to the countdown. */
export function tickHz(secondsLeft: number) {
  return 560 + (11 - secondsLeft) * 35;
}

/** Race-start beeps for 3, 2, 1: A5, B5, D6. */
export function countdownHz(secondsLeft: number) {
  if (secondsLeft >= 3) return 880;
  if (secondsLeft === 2) return 988;
  return 1175;
}
