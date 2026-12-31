/**
 * Bookings. Two promises, both kept by code and never by the model:
 * 1. One slot can be booked once, however many people ask at the same moment.
 * 2. Nothing is booked unless this caller heard this slot read back and then said yes.
 */
import { readSlot, slotId, STAFF, TIMES, today } from "./salon.ts";

const HOLD_MS = 2 * 60_000;

export type BookResult =
	| { ok: true; id: string }
	| { ok: false; reason: "taken" | "not_confirmed" | "bad_slot" };

export class Bookings {
	private readonly sql: SqlStorage;
	private readonly now: () => number;

	constructor(sql: SqlStorage, now: () => number = Date.now) {
		this.sql = sql;
		this.now = now;
		sql.exec(`
			CREATE TABLE IF NOT EXISTS bookings (slot TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, call TEXT NOT NULL, service TEXT NOT NULL);
			CREATE TABLE IF NOT EXISTS holds (slot TEXT PRIMARY KEY, call TEXT NOT NULL, until INTEGER NOT NULL, yes INTEGER NOT NULL DEFAULT 0);
			CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (day, kind));
		`);
	}

	/** Free times on a day, for anyone except slots this caller already holds. */
	free(date: string, callId: string): Array<{ time: string; slot: string }> {
		const busy = new Set(
			this.sql
				.exec<{ slot: string }>(
					`SELECT slot FROM bookings WHERE slot LIKE ?1 || '/%'
					 UNION SELECT slot FROM holds WHERE slot LIKE ?1 || '/%' AND until > ?2 AND call <> ?3`,
					date,
					this.now(),
					callId,
				)
				.toArray()
				.map((row) => row.slot),
		);
		return TIMES.flatMap((time) => {
			const slot = STAFF.map((staff) => slotId(date, time, staff)).find(
				(id) => !busy.has(id) && readSlot(id, this.now()) !== null,
			);
			return slot === undefined ? [] : [{ time, slot }];
		});
	}

	/** Reads a slot back to the caller. Holds it for two minutes, and forgets any earlier hold or yes. */
	confirm(slot: string, callId: string): boolean {
		if (readSlot(slot, this.now()) === null) {
			return false;
		}
		this.sql.exec("DELETE FROM holds WHERE call = ? OR until <= ?", callId, this.now());
		const taken =
			this.sql
				.exec(
					"SELECT 1 FROM bookings WHERE slot = ?1 UNION SELECT 1 FROM holds WHERE slot = ?1",
					slot,
				)
				.toArray().length > 0;
		if (taken) {
			return false;
		}
		this.sql.exec(
			"INSERT INTO holds (slot, call, until) VALUES (?, ?, ?)",
			slot,
			callId,
			this.now() + HOLD_MS,
		);
		return true;
	}

	/** The caller said yes to whatever was read back last. */
	sayYes(callId: string): void {
		this.sql.exec("UPDATE holds SET yes = 1 WHERE call = ? AND until > ?", callId, this.now());
	}

	release(callId: string): void {
		this.sql.exec("DELETE FROM holds WHERE call = ?", callId);
	}

	book(slot: string, callId: string, service = "haircut"): BookResult {
		if (readSlot(slot, this.now()) === null) {
			return { ok: false, reason: "bad_slot" };
		}
		if (this.sql.exec("SELECT 1 FROM bookings WHERE slot = ?", slot).toArray().length > 0) {
			return { ok: false, reason: "taken" };
		}
		const hold = this.sql
			.exec(
				"SELECT 1 FROM holds WHERE slot = ? AND call = ? AND yes = 1 AND until > ?",
				slot,
				callId,
				this.now(),
			)
			.toArray();
		if (hold.length === 0) {
			return { ok: false, reason: "not_confirmed" };
		}
		const id = crypto.randomUUID().slice(0, 8);
		this.sql.exec("INSERT INTO bookings VALUES (?, ?, ?, ?)", slot, id, callId, service);
		this.release(callId);
		return { ok: true, id };
	}

	/** Only the call that made a booking can cancel it. */
	cancel(id: string, callId: string): boolean {
		return (
			this.sql
				.exec("DELETE FROM bookings WHERE id = ? AND call = ? RETURNING id", id, callId)
				.toArray().length > 0
		);
	}

	/** Takes some of today's allowance. False, and nothing taken, when it would pass the limit. */
	use(kind: string, amount: number, limit: number): boolean {
		const day = new Date(this.now()).toISOString().slice(0, 10);
		const used =
			this.sql
				.exec<{ amount: number }>("SELECT amount FROM usage WHERE day = ? AND kind = ?", day, kind)
				.toArray()[0]?.amount ?? 0;
		if (used + amount > limit) {
			return false;
		}
		this.sql.exec(
			"INSERT INTO usage VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET amount = amount + ?3",
			day,
			kind,
			amount,
		);
		return true;
	}

	/** Forgets days that have passed. Bookings follow India's date, and usage follows the UTC date it is counted by. */
	tidy(): void {
		this.sql.exec("DELETE FROM bookings WHERE slot < ?", today(this.now()));
		this.sql.exec(
			"DELETE FROM usage WHERE day < ?",
			new Date(this.now()).toISOString().slice(0, 10),
		);
	}
}
