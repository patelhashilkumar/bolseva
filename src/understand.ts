/**
 * Finds the service, date, time and intent in a sentence. Plain rules, in three languages and mixed ones,
 * written in their own scripts or in English letters.
 *
 * "Kal" means both yesterday and tomorrow. Nobody books yesterday, so here it is always tomorrow, and the full
 * date is read back.
 */
import type { Service } from "./salon.ts";
import { addDays, today, weekday } from "./salon.ts";

export type Heard = {
	service?: Service;
	date?: string;
	time?: string;
	yes?: boolean;
	no?: boolean;
	cancel?: boolean;
	move?: boolean;
	human?: boolean;
	repeat?: boolean;
	/** "The first one", "the last one": a place in the times just offered. */
	pick?: "first" | "middle" | "last";
	/** A part of the day without an hour. */
	part?: "morning" | "afternoon" | "evening";
};

// \b only knows English letters, so words in every script are matched between non-letters instead.
const word = (pattern: string) =>
	new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${pattern})(?![\\p{L}\\p{M}\\p{N}])`, "u");

/** Named treatments come first: "colour my hair" is about colour, not about cutting. */
const SERVICE: Array<[Service, RegExp]> = [
	["colour", /colou?r|kalar|\brang|\bdye|कलर|रंग|डाई|કલર|રંગ|ડાઈ/u],
	["facial", /facial|fecial|feshiyal|phesiyal|फेशियल|फेसियल|फ़ेशियल|ફેશિયલ|ફેસિયલ/u],
	[
		"haircut",
		/hair ?cut|cutting|cut my hair|hair (?:to be )?cut|\bbaa?l\b|bal kapa|\bva?al\b|\btrim|हेयर ?कट|हेअर ?कट|बाल|कटिंग|હેર ?કટ|હેયર ?કટ|વાળ|કટિંગ/u,
	],
];

const WEEKDAYS = [
	"sunday|ravi(?:[vw]a+r|vare)|it[vw]aa?r|रविवार|इतवार|રવિવારે?|રવિવાર",
	"monday|som(?:[vw]a+r|vare)|सोमवार|સોમવારે?",
	"tuesday|mangal(?:[vw]a+r|vare)?|मंगलवार|મંગળવારે?",
	"wednesday|budh(?:[vw]a+r|vare)?|बुधवार|બુધવારે?",
	"thursday|guruva+r|guruvare|brihaspativar|गुरुवार|गुरूवार|ગુરુવારે?|ગુરૂવારે?",
	"friday|shukra?(?:[vw]a+r|vare)|शुक्रवार|શુક્રવારે?",
	"saturday|shani(?:[vw]a+r|vare)|शनिवार|શનિવારે?",
].map(word);

const DAY_AFTER = word(
	"day after tomorrow|parso|parson|parsu|para?ma? ?diva?se|परसों|परसो|પરમ ?દિવસે|પરમદિવસે|પરસો",
);
const TOMORROW = word(
	"tomorrow|kal|kaal|kaale|kale|aavti ?kaale|avti ?kale|aavtikale|कल|આવતી ?કાલે|આવતીકાલે|કાલે|કાલ",
);
const TODAY = word("today|aaj|aaje|आज|આજે|આજ");

const MONTHS = [
	"jan(?:uary)?|जनवरी|જાન્યુઆરી(?:એ|માં|ની|ના)?",
	"feb(?:ruary)?|फरवरी|फ़रवरी|ફેબ્રુઆરી(?:એ|માં|ની|ના)?",
	"mar(?:ch)?|मार्च|માર્ચ",
	"apr(?:il)?|अप्रैल|એપ્રિલ",
	String.raw`(?<=\d(?:st|nd|rd|th)? (?:of )?)may|may(?= \d)|मई|મે`,
	"june?|जून|જૂન",
	"july?|जुलाई|જુલાઈ",
	"aug(?:ust)?|अगस्त|ઓગસ્ટ",
	"sep(?:t(?:ember)?)?|सितंबर|સપ્ટેમ્બર",
	"oct(?:ober)?|अक्टूबर|ઓક્ટોબર",
	"nov(?:ember)?|नवंबर|નવેમ્બર",
	"dec(?:ember)?|दिसंबर|ડિસેમ્બર",
].map(word);

const NUMBERS: Array<[number, string]> = [
	[1, "one|ek|एक|એક"],
	[2, "two|do|be|दो|બે"],
	[3, "three|teen|tran|तीन|ત્રણ"],
	[4, "four|char|chaar|चार|ચાર"],
	[5, "five|paanch|panch|पांच|पाँच|પાંચ"],
	[6, "six|cheh|chhe|chha|छह|छः|छे|છ"],
	[7, "seven|saat|sat|सात|સાત"],
	[8, "eight|aath|आठ|આઠ"],
	[9, "nine|nau|nav|नौ|નવ"],
	[10, "ten|das|दस|દસ"],
	[11, "eleven|gyarah|agiyar|ग्यारह|અગિયાર"],
	[12, "twelve|barah|baar|बारह|બાર"],
];

const DIGITS: Record<string, string> = Object.fromEntries(
	["०१२३४५६७८९", "૦૧૨૩૪૫૬૭૮૯"].flatMap((set) =>
		Array.from(set, (digit, value) => [digit, String(value)]),
	),
);

const MORNING = /\bam\b|a\.m|morning|subah|savar|सुबह|सवेरे|સવાર/u;
const LATER =
	/\bpm\b|p\.m|afternoon|evening|dopahar|bapor|shaam|sham\b|sanj|saanj|दोपहर|शाम|બપોર|સાંજ/u;
const AFTERNOON = /afternoon|dopahar|bapor|दोपहर|બપોર/u;
const NOON = word("noon|midday");
/** Minutes to add to the hour that follows these words. */
const PARTS_OF_HOUR = {
	"30": "half past|saadhe|sadhe|sadha|saada|sada|साढ़े|साढे|साड़े|સાડા",
	"15": "quarter past|sava|savaa|सवा|સવા",
	"-15": "quarter to|paune|pauna|pona|पौने|પોણા",
};
/** Phrases with a number word that is not a time: "the last one", "kar do" (do it). */
const NOT_A_NUMBER =
	/(?:last|first|second|middle|this|that|the|which|any) one|kar ?do|kar de|कर दो|कर दीजिए/gu;
const PICK = {
	first: /\bfirst|pehl[aie]|pahel[uoi]|पहल[ाे]|પહેલ/u,
	middle: /\bmiddle|\bsecond|doosr|dusr|bij[uo]\b|दूसर|बीच|બીજ|વચ્ચ/u,
	last: /\blast|aakhri|akhri|chh?ell|आखिर|आख़िर|છેલ્લ/u,
};
const OCLOCK = "o'?clock|baje|bajey|vage|vagye|vaage|vagyе|बजे|વાગે|વાગ્યે|વાગ્યા";

const ONE_THIRTY = word("dedh|dodh|डेढ़|डेढ|દોઢ");
const TWO_THIRTY = word("dhai|adhai|adhi|ढाई|अढ़ाई|અઢી");

const YES = word(
	"perfect|great|fine|go ahead|book it|do it|chalega|chalse|kar ?do|kari ?do|कर दो|कर दीजिए|चलेगा|કરી દો|ચાલશે|yes|yeah|yep|sure|ok(?:ay)?|correct|right|haa?n?|ha+|ji|theek hai|thik hai|barabar|bilkul|हाँ|हां|हा|हाजी|जी|ठीक है|बिल्कुल|सही|હા|હાં|હાજી|જી|બરાબર|ઠીક છે|ચોક્કસ",
);
const NO = word(
	"not|don['’]?t|dont|won['’]?t|can['’]?t|isn['’]?t|never|nathi|mat|मत|નથી|no|nope|nahi+|nahin|nai|na|wrong|नहीं|नही|ना|गलत|ના|નહીં|નહિ|ખોટું",
);
const CANCEL = /cancel|kensal|radd?\b|delete|रद्द|कैंसल|कैंसिल|કેન્સલ|રદ/u;
const MOVE = /\bmove\b|change|resched|badal|shift|postpone|बदल|બદલ/u;
const HUMAN =
	/human|real person|talk to (?:a |some)|manager|insaan|insan|manas|vyakti|इंसान|किसी से बात|મેનેજર|मैनेजर|માણસ|વ્યક્તિ/u;
const REPEAT =
	/repeat|say (?:that|it) again|pardon|phir se|fir se|fari ?thi|pharithi|दोबारा|दुबारा|फिर से|ફરીથી|ફરી બોલ/u;

function plain(text: string): string {
	return text
		.toLowerCase()
		.normalize("NFC")
		.replaceAll(/[०-९૦-૯]/g, (digit) => DIGITS[digit] ?? digit)
		.replaceAll(/[,!?।]/g, " ")
		.replaceAll(/\s+/g, " ")
		.trim();
}

/** "Not Sunday, Tuesday" and "રવિવારે નહીં મંગળવારે": the day that was refused must not be taken. */
const REFUSED = /(?<![\p{L}\p{M}])(?:not (?:on )?\S+|\S+ (?:nahi+n?|nai|नहीं|नही|નહીં|નહિ)(?= \S))/gu;

function findDate(said: string, start: string): string | undefined {
	const text = said.replaceAll(REFUSED, " ");
	if (DAY_AFTER.test(text)) {
		return addDays(start, 2);
	}
	const month = MONTHS.findIndex((pattern) => pattern.test(text));
	const numbered =
		/(?<!\d)(\d{1,2})(?:st|nd|rd|th|vi|mi)?(?: ?(?:tarikh|tareekh|tarik|taarikh|तारीख|તારીખ))/u.exec(
			text,
		) ??
		/(?:tarikh|date|तारीख|તારીખ) (\d{1,2})(?!\d)/u.exec(text) ??
		(month >= 0 ? /(?<![\d:])(\d{1,2})(?:st|nd|rd|th)?(?![\d:])/u.exec(text) : null) ??
		/(?<!\d)(\d{1,2})(?:st|nd|rd|th)(?!\w)/u.exec(text);
	const spelled =
		month >= 0
			? NUMBERS.find(([, names]) => word(`(?:${names})(?:th|मी|वीं|वी|મી|vi|mi)?`).test(text))?.[0]
			: undefined;
	const day = numbered ? Number(numbered[1]) : spelled;
	if (day) {
		// The next time this day of the month comes round, or the month that was named.
		for (let ahead = 0; ahead <= 366; ahead += 1) {
			const date = addDays(start, ahead);
			if (Number(date.slice(8)) === day && (month < 0 || Number(date.slice(5, 7)) === month + 1)) {
				return date;
			}
		}
	}
	const named = WEEKDAYS.findIndex((pattern) => pattern.test(text));
	if (named >= 0) {
		const ahead = (named - weekday(start) + 7) % 7;
		return addDays(start, ahead === 0 ? 7 : ahead);
	}
	if (TOMORROW.test(text)) {
		return addDays(start, 1);
	}
	return TODAY.test(text) ? start : undefined;
}

const clockTime = (minutes: number) =>
	`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 === 0 ? "00" : "30"}`;

/** `isBare` also takes a number on its own, because a time was just asked for. */
function findTime(text: string, isBare: boolean): string | undefined {
	if (NOON.test(text)) {
		return "12:00";
	}
	if (ONE_THIRTY.test(text)) {
		return "13:30";
	}
	if (TWO_THIRTY.test(text)) {
		return "14:30";
	}
	const spelled = NUMBERS.map(([value, names]) => `(?<n${value}>${names})`).join("|");
	const hour = `(?:(?<digits>\\d{1,2})(?:[:.](?<minutes>[0-5]\\d))?|${spelled})`;
	const found =
		word(`(?<before>${Object.values(PARTS_OF_HOUR).join("|")}) ${hour}`).exec(text) ??
		word(
			`${hour} ?(?:${OCLOCK}|am|pm|a\\.m\\.?|p\\.m\\.?|(?:in the |at )?(?:morning|afternoon|evening|night))`,
		).exec(text) ??
		word(String.raw`(?<digits>\d{1,2})[:.](?<minutes>[0-5]\d)`).exec(text) ??
		word(
			`(?:at|around|by|savare|sanje|bapore|subah|shaam ko|sham ko|dopahar|સવારે|સાંજે|બપોરે|सुबह|शाम|शाम को|दोपहर|दोपहर को) ${hour}`,
		).exec(text) ??
		word(`(?:${spelled}) (?<thirty>thirty)`).exec(text) ??
		(isBare ? word(hour).exec(text.replaceAll(NOT_A_NUMBER, " ")) : null);
	const groups = found?.groups;
	if (!groups) {
		return undefined;
	}
	let hours = Number(groups.digits ?? NUMBERS.find(([value]) => groups[`n${value}`])?.[0]);
	if (hours > 23) {
		return undefined;
	}
	if (hours < 12 && (LATER.test(text) || (!MORNING.test(text) && hours < 10))) {
		// The salon opens at 10, so "5 o'clock" can only be the evening.
		hours += 12;
	}
	const { before } = groups;
	const offset = before
		? Number(
				Object.entries(PARTS_OF_HOUR).find(([, names]) =>
					new RegExp(`^(?:${names})$`, "u").test(before),
				)?.[0],
			)
		: groups.thirty
			? 30
			: Number(groups.minutes ?? 0);
	// To the nearest half hour, and 15 minutes past goes up.
	return clockTime(Math.floor((hours * 60 + offset + 15) / 30) * 30);
}

function findPart(text: string): Heard["part"] {
	if (MORNING.test(text)) {
		return "morning";
	}
	return LATER.test(text) ? (AFTERNOON.test(text) ? "afternoon" : "evening") : undefined;
}

export function understand(said: string, now: number, expected?: "time"): Heard {
	const text = plain(said);
	const heard: Heard = {};
	const service = SERVICE.find(([, pattern]) => pattern.test(text))?.[0];
	const date = findDate(text, today(now));
	const time = findTime(text, expected === "time");
	const part = findPart(text);
	const pick = (["first", "middle", "last"] as const).find((place) => PICK[place].test(text));
	if (service) {
		heard.service = service;
	}
	if (date) {
		heard.date = date;
	}
	if (time) {
		heard.time = time;
	} else if (part) {
		heard.part = part;
	}
	if (pick) {
		heard.pick = pick;
	}
	for (const [name, pattern] of [
		["cancel", CANCEL],
		["move", MOVE],
		["human", HUMAN],
		["repeat", REPEAT],
	] as const) {
		if (pattern.test(text)) {
			heard[name] = true;
		}
	}
	if (NO.test(text)) {
		heard.no = true;
	} else if (YES.test(text) && !said.includes("?")) {
		// A question is never an agreement: "is that the right day?"
		heard.yes = true;
	}
	return heard;
}
