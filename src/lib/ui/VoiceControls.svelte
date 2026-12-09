<script lang="ts">
	import type { VoiceMode } from '#lib/audio/schedule.ts';
	import type { MessageKey } from '#lib/i18n/en.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		count: number;
		modes: VoiceMode[];
		onchange: (modes: VoiceMode[]) => void;
	}
	let { count, modes, onchange }: Props = $props();

	const options: VoiceMode[] = ['on', 'solo', 'mute'];
	const labels = {
		on: 'voice.on',
		solo: 'voice.solo',
		mute: 'voice.mute'
	} as const satisfies Record<VoiceMode, MessageKey>;
	const uid = $props.id();

	function set(voice: number, mode: VoiceMode) {
		const next = Array.from({ length: count }, (_, i) => modes[i] ?? 'on');
		next[voice] = mode;
		onchange(next);
	}
</script>

<fieldset class="voices">
	<legend class="legend">{t('voice.group')}</legend>
	{#each { length: count }, v (v)}
		<div class="row" role="radiogroup" aria-labelledby="{uid}-v{v}">
			<span id="{uid}-v{v}" class="name">{t('voice.name', { n: v + 1 })}</span>
			<span class="segmented">
				{#each options as mode (mode)}
					<label class:checked={(modes[v] ?? 'on') === mode}>
						<input
							type="radio"
							name="{uid}-v{v}"
							value={mode}
							checked={(modes[v] ?? 'on') === mode}
							onchange={() => set(v, mode)}
						/>
						{t(labels[mode])}
					</label>
				{/each}
			</span>
		</div>
	{/each}
</fieldset>

<style>
	.voices {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.legend {
		margin-bottom: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.name {
		font-size: var(--text-sm);
	}

	.segmented {
		display: inline-flex;
		padding: 2px;
		border: 1px solid var(--line-control);
		border-radius: var(--radius-pill);
	}

	label {
		position: relative;
		display: grid;
		place-items: center;
		min-width: 56px;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
		cursor: pointer;
	}

	label.checked {
		background: var(--text);
		color: var(--bg);
	}

	input {
		position: absolute;
		inset: 0;
		opacity: 0;
		margin: 0;
		cursor: pointer;
	}

	label:has(input:focus-visible) {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
</style>
