// Run with: npm test  (Node's built-in test runner; types are stripped)
/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { builtInDecks } from '../src/game/decks.ts';
import { moreDecks } from '../src/game/moreDecks.ts';
import { TiltDetector, tiltPresets } from '../src/game/tilt.ts';
import { pickedMix, randomMix } from '../src/game/mix.ts';
import { dealMix, dealOrder, MIX_LIMIT, parseWords, shuffle, updateSeen } from '../src/game/words.ts';

// No smoothing, drift or dwell, so each sample maps directly to the result.
const detector = () => new TiltDetector({ smoothing: 1, dwell: 1, drift: 0 });

/** Feeds a sample for the phone pitched `deg` degrees (negative = screen down). */
const at = (d: TiltDetector, deg: number, g = 1) => {
  const r = (deg * Math.PI) / 180;
  return d.addSample(0, g * Math.cos(r), g * Math.sin(r));
};

test('ignores tilts until the phone has been upright', () => {
  const d = detector();
  assert.equal(at(d, -60), null);
  assert.equal(at(d, 0), null);
  assert.equal(at(d, -60), 'correct');
});

test('screen down is correct, screen up is pass', () => {
  const d = detector();
  at(d, 0);
  assert.equal(at(d, -45), 'correct');
  at(d, 5);
  assert.equal(at(d, 45), 'pass');
});

test('a held tilt fires only once', () => {
  const d = detector();
  at(d, 0);
  assert.equal(at(d, -50), 'correct');
  assert.equal(at(d, -50), null);
  assert.equal(at(d, -80), null);
});

test('small wobbles do not fire', () => {
  const d = detector();
  for (const deg of [0, 10, -20, 25, -35, 38, 5]) assert.equal(at(d, deg), null);
});

test('reset requires returning upright', () => {
  const d = detector();
  at(d, 0);
  d.reset();
  assert.equal(at(d, -50), null);
  at(d, 0);
  assert.equal(at(d, -50), 'correct');
});

test('calibration makes tilts relative to how the phone is held', () => {
  const d = detector();
  at(d, 20); // player holds it tipped back a little
  d.calibrate();
  at(d, 20);
  // 45 degrees down from their pose is correct even though the absolute
  // pitch is only -25...
  assert.equal(at(d, -25), 'correct');
  at(d, 20);
  // ...and 45 degrees up from it is pass.
  assert.equal(at(d, 65), 'pass');
});

test('a steady push (gravity reads stronger or weaker) does not change the angle', () => {
  const d = detector();
  at(d, 0, 1.1);
  assert.equal(at(d, -20, 1.12), null);
  assert.equal(at(d, -45, 0.9), 'correct');
});

test('jolts are trusted less than steady readings', () => {
  const d = detector();
  at(d, 0);
  // Hard knocks pointing "down" barely move the angle...
  for (let i = 0; i < 3; i++) assert.equal(at(d, -60, 1.9), null);
  assert.ok(Math.abs(d.angle!) < 30, `angle ${d.angle}`);
  // ...but the same tilt once the phone is steady fires straight away.
  assert.equal(at(d, -60), 'correct');
});

test('a tilt has to be held for the dwell before it fires', () => {
  const d = new TiltDetector({ smoothing: 1, drift: 0, dwell: 3 });
  at(d, 0);
  assert.equal(at(d, -50), null);
  assert.equal(at(d, -50), null);
  assert.equal(at(d, -50), 'correct');
  at(d, 0);
  // Dipping back under the trigger restarts the count.
  assert.equal(at(d, 50), null);
  assert.equal(at(d, 30), null);
  assert.equal(at(d, 50), null);
  assert.equal(at(d, 50), null);
  assert.equal(at(d, 50), 'pass');
});

test('the baseline follows a slow change in resting posture', () => {
  const d = new TiltDetector({ smoothing: 1, dwell: 1, drift: 0.05 });
  at(d, 0);
  d.calibrate();
  // The player slowly settles 12 degrees tipped back over a few seconds.
  for (let i = 0; i < 200; i++) at(d, 12);
  // A 35-degree nod down from there (absolute -23) is now short of 40...
  assert.equal(at(d, -23), null);
  at(d, 12);
  // ...while 45 down from their pose fires.
  assert.equal(at(d, -33), 'correct');
});

test('sensitivity presets go from hardest to easiest', () => {
  assert.ok(tiltPresets.low.trigger > tiltPresets.normal.trigger);
  assert.ok(tiltPresets.normal.trigger > tiltPresets.high.trigger);
  const easy = new TiltDetector({ ...tiltPresets.high, smoothing: 1, dwell: 1 });
  at(easy, 0);
  assert.equal(at(easy, -32), 'correct');
});

test('a phone lying flat cannot be calibrated as neutral', () => {
  const d = detector();
  at(d, 90);
  d.calibrate();
  at(d, 25);
  assert.equal(at(d, -20), 'correct'); // baseline was capped at +25
});

test('smoothing filters out a brief jolt', () => {
  const d = new TiltDetector();
  at(d, 0);
  assert.equal(at(d, -50), null);
  assert.equal(at(d, 0), null);
});

test('parseWords splits lines and commas, trims and dedupes', () => {
  assert.deepEqual(parseWords(' Cat \n\ndog, Bird\ncat\n  ,  '), ['Cat', 'dog', 'Bird']);
});

test('all decks are well formed', () => {
  const ids = new Set<string>();
  for (const deck of [...builtInDecks, ...moreDecks]) {
    assert.ok(!ids.has(deck.id), `duplicate id ${deck.id}`);
    ids.add(deck.id);
    assert.ok(!deck.words.some((w) => w.includes(',')), `${deck.name} has a comma in a word`);
    assert.ok(deck.words.length >= 20, `${deck.name} has too few words`);
    assert.equal(new Set(deck.words).size, deck.words.length, `${deck.name} has duplicates`);
    assert.ok(deck.blurb.length > 0 && deck.emoji.length > 0, `${deck.name} is incomplete`);
  }
});

test('shuffle keeps every item exactly once', () => {
  const items = Array.from({ length: 50 }, (_, i) => i);
  assert.deepEqual([...shuffle(items)].sort((a, b) => a - b), items);
});

test('dealOrder puts unseen words first', () => {
  const words = ['a', 'b', 'c', 'd', 'e', 'f'];
  const order = dealOrder(words, new Set(['a', 'b', 'c']));
  assert.deepEqual(order.slice(0, 3).sort(), ['d', 'e', 'f']);
  assert.deepEqual(order.slice(3).sort(), ['a', 'b', 'c']);
});

test('updateSeen accumulates, then starts over once the deck is used up', () => {
  const words = ['a', 'b', 'c', 'd'];
  let seen = updateSeen(words, [], ['a', 'b']);
  assert.deepEqual(seen.sort(), ['a', 'b']);
  seen = updateSeen(words, seen, ['c']);
  assert.deepEqual(seen.sort(), ['a', 'b', 'c']);
  // Seeing the last word completes the deck: only this round's words remain.
  seen = updateSeen(words, seen, ['d', 'a']);
  assert.deepEqual(seen.sort(), ['a', 'd']);
});

test('updateSeen forgets words removed from the deck', () => {
  assert.deepEqual(updateSeen(['a', 'b', 'c'], ['x', 'a'], ['b']).sort(), ['a', 'b']);
});

test('a few rounds through a big deck never repeat a word', () => {
  const deck = [...builtInDecks, ...moreDecks].find((d) => d.id === 'wild-things')!;
  let seen: string[] = [];
  const shownSoFar = new Set<string>();
  for (let round = 0; round < 4; round++) {
    const shown = dealOrder(deck.words, new Set(seen)).slice(0, 15);
    for (const w of shown) {
      assert.ok(!shownSoFar.has(w), `repeated ${w} in round ${round + 1}`);
      shownSoFar.add(w);
    }
    seen = updateSeen(deck.words, seen, shown);
  }
});

/** Repeatable pseudo-random numbers, so mix tests are deterministic. */
const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2 ** 31;
  return seed / 2 ** 31;
};

const mini = (id: string, words: string[]) => ({ id, words });

test('dealMix deals every word of every deck once, tagged with its deck', () => {
  const a = mini('a', ['a1', 'a2', 'a3']);
  const b = mini('b', ['b1', 'b2']);
  const cards = dealMix([a, b], {}, seeded(1));
  assert.deepEqual(cards.map((c) => c.word).sort(), ['a1', 'a2', 'a3', 'b1', 'b2']);
  for (const c of cards) assert.equal(c.deck, c.word.startsWith('a') ? a : b);
});

test('dealMix deals a word shared by two decks only once', () => {
  const cards = dealMix([mini('a', ['Bowling', 'x']), mini('b', ['bowling', 'y'])], {}, seeded(2));
  assert.equal(cards.filter((c) => c.word.toLowerCase() === 'bowling').length, 1);
  assert.equal(cards.length, 3);
});

test('dealMix keeps unseen words first within each deck', () => {
  const a = mini('a', ['a1', 'a2', 'a3', 'a4']);
  const b = mini('b', ['b1', 'b2', 'b3', 'b4']);
  const cards = dealMix([a, b], { a: ['a1', 'a2'], b: ['b3'] }, seeded(3));
  const fromA = cards.filter((c) => c.deck === a).map((c) => c.word);
  const fromB = cards.filter((c) => c.deck === b).map((c) => c.word);
  assert.deepEqual(fromA.slice(0, 2).sort(), ['a3', 'a4']);
  assert.equal(fromB.at(-1), 'b3');
});

test('dealMix picks categories evenly, whatever their size', () => {
  const big = mini('big', Array.from({ length: 1000 }, (_, i) => `big${i}`));
  const small = mini('small', Array.from({ length: 1000 }, (_, i) => `s${i}`).slice(0, 100));
  const cards = dealMix([big, small], {}, seeded(4)).slice(0, 100);
  const fromSmall = cards.filter((c) => c.deck === small).length;
  assert.ok(fromSmall > 30 && fromSmall < 70, `${fromSmall} of 100 from the small deck`);
});

test('a random mix of every deck spreads across many categories', () => {
  const all = [...builtInDecks, ...moreDecks];
  const mix = randomMix(all);
  assert.equal(mix.members?.length, all.length);
  const cards = dealMix(mix.members!, {}, seeded(5));
  assert.equal(cards.length, MIX_LIMIT);
  assert.ok(new Set(cards.slice(0, 40).map((c) => c.deck.id)).size >= 25);
  assert.equal(new Set(cards.map((c) => c.word.toLowerCase())).size, cards.length);
});

test('pickedMix names short mixes after their decks', () => {
  const [a, b, c] = builtInDecks;
  assert.equal(pickedMix([a, b]).name, `${a.name} + ${b.name}`);
  assert.equal(pickedMix([a, b, c]).name, '3 Deck Mix');
  const words = pickedMix([a, b]).words;
  assert.equal(new Set(words.map((w) => w.toLowerCase())).size, words.length);
});

import { CHAR_WIDTH, fitText, LINE_HEIGHT } from '../src/game/fitText.ts';

test('fitText keeps short words on one line at the max size', () => {
  const fit = fitText('Owl', 600, 250, 110);
  assert.deepEqual(fit.lines, ['Owl']);
  assert.equal(fit.fontSize, 110);
});

test('fitText splits long phrases at spaces and still fits the box', () => {
  const w = 600;
  const h = 250;
  const fit = fitText('Teenage Mutant Ninja Turtles', w, h, 110);
  assert.ok(fit.lines.length >= 2);
  assert.equal(fit.lines.join(' '), 'Teenage Mutant Ninja Turtles');
  const longest = Math.max(...fit.lines.map((l) => l.length));
  assert.ok(longest * CHAR_WIDTH * fit.fontSize <= w + 1);
  assert.ok(fit.lines.length * LINE_HEIGHT * fit.fontSize <= h + 1);
});

test('fitText never breaks inside a word', () => {
  const fit = fitText('Supercalifragilisticexpialidocious', 300, 200, 110);
  assert.deepEqual(fit.lines, ['Supercalifragilisticexpialidocious']);
  assert.ok(fit.fontSize >= 12);
});
