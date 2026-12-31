/** Repeats every result that needs no special setup. npm run results */
import { spawnSync } from "node:child_process";

const steps = [
	["eval/text.ts", "text-calls"],
	["eval/text.ts", "text-calls-fresh-after-fixes", "text_calls_2.jsonl"],
];
for (const step of steps) {
	const { status } = spawnSync(process.execPath, step, { stdio: "inherit" });
	if (status !== 0) process.exit(status ?? 1);
}
console.log("Saved in results/. For hearing and the model comparison, see the README.");
