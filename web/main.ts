import "@fontsource/mukta/400.css";
import "@fontsource/mukta/500.css";
import "@fontsource/mukta/600.css";
import "./style.css";
import type { Form, Step } from "./form.ts";
import { EMPTY, fill, nameService, sampleForm } from "./form.ts";
import { listen } from "./mic.ts";
import { startMotion, toTop } from "./motion.ts";
import { startNav } from "./nav.ts";
import { Player } from "./player.ts";
import { openSilk } from "./silk.ts";

type Reply = {
	callId?: string;
	heard?: string;
	booking: string | null;
	service?: string | null;
	actions: Array<Step>;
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
const sendButton = document.querySelector<HTMLButtonElement>("#type button") as HTMLButtonElement;

let player: Player | undefined;
let audio: AudioContext | undefined;
let callId: string | undefined;
let stopMic: (() => void) | undefined;
let silence: ReturnType<typeof setTimeout> | undefined;
let isBusy = false;
/** Changes whenever a call starts or ends, so late answers from an old call are dropped. */
let session = 0;
/** The visitor's own voice, from 0 to about 1. It fades by itself. */
let voice = 0;

let form: Form = EMPTY;
/** Writes the details into a booking card or ticket. */
function write(card: "card" | "ticket", next: Form) {
	for (const [name, value] of Object.entries(next)) {
		const box = $(`${card}-${name}`);
		if (box.textContent === value) continue;
		box.textContent = value;
		box.parentElement?.classList.toggle("filled", value !== "");
	}
}
function showForm(next: Form) {
	form = next;
	write("card", next);
	// An empty card says nothing, so it appears with the first detail.
	$("card").hidden = Object.values(next).every((value) => value === "");
	$("card").classList.toggle("booked", next.yes === "Booked");
}

const language = () =>
	document.querySelector<HTMLInputElement>("input[name=lang]:checked")?.value ?? "en";

function sound(): Player {
	audio ??= new AudioContext();
	void audio.resume();
	player ??= new Player(audio);
	return player;
}

function addLine(who: "me" | "them", text: string) {
	const item = document.createElement("li");
	item.className = who;
	item.lang = language();
	item.textContent = text;
	talk.append(item);
	talk.scrollTop = talk.scrollHeight;
}

function show(state: "idle" | "typing" | "talking" | "sample") {
	const isIdle = state === "idle";
	const hadFocus = document.activeElement;
	document.body.classList.toggle("calling", !isIdle);
	$("speak").hidden = !isIdle;
	$("sample").hidden = !isIdle;
	$("write").hidden = !isIdle;
	$("end").hidden = isIdle;
	$("meter").hidden = isIdle;
	$("state").textContent =
		state === "talking" ? "Listening" : state === "sample" ? "Sample call" : "Your turn";
	$("type").hidden = state !== "typing" && state !== "talking";
	for (const input of document.querySelectorAll<HTMLInputElement>("input[name=lang]"))
		input.disabled = !isIdle;
	// The button that was pressed is hidden now, so the keyboard moves to the one that took its place.
	if (hadFocus?.closest("[hidden]")) $(isIdle ? "speak" : "end").focus({ preventScroll: true });
}

function end(message = "") {
	session += 1;
	clearTimeout(silence);
	player?.stop();
	stopMic?.();
	stopMic = undefined;
	callId = undefined;
	sendButton.disabled = true; // until a call is open, a message has nowhere to go
	isBusy = false;
	// Only a real booking stays on screen after the call.
	if (!$("slip-text").textContent) showForm(EMPTY);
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
	showForm(nameService(reply.actions.reduce(fill, form), reply.service));
	$("slip-text").textContent = reply.booking ? `Booking number ${reply.booking}` : "";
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
	$("state").textContent = stopMic ? "Listening" : "Your turn";
	await answer(reply);
}

async function begin(withMic: boolean) {
	end();
	const mine = session;
	talk.replaceChildren();
	showForm(EMPTY);
	$("slip-text").textContent = "";
	const speaker = sound();
	show(withMic ? "talking" : "typing");
	if (withMic && audio) {
		try {
			const stop = await listen(audio, {
				isPlaying: () => speaker.isPlaying,
				onLevel: (level) => {
					voice = Math.min(1, level * 6);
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
			if (language() === "en")
				note.textContent = "English speech is often misheard. You can also type.";
		} catch {
			if (mine !== session) return;
			note.textContent = "The microphone is not available, so please type.";
			show("typing");
		}
	}
	$("state").textContent = "Connecting";
	const reply = await send("/api/call", JSON.stringify({ lang: language() }));
	if (mine !== session) return;
	callId = reply.callId;
	if (!callId) {
		end(`${reply.message ?? "The demo is resting."} You can still hear the sample call.`);
		return;
	}
	sendButton.disabled = false;
	$("state").textContent = stopMic ? "Listening" : "Your turn";
	if (!stopMic) line.focus();
	await answer(reply);
}

const loadSamples = () =>
	fetch("/sample.json")
		.then((file) => file.json() as Promise<Record<string, Array<SampleLine>>>)
		.catch(() => undefined);

/** The example further down: lines can be heard one by one, and the ticket follows the line being read. */
function startExample() {
	const lines = [...document.querySelectorAll<HTMLButtonElement>("[data-line]")];
	const ticket = document.querySelector(".ticket");
	let playing: HTMLButtonElement | undefined;
	const mark = (next?: HTMLButtonElement) => {
		playing?.classList.remove("playing");
		playing = next;
		playing?.classList.add("playing");
	};
	const hear = async (button: HTMLButtonElement, i: number) => {
		const isSame = playing === button;
		end();
		mark();
		if (isSame) return; // pressed again to stop it
		mark(button);
		const speaker = sound();
		const urls = (await loadSamples())?.en?.[i]?.urls ?? [];
		if (playing !== button) return;
		await speaker.play(urls).catch(() => true);
		if (playing === button) mark();
	};
	for (const [i, button] of lines.entries()) {
		button.addEventListener("click", () => void hear(button, i));
	}
	const follow = () => {
		const line = innerHeight * 0.62;
		const said = lines.filter((button) => button.getBoundingClientRect().top < line).length;
		const next = sampleForm(said);
		write("ticket", next);
		ticket?.classList.toggle("booked", next.yes !== "");
	};
	addEventListener("scroll", follow, { passive: true });
	follow();
}

async function playSample() {
	end();
	const mine = session;
	talk.replaceChildren();
	showForm(EMPTY);
	$("slip-text").textContent = "";
	const speaker = sound();
	show("sample");
	note.textContent = "A sample call from 31 December 2026. Both voices are made by a computer.";
	const samples = await loadSamples();
	if (mine !== session) return;
	if (!samples) {
		end("The sample call could not be loaded. Please try again.");
		return;
	}
	let said = 0;
	for (const { who, text, urls } of samples[language()] ?? []) {
		if (mine !== session) return;
		addLine(who, text);
		said += 1;
		showForm(sampleForm(said));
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
	if (!text || isBusy || !callId) return;
	line.value = "";
	addLine("me", text);
	player?.stop();
	void turn("text", text);
});
for (const id of ["talk-now", "foot-talk"])
	$(id).addEventListener("click", () => {
		toTop();
		void begin(true);
	});
show("idle");
startNav();
startExample();
startMotion();
openSilk($<HTMLCanvasElement>("silk"), () => Math.max(player?.loudness ?? 0, stopMic ? voice : 0));
