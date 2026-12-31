/** The real booking store, on Node's own SQLite, for running calls outside Cloudflare. */
import { DatabaseSync } from "node:sqlite";
import { Bookings } from "../src/bookings.ts";

/** Thursday 31 December 2026, 10 in the morning in India. */
export const NOW = Date.parse("2026-12-31T04:30:00Z");

export function openStore(now = NOW) {
	const database = new DatabaseSync(":memory:");
	const sql = {
		exec(query: string, ...values: Array<string | number>) {
			if (/^\s*CREATE/.test(query)) {
				database.exec(query);
				return { toArray: () => [] };
			}
			const rows = database.prepare(query).all(...values);
			return { toArray: () => rows };
		},
	};
	return { bookings: new Bookings(sql as unknown as SqlStorage, () => now), database };
}
