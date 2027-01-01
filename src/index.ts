import { DurableObject, exports } from "cloudflare:workers";
import { z } from "zod";
import { Bookings } from "./bookings.ts";
import type { Action, CallState } from "./decide.ts";
import { begin, decide } from "./decide.ts";
import { MAX_SECONDS, NEURONS_PER_MINUTE, transcribe, wavSeconds } from "./hearing.ts";
import type { Lang, Service } from "./salon.ts";
import { addDays, dateProblem, today } from "./salon.ts";
import { caption, speak } from "./say.ts";

const LIMITS = {
	neuronsPerDay: 2000,
	secondsPerCall: 180,
	secondsPerVisitor: 600,
	callsPerDay: 1000,
	turnsPerCall: 60,
};
const CALL_MS = 60 * 60_000;

export type Reply = {
	say: Array<{ clips: Array<string>; text: string }>;
	actions: Array<Action>;
	booking: string | null;
	/** What the caller wants, once it has been understood. */
	service: Service | null;
};
export type Problem = { error: "no_call" | "too_many" | "limit"; message: string };

const NO_CALL: Problem = {
	error: "no_call",
	message: "This call has ended. Please start a new one.",
};

/** The whole salon: every booking and call goes through this one object, one at a time. */
export class Salon extends DurableObject<Cloudflare.Env> {
	private readonly bookings: Bookings;
	private readonly sql: SqlStorage;

	constructor(state: DurableObjectState, env: Cloudflare.Env) {
		super(state, env);
		this.sql = state.storage.sql;
		this.bookings = new Bookings(this.sql);
		this.sql.exec(
			"CREATE TABLE IF NOT EXISTS calls (id TEXT PRIMARY KEY, state TEXT NOT NULL, started INTEGER NOT NULL, seconds REAL NOT NULL DEFAULT 0, turns INTEGER NOT NULL DEFAULT 0)",
		);
	}

	private reply(state: CallState, actions: Array<Action>): Reply {
		return {
			actions,
			booking: state.booking ?? null,
			service: state.service ?? null,
			say: actions.map((action) => ({
				clips: speak(action),
				text: caption(speak(action), state.lang),
			})),
		};
	}

	private load(id: string): CallState | null {
		const row = this.sql
			.exec<{ state: string }>(
				"SELECT state FROM calls WHERE id = ? AND started > ?",
				id,
				Date.now() - CALL_MS,
			)
			.toArray()[0];
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only `turn` and `start` write this column
		return row ? (JSON.parse(row.state) as CallState) : null;
	}

	start(lang: Lang): (Reply & { callId: string }) | Problem {
		if (!this.bookings.use("calls", 1, LIMITS.callsPerDay)) {
			return {
				error: "limit",
				message: "The demo has had all its calls for today. It opens again at 5:30 am India time.",
			};
		}
		this.bookings.tidy();
		this.sql.exec("DELETE FROM calls WHERE started < ?", Date.now() - CALL_MS);
		const state = begin(crypto.randomUUID(), lang);
		this.sql.exec(
			"INSERT INTO calls (id, state, started) VALUES (?, ?, ?)",
			state.id,
			JSON.stringify(state),
			Date.now(),
		);
		return { callId: state.id, ...this.reply(state, state.last) };
	}

	turn(id: string, text: string): Reply | Problem {
		const state = this.load(id);
		if (!state) {
			return NO_CALL;
		}
		const allowed = this.sql
			.exec(
				"UPDATE calls SET turns = turns + 1 WHERE id = ? AND turns < ? RETURNING id",
				id,
				LIMITS.turnsPerCall,
			)
			.toArray().length;
		if (allowed === 0) {
			return NO_CALL;
		}
		const actions = decide(state, text, this.bookings, Date.now());
		this.sql.exec("UPDATE calls SET state = ? WHERE id = ?", JSON.stringify(state), id);
		return this.reply(state, actions);
	}

	/** Takes the sound's length off the call's, visitor's and day's allowance before any model runs. */
	allowSpeech(id: string, visitor: string, seconds: number): Lang | Problem {
		const state = this.load(id);
		if (!state) {
			return NO_CALL;
		}
		const inCall = this.sql
			.exec(
				"UPDATE calls SET seconds = seconds + ?1 WHERE id = ?2 AND seconds + ?1 <= ?3 RETURNING id",
				seconds,
				id,
				LIMITS.secondsPerCall,
			)
			.toArray().length;
		if (inCall === 0) {
			return {
				error: "limit",
				message: "This call has used its 3 minutes of speech. You can carry on by typing.",
			};
		}
		if (!this.bookings.use(`visitor:${visitor}`, seconds, LIMITS.secondsPerVisitor)) {
			return {
				error: "limit",
				message: "You have used today's speech allowance. You can carry on by typing.",
			};
		}
		if (!this.bookings.use("neurons", (seconds / 60) * NEURONS_PER_MINUTE, LIMITS.neuronsPerDay)) {
			return {
				error: "limit",
				message:
					"The demo's free speech allowance is used up for today. You can carry on by typing.",
			};
		}
		return state.lang;
	}

	isWorking(): boolean {
		return this.sql.exec("SELECT count(*) FROM bookings").toArray().length === 1;
	}

	// Used by the parallel booking test.
	nextOpenDay(): string {
		const start = today(Date.now());
		return dateProblem(addDays(start, 1), Date.now()) === null
			? addDays(start, 1)
			: addDays(start, 2);
	}
	confirm(slot: string, callId: string) {
		return this.bookings.confirm(slot, callId);
	}
	sayYes(callId: string) {
		this.bookings.sayYes(callId);
	}
	book(slot: string, callId: string) {
		return this.bookings.book(slot, callId);
	}
}

const MAX_BODY = 44 + MAX_SECONDS * 32_000;
const STATUS = { no_call: 404, too_many: 429, limit: 429 } as const;

const isProblem = (result: object): result is Problem => "error" in result;
const json = (body: object, status = 200) =>
	Response.json(body, {
		status,
		headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
	});
const answer = (result: object | Problem) =>
	json(result, isProblem(result) ? STATUS[result.error] : 200);
const bad = (message: string, status = 400) => json({ error: "bad_request", message }, status);

/** Visitors are counted by a one-way code that changes every day, so no address is stored. */
async function visitorCode(ip: string): Promise<string> {
	const bytes = new TextEncoder().encode(`${today(Date.now())}|bolseva|${ip}`);
	return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex().slice(0, 16);
}

/** Reads a body, giving up as soon as it is larger than allowed. */
async function readBody(request: Request, limit: number): Promise<ArrayBuffer | null> {
	const chunks: Array<Uint8Array> = [];
	let size = 0;
	const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = request.body?.getReader();
	for (;;) {
		const chunk = (await reader?.read())?.value;
		if (!chunk) {
			break;
		}
		size += chunk.byteLength;
		if (size > limit) {
			return null;
		}
		chunks.push(chunk);
	}
	const whole = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		whole.set(chunk, at);
		at += chunk.byteLength;
	}
	return whole.buffer;
}

const StartBody = z.object({ lang: z.enum(["gu", "hi", "en"]) });
const TextBody = z.object({ text: z.string().max(300) });

/** The checked JSON body, or null when it is not what was asked for. */
function parse<T>(schema: z.ZodType<T>, body: ArrayBuffer): T | null {
	try {
		return schema.safeParse(JSON.parse(new TextDecoder().decode(body))).data ?? null;
	} catch {
		return null;
	}
}

async function handle(request: Request, env: Cloudflare.Env): Promise<Response> {
	const { pathname } = new URL(request.url);
	const salon = exports.Salon.getByName("salon");
	if (pathname === "/health") {
		return json({ ok: await salon.isWorking() });
	}
	const route = /^\/api\/call(?:\/([0-9a-f-]{36})\/(text|audio))?$/.exec(pathname);
	if (!route) {
		return json({ error: "not_found", message: "There is nothing here." }, 404);
	}
	if (request.method !== "POST") {
		return bad("Use POST.", 405);
	}
	const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
	if (!(await env.VISITOR_LIMIT.limit({ key: ip })).success) {
		return answer({
			error: "too_many",
			message: "That was a lot at once. Please wait a minute.",
		} satisfies Problem);
	}
	const [, id, kind] = route;
	const body = await readBody(request, kind === "audio" ? MAX_BODY : 2000);
	if (!body) {
		return bad(
			kind === "audio" ? "Please speak for less than 15 seconds at a time." : "That is too long.",
			413,
		);
	}
	if (!id) {
		const start = parse(StartBody, body);
		return start ? answer(await salon.start(start.lang)) : bad("Choose gu, hi or en.");
	}
	if (kind === "text") {
		const said = parse(TextBody, body);
		return said ? answer(await salon.turn(id, said.text)) : bad("Send up to 300 letters of text.");
	}
	const seconds = wavSeconds(body);
	if (seconds === null) {
		return bad("Send a 16 kHz, one channel, 16-bit WAV.");
	}
	const lang = await salon.allowSpeech(id, await visitorCode(ip), seconds);
	if (typeof lang !== "string") {
		return answer(lang);
	}
	const heard = await transcribe(env.AI, body, lang);
	return answer({ heard: heard.text, listenMs: heard.ms, ...(await salon.turn(id, heard.text)) });
}

export default {
	async fetch(request, env) {
		try {
			return await handle(request, env);
		} catch (error) {
			console.error("request failed", error instanceof Error ? error.message : "unknown");
			return json(
				{
					error: "unavailable",
					message: "Speech is not working right now. You can carry on by typing.",
				},
				503,
			);
		}
	},
} satisfies ExportedHandler<Cloudflare.Env>;
