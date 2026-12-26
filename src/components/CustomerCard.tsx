import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDateVi, formatVnd } from '../domain/format';
import type { CustomerSummary } from '../domain/types';
import { useTheme } from '../theme/theme';

interface CustomerCardProps {
  customer: CustomerSummary;
  onPress: () => void;
}

export function CustomerCard({ customer, onPress }: CustomerCardProps) {
  const { colors } = useTheme();

  let badgeLabel = 'Đã trả hết';
  let badgeBg = colors.successSoft;
  let badgeColor = colors.success;

  if (customer.dueStatus === 'overdue') {
    const days = Math.abs(customer.daysDelta ?? 0);
    badgeLabel = `Quá hạn ${days} ngày`;
    badgeBg = colors.debtSoft;
    badgeColor = colors.debt;
  } else if (customer.dueStatus === 'due_soon') {
    badgeLabel =
      customer.daysDelta === 0 ? 'Đến hạn hôm nay' : `Còn ${customer.daysDelta} ngày`;
    badgeBg = colors.warningSoft;
    badgeColor = colors.warning;
  } else if (customer.dueStatus === 'active') {
    badgeLabel = 'Đang nợ';
    badgeBg = colors.primarySoft;
    badgeColor = colors.primarySoftText;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.left}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
          {customer.name}
        </Text>
        {customer.phone ? (
          <View style={styles.metaRow}>
            <Ionicons name="call-outline" size={13} color={colors.textMuted} />
            <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
              {customer.phone}
            </Text>
          </View>
        ) : null}
        {customer.note ? (
          <Text style={[styles.note, { color: colors.textMuted }]} numberOfLines={1}>
            {customer.note}
          </Text>
        ) : null}
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, { color: badgeColor }]}>{badgeLabel}</Text>
          </View>
          {customer.balance > 0 && customer.dueDate ? (
            <Text style={[styles.dueText, { color: colors.textMuted }]}>
              Hẹn: {formatDateVi(customer.dueDate)}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.right}>
        <View style={styles.rightTop}>
          <Text
            style={[
              styles.balance,
              { color: customer.balance > 0 ? colors.debt : colors.success },
            ]}
          >
            {formatVnd(customer.balance)}
          </Text>
          {customer.unpaidCount > 0 ? (
            <Text style={[styles.countText, { color: colors.textMuted }]}>
              {customer.unpaidCount} khoản chưa trả
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 14,
  },
  left: { flex: 1, minWidth: 0, gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 16, fontWeight: '700' },
  metaText: { fontSize: 12 },
  note: { fontSize: 12 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  dueText: { fontSize: 12, fontWeight: '600' },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flexShrink: 0,
    paddingLeft: 4,
    gap: 4,
  },
  rightTop: { alignItems: 'flex-end', gap: 2 },
  balance: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  countText: { fontSize: 12 },
});
