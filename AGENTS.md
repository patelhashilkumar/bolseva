# BolSeva

Spec: `PLAN.md`.

| Task | Command |
| --- | --- |
| Install and run | `npm run setup` |
| Test | `npm test` |
| Lint and types | `npm run check` |
| Repeat the typed-call results | `npm run results` |
| Remake the voice clips | `pip install -r voice/requirements.txt`, then `python voice/make_phrases.py` and `python voice/generate.py` |
| Deploy | `npm run build && npx cf deploy --prebuilt`, or push to `main` once the GitHub secrets are set |

## Rules

- Nothing is booked without `confirm` and then a yes from the same call. `src/bookings.ts` enforces it, whatever the conversation code does.
- The assistant only says clips from `src/phrases.json`. Change a sentence in `voice/make_phrases.py`, then remake the clips.
- Measure sound length on the server. Take it off the allowance before running the speech model.
- Do not put days or times in the speech model's hint. It then "hears" them.
- Never keep audio. Never report computer-voiced tests as if they came from people.
- Spend nothing: no card, trial or paid plan. Touch only the Worker named `bolseva`.
- Test first. Small commits. Pin versions. No keys in code, logs or git.
- Every number in the README comes from `results/`.
