import { describe, expect, it } from "vite-plus/test";
import { understand } from "../src/understand.ts";

/** Thursday 31 December 2026, 10 in the morning in India. */
const NOW = Date.parse("2026-12-31T04:30:00Z");
const hear = (text: string) => understand(text, NOW);

describe("dates", () => {
	it.each([
		["kal", "2027-01-01"],
		["कल", "2027-01-01"],
		["કાલે", "2027-01-01"],
		["aavti kaale aavis", "2027-01-01"],
		["આવતી કાલે", "2027-01-01"],
		["tomorrow please", "2027-01-01"],
		["parso", "2027-01-02"],
		["परसों आऊंगा", "2027-01-02"],
		["પરમ દિવસે", "2027-01-02"],
		["day after tomorrow", "2027-01-02"],
		["today", "2026-12-31"],
		["આજે", "2026-12-31"],
		["on Saturday", "2027-01-02"],
		["મંગળવારે", "2027-01-05"],
		["मंगलवार को", "2027-01-05"],
		["thursday", "2027-01-07"],
		["25 tarikh", "2027-01-25"],
		["25 તારીખે", "2027-01-25"],
		["२५ तारीख को", "2027-01-25"],
		["5th January", "2027-01-05"],
		["the 12th", "2027-01-12"],
		["12 जनवरी", "2027-01-12"],
		["પાંચમી જાન્યુઆરીએ", "2027-01-05"],
		["पाँच जनवरी", "2027-01-05"],
		["mangal ko", "2027-01-05"],
		["parmadivse", "2027-01-02"],
		["રવિવારે નહીં મંગળવારે", "2027-01-05"],
		["not Sunday, Tuesday", "2027-01-05"],
		["kal nahi parso", "2027-01-02"],
	])("%s", (text, date) => {
		expect(hear(text).date).toBe(date);
	});

	it("uses the Indian date late in the evening in London", () => {
		expect(understand("tomorrow", Date.parse("2026-12-31T20:00:00Z")).date).toBe("2027-01-02");
	});
});

describe("times", () => {
	it.each([
		["at 11", "11:00"],
		["5 baje", "17:00"],
		["shaam 5 baje", "17:00"],
		["सुबह 11 बजे", "11:00"],
		["સાંજે 6 વાગ્યે", "18:00"],
		["10:30", "10:30"],
		["saadhe das baje", "10:30"],
		["साढ़े चार बजे", "16:30"],
		["સાડા પાંચ વાગે", "17:30"],
		["three thirty", "15:30"],
		["half past two", "14:30"],
		["12 baje", "12:00"],
		["2 pm", "14:00"],
		["पाँच बजे", "17:00"],
		["સવારે દસ વાગ્યે", "10:00"],
		["11.30 am", "11:30"],
		["डेढ़ बजे", "13:30"],
		["અઢી વાગ્યે", "14:30"],
	])("%s", (text, time) => {
		expect(hear(text).time).toBe(time);
	});

	it.each([
		["at noon", "12:00"],
		["six in the evening", "18:00"],
		["quarter past 3", "15:30"],
		["quarter to four", "16:00"],
		["सवा तीन बजे", "15:30"],
		["पौने चार बजे", "16:00"],
		["10 in the morning", "10:00"],
	])("%s", (text, time) => {
		expect(hear(text).time).toBe(time);
	});

	it("takes a bare number only when a time was asked for", () => {
		expect(hear("make it 6").time).toBeUndefined();
		expect(understand("no, make it 6", NOW, "time").time).toBe("18:00");
		expect(understand("हाँ कर दो", NOW, "time").time).toBeUndefined();
		expect(understand("the last one", NOW, "time")).toEqual({ pick: "last" });
	});

	it("does not take a date for a time", () => {
		expect(hear("25 tarikh").time).toBeUndefined();
		expect(hear("5th January at 11")).toMatchObject({ date: "2027-01-05", time: "11:00" });
		expect(hear("5 January 4 baje")).toMatchObject({ date: "2027-01-05", time: "16:00" });
	});
});

describe("whole sentences", () => {
	it.each([
		[
			"I want a haircut tomorrow at 4 pm",
			{ service: "haircut", date: "2027-01-01", time: "16:00" },
		],
		[
			"mujhe kal shaam 5 baje facial karvana hai",
			{ service: "facial", date: "2027-01-01", time: "17:00" },
		],
		[
			"મારે કાલે સવારે અગિયાર વાગ્યે વાળ કપાવવા છે",
			{ service: "haircut", date: "2027-01-01", time: "11:00" },
		],
		["મારે Saturday ના haircut જોઈએ છે", { service: "haircut", date: "2027-01-02" }],
		["मुझे कलर कराना है", { service: "colour" }],
		["વાળ કલર કરાવવા છે", { service: "colour" }],
		["get my hair cut", { service: "haircut" }],
	])("%s", (text, expected) => {
		expect(hear(text)).toMatchObject(expected);
	});

	it("tells yes from no", () => {
		for (const text of ["yes", "haan", "हाँ जी", "હા", "ok", "barabar chhe"]) {
			expect(hear(text)).toMatchObject({ yes: true });
		}
		for (const text of ["no", "nahi", "नहीं", "ના", "no, that is not right"]) {
			expect(hear(text).yes).toBeUndefined();
			expect(hear(text).no).toBe(true);
		}
		expect(hear("I want a facial")).toEqual({ service: "facial" });
	});

	it("finds other wishes", () => {
		expect(hear("cancel kar do")).toMatchObject({ cancel: true });
		expect(hear("મારે સમય બદલવો છે")).toMatchObject({ move: true });
		expect(hear("I want to talk to a person")).toMatchObject({ human: true });
		expect(hear("ફરીથી બોલો")).toMatchObject({ repeat: true });
	});

	it.each([
		"don't book it",
		"that's not right",
		"I'm not sure",
		"not ok",
		"બરાબર નથી",
		"barabar nathi",
		"अभी मत कर दो",
		"mat karo",
		"do not do it",
		"is that the right day?",
		"yes?",
	])("never takes %s for a yes", (text) => {
		expect(hear(text).yes).toBeUndefined();
	});

	it("knows may from May", () => {
		expect(hear("May I get a haircut tomorrow at 5 pm?")).toMatchObject({
			date: "2027-01-01",
			time: "17:00",
		});
		expect(hear("5 May").date).toBe("2027-05-05");
		expect(hear("may 5th").date).toBe("2027-05-05");
	});
});
