/** Plays 60 typed calls through the real conversation and booking code. node eval/text.ts */
import { readFileSync, writeFileSync } from "node:fs";
import { begin, decide } from "../src/decide.ts";
import type { Lang } from "../src/salon.ts";
import { NOW, openStore } from "./store.ts";

type Call = { lang: Lang; lines: Array<string>; want: string | null };

const name = process.argv[2] ?? "text-calls";
const calls = readFileSync(`eval/${process.argv[3] ?? "text_calls.jsonl"}`, "utf8")
	.trim()
	.split("\n")
	.map((line) => JSON.parse(line) as Call);

const rows = calls.map(({ lang, lines, want }) => {
	const { bookings, database } = openStore();
	const state = begin("caller", lang);
	const did = lines.map((line) =>
		decide(state, line, bookings, NOW)
			.map((a) => JSON.stringify(a))
			.join(" "),
	);
	const booked = database.prepare("SELECT slot, service FROM bookings").all() as Array<{
		slot: string;
		service: string;
	}>;
	const got =
		booked
			.map(({ slot, service }) => `${service} ${slot.split("/").slice(0, 2).join(" ")}`)
			.join(" + ") || null;
	return {
		lang,
		lines,
		want,
		got,
		isRight: got === want,
		isWrongBooking: got !== null && got !== want,
		did,
	};
});

const count = (list: typeof rows) => ({
	calls: list.length,
	right: list.filter((row) => row.isRight).length,
	wrongBookings: list.filter((row) => row.isWrongBooking).length,
});
const results = {
	what: "Typed calls written by Claude, not real callers",
	all: count(rows),
	byLanguage: Object.fromEntries(
		(["gu", "hi", "en"] as const).map((lang) => [
			lang,
			count(rows.filter((row) => row.lang === lang)),
		]),
	),
	failed: rows.filter((row) => !row.isRight),
};
writeFileSync(`results/${name}.json`, `${JSON.stringify(results, null, "\t")}\n`);
console.log(JSON.stringify({ ...results, failed: undefined }));
for (const row of results.failed)
	console.log(
		row.lang,
		"want",
		row.want,
		"got",
		row.got,
		"\n   ",
		row.lines.map((line, i) => `${line} -> ${row.did[i]}`).join("\n    "),
	);
