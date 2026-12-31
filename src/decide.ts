/**
 * The conversation. `decide` picks actions from what was heard and from the booking store. It never writes a
 * sentence: `say.ts` turns actions into ready-made clips, so the assistant cannot say anything unplanned.
 */
import type { Lang, Service } from "./salon.ts";
import { dateProblem, SERVICES } from "./salon.ts";
import type { Heard } from "./understand.ts";
import { understand } from "./understand.ts";

export type Action =
	| { type: "ask"; field: "service" | "date" | "time" }
	| { type: "offer_slots"; date: string; times: Array<string> }
	| { type: "confirm"; service: Service; date: string; time: string }
	| { type: "tell"; what: Told }
	| { type: "human" };

export type Told =
	| "hello"
	| "booked"
	| "moved"
	| "taken"
	| "closed"
	| "past"
	| "too_far"
	| "full"
	| "ask_cancel"
	| "cancelled"
	| "kept"
	| "nothing_to_cancel"
	| "sorry";

export type CallState = {
	id: string;
	lang: Lang;
	service?: Service;
	date?: string;
	time?: string;
	/** What a plain "yes" would mean right now. */
	waiting?: "service" | "date" | "time" | "confirm" | "cancel";
	slot?: string;
	booking?: string;
	misses: number;
	last: Array<Action>;
};

/** The parts of the booking store the conversation may use. */
export type Store = {
	free(date: string, callId: string): Array<{ time: string; slot: string }>;
	confirm(slot: string, callId: string): boolean;
	sayYes(callId: string): void;
	release(callId: string): void;
	book(slot: string, callId: string, service?: string): { ok: true; id: string } | { ok: false };
	cancel(id: string, callId: string): boolean;
};

const tell = (what: Told): Action => ({ type: "tell", what });

export const begin = (id: string, lang: Lang): CallState => ({
	id,
	lang,
	misses: 0,
	waiting: "service",
	last: [tell("hello"), { type: "ask", field: "service" }],
});

/** A bare "5" or "25" is a time or a date only because that is what was just asked. */
function hear(state: CallState, text: string, now: number): Heard {
	const heard = understand(text, now);
	if (state.waiting === "time" || state.waiting === "confirm") {
		const offered = state.last.find((action) => action.type === "offer_slots")?.times;
		const picked = heard.pick && offered?.at({ first: 0, middle: 1, last: -1 }[heard.pick]);
		const time =
			heard.time ?? picked ?? (heard.date ? undefined : understand(text, now, "time").time);
		return time ? { ...heard, time } : heard;
	}
	if (state.waiting === "date" && !heard.date && !heard.time) {
		const date = understand(text.replace(/([0-9०-९૦-૯]{1,2})/u, "$1 tarikh"), now).date;
		return date ? { ...heard, date } : heard;
	}
	return heard;
}

const PART_TIME = { morning: "10:30", afternoon: "14:00", evening: "17:30" };

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Up to three free times: the nearest to the one asked for, or spread over the day. */
function suggest(free: Array<string>, wanted?: string): Array<string> {
	if (free.length <= 3) {
		return free;
	}
	if (wanted === undefined) {
		return [0, 0.5, 1].map((part) => free[Math.round(part * (free.length - 1))] ?? "");
	}
	return free
		.toSorted(
			(a, b) => Math.abs(minutes(a) - minutes(wanted)) - Math.abs(minutes(b) - minutes(wanted)),
		)
		.slice(0, 3)
		.toSorted();
}

/** Asks for the next missing thing, or reads the slot back. */
function next(state: CallState, store: Store, now: number, part?: Heard["part"]): Array<Action> {
	delete state.slot;
	if (!state.service || !SERVICES.includes(state.service)) {
		state.waiting = "service";
		return [{ type: "ask", field: "service" }];
	}
	const { date, time } = state;
	if (!date) {
		state.waiting = "date";
		return [{ type: "ask", field: "date" }];
	}
	const problem = dateProblem(date, now);
	const slots = problem === null ? store.free(date, state.id) : [];
	if (problem !== null || slots.length === 0) {
		delete state.date;
		state.waiting = "date";
		return [tell(problem ?? "full"), { type: "ask", field: "date" }];
	}
	const times = slots.map((slot) => slot.time);
	const found = slots.find((slot) => slot.time === time);
	if (found && time && store.confirm(found.slot, state.id)) {
		state.slot = found.slot;
		state.waiting = "confirm";
		return [{ type: "confirm", service: state.service, date, time }];
	}
	delete state.time;
	state.waiting = "time";
	const offer: Action = {
		type: "offer_slots",
		date,
		times: suggest(times, time ?? (part && PART_TIME[part])),
	};
	return time ? [tell("taken"), offer] : [offer];
}

function finish(state: CallState, store: Store, now: number): Array<Action> {
	store.sayYes(state.id);
	const result = store.book(state.slot ?? "", state.id, state.service);
	if (!result.ok) {
		return next(state, store, now);
	}
	const old = state.booking;
	state.booking = result.id;
	delete state.waiting;
	delete state.slot;
	if (old) {
		store.cancel(old, state.id);
		return [tell("moved")];
	}
	return [tell("booked")];
}

function choose(state: CallState, heard: Heard, store: Store, now: number): Array<Action> {
	if (heard.human) {
		return [{ type: "human" }];
	}
	if (heard.repeat) {
		return state.last;
	}
	if (state.waiting === "cancel" && (heard.yes || heard.no) && !heard.date && !heard.time) {
		delete state.waiting;
		if (!heard.yes || !state.booking) {
			return [tell("kept")];
		}
		store.cancel(state.booking, state.id);
		delete state.booking;
		return [tell("cancelled")];
	}
	if (heard.cancel) {
		if (!state.booking) {
			store.release(state.id);
			delete state.slot;
			return [tell("nothing_to_cancel"), ...next(state, store, now)];
		}
		state.waiting = "cancel";
		return [tell("ask_cancel")];
	}

	let isNew = false;
	for (const field of ["service", "date", "time"] as const) {
		if (heard[field] !== undefined && heard[field] !== state[field]) {
			Object.assign(state, { [field]: heard[field] });
			isNew = true;
		}
	}
	if (isNew || (heard.part && state.waiting === "time")) {
		return next(state, store, now, heard.part);
	}
	if (state.waiting === "confirm") {
		if (heard.no || heard.move) {
			store.release(state.id);
			delete state.time;
			delete state.slot;
			state.waiting = "time";
			return [{ type: "ask", field: "time" }];
		}
		if (heard.yes) {
			return finish(state, store, now);
		}
	}
	if (heard.move && state.booking) {
		delete state.time;
		state.waiting = "date";
		return [{ type: "ask", field: "date" }];
	}
	if (heard.service ?? heard.date ?? heard.time) {
		return next(state, store, now); // said again what was already known
	}
	return [];
}

/** Changes `state` and returns what to do. An empty text means the caller said nothing. */
export function decide(state: CallState, text: string, store: Store, now: number): Array<Action> {
	const actions = choose(state, hear(state, text, now), store, now);
	if (actions.length === 0) {
		state.misses += text.trim() === "" ? 1.5 : 1; // silence twice, or three misunderstandings, and a person takes over
		return state.misses >= 3
			? [{ type: "human" }]
			: [tell("sorry"), ...state.last.filter((a) => a.type !== "tell" || a.what === "ask_cancel")];
	}
	state.misses = 0;
	state.last = actions;
	return actions;
}
