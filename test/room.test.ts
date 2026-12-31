import { expect, test } from "vitest";
import { rowPowers } from "../web/room.ts";

test("a louder voice lights more rows, from the bottom up", () => {
	const lit = (loud: number) => rowPowers(loud, 0, true).filter((power) => power > 0.6).length;
	expect(lit(0)).toBe(0);
	expect(lit(0.5)).toBe(4); // three full rows and most of the fourth
	expect(lit(1)).toBe(7);
	const half = rowPowers(0.5, 0, true);
	expect(half[0]).toBeGreaterThan(half[6] ?? 0);
});

test("with less motion the resting light does not change over time", () => {
	expect(rowPowers(0, 0, true)).toEqual(rowPowers(0, 9, true));
	expect(rowPowers(0, 0, false)).not.toEqual(rowPowers(0, 1, false));
});
