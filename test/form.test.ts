import { expect, test } from "vitest";
import samples from "../public/sample.json";
import { clock, dayName, EMPTY, fill, nameService, sampleForm } from "../web/form.ts";

test("the card fills in as the call goes on, and only says booked when it is", () => {
	let form = fill(EMPTY, { type: "ask", field: "service" });
	expect(form).toEqual(EMPTY);
	form = fill(form, { type: "ask", field: "date" });
	expect(form.service).toBe("Noted");
	expect(nameService(form, "haircut").service).toBe("Haircut");
	expect(nameService(EMPTY, "haircut")).toEqual(EMPTY);
	form = fill(form, { type: "offer_slots", date: "2027-01-01" });
	expect(form).toEqual({ service: "Noted", day: "Friday 1 January", time: "", yes: "" });
	form = fill(form, { type: "confirm", service: "haircut", date: "2027-01-01", time: "17:00" });
	expect(form).toEqual({ service: "Haircut", day: "Friday 1 January", time: "5:00 pm", yes: "" });
	expect(fill(form, { type: "tell", what: "booked" }).yes).toBe("Booked");
	expect(fill(form, { type: "tell", what: "taken" }).yes).toBe("");
	expect(fill(form, { type: "tell", what: "cancelled" })).toEqual({ ...EMPTY, yes: "Cancelled" });
});

test("a booking that is being moved does not say booked until it has moved", () => {
	const booked = { service: "Haircut", day: "Friday 1 January", time: "5:00 pm", yes: "Booked" };
	expect(fill(booked, { type: "ask", field: "date" })).toEqual({ ...EMPTY, service: "Haircut" });
	expect(fill(booked, { type: "ask", field: "time" }).yes).toBe("");
	const offered = fill(booked, { type: "offer_slots", date: "2027-01-02" });
	expect(offered).toEqual({ ...EMPTY, service: "Haircut", day: "Saturday 2 January" });
	expect(fill({ ...EMPTY, yes: "Cancelled" }, { type: "ask", field: "date" }).yes).toBe("");
});

test("days and times are written the usual way", () => {
	expect(dayName("2026-12-31")).toBe("Thursday 31 December");
	expect(["00:30", "10:00", "12:15", "18:30"].map(clock)).toEqual([
		"12:30 am",
		"10:00 am",
		"12:15 pm",
		"6:30 pm",
	]);
});

test("the sample card says what the sample call says", () => {
	for (const lines of Object.values(samples)) {
		expect(lines.length).toBe(10);
		expect([2, 4, 6, 8].every((i) => lines[i]?.who === "me")).toBe(true);
	}
	const readBack = samples.en[7]?.text ?? "";
	const { service, time } = sampleForm(10);
	expect(readBack.toLowerCase()).toContain(service.toLowerCase());
	expect(readBack).toContain(time);
	expect(readBack).toContain("Friday the 1st of January");
});
