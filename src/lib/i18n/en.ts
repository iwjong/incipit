/**
 * English UI strings. Every visible string in the app comes from here.
 * Placeholders use {name} and are filled by t().
 */
export const en = {
	'app.tagline': "Learn Bach's works by ear, with their BWV numbers.",

	'nav.label': 'Main',
	'nav.today': 'Today',
	'nav.map': 'Map',
	'nav.library': 'Library',
	'nav.settings': 'Settings',
	'nav.back': 'Back',

	'today.title': 'Today',
	'today.start': 'Start session · {count} cards',
	'today.dueLabel': 'Due for review',
	'today.streakLabel': 'Streak',
	'today.mapPreview': 'Catalog progress',
	'today.empty': 'No works yet. Content arrives with the pipeline milestone.',

	'play.title': 'Session',
	'play.placeholder':
		'The listening session arrives in milestone M4. Until then this screen previews the audio engine on every excerpt.',
	'play.position': 'Excerpt {n} of {total}',
	'play.previous': 'Previous excerpt',
	'play.next': 'Next excerpt',
	'play.play': 'Play excerpt',
	'play.stop': 'Stop',
	'play.loading': 'Loading sound',
	'play.roll': 'Notes of the excerpt, drawn as a piano roll',
	'play.playedOn': 'Played on {instrument}',
	'play.loadError': 'This excerpt could not be loaded.',

	'voice.group': 'Voices',
	'voice.name': 'Voice {n}',
	'voice.on': 'On',
	'voice.solo': 'Solo',
	'voice.mute': 'Mute',

	'instrument.harpsichord': 'Harpsichord',
	'instrument.organ': 'Organ',
	'instrument.piano': 'Piano',
	'instrument.violin': 'Violin',
	'instrument.cello': 'Cello',
	'instrument.flute': 'Flute',
	'instrument.voice': 'Voice part, played on organ as a substitute',

	'audio.paused': 'Sound is paused.',
	'audio.resume': 'Resume',
	'audio.iosTip': 'No sound? Turn off silent mode.',
	'audio.dismiss': 'Got it',
	'audio.error': 'Sound could not start. Tap play to try again.',

	'map.title': 'Catalog map',
	'map.placeholder': 'The BWV map fills in as you learn. It arrives in milestone M5.',

	'library.title': 'Library',
	'library.placeholder': 'Browse every work and its excerpts. Arrives in milestone M5.',

	'settings.title': 'Settings',
	'settings.placeholder':
		'Sound check, session size, progress export and credits arrive in milestone M5.',
	'settings.about': 'About',
	'settings.aboutBody':
		'Excerpts are played by computer from public-domain and openly licensed editions. The content has not yet been reviewed by a musician.',

	'update.ready': 'A new version is ready.',
	'update.reload': 'Reload',
	'offline.ready': 'Ready to work offline.'
} as const;

export type MessageKey = keyof typeof en;
