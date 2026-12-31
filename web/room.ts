/**
 * The salon behind the page. It is a picture made with Blender (see scripts/scene), saved as eight layers: the room, and
 * seven rows of bulbs. Light adds up, so each row can be turned up and down here, live, with whoever is speaking.
 */
const ROWS = 7;
const FOLLOW_UP = 22;
const FOLLOW_DOWN = 5;
const LONGEST_FRAME = 0.05;
const IDLE = 0.42;
const LINKS_NEED = 250;
type View = {
	name: string;
	aspect: number;
	/** The glass, as shares of the picture: left, top, right, bottom. */
	mirror: [number, number, number, number];
	scales: Array<number>;
};
const WIDE: View = {
	name: "salon",
	aspect: 16 / 9,
	mirror: [0.2334, 0.1408, 0.7646, 0.7648],
	scales: [0.765, 16.0, 16.0, 16.0, 16.0, 16.0, 16.0, 16.0],
};
const TALL: View = {
	name: "salon-tall",
	aspect: 0.6,
	mirror: [0.2087, 0.1443, 0.7906, 0.7429],
	scales: [0.856, 16.0, 16.0, 16.0, 16.0, 16.0, 16.0, 16.0],
};
const LAYERS = ["room", "b0", "b1", "b2", "b3", "b4", "b5", "b6"];

const VERTEX = `attribute vec2 spot; varying vec2 at;
void main() { at = vec2(spot.x, 1.0 - spot.y) * 0.5 + vec2(0.5, 0.0); at.y = 0.5 - spot.y * 0.5; gl_Position = vec4(spot, 0.0, 1.0); }`;
// Each layer holds the square root of its light. The end is AgX, the film look that Blender uses.
const FRAGMENT = `precision highp float; varying vec2 at; uniform sampler2D layer[8]; uniform float power[8];
vec3 light(sampler2D map) { vec3 c = texture2D(map, at).rgb; return c * c; }
vec3 agx(vec3 c) {
	c = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859) * c;
	c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
	vec3 a = c * c, b = a * a;
	c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
	c = pow(max(c, 0.0), vec3(1.18));
	float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = grey + (c - grey) * 1.12;
	c = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405) * c;
	return clamp(c, 0.0, 1.0);
}
void main() {
	vec3 sum = light(layer[0]) * power[0] + light(layer[1]) * power[1] + light(layer[2]) * power[2] + light(layer[3]) * power[3]
		+ light(layer[4]) * power[4] + light(layer[5]) * power[5] + light(layer[6]) * power[6] + light(layer[7]) * power[7];
	gl_FragColor = vec4(agx(sum), 1.0);
}`;

function program(gl: WebGLRenderingContext): WebGLProgram {
	const made = gl.createProgram();
	for (const [kind, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(kind);
		if (!shader) throw new Error("No shader");
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(made, shader);
	}
	gl.linkProgram(made);
	if (!gl.getProgramParameter(made, gl.LINK_STATUS))
		throw new Error(gl.getProgramInfoLog(made) ?? "The shader did not link");
	return made;
}

async function picture(url: string): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = url;
	await image.decode();
	return image;
}

/** How bright each row is, from the bottom up, for a loudness from 0 to 1. */
export function rowPowers(loud: number, clock: number, isStill: boolean): Array<number> {
	return Array.from({ length: ROWS }, (_, row) => {
		const voice = Math.min(1, Math.max(0, loud * (ROWS + 0.5) - row));
		const breath = isStill ? IDLE : IDLE + 0.2 * Math.sin(clock * 1.3 - row * 0.7);
		// While someone speaks the resting light goes down, so that the voice stands out.
		return breath * (1 - Math.min(1, loud * 3) * 0.75) + voice * 1.35;
	});
}

export async function openRoom(canvas: HTMLCanvasElement, loudness: () => number) {
	const hero = canvas.parentElement;
	if (!hero) return;
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const pick = () => (hero.clientWidth / hero.clientHeight < 0.95 ? TALL : WIDE);
	let view = pick();
	let onTurn: (() => void) | undefined;

	const fit = () => {
		if (pick() !== view) {
			view = pick();
			onTurn?.();
		}
		const [left, top, right, bottom] = view.mirror;
		const { clientWidth: width, clientHeight: height } = hero;
		// Cover the space, and on a narrow phone come closer until the glass is wide enough to read.
		const wide = Math.max(
			width,
			height * view.aspect,
			view === TALL ? (width * 0.8) / (right - left) : 0,
		);
		const tall = wide / view.aspect;
		const x = (width - wide) / 2;
		const y = Math.min(0, Math.max(height - tall, view === TALL ? 0 : (height - tall) / 2));
		for (const [name, value] of Object.entries({
			"--x": x,
			"--y": y,
			"--w": wide,
			"--h": tall,
			"--mx": x + left * wide,
			"--my": y + top * tall,
			"--mw": (right - left) * wide,
			"--mh": (bottom - top) * tall,
		}))
			hero.style.setProperty(name, `${value}px`);
		hero.classList.toggle("tall", view === TALL);
		// Where the wall beside the mirror is too narrow for the links, they go above it.
		hero.classList.toggle("above", view === TALL || x + left * wide < LINKS_NEED);
	};
	fit();
	new ResizeObserver(fit).observe(hero);

	const gl = canvas.getContext("webgl", { alpha: false });
	if (!gl) return;
	const made = program(gl);
	gl.useProgram(made);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const spot = gl.getAttribLocation(made, "spot");
	gl.enableVertexAttribArray(spot);
	gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
	/** Puts the layers of the current shape on the graphics card. Until they arrive, the old ones stay. */
	const load = async () => {
		const mine = view;
		const pictures = await Promise.all(
			LAYERS.map((layer) => picture(`/scene/${mine.name}-${layer}.webp`)),
		);
		if (mine !== view) return;
		[canvas.width, canvas.height] = [
			pictures[0]?.naturalWidth ?? 1,
			pictures[0]?.naturalHeight ?? 1,
		];
		gl.viewport(0, 0, canvas.width, canvas.height);
		for (const [i, image] of pictures.entries()) {
			gl.activeTexture(gl.TEXTURE0 + i);
			gl.bindTexture(gl.TEXTURE_2D, textures[i] ?? null);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
			for (const [key, value] of [
				[gl.TEXTURE_MIN_FILTER, gl.LINEAR],
				[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
				[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
			] as const)
				gl.texParameteri(gl.TEXTURE_2D, key, value);
		}
		scales = mine.scales;
	};
	const textures = LAYERS.map(() => gl.createTexture());
	let { scales } = view;
	await load();
	gl.uniform1iv(gl.getUniformLocation(made, "layer"), [0, 1, 2, 3, 4, 5, 6, 7]);
	const power = gl.getUniformLocation(made, "power");
	let [last, clock, loud] = [0, 0, 0];
	const paint = () => {
		const rows = [1, ...rowPowers(loud, clock, isStill)];
		// The lights come on one row after another when the page opens.
		const on = rows.map((one, i) =>
			i === 0 || isStill ? one : one * Math.min(1, Math.max(0, clock * 2.6 - i * 0.45)),
		);
		gl.uniform1fv(
			power,
			on.map((one, i) => one * (scales[i] ?? 1)),
		);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};
	const frame = (now: number) => {
		requestAnimationFrame(frame);
		if (scrollY > hero.offsetHeight) return;
		const time = Math.min(LONGEST_FRAME, (now - last) / 1000);
		last = now;
		clock += time;
		const goal = Math.min(1, loudness());
		loud += (goal - loud) * (1 - Math.exp(-time * (goal > loud ? FOLLOW_UP : FOLLOW_DOWN)));
		// With less motion asked for, the bulbs keep a steady light and do not follow the voice.
		if (!isStill || clock < 1) paint();
	};
	paint();
	onTurn = () =>
		void load().then(paint, (error: unknown) => console.warn("No picture for this shape", error));
	onTurn = () =>
		void load().then(paint, (error: unknown) => console.warn("No picture for this shape", error));
	hero.classList.add("lit");
	requestAnimationFrame(frame);
}
