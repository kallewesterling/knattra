// Everything the toy can say, in one place. The scenes, the recording page and tools/make-audio
// all read it. An id is also a file name: assets/audio/<id>.ogg, or the parent's own recording.

export const SCENES = {
  hagen: { name: 'Hagen', about: 'Åtta djur på en äng' },
  havet: { name: 'Havet', about: 'Djuren under vattnet' },
  vagen: { name: 'Vägen', about: 'Bilar, tåg och traktor' },
  speldosan: { name: 'Speldosan', about: 'Klockor och kända visor' },
  ord: { name: 'Ord', about: 'En bild och ett ord för varje bokstav' },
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

/** By key position on a Swedish keyboard, whatever is printed on the keys. */
export const WORDS: Record<string, Word> = {
  KeyA: w('A', 'apa', 'apa', 'En'), KeyB: w('B', 'boll', 'boll', 'En'), KeyC: w('C', 'cykel', 'cykel', 'En'),
  KeyD: w('D', 'docka', 'docka', 'En'), KeyE: w('E', 'elefant', 'elefant', 'En'), KeyF: w('F', 'fisk', 'fisk', 'En'),
  KeyG: w('G', 'gris', 'gris', 'En'), KeyH: w('H', 'hund', 'hund', 'En'), KeyI: w('I', 'igelkott', 'igelkott', 'En'),
  KeyJ: w('J', 'jordgubbe', 'jordgubbe', 'En'), KeyK: w('K', 'katt', 'katt', 'En'), KeyL: w('L', 'lampa', 'lampa', 'En'),
  KeyM: w('M', 'mane', 'måne', 'En'), KeyN: w('N', 'nalle', 'nalle', 'En'), KeyO: w('O', 'orm', 'orm', 'En'),
  KeyP: w('P', 'paron', 'päron', 'Ett'), KeyR: w('R', 'rav', 'räv', 'En'), KeyS: w('S', 'sol', 'sol', 'En'),
  KeyT: w('T', 'tag', 'tåg', 'Ett'), KeyU: w('U', 'uggla', 'uggla', 'En'), KeyV: w('V', 'vante', 'vante', 'En'),
  KeyY: w('Y', 'yoghurt', 'yoghurt', 'En'), KeyZ: w('Z', 'zebra', 'zebra', 'En'),
  BracketLeft: w('Å', 'asna', 'åsna', 'En'), Quote: w('Ä', 'apple', 'äpple', 'Ett'), Semicolon: w('Ö', 'ora', 'öra', 'Ett'),
};
/** No good early word starts with these, so they bring a balloon and their name. */
export const BARE: Record<string, { letter: string; name: string }> = {
  KeyQ: { letter: 'Q', name: 'Ku' }, KeyW: { letter: 'W', name: 'Dubbel-ve' }, KeyX: { letter: 'X', name: 'Äcks' },
};
export const NUMBERS = ['Ett', 'Två', 'Tre', 'Fyra', 'Fem', 'Sex', 'Sju', 'Åtta', 'Nio'];

export interface Line { id: string; text: string }

/** Every line of speech, in the order the recording page goes through them. */
export const LINES: Line[] = [
  ...Object.values(CAST).flat().flatMap((one) => [
    { id: `say-${one.id}`, text: one.say }, { id: `more-${one.id}`, text: one.more },
  ]),
  ...Object.values(WORDS).map(({ id, word, sentence }) => ({
    id, text: `${word[0]!.toUpperCase()}${word.slice(1)}. ${sentence}`,
  })),
  ...Object.values(BARE).map(({ letter, name }) => ({ id: `namn-${letter.toLowerCase()}`, text: `${name}.` })),
  ...NUMBERS.map((name, i) => ({ id: `tal-${i + 1}`, text: `${name}!` })),
];
/** Speech engines are poor at a letter's sound on its own, so only a parent records these. */
export const LETTER_SOUNDS: Line[] = Object.values(WORDS).map(({ letter, id, word }) => ({
  id: `bokstav-${id.slice(4)}`, text: `Bara ljudet för ${letter}, som i ${word}`,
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
