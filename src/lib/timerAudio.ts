"use client";

import { useEffect, useRef } from "react";
import { countdownHz, tickHz, timerCue, type TimerCue } from "./timerSound";

let audioCtx: AudioContext | null = null;
let bus: AudioNode | null = null;

function context() {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

/** Shared compressor: lifts quiet cues and keeps stacked layers from clipping. */
function output() {
  const audio = context();
  if (!bus) {
    const compressor = audio.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 8;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    compressor.connect(audio.destination);
    bus = compressor;
  }
  return bus;
}

export function unlockTimerAudio() {
  const audio = context();
  if (audio.state === "suspended") void audio.resume();
}

function tone(opts: {
  freq: number;
  duration: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
  /** Slide up/down into `freq` over the first 50ms. */
  fromFreq?: number;
  endFreq?: number;
  /** Hold the level and cut off at the end (horns, beeps) instead of decaying (plucks). */
  hold?: boolean;
  cutoff?: number;
}) {
  const audio = context();
  const start = audio.currentTime + (opts.delay ?? 0);
  const end = start + opts.duration;
  const osc = audio.createOscillator();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.fromFreq ?? opts.freq, start);
  if (opts.fromFreq) osc.frequency.exponentialRampToValueAtTime(opts.freq, start + 0.05);
  if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(opts.endFreq, 1), end);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(opts.cutoff ?? 4000, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(opts.gain, start + 0.008);
  if (opts.hold) gain.gain.setValueAtTime(opts.gain, Math.max(start + 0.008, end - 0.04));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(output());
  osc.start(start);
  osc.stop(end + 0.03);
}

/** One air-horn blast: detuned saws plus a fifth, scooping up into pitch. */
function horn(delay: number, duration: number) {
  for (const [ratio, level] of [
    [1, 0.32],
    [1.008, 0.26],
    [1.5, 0.16],
  ] as const) {
    tone({
      freq: 440 * ratio,
      fromFreq: 360 * ratio,
      duration,
      type: "sawtooth",
      gain: level,
      delay,
      hold: true,
      cutoff: 2800,
    });
  }
}

export function playTimerCue(cue: TimerCue, secondsLeft: number) {
  if (cue === "none") return;
  unlockTimerAudio();
  if (cue === "tick") {
    const hz = tickHz(secondsLeft);
    tone({ freq: hz, endFreq: hz * 1.35, duration: 0.11, type: "triangle", gain: 0.6 });
    tone({ freq: hz * 2, duration: 0.05, type: "sine", gain: 0.22 });
    return;
  }
  if (cue === "urgent") {
    const hz = countdownHz(secondsLeft);
    tone({ freq: hz, duration: 0.22, type: "square", gain: 0.32, hold: true, cutoff: 3600 });
    tone({ freq: hz / 2, duration: 0.22, type: "triangle", gain: 0.34, hold: true });
    return;
  }
  horn(0, 0.14);
  horn(0.2, 0.14);
  horn(0.4, 0.85);
}

export function useTimerSound(left: number, running: boolean) {
  const prev = useRef(left);
  useEffect(() => {
    if (!running && left !== 0) {
      prev.current = left;
      return;
    }
    const cue = timerCue(prev.current, left);
    prev.current = left;
    if (cue !== "none") playTimerCue(cue, left);
  }, [left, running]);
}
