/** Long strands of hair behind the page. They sway slowly, and ripple with whoever is speaking. */
const STRANDS = 96;
const STEP = 26;
const COLOURS = ["#3a0018", "#5c0029", "#8d0a43", "#ff6f9f", "#ffa3c2", "#ffd3e1", "#ffb03a"];
const FOLLOW = 7;
const LONGEST_FRAME = 0.05;

export function drawHair(canvas: HTMLCanvasElement | null, loudness: () => number) {
	const pen = canvas?.getContext("2d");
	if (!canvas || !pen) return;
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	let [width, height, last, clock, loud] = [0, 0, 0, 0, 0];

	const paint = () => {
		pen.clearRect(0, 0, width, height);
		const isNarrow = width < 800;
		const middle = height * (isNarrow ? 0.4 : 0.59);
		const spread = height * (isNarrow ? 0.11 : 0.29);
		for (let strand = 0; strand < STRANDS; strand += 1) {
			const part = strand / (STRANDS - 1) - 0.5;
			pen.beginPath();
			for (let x = -STEP; x <= width + STEP * 2; x += STEP) {
				const along = x / Math.max(900, width);
				// The bundle is gathered on the left, like a ponytail, and opens to the right.
				const open = 0.2 + 1.2 * along ** 1.4;
				const sway =
					Math.sin(along * 4.6 - clock * 0.42 + part * 1.5) * 0.36 +
					Math.sin(along * 9.5 + clock * 0.31 + part * 4.2) * 0.11;
				const ripple = Math.sin(along * 34 - clock * 13 + part * 7) * loud * 0.42;
				const y = middle + spread * (part * open * 1.7 + sway * (0.5 + along) + ripple * open);
				if (x < 0) pen.moveTo(x, y);
				else pen.lineTo(x, y);
			}
			pen.strokeStyle = COLOURS[(strand * 5) % COLOURS.length] ?? "#000";
			pen.lineWidth = 1.4 + (strand % 4) * 1.1;
			pen.stroke();
		}
	};
	const frame = (now: number) => {
		requestAnimationFrame(frame);
		if (scrollY > height) return;
		const time = Math.min(LONGEST_FRAME, (now - last) / 1000);
		last = now;
		clock += time;
		loud += (Math.min(1, loudness()) - loud) * (1 - Math.exp(-time * FOLLOW));
		paint();
	};
	const fit = () => {
		const dots = Math.min(2, devicePixelRatio);
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		canvas.width = width * dots;
		canvas.height = height * dots;
		pen.setTransform(dots, 0, 0, dots, 0, 0);
		pen.lineJoin = "round";
		paint();
	};
	new ResizeObserver(fit).observe(canvas);
	if (!isStill) requestAnimationFrame(frame);
}
