import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDateTimeVi, formatVnd, parsePhotoFilenames } from '../domain/format';
import type { Transaction } from '../domain/types';
import { getReceiptUri } from '../services/images';
import { useTheme } from '../theme/theme';

interface TransactionRowProps {
  transaction: Transaction;
  isLatestPayoff: boolean;
  onPressPhotos: (uris: string[]) => void;
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  onUndoPayoff?: (tx: Transaction) => void;
}

export function TransactionRow({
  transaction,
  isLatestPayoff,
  onPressPhotos,
  onEdit,
  onDelete,
  onUndoPayoff,
}: TransactionRowProps) {
  const { colors } = useTheme();
  const isPayoff = transaction.type === 'payoff';
  const isLockedDebt = transaction.type === 'debt' && transaction.settledByPayoffId !== null;
  const photoUris = parsePhotoFilenames(transaction.photoFilename)
    .map((f) => getReceiptUri(f))
    .filter((u): u is string => Boolean(u));
  const firstPhotoUri = photoUris[0] ?? null;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: isLockedDebt ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.topLine}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {transaction.note || (isPayoff ? 'Trả hết công nợ' : 'Ghi nợ')}
          </Text>
          <Text
            style={[
              styles.amount,
              { color: isPayoff ? colors.success : colors.debt },
            ]}
          >
            {isPayoff ? '-' : ''}
            {formatVnd(transaction.amount)}
          </Text>
        </View>

        <View style={styles.metaLine}>
          <Text style={[styles.date, { color: colors.textMuted }]}>
            {formatDateTimeVi(transaction.occurredAt)}
          </Text>
          {isLockedDebt ? (
            <View style={[styles.lockChip, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="lock-closed" size={11} color={colors.textMuted} />
              <Text style={[styles.lockText, { color: colors.textMuted }]}>Đã tất toán</Text>
            </View>
          ) : null}
          {isPayoff ? (
            <View style={[styles.lockChip, { backgroundColor: colors.successSoft }]}>
              <Text style={[styles.lockText, { color: colors.success }]}>Trả hết</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actionsLine}>
          {firstPhotoUri ? (
            <Pressable onPress={() => onPressPhotos(photoUris)} style={styles.thumbWrap}>
              <Image source={{ uri: firstPhotoUri }} style={styles.thumb} />
              <Text style={[styles.actionText, { color: colors.primary }]}>
                {photoUris.length > 1 ? `Xem ${photoUris.length} ảnh` : 'Xem ảnh'}
              </Text>
            </Pressable>
          ) : null}

          {!isPayoff && !isLockedDebt ? (
            <View style={styles.inlineButtons}>
              {onEdit ? (
                <Pressable onPress={() => onEdit(transaction)} style={styles.actionBtn}>
                  <Ionicons name="create-outline" size={15} color={colors.primary} />
                  <Text style={[styles.actionText, { color: colors.primary }]}>Sửa</Text>
                </Pressable>
              ) : null}
              {onDelete ? (
                <Pressable onPress={() => onDelete(transaction)} style={styles.actionBtn}>
                  <Ionicons name="trash-outline" size={15} color={colors.debt} />
                  <Text style={[styles.actionText, { color: colors.debt }]}>Xóa</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {isPayoff && isLatestPayoff && onUndoPayoff ? (
            <Pressable onPress={() => onUndoPayoff(transaction)} style={styles.actionBtn}>
              <Ionicons name="arrow-undo-outline" size={15} color={colors.warning} />
              <Text style={[styles.actionText, { color: colors.warning }]}>Hoàn tác</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  content: { flex: 1, gap: 6 },
  topLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: { flex: 1, fontSize: 14, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  date: { fontSize: 12 },
  lockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  lockText: { fontSize: 11, fontWeight: '600' },
  actionsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  thumbWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  thumb: { width: 32, height: 32, borderRadius: 6 },
  inlineButtons: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  actionText: { fontSize: 12, fontWeight: '700' },
});
