/**
 * Minimal ZIP reader (stored and deflate entries) so archives from a source can be read
 * without a dependency. Reads the central directory, as the format requires.
 */
import { inflateRawSync } from 'node:zlib';

export function listZip(buf: Uint8Array): Map<string, Uint8Array> {
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	let eocd = -1;
	for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
		if (view.getUint32(i, true) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd < 0) throw new Error('Not a ZIP file (no end of central directory)');
	const count = view.getUint16(eocd + 10, true);
	let p = view.getUint32(eocd + 16, true);
	const out = new Map<string, Uint8Array>();
	const decoder = new TextDecoder();
	for (let i = 0; i < count; i++) {
		if (view.getUint32(p, true) !== 0x02014b50) throw new Error('Bad central directory entry');
		const method = view.getUint16(p + 10, true);
		const compressed = view.getUint32(p + 20, true);
		const nameLen = view.getUint16(p + 28, true);
		const extraLen = view.getUint16(p + 30, true);
		const commentLen = view.getUint16(p + 32, true);
		const local = view.getUint32(p + 42, true);
		const name = decoder.decode(buf.subarray(p + 46, p + 46 + nameLen));
		p += 46 + nameLen + extraLen + commentLen;
		if (name.endsWith('/')) continue;
		const dataStart =
			local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
		const data = buf.subarray(dataStart, dataStart + compressed);
		if (method === 0) out.set(name, data);
		else if (method === 8) out.set(name, new Uint8Array(inflateRawSync(data)));
		else throw new Error(`Unsupported ZIP method ${method} for ${name}`);
	}
	return out;
}
