/** The movement of the page, made with Motion. Smooth scrolling is done by Lenis. */
import Lenis from "lenis";
import { animate, inView, stagger } from "motion";

const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT = [0.22, 1, 0.36, 1] as const;
const CALLERS = 50;
const WIDE = 10;

export const lenis = isStill
	? undefined
	: new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.17 });

/** Fifty callers ask for five o'clock at the same moment. One gets it. */
function fifty(box: HTMLElement) {
	const callers = Array.from({ length: CALLERS }, () => document.createElement("i"));
	const winner = callers[23];
	box.append(...callers);
	winner?.classList.add("gets");
	if (isStill) return box.classList.add("done");
	const spread = (i: number) => ({
		x: ((i % WIDE) - (WIDE - 1) / 2) * 11,
		y: (Math.floor(i / WIDE) - 2) * 11,
	});
	inView(
		box,
		() => {
			for (const [i, caller] of callers.entries()) {
				const { x, y } = spread(i);
				animate(
					caller,
					{ x: [0, `${-x * 9}%`, 0], y: [0, `${-y * 9}%`, 0] },
					{ duration: 1.3, times: [0, 0.45, 1], ease: "easeInOut", delay: 0.2 },
				);
			}
			setTimeout(() => box.classList.add("done"), 800);
		},
		{ amount: 0.7 },
	);
	return undefined;
}

export function startMotion() {
	const box = document.querySelector<HTMLElement>(".fifty div");
	if (box) fifty(box);
	if (isStill) return;
	animate(
		document.querySelectorAll(".pitch > *, .orb, .actions, #card"),
		{ opacity: [0, 1], y: [22, 0] },
		{ duration: 0.9, ease: OUT, delay: stagger(0.08) },
	);
	for (const block of document.querySelectorAll<HTMLElement>("[data-rise]")) {
		if (block.getBoundingClientRect().top < innerHeight) continue;
		const parts = [...block.children];
		animate(parts, { opacity: 0 }, { duration: 0 });
		inView(
			block,
			() =>
				void animate(
					parts,
					{ opacity: [0, 1], y: [22, 0] },
					{ duration: 0.7, ease: OUT, delay: stagger(0.07) },
				),
			{ margin: "0px 0px -12% 0px" },
		);
	}
}
