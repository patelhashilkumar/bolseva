import type { Action } from "./decide.ts";
import phrases from "./phrases.json" with { type: "json" };
import type { Lang } from "./salon.ts";
import { weekday } from "./salon.ts";

type Phrases = Record<Lang, Record<string, { text: string; say?: string }>>;

const day = (date: string) => [
	`weekday_${weekday(date)}`,
	`day_${Number(date.slice(8))}`,
	`month_${Number(date.slice(5, 7))}`,
];
const time = (value: string) => `time_${value.replace(":", "_")}`;

/** The clips to play for an action, in order. */
export function speak(action: Action): Array<string> {
	switch (action.type) {
		case "ask":
			return [`ask_${action.field}`];
		case "offer_slots":
			return [...day(action.date), "free_times", ...action.times.map(time)];
		case "confirm":
			return [action.service, ...day(action.date), time(action.time), "shall_i_book"];
		case "tell":
			return [action.what];
		case "human":
			return ["human"];
	}
}

/** The caption for a list of clips. */
export const caption = (clips: Array<string>, lang: Lang): string =>
	clips
		.map((clip) => (phrases as Phrases)[lang][clip]?.text ?? "")
		.join(" ")
		.replaceAll(/, (?=Shall I|क्या मैं बुक|શું હું બુક)/g, ". ")
		.replace(/,$/, ".")
		.replace(/^o/, "O");
