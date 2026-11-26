import type { Deck } from './types';

export const RANDOM_MIX_ID = 'random-mix';

/** Every word in the decks, each once (first spelling wins). */
function allWords(decks: readonly Deck[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const deck of decks) {
    for (const w of deck.words) {
      const key = w.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(w);
    }
  }
  return out;
}

/** Words from every deck, each card from a random category. */
export function randomMix(decks: readonly Deck[]): Deck {
  return {
    id: RANDOM_MIX_ID,
    name: 'Random Mix',
    emoji: '🎲',
    colors: ['#FF8AD8', '#6A1BB9'],
    panel: '#4A148C',
    ink: '#FFFFFF',
    blurb:
      `Words from all ${decks.length} decks, shuffled together. Every card comes from a ` +
      'random category, shown at the bottom of the card, so your friends know where to start.',
    words: allWords(decks),
    members: [...decks],
  };
}

/** A round dealt from the decks the player picked. */
export function pickedMix(decks: readonly Deck[]): Deck {
  const names = decks.map((d) => d.name);
  return {
    id: 'mix:' + decks.map((d) => d.id).join('+'),
    name: decks.length === 2 ? names.join(' + ') : `${decks.length} Deck Mix`,
    emoji: '🔀',
    colors: ['#FFD54F', '#F4511E'],
    panel: '#BF360C',
    ink: '#FFFFFF',
    blurb:
      `Words from ${names.join(', ')}, shuffled together. ` +
      'Each card shows which deck it came from at the bottom.',
    words: allWords(decks),
    members: [...decks],
  };
}
