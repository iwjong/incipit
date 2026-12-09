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

	'today.title': 'Today',
	'today.start': 'Start session · {count} cards',
	'today.dueLabel': 'Due for review',
	'today.streakLabel': 'Streak',
	'today.newLabel': '{count} new works waiting',
	'today.mapPreview': 'Catalog progress',
	'today.mapSoon': 'The catalog map arrives in milestone M5.',

	'play.title': 'Session',
	'play.progress': 'Card {n} of {total}',
	'play.close': 'End session',
	'play.preparing': 'Preparing your session',
	'play.play': 'Play excerpt',
	'play.stop': 'Stop',
	'play.loading': 'Loading sound',
	'play.loadError': 'This excerpt could not be loaded.',
	'play.roll': 'Notes of the excerpt, drawn as a piano roll',
	'play.listening': 'Listen',
	'play.playedOn': 'Played on {instrument}',
	'play.tapToStart': 'Tap to start listening',
	'play.tapToStartHint': 'Your browser needs one tap before it plays sound.',
	'play.next': 'Next card',
	'play.finish': 'See results',
	'play.swipeHint': 'Or swipe the card to the left.',
	'play.empty': 'There are no works to practise yet.',

	'answer.whichWork': 'Which work is this?',
	'answer.whichNumber': 'Which BWV number?',
	'answer.typeNumber': 'Or type the number for a bonus',
	'answer.typeLabel': 'BWV number',
	'answer.check': 'Check',
	'answer.whichMovement': 'Which movement?',

	'verdict.full': 'Right: work and number.',
	'verdict.fullTyped': 'Right: work and number, typed from memory.',
	'verdict.work': 'Right work. The number is BWV {number}.',
	'verdict.wrong': 'Not this time. You chose {chosen}.',
	'verdict.movementRight': 'Movement: right.',
	'verdict.movementWrong': 'Movement: this was {movement}.',

	'back.movement': 'Movement',
	'back.key': 'Key',
	'back.year': 'Year',
	'back.period': 'Period',
	'back.scoring': 'Scoring',
	'back.section': 'Catalog section',
	'back.excerpt': 'Excerpt',
	'back.measures': 'Bars {from} to {to}',
	'back.text': 'Text',
	'back.translationBy': 'Literal translation by Incipit',
	'back.whyItMatters': 'Why it matters',
	'back.listenFor': 'Listen for',
	'back.hearOpening': 'Hear the opening',

	'summary.title': 'Session complete',
	'summary.score': '{correct} of {total} works named',
	'summary.streak': 'Streak: {days} days',
	'summary.streakOne': 'Streak: 1 day',
	'summary.done': 'Done',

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
	'audio.error': 'Sound could not start.',
	'audio.retry': 'Try again',

	'map.title': 'Catalog map',
	'map.placeholder': 'The BWV map fills in as you learn. It arrives in milestone M5.',

	'library.title': 'Library',
	'library.placeholder': 'Browse every work and its excerpts. Arrives in milestone M5.',

	'settings.title': 'Settings',
	'settings.placeholder': 'Sound check, session size and credits arrive in milestone M5.',
	'settings.progress': 'Your progress',
	'settings.progressBody':
		'Progress is stored only on this device. Export it to a file to keep a copy or move it to another device.',
	'settings.export': 'Export progress',
	'settings.import': 'Import progress',
	'settings.importConfirm':
		'Replace the progress on this device with the file from {date}? It holds {works} works.',
	'settings.importReplace': 'Replace',
	'settings.importCancel': 'Cancel',
	'settings.imported': 'Progress imported.',
	'settings.importError': 'This file is not an Incipit progress file ({detail}).',
	'settings.about': 'About',
	'settings.aboutBody':
		'Excerpts are played by computer from public-domain and openly licensed editions. The content has not yet been reviewed by a musician.',

	'update.ready': 'A new version is ready.',
	'update.reload': 'Reload',
	'offline.ready': 'Ready to work offline.'
} as const;

export type MessageKey = keyof typeof en;
