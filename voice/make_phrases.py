"""Every sentence BolSeva can say, in one place. Writes src/phrases.json: {language: {clip: {text, say?}}}.

`text` is the caption. `say` is what the voice reads, when digits need to be spelled out.
"""

import json
from pathlib import Path

LINES = {
    "hello": ("Hello, this is BolSeva, an AI assistant for a demo salon. Your voice is not saved.",
              "नमस्ते, मैं बोलसेवा हूँ, एक डेमो सैलून की एआई सहायक। आपकी आवाज़ सेव नहीं की जाती।"),
    "ask_service": ("Would you like a haircut, colour or a facial?", "आपको हेयरकट, कलर या फेशियल, क्या करवाना है?"),
    "ask_date": ("Which day would you like?", "आप किस दिन आना चाहेंगे?"),
    "ask_time": ("What time would you like?", "आप किस समय आना चाहेंगे?"),
    "free_times": ("these times are free:", "ये समय खाली हैं:"),
    "shall_i_book": ("Shall I book it?", "क्या मैं बुक कर दूँ?"),
    "booked": ("Your booking is done. Thank you!", "आपकी बुकिंग हो गई है। धन्यवाद!"),
    "moved": ("Your booking has been moved. Thank you!", "आपकी बुकिंग बदल दी गई है। धन्यवाद!"),
    "taken": ("Sorry, that time is not free.", "माफ़ कीजिए, वह समय खाली नहीं है।"),
    "closed": ("We are closed on Mondays.", "सोमवार को सैलून बंद रहता है।"),
    "past": ("That day has already passed.", "वह दिन बीत चुका है।"),
    "too_far": ("We take bookings for the next 30 days only.", "हम सिर्फ़ अगले तीस दिन की बुकिंग लेते हैं।"),
    "full": ("That day is full.", "उस दिन कोई समय खाली नहीं है।"),
    "ask_cancel": ("Shall I cancel your booking?", "क्या मैं आपकी बुकिंग रद्द कर दूँ?"),
    "cancelled": ("Your booking is cancelled.", "आपकी बुकिंग रद्द हो गई है।"),
    "kept": ("Okay, nothing has changed.", "ठीक है, कुछ नहीं बदला गया।"),
    "nothing_to_cancel": ("You do not have a booking in this call.", "इस कॉल में आपकी कोई बुकिंग नहीं है।"),
    "sorry": ("Sorry, I did not understand.", "माफ़ कीजिए, मैं समझ नहीं पाई।"),
    "human": ("A person should take this call. This is a demo, so nobody is on the line.",
              "यह कॉल किसी व्यक्ति को लेनी चाहिए। यह डेमो है, इसलिए अभी लाइन पर कोई नहीं है।"),
    "haircut": ("A haircut,", "हेयरकट,"),
    "colour": ("Hair colour,", "हेयर कलर,"),
    "facial": ("A facial,", "फेशियल,"),
}
WEEKDAYS = (
    ("on Sunday", "on Monday", "on Tuesday", "on Wednesday", "on Thursday", "on Friday", "on Saturday"),
    ("रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"),
)
MONTHS = (
    ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"),
    ("जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"),
)
HINDI = ("एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस "
         "चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस").split()
assert len(HINDI) == 31


def ordinal(day: int) -> str:
    return f"{day}{'th' if 10 < day < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(day % 10, 'th')}"


def part_of_day(hour: int) -> str:
    if hour < 12:
        return "सुबह"
    if hour < 16:
        return "दोपहर"
    return "शाम"


def time_words(hour: int, half: bool) -> tuple[dict, dict]:
    twelve = (hour - 1) % 12 + 1
    digits = f"{twelve}:{'30' if half else '00'}"
    hindi_part = part_of_day(hour)
    hindi = HINDI[twelve - 1]
    if half:  # 1:30 and 2:30 have their own words in Hindi
        hindi = {1: "डेढ़", 2: "ढाई"}.get(twelve, f"साढ़े {hindi}")
    suffix = "in the morning" if hour < 12 else "in the afternoon" if hour < 16 else "in the evening"
    return (
        {"text": f"at {digits} {'am' if hour < 12 else 'pm'},", "say": f"at {twelve}{' thirty' if half else ''} {suffix},"},
        {"text": f"{hindi_part} {digits} बजे,", "say": f"{hindi_part} {hindi} बजे,"},
    )


def build() -> dict[str, dict[str, dict]]:
    out: dict[str, dict[str, dict]] = {"en": {}, "hi": {}}
    for clip, texts in LINES.items():
        for lang, text in zip(out, texts, strict=True):
            out[lang][clip] = {"text": text}
    for i, lang in enumerate(out):
        for n, name in enumerate(WEEKDAYS[i]):
            out[lang][f"weekday_{n}"] = {"text": name}
        for n, name in enumerate(MONTHS[i]):
            out[lang][f"month_{n + 1}"] = {"text": f"{name},"}
    for day in range(1, 32):
        out["en"][f"day_{day}"] = {"text": f"the {ordinal(day)} of"}
        out["hi"][f"day_{day}"] = {"text": str(day), "say": HINDI[day - 1]}
    for minutes in range(10 * 60, 19 * 60, 30):
        name = f"time_{minutes // 60}_{minutes % 60:02d}"
        for lang, words in zip(out, time_words(minutes // 60, minutes % 60 == 30), strict=True):
            out[lang][name] = words
    return out


if __name__ == "__main__":
    Path("src/phrases.json").write_text(json.dumps(build(), ensure_ascii=False, indent="\t") + "\n", encoding="utf-8", newline="\n")
