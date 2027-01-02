/** Strands of hair that hang across the top of the page. They drift slowly, and ripple with whoever is speaking. */
const MAX_DOTS = 1.5;
const LONGEST_FRAME = 0.05;
const [UP, DOWN] = [16, 4];

const CORNERS = "attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }";
const STRANDS = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform float loud;

float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float grain(float x) { float i = floor(x); return mix(hash(i), hash(i + 1.0), smoothstep(0.0, 1.0, fract(x))); }

void main() {
	vec2 p = gl_FragCoord.xy / size;
	float wide = size.x / size.y;
	float x = p.x * mix(1.0, wide, 0.55);
	// The lock of hair falls from the top right and sweeps to the left.
	// It sways and comes back, so the light never wanders behind the words.
	float sway = sin(time * 0.22);
	float y = p.y + 0.34 * sin(x * 1.55 - 0.5 + sway * 0.22) + 0.10 * sin(x * 3.3 + 0.7 + sin(time * 0.31) * 0.5 + p.y * 2.0);
	y += loud * 0.030 * sin(x * 21.0 - time * 11.0) * sin(x * 4.0 + 1.0);
	float bend = y * 6.4 + 0.9 * sin(x * 1.2 + y * 2.6 - 0.3 - sway * 0.25);
	float fold = 0.5 + 0.5 * sin(bend);
	float fine = grain(y * 210.0 + sin(x * 2.0) * 3.0) * 0.6 + grain(y * 520.0) * 0.4;
	float shine = pow(fold, 5.0) * (0.55 + 0.75 * fine);

	vec3 dark = vec3(0.155, 0.018, 0.085);
	vec3 wine = vec3(0.46, 0.035, 0.20);
	vec3 rose = vec3(0.90, 0.17, 0.33);
	vec3 glow = vec3(1.0, 0.70, 0.52);
	vec3 color = mix(dark, wine, smoothstep(0.05, 0.6, fold));
	color = mix(color, rose, smoothstep(0.45, 1.0, fold) * (0.55 + 0.45 * fine));
	color = mix(color, glow, clamp(shine * (0.62 + loud * 0.5), 0.0, 1.0));
	color *= 0.82 + 0.26 * fine;
	// Words stand on the left and the buttons at the bottom, so the light stays at the top right.
	float calm = smoothstep(0.15, 0.95, p.x * 0.85 + p.y * 0.35);
	calm *= mix(1.0, 0.5, smoothstep(0.86, 1.0, p.y));
	calm = mix(0.20, 1.0, calm) * mix(0.35, 1.0, smoothstep(0.0, 0.42, p.y));
	gl_FragColor = vec4(mix(dark, color, calm), 1.0);
}`;

function build(gl: WebGLRenderingContext): WebGLProgram | undefined {
	const program = gl.createProgram();
	for (const [kind, text] of [
		[gl.VERTEX_SHADER, CORNERS],
		[gl.FRAGMENT_SHADER, STRANDS],
	] as const) {
		const shader = gl.createShader(kind);
		if (!shader) return undefined;
		gl.shaderSource(shader, text);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined;
}

/** Without WebGL the plain colours behind the canvas stay. */
export function openSilk(canvas: HTMLCanvasElement, loudness: () => number) {
	const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
	const program = gl ? build(gl) : undefined;
	if (!gl || !program) return;
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const corner = gl.getAttribLocation(program, "at");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
	const [size, time, loud] = ["size", "time", "loud"].map((name) =>
		gl.getUniformLocation(program, name),
	);
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	let [clock, last, level, request] = [4, 0, 0, 0];

	const paint = () => {
		gl.uniform2f(size ?? null, canvas.width, canvas.height);
		gl.uniform1f(time ?? null, clock);
		gl.uniform1f(loud ?? null, level);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};
	const frame = (now: number) => {
		request = requestAnimationFrame(frame);
		const step = Math.min(LONGEST_FRAME, (now - last) / 1000);
		last = now;
		clock += step;
		const goal = Math.min(1, loudness());
		level += (goal - level) * (1 - Math.exp(-step * (goal > level ? UP : DOWN)));
		paint();
	};
	new ResizeObserver(() => {
		const dots = Math.min(MAX_DOTS, devicePixelRatio);
		canvas.width = Math.round(canvas.clientWidth * dots);
		canvas.height = Math.round(canvas.clientHeight * dots);
		gl.viewport(0, 0, canvas.width, canvas.height);
		paint();
	}).observe(canvas);
	if (isStill) return;
	new IntersectionObserver(([entry]) => {
		cancelAnimationFrame(request);
		if (entry?.isIntersecting) request = requestAnimationFrame(frame);
	}).observe(canvas);
}
