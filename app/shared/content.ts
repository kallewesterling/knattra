// Everything the toy can say, in one place. The scenes, the recording page and tools/make-audio
// all read it. An id is also a file name: assets/audio/<id>.ogg, or the parent's own recording.

export const SCENES = {
  hagen: { name: 'Hagen', about: 'Åtta djur på en äng' },
  havet: { name: 'Havet', about: 'Djuren under vattnet' },
  vagen: { name: 'Vägen', about: 'Bilar, tåg och traktor' },
  speldosan: { name: 'Speldosan', about: 'Klockor och kända visor' },
  ord: { name: 'Ord', about: 'Bilder och ord för varje bokstav' },
} as const;
export type SceneName = keyof typeof SCENES;

export const SEASONS = { sommar: 'Sommar', host: 'Höst', vinter: 'Vinter' } as const;
export type Season = keyof typeof SEASONS;

/** One thing a zone of the keyboard belongs to: first four rows on the left, then on the right. */
export interface Character {
  id: string;
  /** Said after a single press. */
  say: string;
  /** Said when the same one is pressed again soon. */
  more: string;
}

const c = (id: string, say: string, more: string): Character => ({ id, say, more });

export const CAST: Record<'hagen' | 'havet' | 'vagen', Character[]> = {
  hagen: [
    c('tupp', 'Kuckeliku! En tupp.', 'Tuppen säger kuckeliku.'),
    c('katt', 'Mjau! En katt.', 'Katten säger mjau.'),
    c('far', 'Bää! Ett får.', 'Fåret säger bä.'),
    c('ko', 'Muuu! En ko.', 'Kon säger mu.'),
    c('anka', 'Kvack kvack! En anka.', 'Ankan säger kvack.'),
    c('hund', 'Vov vov! En hund.', 'Hunden säger vov.'),
    c('gris', 'Nöff nöff! En gris.', 'Grisen säger nöff.'),
    c('hast', 'Gnägg! En häst.', 'Hästen säger gnägg.'),
  ],
  havet: [
    c('val', 'En val!', 'Valen är stor.'),
    c('fisk', 'Blubb! En fisk.', 'Fisken simmar.'),
    c('skoldpadda', 'En sköldpadda.', 'Sköldpaddan simmar sakta.'),
    c('krabba', 'Klipp klapp! En krabba.', 'Krabban går på botten.'),
    c('delfin', 'En delfin!', 'Delfinen hoppar.'),
    c('manet', 'En manet.', 'Maneten guppar upp och ner.'),
    c('blackfisk', 'En bläckfisk.', 'Bläckfisken har många armar.'),
    c('sjostjarna', 'En sjöstjärna.', 'Sjöstjärnan vinkar.'),
  ],
  vagen: [
    c('flygplan', 'Ett flygplan!', 'Flygplanet flyger.'),
    c('tag', 'Tuff tuff! Ett tåg.', 'Tåget säger tuff tuff.'),
    c('buss', 'Tut tut! En buss.', 'Bussen säger tut.'),
    c('bil', 'Brum brum! En bil.', 'Bilen säger brum.'),
    c('ballong', 'En ballong!', 'Ballongen flyger högt.'),
    c('bat', 'Tuut! En båt.', 'Båten säger tuut.'),
    c('brandbil', 'Tatu tata! En brandbil.', 'Brandbilen säger tatu tata.'),
    c('traktor', 'Dunk dunk! En traktor.', 'Traktorn säger dunk dunk.'),
  ],
};

export interface Word { letter: string; id: string; word: string; sentence: string }
const w = (letter: string, id: string, word: string, article: string): Word =>
  ({ letter, id: `ord-${id}`, word, sentence: `${article} ${word}.` });

/** By key position on a Swedish keyboard, whatever is printed on the keys. Each press of a letter
    brings its next word. The first is the best known, and all of a letter's words start with the
    same sound: no giraff under G, no kyckling under K, no sköldpadda under S. */
export const WORDS: Record<string, Word[]> = {
  KeyA: [w('A', 'apa', 'apa', 'En'), w('A', 'anka', 'anka', 'En'), w('A', 'ananas', 'ananas', 'En')],
  KeyB: [w('B', 'boll', 'boll', 'En'), w('B', 'bil', 'bil', 'En'), w('B', 'banan', 'banan', 'En'), w('B', 'bat', 'båt', 'En')],
  KeyC: [w('C', 'cykel', 'cykel', 'En'), w('C', 'citron', 'citron', 'En')],
  KeyD: [w('D', 'docka', 'docka', 'En'), w('D', 'delfin', 'delfin', 'En'), w('D', 'dinosaurie', 'dinosaurie', 'En')],
  KeyE: [w('E', 'elefant', 'elefant', 'En'), w('E', 'ekorre', 'ekorre', 'En'), w('E', 'ekollon', 'ekollon', 'Ett')],
  KeyF: [w('F', 'fisk', 'fisk', 'En'), w('F', 'far', 'får', 'Ett'), w('F', 'fjaril', 'fjäril', 'En'), w('F', 'flygplan', 'flygplan', 'Ett')],
  KeyG: [w('G', 'gris', 'gris', 'En'), w('G', 'groda', 'groda', 'En'), w('G', 'gurka', 'gurka', 'En')],
  KeyH: [w('H', 'hund', 'hund', 'En'), w('H', 'hast', 'häst', 'En'), w('H', 'hus', 'hus', 'Ett')],
  KeyI: [w('I', 'igelkott', 'igelkott', 'En'), w('I', 'isbjorn', 'isbjörn', 'En'), w('I', 'igloo', 'igloo', 'En')],
  KeyJ: [w('J', 'jordgubbe', 'jordgubbe', 'En'), w('J', 'jacka', 'jacka', 'En'), w('J', 'julgran', 'julgran', 'En')],
  KeyK: [w('K', 'katt', 'katt', 'En'), w('K', 'ko', 'ko', 'En'), w('K', 'kanin', 'kanin', 'En'), w('K', 'krabba', 'krabba', 'En')],
  KeyL: [w('L', 'lampa', 'lampa', 'En'), w('L', 'lejon', 'lejon', 'Ett'), w('L', 'lastbil', 'lastbil', 'En')],
  KeyM: [w('M', 'mane', 'måne', 'En'), w('M', 'mus', 'mus', 'En'), w('M', 'morot', 'morot', 'En')],
  KeyN: [w('N', 'nalle', 'nalle', 'En'), w('N', 'nyckel', 'nyckel', 'En'), w('N', 'noshorning', 'noshörning', 'En')],
  KeyO: [w('O', 'orm', 'orm', 'En'), w('O', 'ost', 'ost', 'En')],
  KeyP: [w('P', 'paron', 'päron', 'Ett'), w('P', 'pingvin', 'pingvin', 'En'), w('P', 'paraply', 'paraply', 'Ett')],
  KeyR: [w('R', 'rav', 'räv', 'En'), w('R', 'raket', 'raket', 'En'), w('R', 'ros', 'ros', 'En')],
  KeyS: [w('S', 'sol', 'sol', 'En'), w('S', 'snigel', 'snigel', 'En'), w('S', 'snogubbe', 'snögubbe', 'En')],
  KeyT: [w('T', 'tag', 'tåg', 'Ett'), w('T', 'tupp', 'tupp', 'En'), w('T', 'traktor', 'traktor', 'En')],
  KeyU: [w('U', 'uggla', 'uggla', 'En'), w('U', 'ubat', 'ubåt', 'En')],
  KeyV: [w('V', 'vante', 'vante', 'En'), w('V', 'val', 'val', 'En'), w('V', 'vattenmelon', 'vattenmelon', 'En')],
  KeyX: [w('X', 'xylofon', 'xylofon', 'En')],
  KeyY: [w('Y', 'yoghurt', 'yoghurt', 'En')],
  KeyZ: [w('Z', 'zebra', 'zebra', 'En')],
  BracketLeft: [w('Å', 'asna', 'åsna', 'En'), w('Å', 'al', 'ål', 'En')],
  Quote: [w('Ä', 'apple', 'äpple', 'Ett'), w('Ä', 'agg', 'ägg', 'Ett'), w('Ä', 'alg', 'älg', 'En')],
  Semicolon: [w('Ö', 'ora', 'öra', 'Ett'), w('Ö', 'oga', 'öga', 'Ett'), w('Ö', 'odla', 'ödla', 'En')],
};
/** The letter's own sound, recorded by a parent. Named after the letter's first word. */
export const soundOf = (code: string): string => `bokstav-${WORDS[code]![0]!.id.slice(4)}`;
/** No good early word starts with these, so they bring a balloon and their name. */
export const BARE: Record<string, { letter: string; name: string }> = {
  KeyQ: { letter: 'Q', name: 'Ku' }, KeyW: { letter: 'W', name: 'Dubbel-ve' },
};
/** By digit, from 0. */
export const NUMBERS = ['Noll', 'Ett', 'Två', 'Tre', 'Fyra', 'Fem', 'Sex', 'Sju', 'Åtta', 'Nio'];

export interface Line { id: string; text: string }

/** Every line of speech, in the order the recording page goes through them. */
export const LINES: Line[] = [
  ...Object.values(CAST).flat().flatMap((one) => [
    { id: `say-${one.id}`, text: one.say }, { id: `more-${one.id}`, text: one.more },
  ]),
  ...Object.values(WORDS).flat().map(({ id, word, sentence }) => ({
    id, text: `${word[0]!.toUpperCase()}${word.slice(1)}. ${sentence}`,
  })),
  ...Object.values(BARE).map(({ letter, name }) => ({ id: `namn-${letter.toLowerCase()}`, text: `${name}.` })),
  ...NUMBERS.map((name, i) => ({ id: `tal-${i}`, text: `${name}!` })),
];
/** Speech engines are poor at a letter's sound on its own, so only a parent records these. */
export const LETTER_SOUNDS: Line[] = Object.entries(WORDS).map(([code, [first]]) => ({
  id: soundOf(code), text: `Bara ljudet för ${first!.letter}, som i ${first!.word}`,
}));

/** Real animal sounds. Until these files exist the app makes its own. */
export const SOUNDS: { id: string; prompt: string }[] = [
  { id: 'ljud-tupp', prompt: 'one friendly rooster crow, clean, close, no background' },
  { id: 'ljud-katt', prompt: 'one soft friendly cat meow, clean, close, no background' },
  { id: 'ljud-far', prompt: 'one gentle sheep baa, clean, close, no background' },
  { id: 'ljud-ko', prompt: 'one gentle cow moo, clean, close, no background' },
  { id: 'ljud-anka', prompt: 'two friendly duck quacks, clean, close, no background' },
  { id: 'ljud-hund', prompt: 'two small friendly dog barks, clean, close, no background' },
  { id: 'ljud-gris', prompt: 'two soft pig oinks, clean, close, no background' },
  { id: 'ljud-hast', prompt: 'one gentle horse whinny, clean, close, no background' },
];

/** The same world as drawn shapes, or as sewn wool filmed picture by picture. */
export const LOOKS = { animerad: 'Animerad', filt: 'Filt och tyg' } as const;
export type Look = keyof typeof LOOKS;

/** What can visit instead of the sun: clouds, rain, hail, thunder and, in winter, snowfall. */
export const WEATHERS = ['moln', 'regn', 'hagel', 'aska', 'sno'] as const;
export type WeatherName = (typeof WEATHERS)[number];
/** The adult's choice: weather that comes and goes, or one kind that stays. */
export const SKIES = {
  vaxlande: 'Växlande', sol: 'Sol', moln: 'Moln', regn: 'Regn', hagel: 'Hagel', aska: 'Åska', sno: 'Snö',
} as const satisfies Record<WeatherName | 'vaxlande' | 'sol', string>;
export type Sky = keyof typeof SKIES;
