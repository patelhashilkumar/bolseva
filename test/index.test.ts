import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";
import { wavSeconds } from "../src/hearing.ts";

const call = (path: string, body: BodyInit | null, ip = crypto.randomUUID()) =>
	exports.default.fetch(
		new Request(`https://x${path}`, { method: "POST", body, headers: { "cf-connecting-ip": ip } }),
	);
const start = async (lang = "en") =>
	(await (await call("/api/call", JSON.stringify({ lang }))).json()) as {
		callId: string;
		say: Array<{ text: string }>;
	};

export function wav(seconds: number): ArrayBuffer {
	const data = Math.round(seconds * 16_000) * 2;
	const view = new DataView(new ArrayBuffer(44 + data));
	for (const [at, text] of [
		[0, "RIFF"],
		[8, "WAVE"],
		[12, "fmt "],
		[36, "data"],
	] as const) {
		[...text].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
	}
	view.setUint32(4, 36 + data, true);
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, 16_000, true);
	view.setUint32(28, 32_000, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	view.setUint32(40, data, true);
	return view.buffer as ArrayBuffer;
}

it("offers Hindi and English only", async () => {
	const open = async (lang: string) => (await call("/api/call", JSON.stringify({ lang }))).status;
	expect([await open("hi"), await open("en"), await open("gu")]).toEqual([200, 200, 400]);
});

it("holds a whole typed call", async () => {
	const { callId, say } = await start();
	expect(say[0]?.text).toContain("AI assistant");
	const reply = await call(
		`/api/call/${callId}/text`,
		JSON.stringify({ text: "I want a haircut" }),
	);
	expect(await reply.json()).toMatchObject({
		actions: [{ type: "ask", field: "date" }],
		booking: null,
	});
});

describe("speech", () => {
	it("is written down, then handled like typed text", async () => {
		const run = vi.spyOn(env.AI, "run").mockResolvedValue({ text: " I want a facial " } as never);
		const { callId } = await start();
		const reply = await call(`/api/call/${callId}/audio`, wav(2));
		expect(await reply.json()).toMatchObject({
			heard: "I want a facial",
			actions: [{ type: "ask", field: "date" }],
		});
		expect(run).toHaveBeenCalledOnce();
		run.mockRestore();
	});

	it("stops at three minutes a call without running the model", async () => {
		const run = vi.spyOn(env.AI, "run").mockResolvedValue({ text: "" } as never);
		const { callId } = await start();
		for (let i = 0; i < 12; i += 1) {
			await (await call(`/api/call/${callId}/audio`, wav(15))).arrayBuffer();
		}
		const over = await call(`/api/call/${callId}/audio`, wav(1));
		expect(over.status).toBe(429);
		expect(await over.json()).toMatchObject({ error: "limit" });
		expect(run).toHaveBeenCalledTimes(12);
		const typed = await call(`/api/call/${callId}/text`, JSON.stringify({ text: "hi" }));
		expect(typed.status).toBe(200);
		run.mockRestore();
	});

	it("keeps the call going when the speech model fails", async () => {
		const run = vi.spyOn(env.AI, "run").mockRejectedValue(new Error("4006: used up"));
		const { callId } = await start();
		const reply = await call(`/api/call/${callId}/audio`, wav(1));
		expect(reply.status).toBe(503);
		expect(await reply.json()).toMatchObject({ message: expect.stringContaining("typing") });
		run.mockRestore();
	});

	it("measures the length itself and refuses other sounds", async () => {
		expect(wavSeconds(wav(2))).toBe(2);
		expect(wavSeconds(new ArrayBuffer(100))).toBeNull();
		const { callId } = await start();
		expect(
			(await call(`/api/call/${callId}/audio`, "not a sound, just some text that is long enough"))
				.status,
		).toBe(400);
		expect((await call(`/api/call/${callId}/audio`, wav(16))).status).toBe(413);
	});
});

it("gives clear answers to bad requests", async () => {
	expect((await call("/api/call", "{}")).status).toBe(400);
	expect((await call("/api/call", "not json")).status).toBe(400);
	expect(
		(await call(`/api/call/${crypto.randomUUID()}/text`, JSON.stringify({ text: "hi" }))).status,
	).toBe(404);
	expect((await call("/api/nothing", "{}")).status).toBe(404);
	const { callId } = await start();
	expect(
		(await call(`/api/call/${callId}/text`, JSON.stringify({ text: "a".repeat(301) }))).status,
	).toBe(400);
	expect((await exports.default.fetch("https://x/api/call")).status).toBe(405);
	expect(await (await exports.default.fetch("https://x/health")).json()).toEqual({ ok: true });
});
