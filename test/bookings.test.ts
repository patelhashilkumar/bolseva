import { runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { Bookings } from "../src/bookings.ts";

const NOW = Date.parse("2026-12-31T04:30:00Z");
const SLOT = "2027-01-05/11:00/asha";

async function withBookings<T>(run: (bookings: Bookings, clock: { now: number }) => T) {
	const stub = exports.Salon.getByName(crypto.randomUUID());
	return runInDurableObject(stub, (_object, state) => {
		const clock = { now: NOW };
		return run(new Bookings(state.storage.sql, () => clock.now), clock);
	});
}

it("gives one slot to exactly one of 50 people who ask at once", async () => {
	const stub = exports.Salon.getByName(crypto.randomUUID());
	const date = await stub.nextOpenDay();
	const slot = `${date}/11:00/asha`;
	const results = await Promise.all(
		Array.from({ length: 50 }, async (_, i) => {
			await stub.confirm(slot, `call-${i}`);
			await stub.sayYes(`call-${i}`);
			return stub.book(slot, `call-${i}`);
		}),
	);
	expect(results.filter((result) => result.ok)).toHaveLength(1);
});

describe("booking needs a read-back and a yes", () => {
	it("refuses without either, whatever was asked for", async () => {
		await withBookings((bookings) => {
			expect(bookings.book(SLOT, "a")).toEqual({ ok: false, reason: "not_confirmed" });
			bookings.confirm(SLOT, "a");
			expect(bookings.book(SLOT, "a")).toEqual({ ok: false, reason: "not_confirmed" });
			bookings.sayYes("a");
			expect(bookings.book(SLOT, "a").ok).toBe(true);
			expect(bookings.book(SLOT, "b")).toEqual({ ok: false, reason: "taken" });
		});
	});

	it("does not carry a yes over to another slot", async () => {
		await withBookings((bookings) => {
			bookings.confirm(SLOT, "a");
			bookings.sayYes("a");
			bookings.confirm("2027-01-05/12:00/asha", "a");
			expect(bookings.book("2027-01-05/12:00/asha", "a").ok).toBe(false);
			expect(bookings.book(SLOT, "a").ok).toBe(false);
		});
	});

	it("does not accept another caller's yes", async () => {
		await withBookings((bookings) => {
			bookings.confirm(SLOT, "a");
			bookings.sayYes("b");
			expect(bookings.book(SLOT, "a").ok).toBe(false);
			expect(bookings.book(SLOT, "b").ok).toBe(false);
		});
	});

	it("lets a hold run out after two minutes", async () => {
		await withBookings((bookings, clock) => {
			bookings.confirm(SLOT, "a");
			expect(bookings.confirm(SLOT, "b")).toBe(false);
			bookings.sayYes("a");
			clock.now += 120_001;
			expect(bookings.book(SLOT, "a").ok).toBe(false);
			expect(bookings.confirm(SLOT, "b")).toBe(true);
		});
	});
});

it("refuses slots that do not exist, are closed, past or too far ahead", async () => {
	await withBookings((bookings) => {
		for (const slot of [
			"2027-01-04/11:00/asha", // Monday
			"2026-12-30/11:00/asha",
			"2026-12-31/10:00/asha", // already 10:00 today
			"2027-03-05/11:00/asha",
			"2027-01-05/19:00/asha",
			"2027-01-05/11:00/nobody",
			"nonsense",
		]) {
			expect(bookings.confirm(slot, "a")).toBe(false);
			expect(bookings.book(slot, "a")).toEqual({ ok: false, reason: "bad_slot" });
		}
	});
});

it("offers a time while either member of staff is free", async () => {
	await withBookings((bookings) => {
		const at11 = () => bookings.free("2027-01-05", "z").find(({ time }) => time === "11:00")?.slot;
		expect(at11()).toBe(SLOT);
		for (const [caller, slot] of [
			["a", SLOT],
			["b", "2027-01-05/11:00/ravi"],
		] as const) {
			bookings.confirm(slot, caller);
			bookings.sayYes(caller);
			expect(bookings.book(slot, caller).ok).toBe(true);
		}
		expect(at11()).toBeUndefined();
	});
});

it("lets only the caller who booked cancel", async () => {
	await withBookings((bookings) => {
		bookings.confirm(SLOT, "a");
		bookings.sayYes("a");
		const booked = bookings.book(SLOT, "a");
		const id = booked.ok ? booked.id : "";
		expect(bookings.cancel(id, "b")).toBe(false);
		expect(bookings.cancel(id, "a")).toBe(true);
		expect(bookings.cancel(id, "a")).toBe(false);
	});
});

it("stops at the daily limit, and starts again the next day", async () => {
	await withBookings((bookings, clock) => {
		expect(bookings.use("speech", 60, 100)).toBe(true);
		expect(bookings.use("speech", 50, 100)).toBe(false);
		expect(bookings.use("speech", 40, 100)).toBe(true);
		clock.now += 86_400_000;
		expect(bookings.use("speech", 50, 100)).toBe(true);
	});
});

it("keeps the day's usage when India is already in tomorrow", async () => {
	await withBookings((bookings, clock) => {
		clock.now = Date.parse("2026-12-31T20:00:00Z"); // 1:30 at night on 1 January in India
		expect(bookings.use("speech", 100, 100)).toBe(true);
		bookings.tidy();
		expect(bookings.use("speech", 1, 100)).toBe(false);
	});
});
