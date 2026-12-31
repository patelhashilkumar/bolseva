/** Everything on the page that moves besides the bulbs, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView, scroll, stagger } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth scrolling. It uses the browser's own scroll, so links, keys and sticky parts keep working. */
export const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.09 });

const all = (query: string) => [...document.querySelectorAll<HTMLElement>(query)];

/** Puts each letter in its own box, so that it can move. The text itself stays the same. */
function split(element: Element) {
	const parts: Array<HTMLElement> = [];
	const pieces = [...(element.textContent ?? "")];
	element.replaceChildren(
		...pieces.map((piece) => {
			if (!piece.trim()) return piece;
			const box = document.createElement("span");
			box.className = "piece";
			box.textContent = piece;
			parts.push(box);
			return box;
		}),
	);
	return parts;
}

const SEATS = 50;
const SOFT = [0.19, 1, 0.22, 1] as const;

/** A neon sign that flickers on, letter by letter. */
function flicker(title: HTMLElement, startDelay: number) {
	const letters = split(title);
	animate(
		letters,
		{ opacity: [0, 1, 0.1, 0.9, 0.25, 1] },
		{
			duration: 0.9,
			times: [0, 0.12, 0.2, 0.45, 0.55, 1],
			delay: stagger(0.045, { startDelay, from: "center" }),
		},
	);
}

/** 50 people ask for one slot: fifty lights rush together and become a single one. */
function oneSlot(box: HTMLElement) {
	const lights = Array.from({ length: SEATS }, () => document.createElement("i"));
	box.append(...lights);
	const gather = (part: number) => {
		const { clientWidth: width, clientHeight: height } = box;
		for (const [i, light] of lights.entries()) {
			const angle = i * 2.399_963;
			const far = Math.sqrt((i + 0.5) / SEATS) * (1 - part);
			const x = Math.cos(angle + part * 4) * far * width * 0.47;
			const y = Math.sin(angle + part * 4) * far * height * 0.45;
			light.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${i === 0 ? 1 + part * 2.4 : 1 - part * 0.4})`;
		}
	};
	if (isStill) {
		gather(0);
		return;
	}
	gather(0);
	scroll((part: number) => gather(part * part * (3 - 2 * part)), {
		target: document.querySelector(".promises") ?? box,
		offset: ["start -0.35", "end 1"],
	});
}

export function startMotion() {
	const slot = document.querySelector<HTMLElement>(".seats");
	if (slot) oneSlot(slot);
	if (isStill) return;
	const title = document.querySelector<HTMLElement>("h1");
	if (title) flicker(title, 0.7);
	animate(
		all(".pitch p, .languages, .actions"),
		{ opacity: [0, 1], filter: ["blur(8px)", "blur(0px)"] },
		{ duration: 1.1, ease: SOFT, delay: stagger(0.2, { startDelay: 1.5 }) },
	);
	// Two curtains open on the promises.
	const stage = document.querySelector<HTMLElement>(".promises");
	const [left, right] = all(".curtain");
	if (stage && left && right) {
		stage.classList.add("curtained");
		for (const [curtain, way] of [
			[left, -1],
			[right, 1],
		] as const)
			scroll(
				animate(
					curtain,
					{ x: ["0%", `${way * 101}%`], skewX: [0, way * 5, 0] },
					{ ease: "easeInOut" },
				),
				{
					target: stage,
					offset: ["start 0.8", "start 0"],
				},
			);
	}
	for (const heading of all(".know h2, .promises h2"))
		inView(heading, () => flicker(heading, 0), { amount: 0.8 });
	for (const line of all(".know li")) {
		line.style.setProperty("--drawn", "0");
		inView(
			line,
			() => {
				line.style.setProperty("--drawn", "1");
				animate(line.children, { opacity: [0, 1] }, { duration: 0.8 });
			},
			{ amount: 0.5 },
		);
	}
}
