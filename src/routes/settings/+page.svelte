<script lang="ts">
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { BackupError, parseBackup, type Backup } from '#lib/store/backup.ts';
	import { exportBackup, importBackup } from '#lib/store/progress.ts';
	import Icon from '#lib/ui/Icon.svelte';

	// Raw: a deep $state proxy cannot be stored in IndexedDB (structured clone).
	let pending = $state.raw<Backup | null>(null);
	let message = $state('');
	let fileInput = $state<HTMLInputElement>();

	async function download() {
		const backup = await exportBackup();
		const blob = new Blob([JSON.stringify(backup, null, '	')], { type: 'application/json' });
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
	<p class="muted">{t('settings.placeholder')}</p>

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
