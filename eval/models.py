"""Asks two small free models to do the same job as the rules: read one line and pick out the booking details.

python eval/models.py       needs Ollama with qwen2.5:3b and llama3.2:3b
"""

import json
import subprocess
import time
from datetime import date
from pathlib import Path
from urllib.request import Request, urlopen

MODELS = ["qwen2.5:3b", "llama3.2:3b"]
FIELDS = ("service", "date", "time")
SCHEMA = {
    "type": "object",
    "properties": {
        "service": {"type": "string", "enum": ["haircut", "colour", "facial", "none"]},
        "date": {"type": "string"}, "time": {"type": "string"},
    },
    "required": list(FIELDS),
}
PROMPT = """You take bookings for a salon in India. Today is Thursday 2026-12-31. The caller may use English, Hindi, Gujarati or a mix.
From the caller's line, give: service (haircut, colour, facial or none), date (YYYY-MM-DD or none), time (24-hour HH:MM or none).
"Kal" and "kaale" mean tomorrow. "Parso" means the day after tomorrow. The salon is open 10:00 to 19:00, so "5 baje" is 17:00.
Use none for anything the caller did not say."""


def ask(model: str, line: str) -> dict:
    body = {"model": model, "stream": False, "format": SCHEMA, "options": {"temperature": 0, "num_predict": 80, "num_ctx": 4096}, "keep_alive": 30,
            "messages": [{"role": "system", "content": PROMPT}, {"role": "user", "content": line}]}
    request = Request("http://localhost:11434/api/chat", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urlopen(request, timeout=120) as answer:
        found = json.loads(json.load(answer)["message"]["content"])
    return {k: v for k, v in found.items() if v and v != "none"}


def main() -> None:
    cases = [json.loads(line) for line in Path("eval/lines.jsonl").read_text(encoding="utf-8").splitlines()]
    rules = json.loads(subprocess.run(["node", "eval/rules.ts"], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
    out = {"what": f"{len(cases)} single lines written by Claude, not real callers", "today": str(date(2026, 12, 31)), "readers": {}}
    readers = {"rules": lambda i, _line: rules[i]} | {m: lambda _i, line, m=m: ask(m, line) for m in MODELS}
    for name, read in readers.items():
        started, wrong = time.perf_counter(), []
        for i, case in enumerate(cases):
            got = {k: v for k, v in read(i, case["line"]).items() if k in FIELDS}
            if got != case["want"]:
                wrong.append({"line": case["line"], "want": case["want"], "got": got})
        out["readers"][name] = {"right": len(cases) - len(wrong), "of": len(cases),
                                "ms_per_line": round((time.perf_counter() - started) * 1000 / len(cases), 1), "wrong": wrong}
        print(name, len(cases) - len(wrong), "of", len(cases))
    Path("results/readers.json").write_text(json.dumps(out, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
