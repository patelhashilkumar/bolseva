"""Every sentence BolSeva can say, in one place. Writes src/phrases.json: {language: {clip: {text, say?}}}.

`text` is the caption. `say` is what the voice reads, when digits need to be spelled out.
"""

import json
from pathlib import Path

LINES = {
    "hello": ("Hello, this is BolSeva, an AI assistant for a demo salon. Your voice is not saved.",
              "नमस्ते, मैं बोलसेवा हूँ, एक डेमो सैलून की एआई सहायक। आपकी आवाज़ सेव नहीं की जाती।",
              "નમસ્તે, હું બોલસેવા છું, એક ડેમો સલૂનની એઆઈ સહાયક. તમારો અવાજ સાચવવામાં આવતો નથી."),
    "ask_service": ("Would you like a haircut, colour or a facial?", "आपको हेयरकट, कलर या फेशियल, क्या करवाना है?",
                    "તમારે હેરકટ, કલર કે ફેશિયલ, શું કરાવવું છે?"),
    "ask_date": ("Which day would you like?", "आप किस दिन आना चाहेंगे?", "તમે કયા દિવસે આવશો?"),
    "ask_time": ("What time would you like?", "आप किस समय आना चाहेंगे?", "તમે કેટલા વાગ્યે આવશો?"),
    "free_times": ("these times are free:", "ये समय खाली हैं:", "આ સમય ખાલી છે:"),
    "shall_i_book": ("Shall I book it?", "क्या मैं बुक कर दूँ?", "શું હું બુક કરી દઉં?"),
    "booked": ("Your booking is done. Thank you!", "आपकी बुकिंग हो गई है। धन्यवाद!", "તમારું બુકિંગ થઈ ગયું છે. આભાર!"),
    "moved": ("Your booking has been moved. Thank you!", "आपकी बुकिंग बदल दी गई है। धन्यवाद!",
              "તમારું બુકિંગ બદલી દીધું છે. આભાર!"),
    "taken": ("Sorry, that time is not free.", "माफ़ कीजिए, वह समय खाली नहीं है।", "માફ કરશો, તે સમય ખાલી નથી."),
    "closed": ("We are closed on Mondays.", "सोमवार को सैलून बंद रहता है।", "સોમવારે સલૂન બંધ રહે છે."),
    "past": ("That day has already passed.", "वह दिन बीत चुका है।", "તે દિવસ વીતી ગયો છે."),
    "too_far": ("We take bookings for the next 30 days only.", "हम सिर्फ़ अगले तीस दिन की बुकिंग लेते हैं।",
                "અમે ફક્ત આવતા ત્રીસ દિવસનું બુકિંગ લઈએ છીએ."),
    "full": ("That day is full.", "उस दिन कोई समय खाली नहीं है।", "તે દિવસે કોઈ સમય ખાલી નથી."),
    "ask_cancel": ("Shall I cancel your booking?", "क्या मैं आपकी बुकिंग रद्द कर दूँ?", "શું હું તમારું બુકિંગ રદ કરી દઉં?"),
    "cancelled": ("Your booking is cancelled.", "आपकी बुकिंग रद्द हो गई है।", "તમારું બુકિંગ રદ થઈ ગયું છે."),
    "kept": ("Okay, nothing has changed.", "ठीक है, कुछ नहीं बदला गया।", "ઠીક છે, કંઈ બદલાયું નથી."),
    "nothing_to_cancel": ("You do not have a booking in this call.", "इस कॉल में आपकी कोई बुकिंग नहीं है।",
                          "આ કૉલમાં તમારું કોઈ બુકિંગ નથી."),
    "sorry": ("Sorry, I did not understand.", "माफ़ कीजिए, मैं समझ नहीं पाई।", "માફ કરશો, મને સમજાયું નહીં."),
    "human": ("A person should take this call. This is a demo, so nobody is on the line.",
              "यह कॉल किसी व्यक्ति को लेनी चाहिए। यह डेमो है, इसलिए अभी लाइन पर कोई नहीं है।",
              "આ કૉલ કોઈ વ્યક્તિએ લેવો જોઈએ. આ ડેમો છે, એટલે હમણાં લાઇન પર કોઈ નથી."),
    "haircut": ("A haircut,", "हेयरकट,", "હેરકટ,"),
    "colour": ("Hair colour,", "हेयर कलर,", "હેર કલર,"),
    "facial": ("A facial,", "फेशियल,", "ફેશિયલ,"),
}
WEEKDAYS = (
    ("on Sunday", "on Monday", "on Tuesday", "on Wednesday", "on Thursday", "on Friday", "on Saturday"),
    ("रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"),
    ("રવિવાર", "સોમવાર", "મંગળવાર", "બુધવાર", "ગુરુવાર", "શુક્રવાર", "શનિવાર"),
)
MONTHS = (
    ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"),
    ("जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"),
    ("જાન્યુઆરી", "ફેબ્રુઆરી", "માર્ચ", "એપ્રિલ", "મે", "જૂન", "જુલાઈ", "ઓગસ્ટ", "સપ્ટેમ્બર", "ઓક્ટોબર", "નવેમ્બર", "ડિસેમ્બર"),
)
HINDI = ("एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस "
         "चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस").split()
GUJARATI = ("એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ એકવીસ બાવીસ ત્રેવીસ "
            "ચોવીસ પચ્ચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ").split()
assert len(HINDI) == len(GUJARATI) == 31


def ordinal(day: int) -> str:
    return f"{day}{'th' if 10 < day < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(day % 10, 'th')}"


def part_of_day(hour: int) -> tuple[str, str]:
    if hour < 12:
        return "सुबह", "સવારે"
    if hour < 16:
        return "दोपहर", "બપોરે"
    return "शाम", "સાંજે"


def time_words(hour: int, half: bool) -> tuple[dict, dict, dict]:
    twelve = (hour - 1) % 12 + 1
    digits = f"{twelve}:{'30' if half else '00'}"
    hindi_part, gujarati_part = part_of_day(hour)
    hindi, gujarati = HINDI[twelve - 1], GUJARATI[twelve - 1]
    if half:  # 1:30 and 2:30 have their own words in both languages
        hindi = {1: "डेढ़", 2: "ढाई"}.get(twelve, f"साढ़े {hindi}")
        gujarati = {1: "દોઢ", 2: "અઢી"}.get(twelve, f"સાડા {gujarati}")
    suffix = "in the morning" if hour < 12 else "in the afternoon" if hour < 16 else "in the evening"
    return (
        {"text": f"at {digits} {'am' if hour < 12 else 'pm'},", "say": f"at {twelve}{' thirty' if half else ''} {suffix},"},
        {"text": f"{hindi_part} {digits} बजे,", "say": f"{hindi_part} {hindi} बजे,"},
        {"text": f"{gujarati_part} {digits} વાગ્યે,", "say": f"{gujarati_part} {gujarati} વાગ્યે,"},
    )


def build() -> dict[str, dict[str, dict]]:
    out: dict[str, dict[str, dict]] = {"en": {}, "hi": {}, "gu": {}}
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
        out["gu"][f"day_{day}"] = {"text": str(day), "say": GUJARATI[day - 1]}
    for minutes in range(10 * 60, 19 * 60, 30):
        name = f"time_{minutes // 60}_{minutes % 60:02d}"
        for lang, words in zip(out, time_words(minutes // 60, minutes % 60 == 30), strict=True):
            out[lang][name] = words
    return out


if __name__ == "__main__":
    Path("src/phrases.json").write_text(json.dumps(build(), ensure_ascii=False, indent="\t") + "\n", encoding="utf-8", newline="\n")
