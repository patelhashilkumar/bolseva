"""Makes one mp3 per phrase and language with open Piper voices, all equally loud. Runs on an ordinary CPU.

python voice/generate.py            only makes clips that are missing
"""

import io
import json
import sys
import wave
from pathlib import Path
from urllib.request import urlretrieve

import lameenc
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

HUB = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
VOICES = {
    "en": "en/en_US/ljspeech/medium/en_US-ljspeech-medium",
    "hi": "hi/hi_IN/rasa_female/medium/hi_IN-rasa_female-medium",
    "gu": "gu/gu_IN/google/medium/gu_IN-google-medium",
}
LOUDNESS = 0.08  # average level of the spoken parts
OUT = Path("public/clips")


def voice(name: str) -> PiperVoice:
    path = Path("voice/models") / f"{Path(name).name}.onnx"
    path.parent.mkdir(parents=True, exist_ok=True)
    for end in ("", ".json"):
        target = Path(f"{path}{end}")
        if not target.exists():
            urlretrieve(f"{HUB}{name}.onnx{end}", target)
    return PiperVoice.load(path)


def speak(model: PiperVoice, text: str, speaker: int | None = None) -> tuple[np.ndarray, int]:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as file:
        model.synthesize_wav(text, file, SynthesisConfig(speaker_id=speaker))
    buffer.seek(0)
    with wave.open(buffer) as file:
        return np.frombuffer(file.readframes(file.getnframes()), np.int16) / 32768, file.getframerate()


def level(sound: np.ndarray) -> np.ndarray:
    """Cuts silence at both ends and sets the loudness."""
    loud = np.flatnonzero(np.abs(sound) > 0.01)
    if len(loud) == 0:
        raise ValueError("silent clip")
    sound = sound[max(0, loud[0] - 200) : loud[-1] + 1200]
    spoken = sound[np.abs(sound) > 0.01]
    return np.clip(sound * (LOUDNESS / np.sqrt(np.mean(spoken**2))), -0.98, 0.98)


def save_mp3(sound: np.ndarray, rate: int, path: Path) -> None:
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(48)
    encoder.set_in_sample_rate(rate)
    encoder.set_channels(1)
    encoder.set_quality(2)
    encoder.silence()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(encoder.encode((sound * 32767).astype(np.int16).tobytes()) + encoder.flush())


def main() -> None:
    phrases = json.loads(Path("src/phrases.json").read_text(encoding="utf-8"))
    for lang, clips in phrases.items():
        todo = [clip for clip in clips if not (OUT / lang / f"{clip}.mp3").exists()]
        if not todo:
            continue
        model = voice(VOICES[lang])
        for clip in todo:
            sound, rate = speak(model, clips[clip].get("say", clips[clip]["text"]))
            save_mp3(level(sound), rate, OUT / lang / f"{clip}.mp3")
        print(lang, len(todo), "clips made", file=sys.stderr)


if __name__ == "__main__":
    main()
