import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlayButton, StripedCard } from '../components/ui';
import { fitText, LINE_HEIGHT } from '../game/fitText';
import { TiltDetector, tiltPresets, type TiltSensitivity } from '../game/tilt';
import type { CardResult, Deck } from '../game/types';
import { play } from '../sound';
import { colors, fonts } from '../theme';

type Phase = 'ready' | 'countdown' | 'playing' | 'feedback' | 'paused' | 'timesUp';

const COUNTDOWN_FROM = 3;
const WARN_FROM = 5;
const FEEDBACK_MS = 700;
const TIMES_UP_MS = 1500;

export function GameScreen({
  deck,
  words,
  categoryOf,
  roundSeconds,
  haptics,
  tiltSensitivity,
  tapAnswers,
  onQuit,
  onFinish,
}: {
  deck: Deck;
  /** Play order for this round (unseen words first). */
  words: string[];
  /** For a mix: the deck a word came from, shown under the card. */
  categoryOf?: (word: string) => string | undefined;
  roundSeconds: number;
  haptics: boolean;
  tiltSensitivity: TiltSensitivity;
  /** Whether taps answer during a round (a tap always starts one). */
  tapAnswers: boolean;
  onQuit: () => void;
  onFinish: (results: CardResult[]) => void;
}) {
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('ready');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [secondsLeft, setSecondsLeft] = useState(roundSeconds);
  const [index, setIndex] = useState(0);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [score, setScore] = useState(0);

  // Mirrors of state for timer and sensor callbacks.
  const phaseRef = useRef<Phase>('ready');
  const indexRef = useRef(0);
  const results = useRef<CardResult[]>([]);
  const detector = useRef(new TiltDetector(tiltPresets[tiltSensitivity]));
  /** Seconds left; kept across a pause. */
  const secondsRef = useRef(roundSeconds);
  const clock = useRef<ReturnType<typeof setInterval> | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef(false);

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const buzz = (fn: () => Promise<void>) => {
    if (haptics && Platform.OS !== 'web') fn().catch(() => {});
  };

  const stopTimers = () => {
    if (clock.current) clearInterval(clock.current);
    if (pending.current) clearTimeout(pending.current);
    clock.current = pending.current = null;
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    stopTimers();
    onFinish([...results.current]);
  };

  const timeUp = () => {
    if (phaseRef.current === 'timesUp' || finished.current) return;
    stopTimers();
    // A card still on screen when time runs out counts as missed.
    if (phaseRef.current === 'playing') {
      results.current.push({ word: words[indexRef.current], correct: false });
    }
    play('timesup');
    buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
    go('timesUp');
    pending.current = setTimeout(finish, TIMES_UP_MS);
  };

  const startRound = () => {
    // Whatever pose the player settled into during the countdown is neutral.
    detector.current.calibrate();
    play('go');
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    go('playing');
    clock.current = setInterval(() => {
      const left = (secondsRef.current -= 1);
      setSecondsLeft(left);
      if (left <= 0) timeUp();
      else if (left <= WARN_FROM) {
        play('tick');
        buzz(Haptics.selectionAsync);
      }
    }, 1000);
  };

  const startCountdown = () => {
    if (phaseRef.current !== 'ready' && phaseRef.current !== 'paused') return;
    go('countdown');
    let n = COUNTDOWN_FROM;
    setCountdown(n);
    play('countdown');
    clock.current = setInterval(() => {
      n -= 1;
      if (n > 0) {
        setCountdown(n);
        play('countdown');
        return;
      }
      if (clock.current) clearInterval(clock.current);
      startRound();
    }, 1000);
  };

  const answer = (correct: boolean) => {
    if (phaseRef.current !== 'playing') return;
    play(correct ? 'correct' : 'pass');
    buzz(() =>
      correct
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
    );
    results.current.push({ word: words[indexRef.current], correct });
    if (correct) setScore((n) => n + 1);
    setLastCorrect(correct);
    go('feedback');
    pending.current = setTimeout(nextCard, FEEDBACK_MS);
  };

  /** Moves past the answered card; false when the deck ran out. */
  const advance = () => {
    if (indexRef.current + 1 >= words.length) {
      finish();
      return false;
    }
    indexRef.current += 1;
    setIndex(indexRef.current);
    return true;
  };

  const nextCard = () => {
    if (advance()) go('playing');
  };

  /** Stops the clock; Resume runs a short countdown, then carries on. */
  const pause = () => {
    const p = phaseRef.current;
    if (p !== 'countdown' && p !== 'playing' && p !== 'feedback') return;
    stopTimers();
    // A card mid-feedback was already answered; skip ahead to the next one.
    if (p === 'feedback' && !advance()) return;
    go('paused');
  };

  // Keep the screen on during a round. Errors are ignored: on the web the
  // wake lock can be released before the browser has granted it.
  useEffect(() => {
    activateKeepAwakeAsync('round').catch(() => {});
    return () => {
      deactivateKeepAwake('round').catch(() => {});
    };
  }, []);

  // The app shell rotates to landscape before this screen mounts and back
  // to portrait after it; here we only stop the clock if the round is left.
  useEffect(() => stopTimers, []);

  // A call, notification or app switch pauses the round.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
    });
    return () => sub.remove();
    // pause reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tilt input. iOS reports every axis with the opposite sign to Android.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sign = Platform.OS === 'ios' ? -1 : 1;
    Accelerometer.setUpdateInterval(30);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const action = detector.current.addSample(sign * x, sign * y, sign * z);
      if (phaseRef.current === 'ready' && detector.current.isUpright) startCountdown();
      else if (phaseRef.current === 'playing' && action) answer(action === 'correct');
    });
    return () => sub.remove();
    // Handlers read refs, so subscribing once is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tap fallback: right half = correct, left half = pass. pageX, because
  // locationX is relative to whichever child (e.g. the word) was touched.
  const { width, height } = useWindowDimensions();
  // Equal padding on opposite sides, so the middle of the text box is the
  // middle of the screen.
  const padV = Math.max(insets.top, insets.bottom) + 56;
  const padH = Math.max(insets.left, insets.right) + 50;
  const boxW = Math.max(100, width - padH * 2);
  const boxH = Math.max(60, height - padV * 2);
  const onTap = (e: GestureResponderEvent) => {
    if (phaseRef.current === 'ready') startCountdown();
    else if (phaseRef.current === 'playing' && tapAnswers) answer(e.nativeEvent.pageX > width / 2);
  };

  const cardColor =
    phase === 'feedback'
      ? lastCorrect
        ? colors.correct
        : colors.pass
      : phase === 'timesUp'
        ? colors.timesUp
        : colors.card;

  const big = (text: string, maxSize: number) => {
    const fit = fitText(text, boxW, boxH, maxSize);
    return (
      <Text
        style={[styles.big, { fontSize: fit.fontSize, lineHeight: fit.fontSize * LINE_HEIGHT }]}
        numberOfLines={fit.lines.length}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {fit.lines.join('\n')}
      </Text>
    );
  };

  const showTimer = phase === 'playing' || phase === 'feedback';
  const category = phase === 'playing' ? categoryOf?.(words[index]) : undefined;
  const warning = secondsLeft <= WARN_FROM;
  const clockText = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <View style={styles.screen}>
      <Pressable
        style={{ flex: 1 }}
        onPress={onTap}
        accessibilityLabel="Game card"
      >
        <StripedCard color={cardColor}>
          {/* The card fills the screen; insets keep the text clear of notches. */}
          <View
            style={[
              styles.center,
              { paddingVertical: padV, paddingHorizontal: padH },
            ]}
          >
            {phase === 'ready' && big('Place on Forehead', 110)}
            {phase === 'countdown' && big(String(countdown), 170)}
            {phase === 'playing' && big(words[index], 110)}
            {phase === 'feedback' && big(lastCorrect ? 'Correct!' : 'Pass', 120)}
            {phase === 'timesUp' && big("Time's Up!", 120)}
            {phase === 'paused' && big('Paused', 120)}
          </View>
          {phase === 'countdown' && (
            <Text style={[styles.getReady, { top: insets.top + 16 }]}>Get Ready!</Text>
          )}
          {phase === 'ready' && (
            <Text style={[styles.hint, { bottom: insets.bottom + 18 }]}>
              Tilt down = correct · Tilt up = pass · or tap to start
            </Text>
          )}
          {category && (
            <Text
              style={[styles.category, { bottom: insets.bottom + 18 }]}
              numberOfLines={1}
            >
              {category}
            </Text>
          )}
          {showTimer && (
            <Text style={[styles.timer, { top: insets.top + 14 }, warning && styles.timerWarn]}>
              {clockText}
            </Text>
          )}
          {showTimer && (
            <View
              style={[styles.score, { top: insets.top + 14, right: insets.right + 16 }]}
              accessibilityLabel={`${score} correct`}
            >
              <Ionicons name="checkmark-circle" size={24} color={colors.white} />
              <Text style={styles.scoreText}>{score}</Text>
            </View>
          )}
          {phase === 'paused' && (
            <View style={[styles.pauseActions, { bottom: insets.bottom + 20 }]}>
              <Pressable
                onPress={() => (results.current.length > 0 ? finish() : onQuit())}
                accessibilityRole="button"
                style={({ pressed }) => [styles.quitButton, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.quitText}>End Round</Text>
              </Pressable>
              <PlayButton label="Resume" onPress={startCountdown} />
            </View>
          )}
        </StripedCard>
      </Pressable>
      {phase !== 'paused' && phase !== 'timesUp' && (
        <Pressable
          onPress={phase === 'ready' ? onQuit : pause}
          style={[styles.quit, { top: insets.top + 14, left: insets.left + 16 }]}
          accessibilityRole="button"
          accessibilityLabel={phase === 'ready' ? 'Quit round' : 'Pause round'}
          hitSlop={10}
        >
          <Ionicons name={phase === 'ready' ? 'close' : 'pause'} size={26} color={colors.white} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  big: {
    fontFamily: fonts.black,
    // Android pads text for accents by default, which nudges it off center.
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: colors.white,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  getReady: {
    position: 'absolute',
    alignSelf: 'center',
    fontFamily: fonts.heavy,
    fontSize: 28,
    color: 'rgba(255,255,255,0.85)',
  },
  hint: {
    position: 'absolute',
    bottom: 18,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
  },
  category: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.22)',
    fontFamily: fonts.heavy,
    fontSize: 18,
    color: colors.white,
  },
  timer: {
    position: 'absolute',
    top: 14,
    fontFamily: fonts.black,
    fontSize: 30,
    color: colors.white,
  },
  score: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  scoreText: { fontFamily: fonts.black, fontSize: 24, color: colors.white },
  pauseActions: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  quitButton: {
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  quitText: { fontFamily: fonts.black, fontSize: 20, color: colors.white },
  timerWarn: { color: colors.yellow, fontSize: 38 },
  quit: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
