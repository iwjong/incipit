/**
 * YIN fundamental-frequency estimate (de Cheveigné and Kawahara 2002). Used to check that a
 * sample file sounds at the pitch its name claims. Decodes with ffmpeg.
 */
import { execFileSync } from 'node:child_process';

export function yinMidi(file: string, sampleRate = 22050): number {
	const raw = execFileSync('ffmpeg', [
		'-v',
		'error',
		'-ss',
		'0.25',
		'-t',
		'0.5',
		'-i',
		file,
		'-ac',
		'1',
		'-ar',
		String(sampleRate),
		'-f',
		'f32le',
		'-'
	]);
	const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
	const window = Math.min(4096, Math.floor(x.length / 2));
	const maxLag = Math.min(window, Math.floor(sampleRate / 25));
	const cmnd = new Float64Array(maxLag).fill(1);
	let running = 0;
	for (let lag = 1; lag < maxLag; lag++) {
		let sum = 0;
		for (let i = 0; i < window; i++) {
			const v = x[i] - x[i + lag];
			sum += v * v;
		}
		running += sum;
		cmnd[lag] = (sum * lag) / (running || 1);
	}
	let pick = -1;
	for (let lag = 2; lag < maxLag - 1 && pick < 0; lag++)
		if (cmnd[lag] < 0.15 && cmnd[lag] < cmnd[lag + 1]) pick = lag;
	if (pick < 0) {
		pick = 2;
		for (let lag = 2; lag < maxLag; lag++) if (cmnd[lag] < cmnd[pick]) pick = lag;
	}
	return 69 + 12 * Math.log2(sampleRate / pick / 440);
}
