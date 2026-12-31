import { expect, it } from "vite-plus/test";
import { FRAME_MS, resample, SpeechDetector, toWav } from "../web/vad.ts";
import { wavSeconds } from "../src/hearing.ts";

const feed = (detector: SpeechDetector, level: number, ms: number, isPlaying = false) =>
	Array.from({ length: ms / FRAME_MS }, () => detector.push(level, isPlaying));

it("notices speech within 200 ms, and its end", () => {
	const detector = new SpeechDetector();
	feed(detector, 0.003, 1000);
	const start = feed(detector, 0.1, 400).indexOf("start");
	expect((start + 1) * FRAME_MS).toBeLessThanOrEqual(200);
	feed(detector, 0.003, 400); // a short pause does not end the turn
	expect(feed(detector, 0.1, 200)).not.toContain("end");
	expect(feed(detector, 0.003, 1000)).toContain("end");
});

it("gets used to steady noise, and ignores clicks and its own voice", () => {
	const detector = new SpeechDetector();
	for (let level = 0.004; level < 0.03; level += 0.0005) feed(detector, level, 400);
	expect(feed(detector, 0.03, 2000)).not.toContain("start");
	expect(feed(detector, 0.2, 200)).toContain("start");
	const quiet = new SpeechDetector();
	expect(feed(quiet, 0.5, 60)).not.toContain("start");
	feed(quiet, 0.002, 100);
	expect(feed(quiet, 0.018, 1000, true)).not.toContain("start");
});

it("makes a WAV the server accepts", () => {
	const wav = toWav(resample(new Float32Array(48_000).fill(0.25), 48_000));
	expect(wavSeconds(wav)).toBe(1);
	expect(new DataView(wav).getInt16(44 + 200, true)).toBeCloseTo(8191, -1);
});
