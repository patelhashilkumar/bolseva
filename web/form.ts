/** The booking card. It is filled in from what the server says about the call, step by step. No DOM. */
export type Step = { type: string } & Partial<
	Record<"field" | "what" | "service" | "date" | "time", string>
>;
export type Form = { service: string; day: string; time: string; yes: string };
export const EMPTY: Form = { service: "", day: "", time: "", yes: "" };
const NOTED = "Noted";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "2027-01-01" is "Friday 1 January". */
export function dayName(date: string): string {
	return new Date(`${date}T00:00:00Z`)
		.toLocaleDateString("en-GB", {
			weekday: "long",
			day: "numeric",
			month: "long",
			timeZone: "UTC",
		})
		.replace(",", "");
}

/** "17:00" is "5:00 pm". */
export function clock(time: string): string {
	const [hours = 0, minutes = 0] = time.split(":").map(Number);
	return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "am" : "pm"}`;
}

export function fill(form: Form, { type, field, what, service, date, time }: Step): Form {
	if (type === "ask") {
		// The assistant asks for one thing at a time, so what comes before it has been understood.
		if (field === "date")
			return { ...form, service: form.service || NOTED, day: "", time: "", yes: "" };
		if (field === "time")
			return {
				service: form.service || NOTED,
				day: form.day || NOTED,
				time: "",
				yes: "",
			};
		return { ...EMPTY };
	}
	if (type === "offer_slots" && date)
		return { ...form, service: form.service || NOTED, day: dayName(date), time: "", yes: "" };
	if (type === "confirm" && service && date && time)
		return { service: capital(service), day: dayName(date), time: clock(time), yes: "" };
	if (type === "tell" && (what === "booked" || what === "moved")) return { ...form, yes: "Booked" };
	if (type === "tell" && what === "cancelled") return { ...EMPTY, yes: "Cancelled" };
	return form;
}

/** Puts the name of the service where the steps only showed that one was understood. */
export const nameService = (form: Form, service?: string | null): Form =>
	service && form.service === NOTED ? { ...form, service: capital(service) } : form;

/** What the sample call makes clear, by the number of lines that have been said. */
export function sampleForm(lines: number): Form {
	return {
		service: lines > 2 ? "Haircut" : "",
		day: lines > 4 ? "Friday 1 January" : "",
		time: lines > 6 ? "5:00 pm" : "",
		yes: lines > 8 ? "Booked" : "",
	};
}
