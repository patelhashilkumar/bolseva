/** Speech to text, behind one function, with the sound's length measured here and never taken from the caller. */
import type { Lang } from "./salon.ts";

export const RATE = 16_000;
const HEADER = 44;
export const MAX_SECONDS = 15;
export const NEURONS_PER_MINUTE = 47;

/** Seconds of sound in a 16 kHz, one channel, 16-bit WAV, or null for anything else. */
export function wavSeconds(audio: ArrayBuffer): number | null {
	if (audio.byteLength <= HEADER) {
		return null;
	}
	const view = new DataView(audio);
	const label = (at: number) => String.fromCharCode(...new Uint8Array(audio, at, 4));
	const isRight =
		label(0) === "RIFF" &&
		label(8) === "WAVE" &&
		label(36) === "data" &&
		view.getUint16(20, true) === 1 &&
		view.getUint16(22, true) === 1 &&
		view.getUint32(24, true) === RATE &&
		view.getUint16(34, true) === 16;
	return isRight ? (audio.byteLength - HEADER) / (RATE * 2) : null;
}

/** Only names of services: with days and times in the hint, the model "heard" times that nobody had said. */
const HINT: Record<Lang, string> = {
	en: "Salon: haircut, colour, facial.",
	hi: "सैलून: हेयरकट, कलर, फेशियल।",
	gu: "સલૂન: હેરકટ, કલર, ફેશિયલ.",
};

export async function transcribe(
	ai: Ai,
	audio: ArrayBuffer,
	lang: Lang,
): Promise<{ text: string; ms: number }> {
	const started = Date.now();
	const result = await ai.run("@cf/openai/whisper-large-v3-turbo", {
		audio: new Uint8Array(audio).toBase64(),
		language: lang,
		initial_prompt: HINT[lang],
		vad_filter: false,
	});
	const text = (result.text ?? "").trim().slice(0, 300);
	return { text, ms: Date.now() - started };
}
