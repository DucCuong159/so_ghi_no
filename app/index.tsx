import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CustomerCard } from '../src/components/CustomerCard';
import { formatVnd } from '../src/domain/format';
import { DEFAULT_APP_SETTINGS, type CustomerFilter, type CustomerSort, type CustomerSummary } from '../src/domain/types';
import { useAppDb } from '../src/theme/theme';

const FILTER_OPTIONS: { key: CustomerFilter; label: string }[] = [
  { key: 'active_debt', label: 'Đang nợ' },
  { key: 'overdue', label: 'Quá hạn' },
  { key: 'due_soon', label: 'Sắp đến hạn' },
  { key: 'settled', label: 'Đã trả hết' },
  { key: 'all', label: 'Tất cả' },
];

const SORT_OPTIONS: { key: CustomerSort; label: string }[] = [
  { key: 'balance_desc', label: 'Nợ nhiều nhất' },
  { key: 'due_soon', label: 'Gần hạn trả' },
  { key: 'updated_desc', label: 'Mới cập nhật' },
  { key: 'name_asc', label: 'Tên A–Z' },
];

export default function HomeScreen() {
  const { repo, colors, settings, setThemeMode } = useAppDb();
  const navigation = useNavigation();

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [totalDebt, setTotalDebt] = useState(0);
  const [debtorCount, setDebtorCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('active_debt');
  const [sort, setSort] = useState<CustomerSort>('balance_desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: settings.shopName || DEFAULT_APP_SETTINGS.shopName,
      headerRight: () => (
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => void setThemeMode(colors.isDark ? 'light' : 'dark')}
            hitSlop={8}
          >
            <Ionicons
              name={colors.isDark ? 'sunny-outline' : 'moon-outline'}
              size={22}
              color={colors.text}
            />
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} hitSlop={8}>
            <Ionicons name="settings-outline" size={22} color={colors.text} />
          </Pressable>
        </View>
      ),
    });
  }, [navigation, settings.shopName, colors.text, colors.isDark, setThemeMode]);

  const loadData = useCallback(async () => {
    if (!repo) return;
    const [all, filtered] = await Promise.all([
      repo.listCustomers({ filter: 'all' }),
      repo.listCustomers({ search, filter, sort }),
    ]);

    let debtSum = 0;
    let activeCount = 0;
    let overdue = 0;
    for (const c of all) {
      if (c.balance > 0) {
        debtSum += c.balance;
        activeCount += 1;
      }
      if (c.dueStatus === 'overdue') {
        overdue += 1;
      }
    }
    setTotalDebt(debtSum);
    setDebtorCount(activeCount);
    setOverdueCount(overdue);
    setCustomers(filtered);
  }, [repo, search, filter, sort]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const currentSortLabel = SORT_OPTIONS.find((o) => o.key === sort)?.label ?? '';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={customers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={[styles.summaryCard, { backgroundColor: colors.primary }]}>
              <View style={styles.summaryTopRow}>
                <Text style={styles.summaryLabel}>Tổng công nợ</Text>
                <View style={styles.summaryStats}>
                  <View style={styles.statPill}>
                    <Text style={styles.statText}>{debtorCount} khách đang nợ</Text>
                  </View>
                  {overdueCount > 0 ? (
                    <View style={[styles.statPill, styles.statPillWarn]}>
                      <Text style={styles.statText}>{overdueCount} quá hạn</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Text style={styles.summaryValue}>{formatVnd(totalDebt)}</Text>
            </View>

            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm theo tên, SĐT, ghi chú..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.text }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {FILTER_OPTIONS.map((opt) => {
                const selected = filter === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setFilter(opt.key)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: selected ? colors.primary : colors.surface,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: selected ? colors.primaryText : colors.text },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sortRow}>
              <Text style={[styles.resultCount, { color: colors.textMuted }]}>
                {customers.length} khách hàng
              </Text>
              <Pressable
                onPress={() => setSortMenuOpen(true)}
                style={[
                  styles.sortBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="swap-vertical-outline" size={14} color={colors.primary} />
                <Text style={[styles.sortText, { color: colors.primary }]}>{currentSortLabel}</Text>
                <Ionicons name="chevron-down" size={14} color={colors.primary} />
              </Pressable>
            </View>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <CustomerCard
            customer={item}
            onPress={() => router.push(`/customer/${item.id}`)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="book-outline" size={44} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có khách hàng phù hợp</Text>
            <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
              Bấm nút “+ Thêm khách” ở góc dưới để bắt đầu ghi nợ.
            </Text>
          </View>
        }
      />

      <Pressable
        onPress={() => router.push('/customer/form')}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: colors.primary,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Ionicons name="person-add-outline" size={17} color={colors.primaryText} />
        <Text style={[styles.fabText, { color: colors.primaryText }]}>Thêm khách</Text>
      </Pressable>

      <Modal
        visible={sortMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortMenuOpen(false)}
      >
        <Pressable
          style={[styles.sortBackdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setSortMenuOpen(false)}
        >
          <View style={[styles.sortSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sortSheetTitle, { color: colors.text }]}>Sắp xếp theo</Text>
            {SORT_OPTIONS.map((opt) => {
              const selected = opt.key === sort;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => {
                    setSort(opt.key);
                    setSortMenuOpen(false);
                  }}
                  style={[
                    styles.sortOption,
                    selected && { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.sortOptionText,
                      { color: selected ? colors.primarySoftText : colors.text },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark" size={18} color={colors.primarySoftText} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingRight: 4 },
  listContent: { padding: 14, paddingBottom: 96 },
  headerBlock: { gap: 12, marginBottom: 12 },
  summaryCard: {
    borderRadius: 18,
    padding: 18,
    gap: 6,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryLabel: { fontSize: 13, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  summaryValue: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  summaryStats: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' },
  statPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statPillWarn: { backgroundColor: '#DC2626' },
  statText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15 },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: { fontSize: 13, fontWeight: '700' },
  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  resultCount: { fontSize: 12, fontWeight: '600' },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  sortText: { fontSize: 12, fontWeight: '700' },
  sortBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sortSheet: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  sortSheetTitle: {
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  sortOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
  },
  sortOptionText: { fontSize: 14, fontWeight: '600' },
  separator: { height: 10 },
  empty: { alignItems: 'center', paddingVertical: 48, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  fabText: { fontSize: 13, fontWeight: '700' },
});
