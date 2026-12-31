"""Makes computer-voiced callers: for the sample call, and to test hearing before real recordings exist.

Real people sound different, so results from these are never reported as if they came from people.
"""

import json
from pathlib import Path

import numpy as np
from generate import OUT, level, save_mp3, speak, voice

CALLERS = {
    "en": ("en/en_US/norman/medium/en_US-norman-medium", None),
    "hi": ("hi/hi_IN/rasa_male/medium/hi_IN-rasa_male-medium", None),
    "gu": ("gu/gu_IN/google/medium/gu_IN-google-medium", 20),
}
RATE = 16_000


def to_16k(sound: np.ndarray, rate: int) -> np.ndarray:
    at = np.arange(int(len(sound) * RATE / rate)) * rate / RATE
    return np.interp(at, np.arange(len(sound)), sound)


if __name__ == "__main__":
    calls = json.loads(Path("eval/spoken_calls.json").read_text(encoding="utf-8"))
    folder = Path("eval/audio")
    folder.mkdir(exist_ok=True)
    for lang, (name, speaker) in CALLERS.items():
        model = voice(name)
        for c, lines in enumerate(calls[lang]):
            for i, line in enumerate(lines):
                sound, rate = speak(model, line, speaker)
                sound = level(sound)
                if c == 0:
                    save_mp3(sound, rate, OUT / lang / f"caller_{i}.mp3")
                pcm = (to_16k(sound, rate) * 32767).astype("<i2")
                (folder / f"{lang}-{c}-{i}.pcm").write_bytes(pcm.tobytes())
        print(lang, "callers made")
