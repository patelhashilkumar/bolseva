/** Prints what the rules find in each line of eval/lines.jsonl, for eval/models.py. */
import { readFileSync } from "node:fs";
import { understand } from "../src/understand.ts";
import { NOW } from "./store.ts";

const lines = readFileSync("eval/lines.jsonl", "utf8").trim().split("\n");
console.log(
	JSON.stringify(lines.map((line) => understand((JSON.parse(line) as { line: string }).line, NOW))),
);
