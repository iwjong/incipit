<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import { APP_NAME } from '#lib/config.ts';
	import type { InstrumentId } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import { BackupError, parseBackup, type Backup } from '#lib/store/backup.ts';
	import { exportBackup, importBackup } from '#lib/store/progress.ts';
	import { DEFAULT_SETTINGS, loadSettings, saveSetting } from '#lib/store/settings.ts';
	import Icon from '#lib/ui/Icon.svelte';

	// Raw: a deep $state proxy cannot be stored in IndexedDB (structured clone).
	let pending = $state.raw<Backup | null>(null);
	let message = $state('');
	let fileInput = $state<HTMLInputElement>();

	let cardsPerSession = $state(DEFAULT_SETTINGS.cardsPerSession);
	let maxNewPerSession = $state(DEFAULT_SETTINGS.maxNewPerSession);
	const CARD_CHOICES = [5, 10, 15, 20, 30];
	const NEW_CHOICES = [0, 1, 2, 3, 4, 5];

	function loadAll() {
		loadSettings().then(
			(s) => {
				cardsPerSession = s.cardsPerSession;
				maxNewPerSession = s.maxNewPerSession;
			},
			(error: unknown) => console.error(error)
		);
	}
	onMount(loadAll);

	const choices = (list: number[], current: number) =>
		list.includes(current) ? list : [...list, current].sort((a, b) => a - b);

	// Sound check: one test tone per instrument, never notes from a work.
	const instrumentIds = Object.keys(INSTRUMENTS) as InstrumentId[];
	let checking = $state<InstrumentId | null>(null);
	let soundError = $state(false);

	async function check(id: InstrumentId) {
		checking = id;
		soundError = false;
		try {
			await engine.soundCheck(id);
		} catch (error) {
			console.error(error);
			soundError = true;
		}
	}

	async function download() {
		const backup = await exportBackup();
		const blob = new Blob([JSON.stringify(backup, null, '\t')], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `incipit-progress-${backup.exportedAt.slice(0, 10)}.json`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	async function choose(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		message = '';
		try {
			pending = parseBackup(await file.text());
		} catch (error) {
			pending = null;
			const detail = error instanceof BackupError ? error.message : 'read';
			message = t('settings.importError', { detail });
		}
	}

	async function replace() {
		if (!pending) return;
		try {
			await importBackup(pending);
			message = t('settings.imported');
			loadAll();
		} catch (error) {
			console.error(error);
			message = t('settings.importError', { detail: 'save' });
		}
		pending = null;
	}
</script>

<svelte:head>
	<title>{t('settings.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="back" href={resolve('/')}>
		<Icon name="arrow-left" size={20} />
		{t('nav.today')}
	</a>
	<h1 class="page-title">{t('settings.title')}</h1>

	<section class="stack" aria-labelledby="sound-title">
		<h2 id="sound-title">{t('settings.sound')}</h2>
		<p class="muted">{t('settings.soundBody')}</p>
		<ul class="rows" role="list">
			{#each instrumentIds as id (id)}
				<li class="row">
					<span>{t(INSTRUMENTS[id].label)}</span>
					<button
						type="button"
						class="btn"
						aria-label={t('settings.testInstrument', { instrument: t(INSTRUMENTS[id].label) })}
						onclick={() => check(id)}
					>
						{checking === id && engine.state === 'loading'
							? t('play.loading')
							: checking === id && engine.state === 'playing'
								? t('settings.playing')
								: t('settings.test')}
					</button>
				</li>
			{/each}
		</ul>
		{#if soundError}<p role="alert" class="small">{t('audio.error')}</p>{/if}
	</section>

	<section class="stack" aria-labelledby="session-title">
		<h2 id="session-title">{t('settings.session')}</h2>
		<ul class="rows" role="list">
			<li class="row">
				<label for="cards">{t('settings.cardsPerSession')}</label>
				<select
					id="cards"
					bind:value={cardsPerSession}
					onchange={() => saveSetting('cardsPerSession', cardsPerSession)}
				>
					{#each choices(CARD_CHOICES, cardsPerSession) as n (n)}<option value={n}>
							{n}
						</option>{/each}
				</select>
			</li>
			<li class="row">
				<label for="new">{t('settings.newPerSession')}</label>
				<select
					id="new"
					bind:value={maxNewPerSession}
					onchange={() => saveSetting('maxNewPerSession', maxNewPerSession)}
				>
					{#each choices(NEW_CHOICES, maxNewPerSession) as n (n)}<option value={n}>
							{n}
						</option>{/each}
				</select>
			</li>
		</ul>
	</section>

	<section class="stack" aria-labelledby="progress-title">
		<h2 id="progress-title">{t('settings.progress')}</h2>
		<p class="muted">{t('settings.progressBody')}</p>
		<div class="actions">
			<button type="button" class="btn" onclick={download}>{t('settings.export')}</button>
			<button type="button" class="btn" onclick={() => fileInput?.click()}>
				{t('settings.import')}
			</button>
			<input
				bind:this={fileInput}
				type="file"
				accept="application/json,.json"
				class="visually-hidden"
				tabindex="-1"
				aria-hidden="true"
				onchange={choose}
			/>
		</div>
		{#if pending}
			<div class="confirm" role="alertdialog" aria-labelledby="confirm-text">
				<p id="confirm-text">
					{t('settings.importConfirm', {
						date: pending.exportedAt.slice(0, 10),
						works: pending.progress.length
					})}
				</p>
				<div class="actions">
					<button type="button" class="btn danger" onclick={replace}>
						{t('settings.importReplace')}
					</button>
					<button type="button" class="btn" onclick={() => (pending = null)}>
						{t('settings.importCancel')}
					</button>
				</div>
			</div>
		{/if}
		<p role="status" class="small">{message}</p>
	</section>

	<section class="stack" aria-labelledby="about-title">
		<h2 id="about-title">{t('settings.about')}</h2>
		<p>{t('settings.aboutBody')}</p>
		<p class="muted">{t('settings.aboutPrivacy')}</p>
		<a class="link-row" href={resolve('/settings/credits')}>
			{t('settings.credits')}
			<Icon name="caret-right" size={16} />
		</a>
	</section>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	section {
		margin-top: var(--space-6);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--line);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: 56px;
		border-bottom: 1px solid var(--line);
	}

	select {
		min-height: var(--tap);
		min-width: 5rem;
		padding: 0 var(--space-3);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: max(16px, var(--text-base));
	}

	.link-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 56px;
		border-block: 1px solid var(--line);
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.btn {
		min-height: var(--tap);
		padding: 0 var(--space-5);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.btn.danger {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--on-accent);
	}

	.confirm {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border-radius: var(--radius-surface);
		background: var(--surface);
		box-shadow: var(--shadow-1);
	}

	.confirm p {
		margin: 0;
	}

	.small {
		font-size: var(--text-sm);
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		justify-self: start;
		min-height: var(--tap);
		margin-left: calc(var(--space-2) * -1);
		padding: 0 var(--space-2);
		color: var(--text-muted);
		text-decoration: none;
	}
</style>
