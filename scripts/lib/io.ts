/** Paths and file helpers shared by the content scripts. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { z } from 'zod';

export const ROOT = resolve(import.meta.dirname, '../..');
export const CONTENT = join(ROOT, 'content');
export const SOURCES_DIR = join(CONTENT, 'sources');
export const SOURCES_JSON = join(SOURCES_DIR, 'sources.json');
export const WORKS_DIR = join(CONTENT, 'works');
export const CATALOGS_DIR = join(CONTENT, 'catalogs');
/** Ingest output. Generated, reproducible from committed sources, so not committed. */
export const INGESTED_DIR = join(CONTENT, 'ingested');
export const EXCERPTS_DIR = join(CONTENT, 'excerpts');
export const OPEN_QUESTIONS = join(CONTENT, 'OPEN_QUESTIONS.md');
export const PIPELINE_REPORT = join(CONTENT, 'PIPELINE_REPORT.md');
/** What the app ships: works and excerpts that passed validation. */
export const MANIFEST = join(CONTENT, 'manifest.json');

export function sha256(data: Uint8Array): string {
	return createHash('sha256').update(data).digest('hex');
}

export async function readJson<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
	const raw: unknown = JSON.parse(await readFile(path, 'utf8'));
	const result = schema.safeParse(raw);
	if (!result.success) {
		const { prettifyError } = await import('zod');
		throw new Error(`${path}\n${prettifyError(result.error)}`);
	}
	return result.data;
}

/** Stable JSON: tabs, trailing newline, so diffs stay small and output is deterministic. */
export async function writeJson(path: string, data: unknown): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, `${JSON.stringify(data, null, '\t')}\n`);
}

export async function writeText(path: string, text: string): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text.endsWith('\n') ? text : `${text}\n`);
}

/** Round to 1/1000 of a beat so JSON stays compact and float noise does not leak into output. */
export const round = (x: number, digits = 3) => Number(x.toFixed(digits));

/** Polite fetch for public sources: one request at a time, identifies the tool, no personal data. */
export async function download(url: string): Promise<Uint8Array> {
	const res = await fetch(url, { headers: { 'user-agent': 'incipit-content-pipeline/0.1' } });
	if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
	return new Uint8Array(await res.arrayBuffer());
}
