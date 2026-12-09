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

	const checkStatus = $derived.by(() => {
		if (!checking) return '';
		const instrument = t(INSTRUMENTS[checking].label);
		if (engine.state === 'loading') return t('settings.loading', { instrument });
		if (engine.state === 'playing') return t('settings.playing', { instrument });
		return '';
	});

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
	<a class="back-link" href={resolve('/')}>
		<Icon name="arrow-left" size={20} />
		{t('nav.today')}
	</a>
	<h1 class="display">{t('settings.title')}</h1>

	<section class="section" aria-labelledby="sound-title">
		<h2 id="sound-title">{t('settings.sound')}</h2>
		<p class="muted">{t('settings.soundBody')}</p>
		<ul class="rows" role="list">
			{#each instrumentIds as id (id)}
				{@const state = checking === id ? engine.state : 'idle'}
				<li class="row">
					<span class="instrument">
						<Icon instrument={id} />
						<span>{t(INSTRUMENTS[id].label)}</span>
					</span>
					<!-- One fixed size in every state: only the icon changes. -->
					<button
						type="button"
						class="btn-icon outlined test"
						class:playing={state === 'playing'}
						aria-label={t('settings.testInstrument', { instrument: t(INSTRUMENTS[id].label) })}
						aria-busy={state === 'loading'}
						onclick={() => check(id)}
					>
						{#if state === 'loading'}
							<span class="spin"><Icon name="circle-notch" size={20} /></span>
						{:else}
							<Icon name={state === 'playing' ? 'speaker-high-fill' : 'speaker-high'} size={20} />
						{/if}
					</button>
				</li>
			{/each}
		</ul>
		<p class="visually-hidden" role="status">{checkStatus}</p>
		{#if soundError}<p role="alert" class="small">{t('audio.error')}</p>{/if}
	</section>

	<section class="section" aria-labelledby="session-title">
		<h2 id="session-title">{t('settings.session')}</h2>
		<ul class="rows" role="list">
			<li class="row">
				<label for="cards">{t('settings.cardsPerSession')}</label>
				<select
					class="field"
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
					class="field"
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

	<section class="section" aria-labelledby="progress-title">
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
			<div class="confirm surface" role="alertdialog" aria-labelledby="confirm-text">
				<p id="confirm-text">
					{t('settings.importConfirm', {
						date: pending.exportedAt.slice(0, 10),
						works: pending.progress.length
					})}
				</p>
				<div class="actions">
					<button type="button" class="btn btn-danger" onclick={replace}>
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

	<section class="section" aria-labelledby="about-title">
		<h2 id="about-title">{t('settings.about')}</h2>
		<div class="maker">
			<p class="maker-name">{t('settings.maker')}</p>
			<p>{t('settings.makerBody')}</p>
		</div>
		<p class="muted small">{t('settings.aboutBody')}</p>
		<p class="muted small">{t('settings.aboutPrivacy')}</p>
		<a class="row link-row" href={resolve('/settings/credits')}>
			{t('settings.credits')}
			<Icon name="caret-right" size={16} />
		</a>
	</section>
</main>

<style>
	.instrument {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		padding: var(--space-2) 0;
		line-height: var(--leading-tight);
	}

	.test.playing {
		background: var(--text);
		color: var(--bg);
	}

	.spin {
		display: grid;
		animation: spin 0.9s linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.spin {
			animation: none;
		}
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}

	select.field {
		width: auto;
		min-width: 5rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.confirm {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
	}

	.maker {
		display: grid;
		gap: var(--space-2);
		max-width: 60ch;
		margin-bottom: var(--space-2);
	}

	.maker-name {
		font-size: var(--text-xl);
		font-weight: var(--weight-medium);
		line-height: var(--leading-tight);
		letter-spacing: var(--tracking-heading);
	}

	.link-row {
		border-top: 1px solid var(--line);
		font-weight: var(--weight-medium);
	}
</style>
