/** Decides when someone starts and stops talking, from the loudness of 20 ms pieces of sound. */

export const FRAME_MS = 20;
const START_FRAMES = 5; // 100 ms of speech starts a turn, so the assistant goes quiet well inside 200 ms
const END_FRAMES = 35; // 700 ms of quiet ends it
const MIN_LOUD = 0.012;

export class SpeechDetector {
	private floor = 0.004;
	private loud = 0;
	private quiet = 0;
	private isTalking = false;

	/** `isPlaying` makes it harder to trigger, so the assistant's own voice does not interrupt it. */
	push(level: number, isPlaying = false): "start" | "end" | null {
		const limit = Math.max(MIN_LOUD, this.floor * 3) * (isPlaying ? 2 : 1);
		const isLoud = level > (this.isTalking ? limit * 0.6 : limit);
		if (!this.isTalking && !isPlaying) {
			// Follows a steady background, such as a fan, slowly up and quickly down.
			this.floor += (level - this.floor) * (level > this.floor ? 0.02 : 0.2);
		}
		if (this.isTalking) {
			this.quiet = isLoud ? 0 : this.quiet + 1;
			if (this.quiet >= END_FRAMES) {
				this.isTalking = false;
				this.loud = 0;
				return "end";
			}
			return null;
		}
		this.loud = isLoud ? this.loud + 1 : 0;
		if (this.loud >= START_FRAMES) {
			this.isTalking = true;
			this.quiet = 0;
			return "start";
		}
		return null;
	}
}

/** Averages down to 16 kHz. */
export function resample(sound: Float32Array, from: number, to = 16_000): Float32Array {
	const step = from / to;
	return Float32Array.from({ length: Math.floor(sound.length / step) }, (_, i) => {
		const start = Math.floor(i * step);
		const end = Math.max(start + 1, Math.floor((i + 1) * step));
		return sound.subarray(start, end).reduce((sum, value) => sum + value, 0) / (end - start);
	});
}

export function toWav(sound: Float32Array, rate = 16_000): ArrayBuffer {
	const buffer = new ArrayBuffer(44 + sound.length * 2);
	const view = new DataView(buffer);
	for (const [at, text] of [
		[0, "RIFF"],
		[8, "WAVE"],
		[12, "fmt "],
		[36, "data"],
	] as const) {
		for (const [i, letter] of [...text].entries()) view.setUint8(at + i, letter.charCodeAt(0));
	}
	view.setUint32(4, buffer.byteLength - 8, true);
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	view.setUint32(40, sound.length * 2, true);
	sound.forEach((value, i) =>
		view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32_767, true),
	);
	return buffer;
}
