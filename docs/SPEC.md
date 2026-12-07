# Behavioural spec (clean-room)

This project is a clean-room reimplementation of the "phone on your forehead"
party-game genre. This file is the only bridge between observing the
commercial game and writing code here.

## Clean-room rules

1. **Observe, then describe.** Someone plays the commercial app and writes down
   *what it does* (screens, flow, timing, gestures) in their own words in this
   file. Nothing else crosses over.
2. **Never copy expression.** No code, decompiled or otherwise; no images,
   icons, fonts, sounds, animations, deck names, deck artwork, word lists, or
   on-screen text from the commercial app. Game mechanics and genre
   conventions are fine; how the original *expresses* them is not.
3. **No reverse engineering of the binary.** No APK/IPA unpacking,
   decompiling, traffic capture, or asset extraction. Observation is limited
   to using the app as a normal player.
4. **Our own identity.** The app ships as **Forehead Frenzy**. It does not use
   the commercial game's name, logo, or trade dress, and does not claim to be
   affiliated with it.
5. **Write decks from scratch.** Every deck name, rules blurb and word list in
   `src/game/decks.ts` is written for this project.

## Observed behaviour → our requirements

Each item is described generically, followed by what this project does.

### Home screen

- *Observed:* portrait, vertically scrolling page with sections. One section
  lists the player's decks as a horizontal row of tall, poster-shaped cards
  (about 2:3), each with bold artwork and the deck title. A round floating
  settings button sits in the bottom-right corner. Other sections are store
  bundles and a strip of recorded rounds.
- *Ours:* the same sectioned layout. The top section has our title, a
  sticker, the player's own decks and a green **Make Your Own Deck!** bar
  where the original sells bundles. **My Decks** lists the built-in decks
  (the chevron expands it to a grid), and **Recent Rounds** lists the last
  few scores. Posters are drawn in code (gradient + emoji + title). Floating
  settings button bottom-right. No store.

### Deck detail

- *Observed:* tapping a deck opens a large rounded panel over the home screen
  with the deck title, a short paragraph explaining how to clue that deck, a
  back control bottom-left and a **Play** button bottom-right. Sample words are
  shown as small tilted tiles peeking out below the panel.
- *Ours:* the same structure, with our own deck blurbs and three sample words
  picked at random from the deck.

### Round start

- *Observed:* the game switches to landscape and shows a single coloured card
  with a thick white rounded border on a black background, reading an
  instruction to put the phone on the forehead. The round only begins once the
  phone is held upright against the forehead (taps are ignored).
- *Ours:* landscape, same card framing in the deck's colour, our own
  instruction text. Starts when the tilt sensor reports upright. **A tap also
  starts it** (deliberate difference: makes emulators and accessibility work).
- Short "get ready" countdown of 3 → 2 → 1 before the first word.

### Playing

- One word per card, very large and centred. Timer and score visible.
- Tilt the screen **down** (towards the floor) = correct: green flash and a
  "correct" label. Tilt the screen **up** (towards the ceiling) = pass: orange
  flash and a "pass" label. The phone must come back upright before the next
  tilt counts.
- *Ours:* tap fallback too: right half = correct, left half = pass (can be
  turned off in Settings, for players whose fingers touch the screen).
- *Ours:* the tilt angle is read from the accelerometer relative to the pose
  at the start of the round. Readings taken while the phone is jolted count
  for less, a tilt must hold for a couple of samples before it fires, and
  the neutral pose slowly follows the player's posture. Sensitivity is
  Low / Normal / High (about 50 / 40 / 30 degrees).
- *Ours:* the score is shown top right; a pause button (top left) stops the
  clock, as does leaving the app, and Resume restarts with a 3-2-1. "End
  Round" from the pause screen goes to the results.
- Last 5 seconds: the timer is emphasised (ours: it turns yellow and grows, with
  a light haptic each second).
- When time runs out, a full-card "time's up" screen shows for about 1.5 s,
  then results. A word still on screen counts as missed.

### Results

- Large score, then the list of every word shown in order, guessed words
  highlighted and passed words dimmed. Actions: play the same deck again, or
  go back to the decks.
- *Ours:* the round is also saved to **Recent rounds** on the home screen.
  Tapping a word flips it between guessed and passed, for when the tilt
  misread a card; the score and Recent rounds update.

### Settings

- *Observed:* a panel with the player's online profile and a toggle for
  recording the guesser on camera.
- *Ours (for now):* round length (30/60/90/120 s), tilt sensitivity, and
  toggles for tap-to-answer, sound and haptics.
  No accounts. Camera recording is a possible later feature and must be
  opt-in.

### More Decks

- *Observed (from screenshots of a deck store):* a long 3-column grid of
  extra categories, some tagged "popular" or "new".
- *Ours:* a **More Decks** grid with 73 extra decks on the same broad
  themes (decades, sports, holidays, anime, breeds, charades editions and
  so on). Only the themes carried over: every deck name, blurb and word
  list is written for this project in `decks/*.txt` and compiled by
  `tool/build_decks.py`. Single-franchise and licensed decks were left out
  or made generic, and year-in-review decks were left out.

### Custom decks (our addition)

- Not taken from the commercial app. The top section of the home screen
  shows the player's decks after a **New deck** tile, plus a **Make Your Own
  Deck!** button. The editor takes a name, a colour, and the
  words (one per line or comma-separated; blanks and duplicates are dropped;
  at least 3 words). Custom decks open the same detail panel, with an extra
  **Edit** button, and can be deleted from the editor. They are stored only
  on the device.

### Mixes (our addition)

- Not taken from the commercial app. A **Mix It Up** section on the home
  screen has two buttons. **Random Mix** plays words from every deck
  (custom ones included). **Pick Decks** turns on a pick mode: tapping a deck
  ticks it instead of opening it, and a bar at the bottom plays the mix once
  two or more are ticked. Both open the usual deck panel first.
- Each card is drawn from a deck chosen at random, so small decks turn up as
  often as big ones; within a deck, unseen words still come first, and a
  word in two decks is dealt once. The card shows its deck's name at the
  bottom, the results list it under each word, and seen words are recorded
  against the deck they came from.

## Branding

- Name: **Forehead Frenzy**. Bundle/package ID `com.flicksdamoddle.foreheadFrenzy`
  (iOS) / `com.flicksdamoddle.forehead_frenzy` (Android).
- Icon: a tilted white card with a question mark on a pink-to-violet burst,
  generated by `tool/make_icon.py` from basic shapes.
- Look and feel: follows the genre's familiar layout (bright blue
  sectioned home page, tall deck posters, rules panel with fanned sample
  words, landscape card with a thick white border on black, green for
  correct and orange for pass). All artwork is drawn in code or from emoji,
  fonts are open-licensed (Lilita One, Kaushan Script, Nunito), and labels
  use the genre's plain words ("Correct!", "Pass", "Time's Up!").
- Deck posters are gradients plus an emoji, never copies of any
  commercial deck art. Icons are Ionicons (MIT) via `@expo/vector-icons`.
- Built with React Native + Expo (TypeScript).

## Not in scope

In-app purchases, ads, accounts, online sync, camera recording.
