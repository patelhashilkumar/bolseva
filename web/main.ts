import "@fontsource/limelight";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-gujarati/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import "./style.css";
import { listen } from "./mic.ts";
import { startMotion } from "./motion.ts";
import { Player } from "./player.ts";
import { openRoom } from "./room.ts";

type Reply = {
	callId?: string;
	heard?: string;
	booking: string | null;
	actions: Array<{ type: string }>;
	say: Array<{ clips: Array<string>; text: string }>;
	message?: string;
	error?: string;
};
type SampleLine = { who: "me" | "them"; text: string; urls: Array<string> };

const SILENCE_MS = 9000;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const talk = $("talk");
const note = $("note");
const line = $<HTMLInputElement>("line");

let player: Player | undefined;
let audio: AudioContext | undefined;
let callId: string | undefined;
let stopMic: (() => void) | undefined;
let silence: ReturnType<typeof setTimeout> | undefined;
let isBusy = false;
let readBack = "";
/** Changes whenever a call starts or ends, so late answers from an old call are dropped. */
let session = 0;
/** The visitor's own voice, from 0 to about 1. It fades by itself. */
let voice = 0;

const language = () =>
	document.querySelector<HTMLInputElement>("input[name=lang]:checked")?.value ?? "gu";

function sound(): Player {
	audio ??= new AudioContext();
	void audio.resume();
	player ??= new Player(audio);
	return player;
}

function addLine(who: "me" | "them", text: string) {
	talk.querySelector(".hint")?.remove();
	const item = document.createElement("li");
	item.className = who;
	item.lang = language();
	item.textContent = text;
	talk.append(item);
	talk.scrollTop = talk.scrollHeight;
}

function show(state: "idle" | "typing" | "talking" | "sample") {
	const isIdle = state === "idle";
	document.body.classList.toggle("calling", !isIdle);
	$("speak").hidden = !isIdle;
	$("sample").hidden = !isIdle;
	$("write").hidden = !isIdle;
	$("end").hidden = isIdle;
	$("meter").hidden = state !== "talking";
	$("type").hidden = state !== "typing" && state !== "talking";
	for (const input of document.querySelectorAll<HTMLInputElement>("input[name=lang]"))
		input.disabled = !isIdle;
}

function end(message = "") {
	session += 1;
	clearTimeout(silence);
	player?.stop();
	stopMic?.();
	stopMic = undefined;
	callId = undefined;
	isBusy = false;
	note.textContent = message;
	show("idle");
}

async function send(path: string, body: string | ArrayBuffer): Promise<Reply> {
	try {
		const response = await fetch(path, { method: "POST", body });
		return (await response.json()) as Reply;
	} catch {
		return {
			booking: null,
			actions: [],
			say: [],
			error: "offline",
			message: "The connection was lost. Please try again.",
		};
	}
}

function waitForSpeech(mine: number) {
	clearTimeout(silence);
	if (stopMic) silence = setTimeout(() => mine === session && void turn("text", ""), SILENCE_MS);
}

async function answer(reply: Reply) {
	const mine = session;
	if (reply.heard) addLine("me", reply.heard);
	if (reply.message) {
		note.textContent = reply.message;
		if (reply.error === "no_call") end(reply.message);
		if (reply.error === "limit" && callId) {
			stopMic?.();
			stopMic = undefined;
			show("typing");
			line.focus();
		}
		return;
	}
	for (const { text } of reply.say) addLine("them", text);
	if (reply.actions.some((action) => action.type === "confirm"))
		readBack = reply.say.at(-1)?.text ?? "";
	$("slip").hidden = !reply.booking;
	if (reply.booking)
		$("slip-text").textContent = `${readBack.split(". ")[0]}. Booking number ${reply.booking}.`;
	const urls = reply.say.flatMap(({ clips }) =>
		clips.map((clip) => `/clips/${language()}/${clip}.mp3`),
	);
	const wasHeard = await sound()
		.play(urls)
		.catch(() => true); // captions still work without sound
	if (!wasHeard || mine !== session) return;
	if (reply.actions.some((action) => action.type === "human"))
		end("The call was handed to a person.");
	else waitForSpeech(mine);
}

async function turn(kind: "text" | "audio", body: string | ArrayBuffer) {
	if (!callId || isBusy) return;
	const mine = session;
	isBusy = true;
	clearTimeout(silence);
	$("state").textContent = "Thinking";
	const reply = await send(
		`/api/call/${callId}/${kind}`,
		typeof body === "string" ? JSON.stringify({ text: body }) : body,
	);
	if (mine !== session) return;
	isBusy = false;
	$("state").textContent = "Listening";
	await answer(reply);
}

async function begin(withMic: boolean) {
	end();
	const mine = session;
	talk.replaceChildren();
	$("slip").hidden = true;
	const speaker = sound();
	show(withMic ? "talking" : "typing");
	if (withMic && audio) {
		try {
			const stop = await listen(audio, {
				isPlaying: () => speaker.isPlaying,
				onLevel: (level) => {
					voice = Math.min(1, level * 6);
					$("level").style.setProperty("--loud", String(Math.min(100, level * 600)));
				},
				onStart: () => {
					clearTimeout(silence);
					speaker.stop();
				},
				onTurn: (wav) => void turn("audio", wav),
			});
			if (mine !== session) {
				stop();
				return;
			}
			stopMic = stop;
			if (language() === "gu")
				note.textContent = "Gujarati speech is often misheard. Typing works better.";
		} catch {
			note.textContent = "The microphone is not available, so please type.";
			show("typing");
		}
	}
	const reply = await send("/api/call", JSON.stringify({ lang: language() }));
	if (mine !== session) return;
	callId = reply.callId;
	if (!callId) {
		end(`${reply.message ?? "The demo is resting."} You can still hear the sample call.`);
		return;
	}
	if (!stopMic) line.focus();
	await answer(reply);
}

async function playSample() {
	end();
	const mine = session;
	talk.replaceChildren();
	const speaker = sound();
	show("sample");
	note.textContent = "Sample call. Both voices are made by a computer.";
	const samples = (await (await fetch("/sample.json")).json()) as Record<string, Array<SampleLine>>;
	for (const { who, text, urls } of samples[language()] ?? []) {
		if (mine !== session) return;
		addLine(who, text);
		await speaker.play(urls).catch(() => true);
	}
	if (mine === session) end("That was a sample call.");
}

$("speak").addEventListener("click", () => void begin(true));
$("write").addEventListener("click", () => void begin(false));
$("sample").addEventListener("click", () => void playSample());
$("end").addEventListener("click", () => end("Call ended."));
$("type").addEventListener("submit", (event) => {
	event.preventDefault();
	const text = line.value.trim();
	if (!text || isBusy) return;
	line.value = "";
	addLine("me", text);
	player?.stop();
	void turn("text", text);
});
show("idle");
startMotion();
void openRoom($<HTMLCanvasElement>("room"), () =>
	Math.max(player?.loudness ?? 0, stopMic ? voice : 0),
).catch((error: unknown) => console.warn("No picture here", error)); // the call works without it
