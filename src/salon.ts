/** The made-up salon's facts. Times are always salon time (India). */

export const SERVICES = ["haircut", "colour", "facial"] as const;
export const STAFF = ["asha", "ravi"] as const;
export const CLOSED_WEEKDAY = 1; // Monday
export const DAYS_AHEAD = 30;
export const TIMES = Array.from({ length: 18 }, (_, i) => {
	const minutes = 10 * 60 + i * 30;
	return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 === 0 ? "00" : "30"}`;
}); // 10:00 to 18:30

export type Service = (typeof SERVICES)[number];
export type Lang = "gu" | "hi" | "en";

const INDIA_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

export const today = (now: number) => new Date(now + INDIA_MS).toISOString().slice(0, 10);
export const clock = (now: number) => new Date(now + INDIA_MS).toISOString().slice(11, 16);
export const addDays = (date: string, days: number) =>
	new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
export const weekday = (date: string) => new Date(date).getUTCDay();

export function dateProblem(date: string, now: number): "past" | "closed" | "too_far" | null {
	const start = today(now);
	if (date < start) {
		return "past";
	}
	if (date > addDays(start, DAYS_AHEAD)) {
		return "too_far";
	}
	return weekday(date) === CLOSED_WEEKDAY ? "closed" : null;
}

/** A slot is one member of staff for 30 minutes: 2027-01-05/10:30/asha */
export const slotId = (date: string, time: string, staff: string) => `${date}/${time}/${staff}`;

export function readSlot(id: string, now: number): { date: string; time: string } | null {
	const [date = "", time = "", staff = "", extra] = id.split("/");
	const known =
		extra === undefined &&
		/^\d{4}-\d{2}-\d{2}$/.test(date) &&
		!Number.isNaN(Date.parse(date)) &&
		TIMES.includes(time) &&
		STAFF.some((name) => name === staff);
	const isLate = date === today(now) && time <= clock(now);
	return known && !isLate && dateProblem(date, now) === null ? { date, time } : null;
}
