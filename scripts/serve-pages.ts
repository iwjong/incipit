/**
 * Serve build/ the way GitHub Pages does, so e2e and offline tests match production:
 *  - the site lives under BASE_PATH (e.g. /incipit), like a project site
 *  - /map serves map.html, /dir/ serves dir/index.html
 *  - a direct request for /404.html returns 200 (so the service worker can precache it)
 *  - any unknown path returns 404.html with status 404 (the SPA fallback)
 *
 * Usage: BASE_PATH=/incipit node scripts/serve-pages.ts [port]
 * No dependencies; not for production use.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../build');
const base = process.env.BASE_PATH ?? '';
const port = Number(process.argv[2] ?? 4173);

const types: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.webmanifest': 'application/manifest+json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.txt': 'text/plain; charset=utf-8',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg',
	'.m4a': 'audio/mp4'
};

async function isFile(path: string): Promise<boolean> {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
}

async function locate(pathname: string): Promise<string | null> {
	const safe = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
	const target = join(root, safe);
	if (!target.startsWith(root)) return null;
	const candidates = pathname.endsWith('/')
		? [join(target, 'index.html')]
		: [target, `${target}.html`, join(target, 'index.html')];
	for (const candidate of candidates) if (await isFile(candidate)) return candidate;
	return null;
}

createServer((req, res) => {
	void (async () => {
		const url = new URL(req.url ?? '/', 'http://localhost');
		let status = 200;
		let file: string | null = null;
		if (url.pathname === base) {
			res.writeHead(301, { location: `${base}/` }).end();
			return;
		}
		if (url.pathname.startsWith(`${base}/`)) file = await locate(url.pathname.slice(base.length));
		if (!file) {
			status = 404;
			file = join(root, '404.html');
		}
		const body = await readFile(file);
		res.writeHead(status, {
			'content-type': types[extname(file)] ?? 'application/octet-stream',
			'cache-control': 'no-cache'
		});
		res.end(body);
	})().catch((error: unknown) => {
		console.error(error);
		res.writeHead(500).end();
	});
}).listen(port, () => {
	console.log(`Serving build/ like GitHub Pages at http://localhost:${port}${base}/`);
});
