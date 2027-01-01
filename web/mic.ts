/** Listens to the microphone and hands over one WAV per spoken turn. */
import { FRAME_MS, resample, SpeechDetector, toWav } from "./vad.ts";

const KEEP_BEFORE = 15; // 300 ms from before speech was noticed, so first words are not cut
const MAX_FRAMES = 14_500 / FRAME_MS;

const WORKLET = `registerProcessor("frames", class extends AudioWorkletProcessor {
	constructor() { super(); this.size = Math.round(sampleRate * ${FRAME_MS / 1000}); this.held = new Float32Array(this.size); this.at = 0; }
	process([input]) {
		for (const value of input[0] ?? []) {
			this.held[this.at++] = value;
			if (this.at === this.size) { this.port.postMessage(this.held.slice()); this.at = 0; }
		}
		return true;
	}
});`;

export type MicEvents = {
	isPlaying: () => boolean;
	onLevel: (level: number) => void;
	onStart: () => void;
	onTurn: (wav: ArrayBuffer) => void;
};

export async function listen(audio: AudioContext, events: MicEvents): Promise<() => void> {
	const stream = await navigator.mediaDevices.getUserMedia({
		audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
	});
	const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
	const close = () => {
		for (const track of stream.getTracks()) track.stop();
	};
	let node: AudioWorkletNode;
	try {
		await audio.audioWorklet.addModule(url);
		node = new AudioWorkletNode(audio, "frames", { numberOfOutputs: 0 });
	} catch (error) {
		close(); // the microphone must not stay on when nothing listens to it
		throw error;
	} finally {
		URL.revokeObjectURL(url);
	}
	const detector = new SpeechDetector();
	let frames: Array<Float32Array> = [];
	let isTalking = false;

	node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
		const level = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
		events.onLevel(level);
		const change = detector.push(level, events.isPlaying());
		frames.push(data);
		if (change === "start") {
			isTalking = true;
			events.onStart();
		}
		if (!isTalking) {
			frames = frames.slice(-KEEP_BEFORE);
		} else if (change === "end" || frames.length >= MAX_FRAMES) {
			isTalking = change !== "end";
			const sound = new Float32Array(frames.length * data.length);
			frames.forEach((frame, i) => sound.set(frame, i * data.length));
			frames = [];
			events.onTurn(toWav(resample(sound, audio.sampleRate)));
		}
	};
	const source = audio.createMediaStreamSource(stream);
	source.connect(node);
	return () => {
		node.port.onmessage = null;
		source.disconnect();
		close();
	};
}
