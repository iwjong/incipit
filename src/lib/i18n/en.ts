/**
 * English UI strings. Every visible string in the app comes from here.
 * Placeholders use {name} and are filled by t().
 */
export const en = {
	'app.tagline': 'Learn Bach’s works by ear, with their BWV numbers.',

	'nav.label': 'Main',
	'nav.today': 'Today',
	'nav.bwv': 'BWV',
	'nav.library': 'Library',
	'nav.settings': 'Settings',

	'theme.toLight': 'Switch to light mode',
	'theme.toDark': 'Switch to dark mode',

	'today.title': 'Today',
	'today.start': 'Start session · {count} cards',
	'today.dueLabel': 'Due for review',
	'today.streakLabel': 'Streak',
	'today.newLabel': '{count} new works waiting',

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
	'play.tapToStart': 'Tap to start listening',
	'play.tapToStartHint': 'Your browser needs one tap before it plays sound.',
	'play.next': 'Next card',
	'play.finish': 'See results',
	'play.swipeHint': 'Or swipe the card to the left.',
	'play.empty': 'There are no works to practise yet.',

	'answer.whichWork': 'Which work is this?',

	'verdict.fullTitle': 'Correct',
	'verdict.wrongTitle': 'Wrong',
	'verdict.youChose': 'You chose',
	'verdict.answer': 'Right answer',
	'verdict.heard': 'You heard',
	'verdict.hearChoice': 'Hear your choice',
	'verdict.hearAnswer': 'Hear the right answer',
	'verdict.hearAgain': 'Hear it again',
	'verdict.keys': 'Your choice is in {chosen}. This work is in {right}.',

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

	'map.range': 'BWV {from} to {to}',
	'map.rangeSeries': 'BWV {series} {from} to {to}',
	'map.counts': '{learned} of {total} learned',
	'map.level0': 'Not heard yet',
	'map.level1': 'Heard',
	'map.level2': 'Learned',
	'map.level3': 'Mastered',
	'map.summary':
		'Catalog progress: {heard} heard, {learned} learned, {mastered} mastered, of {total} works',

	'numbers.title': 'BWV',
	'numbers.portrait': 'Portrait of Johann Sebastian Bach',
	'numbers.intro':
		'The Bach-Werke-Verzeichnis (BWV) numbers Bach’s works by kind of music, not by date. Cantatas come first, then the other vocal works, then organ, keyboard, chamber and orchestral music. So a number tells you what kind of piece to expect.',
	'numbers.start': 'Test yourself',
	'numbers.guide': 'The groups',
	'numbers.single': 'BWV {number}',
	'numbers.question': 'Where does BWV {number} belong?',
	'numbers.right': 'Correct',
	'numbers.wrong': 'Wrong',
	'numbers.youChose': 'You chose {name}.',
	'numbers.answer': 'BWV {number} belongs to {name}.',
	'numbers.score': '{right} of {total} right',
	'numbers.next': 'Next question',
	'numbers.back': 'Back to the groups',

	'library.title': 'Library',
	'library.search': 'Search by title or number',
	'library.section': 'Section',
	'library.key': 'Key',
	'library.all': 'All',
	'library.count': '{count} works',
	'library.none': 'No works match.',
	'library.excerpts': 'Excerpts',
	'library.difficulty': 'Level {n}',
	'library.sources': 'Sources',
	'library.sourceLine': '{origin}, edited by {editor}, {license}.',
	'library.edition': 'Edition: {edition}.',
	'library.editorUnknown': 'an unnamed editor',
	'library.facts': 'Facts from',

	'role.opening': 'Opening',
	'role.fugueEntry': 'Fugue entry',
	'role.theme': 'Theme returns',
	'role.sectionStart': 'Section start',
	'role.climax': 'Climax',
	'role.other': 'Passage',

	'settings.title': 'Settings',
	'settings.sound': 'Sound check',
	'settings.soundBody':
		'Play a test tone on each instrument. The first tap loads its samples, so it can take a moment.',
	'settings.testInstrument': 'Test {instrument}',
	'settings.playing': 'Playing {instrument}',
	'settings.loading': 'Loading {instrument}',
	'settings.session': 'Sessions',
	'settings.cardsPerSession': 'Cards per session',
	'settings.newPerSession': 'New works per session',
	'settings.credits': 'Credits and licenses',
	'settings.aboutPrivacy':
		'Incipit is free and has no accounts, ads, tracking or analytics. Your progress never leaves this device unless you export it.',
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
	'settings.maker': 'Made by iwjong',
	'settings.makerBody':
		'I am an interaction designer, and classical music is my hobby. Bach is the composer I come back to most. I built Incipit as a quiz that makes his BWV numbers easier to remember.',
	'settings.aboutBody':
		'Excerpts are played by computer from public-domain and openly licensed editions. The content has not yet been reviewed by a musician.',

	'credits.title': 'Credits and licenses',
	'credits.licenses': 'Licenses',
	'credits.code': 'App code: MIT License.',
	'credits.data':
		'Excerpt note data is made from the score sources below. Because some of them are CC BY-SA, the excerpt data is published under CC BY-SA.',
	'credits.samplesLicense': 'Instrument samples: CC0 (public domain dedication).',
	'credits.writing':
		'Descriptions and translations in the app are original writing. Facts name their sources on each work page.',
	'credits.scores': 'Scores',
	'credits.scoresBody':
		'Every excerpt is read from these LilyPond editions by the Mutopia Project and its volunteer editors.',
	'credits.samples': 'Instrument samples',
	'credits.commit': 'source at {commit}',
	'credits.software': 'Software',

	'update.ready': 'A new version is ready.',
	'update.reload': 'Reload',
	'offline.ready': 'Ready to work offline.'
} as const;

export type MessageKey = keyof typeof en;
