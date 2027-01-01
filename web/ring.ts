/** A ring of bars around the microphone. It breathes slowly, and moves with whoever is speaking. */
const BARS = 120;
const LONGEST_FRAME = 0.05;
const [UP, DOWN] = [26, 7];

export function openRing(canvas: HTMLCanvasElement, loudness: () => number) {
	const pen = canvas.getContext("2d");
	if (!pen) return;
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	let [size, clock, last, loud] = [0, 0, 0, 0];
	let isSeen = true;
	const levels = new Float32Array(BARS);

	const paint = () => {
		pen.clearRect(0, 0, size, size);
		pen.save();
		pen.translate(size / 2, size / 2);
		pen.lineCap = "round";
		pen.lineWidth = Math.max(2, size * 0.0085);
		const inner = size * 0.335;
		for (let i = 0; i < BARS; i += 1) {
			const turn = (i / BARS) * Math.PI * 2;
			const rest =
				0.018 + 0.012 * Math.sin(turn * 3 + clock * 0.9) + 0.008 * Math.sin(turn * 7 - clock * 1.3);
			const long = size * (rest + (levels[i] ?? 0) * 0.125);
			pen.strokeStyle = `hsl(${338 - 62 * (0.5 - 0.5 * Math.cos(turn - 0.9))} 78% 55%)`;
			const [x, y] = [Math.cos(turn), Math.sin(turn)];
			pen.beginPath();
			pen.moveTo(x * (inner - long * 0.25), y * (inner - long * 0.25));
			pen.lineTo(x * (inner + long), y * (inner + long));
			pen.stroke();
		}
		pen.restore();
	};
	const frame = (now: number) => {
		if (!isSeen) return;
		requestAnimationFrame(frame);
		const time = Math.min(LONGEST_FRAME, (now - last) / 1000);
		last = now;
		clock += time;
		const goal = Math.min(1, loudness());
		loud += (goal - loud) * (1 - Math.exp(-time * (goal > loud ? UP : DOWN)));
		for (let i = 0; i < BARS; i += 1) {
			const wave =
				0.5 +
				0.5 * Math.sin(i * 0.9 + clock * 9) * Math.sin(i * 0.37 - clock * 6.1) +
				0.35 * Math.sin(i * 2.3 + clock * 13);
			const want = loud * Math.max(0.08, wave);
			levels[i] = (levels[i] ?? 0) + (want - (levels[i] ?? 0)) * (1 - Math.exp(-time * 18));
		}
		paint();
	};
	new ResizeObserver(() => {
		const dots = Math.min(2, devicePixelRatio);
		size = canvas.clientWidth;
		canvas.width = canvas.height = Math.round(size * dots);
		pen.setTransform(dots, 0, 0, dots, 0, 0);
		paint();
	}).observe(canvas);
	if (isStill) return;
	new IntersectionObserver(([entry]) => {
		const isNow = entry?.isIntersecting ?? true;
		if (isNow && !isSeen) {
			isSeen = true;
			requestAnimationFrame(frame);
		}
		isSeen = isNow;
	}).observe(canvas);
	requestAnimationFrame(frame);
}
