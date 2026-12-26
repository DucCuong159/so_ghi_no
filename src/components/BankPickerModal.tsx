import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { normalizeSearchText } from '../domain/format';
import { VIETNAM_BANKS, type BankOption } from '../domain/vietqr';
import { useTheme } from '../theme/theme';

interface BankPickerModalProps {
  visible: boolean;
  selectedBin: string;
  onSelect: (bank: { bin: string; shortName: string }) => void;
  onClose: () => void;
}

export function BankPickerModal({
  visible,
  selectedBin,
  onSelect,
  onClose,
}: BankPickerModalProps) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return VIETNAM_BANKS;
    return VIETNAM_BANKS.filter((bank) =>
      normalizeSearchText(`${bank.shortName} ${bank.code} ${bank.name}`).includes(q)
    );
  }, [query]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Chọn ngân hàng</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm theo tên hoặc mã ngân hàng..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.search,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />

          <FlatList<BankOption>
            data={filtered}
            keyExtractor={(item) => item.key}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item.bin === selectedBin;
              return (
                <Pressable
                  onPress={() => {
                    onSelect({ bin: item.bin, shortName: item.shortName });
                    onClose();
                  }}
                  style={[
                    styles.item,
                    {
                      borderBottomColor: colors.border,
                      backgroundColor: isSelected ? colors.primarySoft : 'transparent',
                    },
                  ]}
                >
                  <View style={styles.itemText}>
                    <Text style={[styles.bankShort, { color: colors.text }]}>
                      {item.shortName} ({item.code})
                    </Text>
                    <Text style={[styles.bankName, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '82%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  list: { flex: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemText: { flex: 1, gap: 2, paddingRight: 8 },
  bankShort: { fontSize: 15, fontWeight: '700' },
  bankName: { fontSize: 12 },
});
