/**
 * Sends computer-voiced callers to the live site to be written down, then plays what was heard, and what was
 * really said, through the conversation code in two clean salons. A call is right when both end the same.
 * Computer voices are clean and clear, so real callers will be understood less well.
 * node eval/hearing.ts [site]      needs eval/audio from voice/callers.py; uses about 60 Neurons
 */
import { setTimeout } from "node:timers/promises";
import { readFileSync, writeFileSync } from "node:fs";
import { begin, decide } from "../src/decide.ts";
import type { Lang } from "../src/salon.ts";
import { toWav } from "../web/vad.ts";
import { NOW, openStore } from "./store.ts";

const site = process.argv[2] ?? "https://bolseva.your-people.workers.dev";
const calls = JSON.parse(readFileSync("eval/spoken_calls.json", "utf8")) as Record<
	string,
	Array<Array<string>>
>;
type Reply = {
	callId?: string;
	heard?: string;
	listenMs?: number;
	booking: string | null;
	actions: Array<object>;
	message?: string;
};

const post = async (path: string, body: string | ArrayBuffer): Promise<Reply> => {
	for (;;) {
		const reply = (await (
			await fetch(`${site}${path}`, { method: "POST", body })
		).json()) as Reply & { error?: string };
		if (reply.error !== "too_many") return reply;
		await setTimeout(10_000); // the visitor limit applies to this test too
	}
};

const words = (text: string) =>
	text
		.toLowerCase()
		.normalize("NFC")
		.replaceAll(/[^\p{L}\p{M}\p{N} ]/gu, "")
		.split(/\s+/)
		.filter(Boolean);

function wrongWords(said: Array<string>, heard: Array<string>): number {
	let row = Array.from({ length: heard.length + 1 }, (_, i) => i);
	for (const [i, word] of said.entries()) {
		const next = [i + 1];
		for (const [j, other] of heard.entries()) {
			next.push(
				Math.min(
					(row[j + 1] ?? 0) + 1,
					(next[j] ?? 0) + 1,
					(row[j] ?? 0) + (word === other ? 0 : 1),
				),
			);
		}
		row = next;
	}
	return row.at(-1) ?? 0;
}

function sound(name: string): ArrayBuffer {
	const file = readFileSync(`eval/audio/${name}.pcm`);
	const samples = new Int16Array(file.buffer, file.byteOffset, file.byteLength / 2);
	const quiet = 4800; // 0.3 s before and after, as the microphone code sends
	const whole = new Float32Array(samples.length + quiet * 2);
	whole.set(
		Float32Array.from(samples, (value) => value / 32_768),
		quiet,
	);
	return toWav(whole);
}

/** The bookings a call leaves behind. */
function outcome(lang: Lang, lines: Array<string>): string {
	const { bookings, database } = openStore();
	const state = begin("caller", lang);
	for (const line of lines) decide(state, line, bookings, NOW);
	return JSON.stringify(database.prepare("SELECT slot, service FROM bookings").all());
}

const median = (list: Array<number>) =>
	list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)] ?? null;
const results: Record<string, object> = {};
const only = process.argv[3];
for (const [lang, list] of Object.entries(calls) as Array<[Lang, Array<Array<string>>]>) {
	if (only && lang !== only) continue;
	const lines: Array<{ said: string; heard: string; ms: number; wrong: number; of: number }> = [];
	let right = 0;
	for (const [c, call] of list.entries()) {
		const { callId } = await post("/api/call", JSON.stringify({ lang }));
		const heard: Array<string> = [];
		for (const [i, said] of call.entries()) {
			const started = performance.now();
			const reply = await post(`/api/call/${callId}/audio`, sound(`${lang}-${c}-${i}`));
			const ms = Math.round(performance.now() - started);
			if (reply.message) throw new Error(reply.message);
			heard.push(reply.heard ?? "");
			lines.push({
				said,
				heard: reply.heard ?? "",
				ms,
				wrong: wrongWords(words(said), words(reply.heard ?? "")),
				of: words(said).length,
			});
		}
		if (outcome(lang, heard) === outcome(lang, call)) right += 1;
		// Give the demo salon its slot back.
		await post(`/api/call/${callId}/text`, JSON.stringify({ text: "cancel" }));
		await post(`/api/call/${callId}/text`, JSON.stringify({ text: "yes" }));
	}
	const wrong = lines.reduce((sum, line) => sum + line.wrong, 0);
	const of = lines.reduce((sum, line) => sum + line.of, 0);
	results[lang] = {
		calls: list.length,
		callsRight: right,
		wordErrorRate: Number((wrong / of).toFixed(3)),
		medianMsFromSendingToAnswer: median(
			lines.filter((line) => line.ms < 10_000).map((line) => line.ms),
		),
		lines,
	};
	console.log(lang, JSON.stringify({ ...results[lang], lines: undefined }));
	for (const line of lines) if (line.wrong) console.log("   ", line.said, "=>", line.heard);
}
writeFileSync(
	`results/hearing-computer-voices${only ? `-${only}` : ""}.json`,
	`${JSON.stringify({ what: "Computer-voiced callers, not people. Whisper large v3 turbo on Workers AI.", note: "The browser waits 700 ms of quiet before sending, so add that to feel the real wait.", ...results }, null, "\t")}\n`,
);
