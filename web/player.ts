/** Plays clips one after another, and stops at once when told to. */
export class Player {
	private readonly audio: AudioContext;
	private readonly loaded = new Map<string, Promise<AudioBuffer>>();
	private playing: Array<AudioBufferSourceNode> = [];
	private turn = 0;
	private readonly meter: AnalyserNode;
	private readonly wave: Float32Array<ArrayBuffer>;

	constructor(audio: AudioContext) {
		this.audio = audio;
		this.meter = new AnalyserNode(audio, { fftSize: 512 });
		this.meter.connect(audio.destination);
		this.wave = new Float32Array(this.meter.fftSize);
	}

	/** How loud the assistant is right now, from 0 to about 1. */
	get loudness(): number {
		if (!this.isPlaying) return 0;
		this.meter.getFloatTimeDomainData(this.wave);
		return Math.sqrt(this.wave.reduce((sum, one) => sum + one * one, 0) / this.wave.length) * 4;
	}

	get isPlaying(): boolean {
		return this.playing.length > 0;
	}

	private load(url: string): Promise<AudioBuffer> {
		const known = this.loaded.get(url);
		if (known) return known;
		const fresh = fetch(url)
			.then((response) => response.arrayBuffer())
			.then((bytes) => this.audio.decodeAudioData(bytes));
		fresh.catch(() => this.loaded.delete(url));
		this.loaded.set(url, fresh);
		return fresh;
	}

	/** True when every clip was heard to its end. */
	async play(urls: Array<string>): Promise<boolean> {
		this.stop();
		const { turn } = this;
		const clips = await Promise.all(urls.map((url) => this.load(url)));
		if (turn !== this.turn || clips.length === 0) return false;
		let at = this.audio.currentTime + 0.03;
		const { promise, resolve } = Promise.withResolvers<void>();
		this.playing = clips.map((clip) => {
			const source = new AudioBufferSourceNode(this.audio, { buffer: clip });
			source.connect(this.meter);
			source.start(at);
			at += clip.duration + 0.05;
			return source;
		});
		this.playing.at(-1)?.addEventListener("ended", () => resolve());
		await promise;
		if (turn !== this.turn) return false;
		this.playing = [];
		return true;
	}

	stop(): void {
		this.turn += 1;
		for (const source of this.playing) source.stop();
		this.playing = [];
	}
}
