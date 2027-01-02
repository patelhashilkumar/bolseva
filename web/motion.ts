/** The movement of the page, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView, stagger } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT = [0.22, 1, 0.36, 1] as const;
const CALLERS = 50;
const WINNER = 23;
const DECIDED_MS = 620;

const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.17 });

export function toTop() {
	if (lenis) lenis.scrollTo(0);
	else scrollTo(0, 0);
}

/** Fifty callers ask for five o'clock at the same moment. One gets it. */
function fifty(figure: HTMLElement, again: HTMLButtonElement) {
	const box = figure.querySelector("div");
	const slot = figure.querySelector(".slot");
	if (!box || !slot) return;
	const callers = Array.from({ length: CALLERS }, () => document.createElement("i"));
	box.append(...callers);
	let winner = WINNER;
	let decided: ReturnType<typeof setTimeout> | undefined;
	const ask = () => {
		callers.forEach((caller, i) => caller.classList.toggle("gets", i === winner));
		if (isStill) {
			figure.classList.add("done");
			return;
		}
		figure.classList.remove("done");
		const to = slot.getBoundingClientRect();
		for (const caller of callers) {
			const from = caller.getBoundingClientRect();
			const x = (to.left + to.width / 2 - from.left) * 0.55;
			const y = (to.bottom - from.top) * 0.75;
			animate(
				caller,
				{ x: [0, x, 0], y: [0, y, 0] },
				{ duration: 1.15, times: [0, 0.45, 1], ease: "easeInOut" },
			);
		}
		clearTimeout(decided);
		decided = setTimeout(() => figure.classList.add("done"), DECIDED_MS);
	};
	again.addEventListener("click", () => {
		winner = Math.floor(Math.random() * CALLERS);
		ask();
	});
	if (isStill) ask();
	else inView(figure, ask, { amount: 0.6 });
}

/** The name at the end of the page lights up where the pointer is. */
function glow(footer: HTMLElement, name: HTMLElement) {
	footer.addEventListener("pointermove", ({ clientX, clientY }) => {
		const { left, top } = name.getBoundingClientRect();
		name.style.setProperty("--x", `${clientX - left}px`);
		name.style.setProperty("--y", `${clientY - top}px`);
	});
}

export function startMotion() {
	const figure = document.querySelector<HTMLElement>(".fifty");
	const again = document.querySelector<HTMLButtonElement>("#again");
	if (figure && again) fifty(figure, again);
	const footer = document.querySelector<HTMLElement>("footer");
	const name = footer?.querySelector<HTMLElement>(".name");
	if (footer && name) glow(footer, name);
	if (isStill) return;
	animate(
		document.querySelectorAll(".pitch > *, .dock > *"),
		{ opacity: [0, 1], y: [26, 0] },
		{ duration: 0.9, ease: OUT, delay: stagger(0.07) },
	);
}
