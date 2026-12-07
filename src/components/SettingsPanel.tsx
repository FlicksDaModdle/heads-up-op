import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import type { TiltSensitivity } from '../game/tilt';
import type { Settings } from '../game/types';
import { play } from '../sound';
import { colors, fonts, roundLengthOptions } from '../theme';
import { PlayButton } from './ui';

const sensitivityOptions: { value: TiltSensitivity; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

/** A row of mutually exclusive choices. */
function Chips<T>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: string }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable
            key={o.label}
            onPress={() => {
              play('tap');
              onPick(o.value);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SwitchRow({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={[styles.box, styles.switchRow, { marginBottom: 8 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{detail}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: '#4ADE80', false: 'rgba(255,255,255,0.3)' }}
        thumbColor={colors.white}
        accessibilityLabel={title}
      />
    </View>
  );
}

export function SettingsPanel({
  visible,
  settings,
  onChange,
  onClose,
}: {
  visible: boolean;
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait']}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.brand}>Forehead Frenzy!</Text>

        <ScrollView style={styles.scroll}>
          <Text style={styles.section}>Round length</Text>
          <View style={styles.box}>
            <Chips
              options={roundLengthOptions.map((s) => ({ value: s, label: `${s}s` }))}
              value={settings.roundSeconds}
              onPick={(roundSeconds) => onChange({ ...settings, roundSeconds })}
            />
          </View>

          <Text style={styles.section}>Tilt sensitivity</Text>
          <View style={styles.box}>
            <Chips
              options={sensitivityOptions}
              value={settings.tiltSensitivity}
              onPick={(tiltSensitivity) => onChange({ ...settings, tiltSensitivity })}
            />
            <Text style={[styles.optionSub, { marginTop: 8 }]}>
              {settings.tiltSensitivity === 'low'
                ? 'Needs a big, deliberate nod. Best if answers fire by accident.'
                : settings.tiltSensitivity === 'high'
                  ? 'A small nod is enough. Best if tilts get missed.'
                  : 'A clear nod of about 40 degrees.'}
            </Text>
          </View>

          <Text style={styles.section}>Settings</Text>
          <SwitchRow
            title="Tap to answer"
            detail="Tap right for correct, left to pass. Turn off if fingers on the screen trigger answers."
            value={settings.tapAnswers}
            onChange={(tapAnswers) => onChange({ ...settings, tapAnswers })}
          />
          <SwitchRow
            title="Sound effects"
            detail="Beeps, dings and buzzers"
            value={settings.sound}
            onChange={(sound) => {
              onChange({ ...settings, sound });
              if (sound) play('tap');
            }}
          />
          <SwitchRow
            title="Vibration"
            detail="Buzz on correct, pass and time's up"
            value={settings.haptics}
            onChange={(haptics) => onChange({ ...settings, haptics })}
          />
        </ScrollView>

        <Text style={styles.about}>
          Open source · not affiliated with any other party game
        </Text>
        <PlayButton label="Done" onPress={onClose} style={{ marginTop: 14 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,20,60,0.55)' },
  sheet: {
    backgroundColor: colors.skyDeep,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 4,
    borderBottomWidth: 0,
    borderColor: colors.white,
    padding: 22,
    paddingBottom: 40,
  },
  brand: {
    fontFamily: fonts.display,
    fontSize: 44,
    color: colors.white,
    textAlign: 'center',
    marginBottom: 6,
  },
  scroll: { maxHeight: 460, flexGrow: 0 },
  section: { fontFamily: fonts.black, fontSize: 20, color: colors.white, marginTop: 14, marginBottom: 8 },
  box: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, padding: 12 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  chipOn: { backgroundColor: colors.yellow },
  chipText: { fontFamily: fonts.black, fontSize: 18, color: colors.white },
  chipTextOn: { color: colors.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  optionTitle: { fontFamily: fonts.black, fontSize: 18, color: colors.white },
  optionSub: { fontFamily: fonts.bold, fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  about: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginTop: 18,
  },
});
