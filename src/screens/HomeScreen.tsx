import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeckPanel } from '../components/DeckPanel';
import {
  DeckPoster,
  GreenButton,
  NewDeckPoster,
  PlayButton,
  SquareIconButton,
} from '../components/ui';
import { builtInDecks } from '../game/decks';
import { pickedMix, randomMix } from '../game/mix';
import { moreDecks } from '../game/moreDecks';
import type { Deck, RoundSummary } from '../game/types';
import { play } from '../sound';
import { colors, fonts } from '../theme';

export function HomeScreen({
  customDecks,
  history,
  onPlay,
  onNewDeck,
  onEditDeck,
  onSettings,
}: {
  customDecks: Deck[];
  history: RoundSummary[];
  onPlay: (deck: Deck) => void;
  onNewDeck: () => void;
  onEditDeck: (deck: Deck) => void;
  onSettings: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<Deck | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Pick mode: tapping a deck adds it to (or drops it from) a mix.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const allDecks = useMemo(
    () => [...customDecks, ...builtInDecks, ...moreDecks],
    [customDecks],
  );
  const pickedDecks = picked
    .map((id) => allDecks.find((d) => d.id === id))
    .filter((d): d is Deck => d !== undefined);

  const togglePicked = (deck: Deck) =>
    setPicked((ids) =>
      ids.includes(deck.id) ? ids.filter((id) => id !== deck.id) : [...ids, deck.id],
    );
  const stopPicking = () => {
    setPicking(false);
    setPicked([]);
  };

  // DeckPoster is memoised on deck and width only, so posters call through
  // a ref to always reach the current handler.
  const onPoster = useRef<(deck: Deck) => void>(() => {});
  onPoster.current = (deck) => (picking ? togglePicked(deck) : setOpen(deck));

  const pageWidth = Math.min(width, 520);
  const posterWidth = Math.floor((pageWidth - 40 - 32) / 3.2);
  const gridPoster = Math.floor((pageWidth - 40 - 32) / 3);

  const poster = (d: Deck, w: number) => {
    const selected = picking && picked.includes(d.id);
    return (
      <View key={d.id}>
        <DeckPoster deck={d} width={w} onPress={() => onPoster.current(d)} />
        {picking && (
          <View
            pointerEvents="none"
            style={[styles.pickRing, selected ? styles.pickRingOn : styles.pickRingOff]}
          >
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={30}
              color={selected ? colors.correct : colors.white}
              style={styles.pickIcon}
            />
          </View>
        )}
      </View>
    );
  };

  const row = (decks: Deck[], lead?: ReactNode) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {lead}
      {decks.map((d) => poster(d, posterWidth))}
    </ScrollView>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        style={styles.scroll}
      >
        {/* Hero */}
        <View style={[styles.section, { paddingTop: insets.top + 18 }]}>
          <View style={styles.sticker}>
            <Text style={styles.stickerText}>100%{'\n'}FREE</Text>
          </View>
          <Text style={styles.script}>Let's play</Text>
          <Text style={styles.hero}>Forehead{'\n'}Frenzy!</Text>
          <Text style={styles.tagline}>Make a deck about anything you like!</Text>
          {row(customDecks, <NewDeckPoster width={posterWidth} onPress={onNewDeck} />)}
          <View style={styles.ctaRow}>
            <View style={{ flex: 1 }}>
              <GreenButton label="Make Your Own Deck!" onPress={onNewDeck} />
            </View>
          </View>
          <Text style={styles.ctaNote}>Open source & free forever</Text>
        </View>

        {/* Mixes */}
        <View style={styles.section}>
          <Text style={styles.heading}>Mix It Up</Text>
          <Text style={styles.subheading}>Play words from lots of decks at once!</Text>
          <View style={styles.mixRow}>
            <MixButton
              icon="dice"
              title="Random Mix"
              detail="Every deck, shuffled"
              colors={['#FF8AD8', '#6A1BB9']}
              onPress={() => setOpen(randomMix(allDecks))}
            />
            <MixButton
              icon={picking ? 'close-circle' : 'albums'}
              title={picking ? 'Stop Picking' : 'Pick Decks'}
              detail={picking ? 'Clear your picks' : 'You choose'}
              colors={['#FFD54F', '#F4511E']}
              onPress={() => (picking ? stopPicking() : setPicking(true))}
            />
          </View>
          {picking && (
            <Text style={styles.pickHint}>
              Tap decks below to add them to your mix, then hit Play.
            </Text>
          )}
        </View>

        {/* My Decks */}
        <View style={styles.section}>
          <View style={styles.headingRow}>
            <Text style={styles.heading}>My Decks</Text>
            <Pressable
              onPress={() => {
                play('tap');
                setExpanded((e) => !e);
              }}
              accessibilityRole="button"
              accessibilityLabel={expanded ? 'Show as row' : 'Show all decks'}
              style={styles.chevron}
            >
              <Ionicons
                name={expanded ? 'chevron-down' : 'chevron-forward'}
                size={24}
                color={colors.white}
              />
            </Pressable>
          </View>
          <Text style={styles.subheading}>Find all your decks right here!</Text>
          {expanded ? (
            <View style={styles.grid}>
              {builtInDecks.map((d) => poster(d, gridPoster))}
            </View>
          ) : (
            row(builtInDecks)
          )}
        </View>

        {/* More Decks */}
        <View style={styles.section}>
          <Text style={styles.heading}>More Decks</Text>
          <Text style={styles.subheading}>
            {moreDecks.length} more categories, all free!
          </Text>
          <View style={styles.grid}>
            {moreDecks.map((d) => poster(d, gridPoster))}
          </View>
        </View>

        {/* Recent rounds */}
        <View style={[styles.section, { minHeight: 220 }]}>
          <Text style={styles.heading}>Recent Rounds</Text>
          {history.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="trophy" size={44} color={colors.yellow} />
              <Text style={styles.emptyText}>Play a round to see your scores here</Text>
            </View>
          ) : (
            history.map((r, i) => (
              <View key={i} style={styles.historyRow}>
                <View style={styles.historyScore}>
                  <Text style={styles.historyScoreText}>{r.score}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyDeck}>{r.deckName}</Text>
                  <Text style={styles.historyDetail}>
                    {r.score} of {r.played} guessed
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {picking ? (
        <View style={[styles.pickBar, { paddingBottom: insets.bottom + 14 }]}>
          <SquareIconButton icon="close" label="Cancel mix" onPress={stopPicking} size={54} />
          <View style={{ flex: 1 }}>
            <Text style={styles.pickCount} numberOfLines={1}>
              {pickedDecks.length === 0
                ? 'No decks yet'
                : `${pickedDecks.length} deck${pickedDecks.length === 1 ? '' : 's'}`}
            </Text>
            <Text style={styles.pickNames} numberOfLines={1}>
              {pickedDecks.length < 2
                ? 'Pick at least 2'
                : pickedDecks.map((d) => d.name).join(', ')}
            </Text>
          </View>
          <PlayButton
            label="Play Mix!"
            style={{ opacity: pickedDecks.length < 2 ? 0.5 : 1 }}
            onPress={() => {
              if (pickedDecks.length >= 2) setOpen(pickedMix(pickedDecks));
            }}
          />
        </View>
      ) : (
        <View style={[styles.fab, { bottom: insets.bottom + 18 }]}>
          <SquareIconButton icon="settings-sharp" label="Settings" onPress={onSettings} size={58} />
        </View>
      )}

      <DeckPanel
        deck={open}
        onClose={() => setOpen(null)}
        onPlay={(d) => {
          setOpen(null);
          onPlay(d);
        }}
        onEdit={(d) => {
          setOpen(null);
          onEditDeck(d);
        }}
      />
    </View>
  );
}

/** Big two-line tile that starts a mix. */
function MixButton({
  icon,
  title,
  detail,
  colors: gradient,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  colors: [string, string];
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        play('open');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.mixButton, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <LinearGradient colors={gradient} style={styles.mixGradient}>
        <Ionicons name={icon} size={34} color={colors.white} />
        <Text style={styles.mixTitle} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        <Text style={styles.mixDetail} numberOfLines={1} adjustsFontSizeToFit>
          {detail}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  scroll: { flex: 1 },
  section: { paddingHorizontal: 20, paddingVertical: 14 },
  sticker: {
    position: 'absolute',
    right: 14,
    top: 46,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '14deg' }],
    borderWidth: 3,
    borderColor: '#FFC400',
    zIndex: 2,
  },
  stickerText: {
    fontFamily: fonts.display,
    color: '#E53935',
    fontSize: 20,
    textAlign: 'center',
    lineHeight: 21,
  },
  script: { fontFamily: fonts.script, color: colors.yellow, fontSize: 30 },
  hero: {
    fontFamily: fonts.display,
    color: colors.white,
    fontSize: 58,
    lineHeight: 60,
    marginTop: -2,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  tagline: { fontFamily: fonts.heavy, color: colors.white, fontSize: 17, marginTop: 6 },
  row: { gap: 16, paddingVertical: 14, paddingRight: 20 },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ctaNote: { fontFamily: fonts.heavy, color: colors.yellow, fontSize: 16, marginTop: 10 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontFamily: fonts.bold, color: colors.white, fontSize: 34 },
  chevron: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subheading: { fontFamily: fonts.bold, color: 'rgba(255,255,255,0.9)', fontSize: 16, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingVertical: 14 },
  emptyCard: {
    marginTop: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: { fontFamily: fonts.heavy, color: colors.white, fontSize: 16 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  historyScore: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyScoreText: { fontFamily: fonts.black, fontSize: 22, color: colors.ink },
  historyDeck: { fontFamily: fonts.black, fontSize: 18, color: colors.white },
  historyDetail: { fontFamily: fonts.bold, fontSize: 15, color: 'rgba(255,255,255,0.8)' },
  mixRow: { flexDirection: 'row', gap: 14, paddingTop: 14 },
  mixButton: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: colors.white,
    overflow: 'hidden',
  },
  mixGradient: { paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center', gap: 2 },
  mixTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.white },
  mixDetail: { fontFamily: fonts.bold, fontSize: 14, color: 'rgba(255,255,255,0.9)' },
  pickHint: { fontFamily: fonts.heavy, color: colors.yellow, fontSize: 16, marginTop: 12 },
  pickRing: { ...StyleSheet.absoluteFill, borderRadius: 16, borderWidth: 4 },
  pickRingOn: { borderColor: colors.correct, backgroundColor: 'rgba(47,193,75,0.18)' },
  pickRingOff: { borderColor: 'rgba(255,255,255,0.55)', backgroundColor: 'rgba(0,0,0,0.12)' },
  pickIcon: { position: 'absolute', top: 6, left: 6 },
  pickBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    backgroundColor: colors.skyDeep,
    borderTopWidth: 3,
    borderTopColor: colors.white,
  },
  pickCount: { fontFamily: fonts.black, fontSize: 18, color: colors.white },
  pickNames: { fontFamily: fonts.bold, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
  fab: {
    position: 'absolute',
    right: 18,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: colors.sky,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
});
