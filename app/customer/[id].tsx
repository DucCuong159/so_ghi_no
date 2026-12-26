import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AmountQuickPad } from '../../src/components/AmountQuickPad';
import { QrShareModal } from '../../src/components/QrShareModal';
import { ReceiptViewerModal } from '../../src/components/ReceiptViewerModal';
import { TransactionRow } from '../../src/components/TransactionRow';
import {
  formatDateVi,
  formatVnd,
  parsePhotoFilenames,
  serializePhotoFilenames,
  toLocalDateKey,
} from '../../src/domain/format';
import { buildDebtStatementText } from '../../src/domain/statement';
import type { CustomerSummary, Transaction } from '../../src/domain/types';
import { callPhoneNumber, openZaloChat } from '../../src/services/contacts';
import {
  deleteReceiptFile,
  getReceiptUri,
  pickReceiptImage,
  pickReceiptImages,
} from '../../src/services/images';
import { syncDueDateNotifications } from '../../src/services/notifications';
import { useAppDb } from '../../src/theme/theme';

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo, colors, settings } = useAppDb();
  const navigation = useNavigation();

  const [customer, setCustomer] = useState<CustomerSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [latestPayoffId, setLatestPayoffId] = useState<string | null>(null);

  // Debt modal (create or edit open debt)
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [debtAmount, setDebtAmount] = useState(0);
  const [debtNote, setDebtNote] = useState('');
  const [debtPhotoList, setDebtPhotoList] = useState<string[]>([]);
  const [debtDate, setDebtDate] = useState<Date>(() => new Date());
  const [showDebtDatePicker, setShowDebtDatePicker] = useState(false);
  const [savingDebt, setSavingDebt] = useState(false);

  // Payoff modal (100% full only)
  const [payoffModalOpen, setPayoffModalOpen] = useState(false);
  const [payoffNote, setPayoffNote] = useState('');
  const [payoffPhoto, setPayoffPhoto] = useState<string | null>(null);
  const [savingPayoff, setSavingPayoff] = useState(false);

  // Other modals
  const [qrVisible, setQrVisible] = useState(false);
  const [viewingPhotoUris, setViewingPhotoUris] = useState<string[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const loadData = useCallback(async () => {
    if (!repo || !id) return;
    const [summary, txs, latestPayoff] = await Promise.all([
      repo.getCustomerSummary(id),
      repo.listTransactions(id),
      repo.getLatestPayoffId(id),
    ]);
    setCustomer(summary);
    setTransactions(txs);
    setLatestPayoffId(latestPayoff);
  }, [repo, id]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const handleDeleteCustomer = useCallback(() => {
    if (!repo || !customer) return;
    Alert.alert(
      'Xóa khách hàng',
      `Xóa "${customer.name}" cùng toàn bộ lịch sử giao dịch? Thao tác này không thể hoàn tác.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            const photos = await repo.deleteCustomer(customer.id);
            for (const f of photos) deleteReceiptFile(f);
            void syncDueDateNotifications(repo);
            router.back();
          },
        },
      ]
    );
  }, [repo, customer]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: customer?.name ?? 'Chi tiết khách hàng',
      headerRight: () =>
        customer ? (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push(`/customer/form?id=${customer.id}`)}
              hitSlop={8}
            >
              <Ionicons name="create-outline" size={22} color={colors.text} />
            </Pressable>
            <Pressable onPress={handleDeleteCustomer} hitSlop={8}>
              <Ionicons name="trash-outline" size={21} color={colors.debt} />
            </Pressable>
          </View>
        ) : null,
    });
  }, [navigation, customer, colors.text, colors.debt, handleDeleteCustomer]);

  const openDebts = useMemo(
    () => transactions.filter((t) => t.type === 'debt' && t.settledByPayoffId === null),
    [transactions]
  );
  const settledHistory = useMemo(
    () => transactions.filter((t) => t.type === 'payoff' || t.settledByPayoffId !== null),
    [transactions]
  );

  const statementText = useMemo(() => {
    if (!customer) return '';
    return buildDebtStatementText({
      customer,
      unpaidDebts: openDebts,
      balance: customer.balance,
      settings,
    });
  }, [customer, openDebts, settings]);

  const openAddDebt = () => {
    setEditingTx(null);
    setDebtAmount(0);
    setDebtNote('');
    setDebtPhotoList([]);
    setDebtDate(new Date());
    setShowDebtDatePicker(false);
    setDebtModalOpen(true);
  };

  const openEditDebt = (tx: Transaction) => {
    setEditingTx(tx);
    setDebtAmount(tx.amount);
    setDebtNote(tx.note);
    setDebtPhotoList(parsePhotoFilenames(tx.photoFilename));
    const parsed = new Date(tx.occurredAt);
    setDebtDate(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
    setShowDebtDatePicker(false);
    setDebtModalOpen(true);
  };

  const handleDebtDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDebtDatePicker(false);
    if (event.type === 'set' && selected) {
      const now = new Date();
      const isToday = toLocalDateKey(selected) === toLocalDateKey(now);
      const next = new Date(
        selected.getFullYear(),
        selected.getMonth(),
        selected.getDate(),
        isToday ? now.getHours() : 12,
        isToday ? now.getMinutes() : 0,
        0,
        0
      );
      setDebtDate(next);
    }
  };

  // Track unsaved newly picked photos so canceling/removing cleans up orphans
  const getOriginalDebtPhotos = () => new Set(parsePhotoFilenames(editingTx?.photoFilename));

  const closeDebtModal = () => {
    const originals = getOriginalDebtPhotos();
    for (const filename of debtPhotoList) {
      if (!originals.has(filename)) {
        deleteReceiptFile(filename);
      }
    }
    setShowDebtDatePicker(false);
    setDebtModalOpen(false);
  };

  const closePayoffModal = () => {
    if (payoffPhoto) {
      deleteReceiptFile(payoffPhoto);
      setPayoffPhoto(null);
    }
    setPayoffModalOpen(false);
  };

  const handlePickDebtPhoto = async (source: 'camera' | 'library') => {
    try {
      const added = await pickReceiptImages(source);
      if (added.length > 0) {
        setDebtPhotoList((prev) => [...prev, ...added]);
      }
    } catch (err) {
      Alert.alert('Ảnh hóa đơn', err instanceof Error ? err.message : 'Không thể lấy ảnh.');
    }
  };

  const handleRemoveDebtPhoto = (filename: string) => {
    const originals = getOriginalDebtPhotos();
    if (!originals.has(filename)) {
      deleteReceiptFile(filename);
    }
    setDebtPhotoList((prev) => prev.filter((item) => item !== filename));
  };

  const handleSaveDebt = async () => {
    if (!repo || !customer) return;
    if (debtAmount <= 0) {
      Alert.alert('Thiếu số tiền', 'Vui lòng nhập số tiền lớn hơn 0.');
      return;
    }
    try {
      setSavingDebt(true);
      const serializedPhotos = serializePhotoFilenames(debtPhotoList);
      if (editingTx) {
        const previousPhotos = parsePhotoFilenames(editingTx.photoFilename);
        const keptSet = new Set(debtPhotoList);
        await repo.updateDebt(editingTx.id, {
          amount: debtAmount,
          note: debtNote,
          photoFilename: serializedPhotos,
          occurredAt: debtDate.toISOString(),
        });
        for (const prev of previousPhotos) {
          if (!keptSet.has(prev)) {
            deleteReceiptFile(prev);
          }
        }
      } else {
        await repo.addDebt({
          customerId: customer.id,
          amount: debtAmount,
          note: debtNote,
          photoFilename: serializedPhotos,
          occurredAt: debtDate.toISOString(),
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDebtModalOpen(false);
      await loadData();
      void syncDueDateNotifications(repo);
    } catch (err) {
      Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể lưu.');
    } finally {
      setSavingDebt(false);
    }
  };

  const handleDeleteOpenDebt = (tx: Transaction) => {
    if (!repo) return;
    Alert.alert('Xóa khoản nợ', `Xóa khoản ${formatVnd(tx.amount)}?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            const removedPhoto = await repo.deleteOpenDebt(tx.id);
            for (const f of parsePhotoFilenames(removedPhoto)) {
              deleteReceiptFile(f);
            }
            await loadData();
            void syncDueDateNotifications(repo);
          } catch (err) {
            Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể xóa giao dịch.');
          }
        },
      },
    ]);
  };

  const handlePickPayoffPhoto = async (source: 'camera' | 'library') => {
    try {
      const filename = await pickReceiptImage(source);
      if (filename) {
        if (payoffPhoto) deleteReceiptFile(payoffPhoto);
        setPayoffPhoto(filename);
      }
    } catch (err) {
      Alert.alert('Ảnh bill', err instanceof Error ? err.message : 'Không thể lấy ảnh.');
    }
  };

  const handleConfirmPayoff = async () => {
    if (!repo || !customer) return;
    try {
      setSavingPayoff(true);
      await repo.payoffCustomer({
        customerId: customer.id,
        note: payoffNote.trim() || 'Trả hết công nợ',
        photoFilename: payoffPhoto,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPayoffModalOpen(false);
      setPayoffNote('');
      setPayoffPhoto(null);
      await loadData();
      void syncDueDateNotifications(repo);
    } catch (err) {
      Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể tất toán.');
    } finally {
      setSavingPayoff(false);
    }
  };

  const handleUndoPayoff = (tx: Transaction) => {
    if (!repo) return;
    Alert.alert(
      'Hoàn tác Trả hết',
      `Hoàn tác lần trả hết ${formatVnd(tx.amount)}? Các khoản nợ thuộc kỳ này sẽ được mở lại.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Hoàn tác',
          style: 'destructive',
          onPress: async () => {
            try {
              const removedPhoto = await repo.undoLatestPayoff(tx.id);
              for (const f of parsePhotoFilenames(removedPhoto)) {
                deleteReceiptFile(f);
              }
              await loadData();
              void syncDueDateNotifications(repo);
            } catch (err) {
              Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể hoàn tác.');
            }
          },
        },
      ]
    );
  };

  const handleDateChange = async (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (!repo || !customer) return;
    if (event.type === 'set' && selected) {
      await repo.updateCustomerDueDate(customer.id, toLocalDateKey(selected));
      await loadData();
      void syncDueDateNotifications(repo);
    }
  };

  const handleClearDueDate = async () => {
    if (!repo || !customer) return;
    await repo.updateCustomerDueDate(customer.id, null);
    await loadData();
    void syncDueDateNotifications(repo);
  };

  if (!customer) {
    return (
      <View style={[styles.emptyScreen, { backgroundColor: colors.background }]}>
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>Không tìm thấy khách hàng.</Text>
      </View>
    );
  }

  const pickerDate = (() => {
    if (!customer.dueDate) return new Date();
    const parts = customer.dueDate.split('-').map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  })();

  const debtPhotoItems = debtPhotoList
    .map((filename) => ({ filename, uri: getReceiptUri(filename) }))
    .filter((item): item is { filename: string; uri: string } => Boolean(item.uri));
  const payoffPhotoUri = getReceiptUri(payoffPhoto);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.balanceCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.balanceLabel, { color: colors.textMuted }]}>
            Tổng dư nợ hiện tại
          </Text>
          <Text
            style={[
              styles.balanceValue,
              { color: customer.balance > 0 ? colors.debt : colors.success },
            ]}
          >
            {formatVnd(customer.balance)}
          </Text>

          {customer.phone ? (
            <Text style={[styles.phoneText, { color: colors.textMuted }]}>{customer.phone}</Text>
          ) : null}
          {customer.note ? (
            <Text style={[styles.noteText, { color: colors.textMuted }]}>{customer.note}</Text>
          ) : null}

          {customer.balance > 0 ? (
            <View style={styles.dueRow}>
              <Pressable
                onPress={() => setShowDatePicker(true)}
                style={[
                  styles.dueChip,
                  {
                    backgroundColor:
                      customer.dueStatus === 'overdue'
                        ? colors.debtSoft
                        : customer.dueStatus === 'due_soon'
                          ? colors.warningSoft
                          : colors.surfaceAlt,
                  },
                ]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={15}
                  color={
                    customer.dueStatus === 'overdue'
                      ? colors.debt
                      : customer.dueStatus === 'due_soon'
                        ? colors.warning
                        : colors.primary
                  }
                />
                <Text
                  style={[
                    styles.dueChipText,
                    {
                      color:
                        customer.dueStatus === 'overdue'
                          ? colors.debt
                          : customer.dueStatus === 'due_soon'
                            ? colors.warning
                            : colors.text,
                    },
                  ]}
                >
                  {customer.dueDate
                    ? `Hẹn trả: ${formatDateVi(customer.dueDate)}`
                    : 'Đặt ngày hẹn trả'}
                </Text>
              </Pressable>
              {customer.dueDate ? (
                <Pressable onPress={handleClearDueDate} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={[styles.settledBanner, { backgroundColor: colors.successSoft }]}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.settledBannerText, { color: colors.success }]}>
                Khách đã trả hết nợ
              </Text>
            </View>
          )}
        </View>

        <View style={styles.quickBar}>
          <Pressable
            onPress={() => customer.phone && void callPhoneNumber(customer.phone)}
            disabled={!customer.phone}
            style={[
              styles.quickBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: customer.phone ? 1 : 0.45,
              },
            ]}
          >
            <Ionicons name="call-outline" size={20} color={colors.primary} />
            <Text style={[styles.quickBtnText, { color: colors.text }]}>Gọi</Text>
          </Pressable>

          <Pressable
            onPress={() => customer.phone && void openZaloChat(customer.phone)}
            disabled={!customer.phone}
            style={[
              styles.quickBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: customer.phone ? 1 : 0.45,
              },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0068FF" />
            <Text style={[styles.quickBtnText, { color: colors.text }]}>Zalo</Text>
          </Pressable>

          <Pressable
            onPress={() => setQrVisible(true)}
            style={[
              styles.quickBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="qr-code-outline" size={20} color={colors.primary} />
            <Text style={[styles.quickBtnText, { color: colors.text }]}>Nhắc nợ & QR</Text>
          </Pressable>
        </View>

        <View style={styles.primaryActions}>
          <Pressable
            onPress={openAddDebt}
            style={[styles.primaryBtn, { backgroundColor: colors.debt }]}
          >
            <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Ghi nợ</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setPayoffNote('');
              setPayoffPhoto(null);
              setPayoffModalOpen(true);
            }}
            disabled={customer.balance <= 0}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: customer.balance > 0 ? colors.success : colors.surfaceAlt,
              },
            ]}
          >
            <Ionicons
              name="checkmark-done-outline"
              size={20}
              color={customer.balance > 0 ? '#FFFFFF' : colors.textMuted}
            />
            <Text
              style={[
                styles.primaryBtnText,
                { color: customer.balance > 0 ? '#FFFFFF' : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              Trả hết
            </Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Kỳ nợ hiện tại ({openDebts.length})
          </Text>
          {openDebts.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Không có khoản nợ nào đang mở.
              </Text>
            </View>
          ) : (
            openDebts.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                isLatestPayoff={false}
                onPressPhotos={setViewingPhotoUris}
                onEdit={openEditDebt}
                onDelete={handleDeleteOpenDebt}
              />
            ))
          )}
        </View>

        {settledHistory.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
              Lịch sử đã tất toán ({settledHistory.length})
            </Text>
            {settledHistory.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                isLatestPayoff={tx.id === latestPayoffId}
                onPressPhotos={setViewingPhotoUris}
                onUndoPayoff={handleUndoPayoff}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      {showDatePicker ? (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display="default"
          onChange={handleDateChange}
        />
      ) : null}

      {/* Add / Edit Debt Modal */}
      <Modal
        visible={debtModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closeDebtModal}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingTx ? 'Sửa khoản nợ' : 'Ghi nợ mới'}
              </Text>
              <Pressable onPress={closeDebtModal} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
              <AmountQuickPad value={debtAmount} onChange={setDebtAmount} />

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Ngày nợ</Text>
                <Pressable
                  onPress={() => setShowDebtDatePicker(true)}
                  style={[
                    styles.datePickerBtn,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                  <Text style={[styles.datePickerText, { color: colors.text }]}>
                    {formatDateVi(toLocalDateKey(debtDate))}
                  </Text>
                </Pressable>
                {showDebtDatePicker ? (
                  <DateTimePicker
                    value={debtDate}
                    mode="date"
                    display="default"
                    onChange={handleDebtDateChange}
                  />
                ) : null}
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                  Ghi chú mặt hàng
                </Text>
                <TextInput
                  value={debtNote}
                  onChangeText={setDebtNote}
                  placeholder="VD: Giặt 2 chăn + 3kg quần áo"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                  Ảnh hóa đơn (tùy chọn{debtPhotoItems.length > 0 ? ` · ${debtPhotoItems.length} ảnh` : ''})
                </Text>
                <View style={styles.photoBtnRow}>
                  <Pressable
                    onPress={() => handlePickDebtPhoto('camera')}
                    style={[
                      styles.photoBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.primary} />
                    <Text style={[styles.photoBtnText, { color: colors.text }]}>Chụp ảnh</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handlePickDebtPhoto('library')}
                    style={[
                      styles.photoBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={18} color={colors.primary} />
                    <Text style={[styles.photoBtnText, { color: colors.text }]}>Chọn ảnh</Text>
                  </Pressable>
                </View>
                {debtPhotoItems.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.previewList}
                  >
                    {debtPhotoItems.map((item) => (
                      <View key={item.filename} style={styles.previewWrap}>
                        <Image source={{ uri: item.uri }} style={styles.previewImg} />
                        <Pressable
                          onPress={() => handleRemoveDebtPhoto(item.filename)}
                          style={styles.removeImgBtn}
                        >
                          <Ionicons name="close-circle" size={24} color={colors.debt} />
                        </Pressable>
                      </View>
                    ))}
                  </ScrollView>
                ) : null}
              </View>

              <Pressable
                onPress={handleSaveDebt}
                disabled={savingDebt}
                style={[styles.confirmBtn, { backgroundColor: colors.debt }]}
              >
                <Text style={styles.confirmBtnText}>
                  {savingDebt ? 'Đang lưu...' : 'Lưu'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Payoff 100% Modal */}
      <Modal
        visible={payoffModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closePayoffModal}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Xác nhận trả hết
              </Text>
              <Pressable onPress={closePayoffModal} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
              <View style={[styles.payoffSummary, { backgroundColor: colors.successSoft }]}>
                <Text style={[styles.payoffLabel, { color: colors.success }]}>
                  Tổng số tiền khách thanh toán
                </Text>
                <Text style={[styles.payoffAmount, { color: colors.success }]}>
                  {formatVnd(customer.balance)}
                </Text>
                <Text style={[styles.payoffSub, { color: colors.textMuted }]}>
                  {openDebts.length} khoản nợ sẽ được khóa tất toán và xóa hạn hẹn trả.
                </Text>
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                  Ghi chú (tùy chọn)
                </Text>
                <TextInput
                  value={payoffNote}
                  onChangeText={setPayoffNote}
                  placeholder="VD: Đã chuyển khoản / Tiền mặt"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                  Ảnh bill chuyển khoản (tùy chọn)
                </Text>
                <View style={styles.photoBtnRow}>
                  <Pressable
                    onPress={() => handlePickPayoffPhoto('camera')}
                    style={[
                      styles.photoBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.primary} />
                    <Text style={[styles.photoBtnText, { color: colors.text }]}>Chụp bill</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handlePickPayoffPhoto('library')}
                    style={[
                      styles.photoBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="images-outline" size={18} color={colors.primary} />
                    <Text style={[styles.photoBtnText, { color: colors.text }]}>Chọn bill</Text>
                  </Pressable>
                </View>
                {payoffPhotoUri ? (
                  <View style={styles.previewWrap}>
                    <Image source={{ uri: payoffPhotoUri }} style={styles.previewImg} />
                    <Pressable
                      onPress={() => {
                        if (payoffPhoto) deleteReceiptFile(payoffPhoto);
                        setPayoffPhoto(null);
                      }}
                      style={styles.removeImgBtn}
                    >
                      <Ionicons name="close-circle" size={24} color={colors.debt} />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={handleConfirmPayoff}
                disabled={savingPayoff}
                style={[styles.confirmBtn, { backgroundColor: colors.success }]}
              >
                <Text style={styles.confirmBtnText}>
                  {savingPayoff
                    ? 'Đang xử lý...'
                    : `Xác nhận Trả hết (${formatVnd(customer.balance)})`}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <QrShareModal
        visible={qrVisible}
        settings={settings}
        amount={customer.balance}
        purpose={`Tra no ${customer.name}`}
        statementText={statementText}
        customerPhone={customer.phone}
        onClose={() => setQrVisible(false)}
      />

      <ReceiptViewerModal
        uris={viewingPhotoUris}
        onClose={() => setViewingPhotoUris([])}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  emptyScreen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 14 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingRight: 4 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  balanceCard: { borderRadius: 18, borderWidth: 1, padding: 18, alignItems: 'center', gap: 6 },
  balanceLabel: { fontSize: 13, fontWeight: '600' },
  balanceValue: { fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
  phoneText: { fontSize: 14, fontWeight: '600' },
  noteText: { fontSize: 13, textAlign: 'center' },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  dueChipText: { fontSize: 13, fontWeight: '700' },
  settledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginTop: 6,
  },
  settledBannerText: { fontSize: 13, fontWeight: '700' },
  quickBar: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickBtnText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  primaryActions: { flexDirection: 'row', gap: 10 },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '700', paddingHorizontal: 2 },
  emptyBox: { borderWidth: 1, borderRadius: 12, padding: 18, alignItems: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: { maxHeight: '90%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalBody: { gap: 14, paddingBottom: 16 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  datePickerText: { fontSize: 15, fontWeight: '600' },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 46,
  },
  photoBtnRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
  },
  photoBtnText: { fontSize: 13, fontWeight: '700' },
  previewList: { flexDirection: 'row', gap: 12, paddingTop: 10, paddingRight: 8 },
  previewWrap: { alignSelf: 'flex-start' },
  previewImg: { width: 110, height: 110, borderRadius: 10 },
  removeImgBtn: { position: 'absolute', top: -8, right: -8, backgroundColor: '#FFFFFF', borderRadius: 12 },
  confirmBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  confirmBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  payoffSummary: { borderRadius: 14, padding: 16, alignItems: 'center', gap: 4 },
  payoffLabel: { fontSize: 13, fontWeight: '600' },
  payoffAmount: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  payoffSub: { fontSize: 12, textAlign: 'center', marginTop: 2 },
});
