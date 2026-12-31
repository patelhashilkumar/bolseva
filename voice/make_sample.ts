/** Writes public/sample.json: one whole call per language, made by the real conversation code. */
import { readFileSync, writeFileSync } from "node:fs";
import { NOW, openStore } from "../eval/store.ts";
import { begin, decide } from "../src/decide.ts";
import type { Lang } from "../src/salon.ts";
import { caption, speak } from "../src/say.ts";

const calls = JSON.parse(readFileSync("eval/spoken_calls.json", "utf8")) as Record<Lang, Array<Array<string>>>;
const sample = Object.fromEntries(
	(["gu", "hi", "en"] as const).map((lang) => {
		const { bookings } = openStore();
		const state = begin("sample", lang);
		const them = (actions: typeof state.last) =>
			actions.map((action) => ({
				who: "them",
				text: caption(speak(action), lang),
				urls: speak(action).map((clip) => `/clips/${lang}/${clip}.mp3`),
			}));
		const lines = (calls[lang][0] ?? []).flatMap((text, i) => [
			{ who: "me", text, urls: [`/clips/${lang}/caller_${i}.mp3`] },
			...them(decide(state, text, bookings, NOW)),
		]);
		if (!state.booking) {throw new Error(`the ${lang} sample call did not end in a booking`);}
		return [lang, [...them(begin("sample", lang).last), ...lines]];
	}),
);
writeFileSync("public/sample.json", `${JSON.stringify(sample, null, "\t")}\n`);
