import assert from "node:assert/strict";
import test from "node:test";
import { clipShouldStop, isSpeechDb, levelFromTimeDomain } from "./micCapture";
import { speechFilename } from "./speechFile";

test("speechFilename matches the clip container", () => {
  assert.equal(speechFilename("audio/webm;codecs=opus"), "speech.webm");
  assert.equal(speechFilename("audio/mp4"), "speech.m4a");
  assert.equal(speechFilename("audio/wav"), "speech.wav");
});

test("clipShouldStop waits for a pause, and also stops at the safety limits", () => {
  const base = {
    now: 10_000,
    startedAt: 9_000,
    speechAt: 9_200,
    lastLoudAt: 9_900,
    silenceMs: 2_200,
    minSpeechMs: 900,
    maxMs: 24_000,
    bytes: 100,
    maxBytes: 1_500_000,
  };
  assert.equal(clipShouldStop(base), false);
  assert.equal(clipShouldStop({ ...base, now: 12_200 }), true);
  assert.equal(clipShouldStop({ ...base, speechAt: 0, now: 40_000 }), true);
  assert.equal(clipShouldStop({ ...base, bytes: 1_500_000 }), true);
  assert.equal(clipShouldStop({ ...base, speechAt: 0, now: 11_000 }), false);
});

test("native meter levels count as speech only above the floor", () => {
  assert.equal(isSpeechDb(-20), true);
  assert.equal(isSpeechDb(-35), true);
  assert.equal(isSpeechDb(-36), false);
  assert.equal(isSpeechDb(Number.NaN), false);
});

test("levelFromTimeDomain is quiet for a flat frame and loud for a swing", () => {
  assert.equal(levelFromTimeDomain(new Uint8Array([128, 128, 128, 128])), 0);
  const loud = levelFromTimeDomain(new Uint8Array([0, 255, 0, 255]));
  assert.ok(loud > 0.5);
});
