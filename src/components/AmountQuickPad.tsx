import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatVnd } from '../domain/format';
import { useTheme } from '../theme/theme';

const MAX_AMOUNT_DIGITS = 12;
const MAX_AMOUNT = 999_999_999_999;

const QUICK_AMOUNTS = [
  { label: '+10k', value: 10_000 },
  { label: '+50k', value: 50_000 },
  { label: '+100k', value: 100_000 },
  { label: '+500k', value: 500_000 },
];

interface AmountQuickPadProps {
  value: number;
  onChange: (next: number) => void;
}

export function AmountQuickPad({ value, onChange }: AmountQuickPadProps) {
  const { colors } = useTheme();

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, MAX_AMOUNT_DIGITS);
    const parsed = digits ? Number.parseInt(digits, 10) : 0;
    onChange(Number.isFinite(parsed) ? Math.min(parsed, MAX_AMOUNT) : 0);
  };

  const handleQuickAdd = (delta: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(Math.min(value + delta, MAX_AMOUNT));
  };

  const handleClear = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(0);
  };

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Số tiền (VND)</Text>
        <Text style={[styles.preview, { color: value > 0 ? colors.debt : colors.textMuted }]}>
          {formatVnd(value)}
        </Text>
      </View>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
          },
        ]}
      >
        <TextInput
          value={value > 0 ? String(value) : ''}
          onChangeText={handleTextChange}
          keyboardType="number-pad"
          maxLength={MAX_AMOUNT_DIGITS}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text }]}
        />
        {value > 0 ? (
          <Pressable onPress={handleClear} hitSlop={8}>
            <Ionicons name="close-circle" size={22} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.chipsRow}>
        {QUICK_AMOUNTS.map((item) => (
          <Pressable
            key={item.label}
            onPress={() => handleQuickAdd(item.value)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: colors.primarySoftText }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  label: { fontSize: 13, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    paddingVertical: 12,
    fontVariant: ['tabular-nums'],
  },
  preview: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
});
