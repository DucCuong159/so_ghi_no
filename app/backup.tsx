import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatDateTimeVi } from '../src/domain/format';
import type { BackupBundle } from '../src/domain/types';
import {
  applyBackupRestore,
  exportBackupFile,
  pickAndParseBackupFile,
} from '../src/services/backup';
import { syncDueDateNotifications } from '../src/services/notifications';
import { useAppDb } from '../src/theme/theme';

export default function BackupScreen() {
  const { repo, colors, refreshSettings } = useAppDb();
  const [busy, setBusy] = useState(false);
  const [lastExportInfo, setLastExportInfo] = useState<string | null>(null);
  const [pendingBundle, setPendingBundle] = useState<BackupBundle | null>(null);

  const handleExport = async () => {
    if (!repo) return;
    try {
      setBusy(true);
      const result = await exportBackupFile(repo);
      setLastExportInfo(
        `Đã tạo ${result.filename} (${result.customerCount} khách, ${result.transactionCount} giao dịch, ${result.imageCount} ảnh).`
      );
    } catch (err) {
      Alert.alert(
        'Lỗi sao lưu',
        err instanceof Error ? err.message : 'Không thể tạo file sao lưu.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePickRestore = async () => {
    try {
      setBusy(true);
      const bundle = await pickAndParseBackupFile();
      if (!bundle) return;
      setPendingBundle(bundle);
    } catch (err) {
      Alert.alert(
        'File không hợp lệ',
        err instanceof Error ? err.message : 'Không thể đọc file sao lưu này.'
      );
    } finally {
      setBusy(false);
    }
  };

  const executeRestore = async (mode: 'merge' | 'overwrite') => {
    if (!repo || !pendingBundle) return;
    try {
      setBusy(true);
      await applyBackupRestore(repo, pendingBundle, mode);
      await refreshSettings();
      void syncDueDateNotifications(repo);
      setPendingBundle(null);
      Alert.alert(
        'Khôi phục thành công',
        mode === 'merge'
          ? 'Đã gộp dữ liệu từ file sao lưu vào máy.'
          : 'Đã ghi đè toàn bộ dữ liệu bằng file sao lưu.'
      );
    } catch (err) {
      Alert.alert(
        'Lỗi khôi phục',
        err instanceof Error ? err.message : 'Không thể khôi phục dữ liệu.'
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmOverwrite = () => {
    Alert.alert(
      'Xác nhận ghi đè toàn bộ',
      'Toàn bộ khách hàng, giao dịch và ảnh hiện tại trên máy sẽ bị thay thế bằng dữ liệu trong file sao lưu. Bạn chắc chắn muốn tiếp tục?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Ghi đè',
          style: 'destructive',
          onPress: () => void executeRestore('overwrite'),
        },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.infoCard,
          { backgroundColor: colors.primarySoft, borderColor: colors.primary },
        ]}
      >
        <Ionicons name="information-circle-outline" size={22} color={colors.primary} />
        <Text style={[styles.infoText, { color: colors.text }]}>
          Ứng dụng lưu dữ liệu 100% offline trên máy. Khi bấm{' '}
          <Text style={styles.bold}>Sao lưu</Text>, app sẽ xuất 1 file json duy nhất có kèm
          đầy đủ ảnh hóa đơn đã nén — bạn chọn lưu thẳng lên{' '}
          <Text style={styles.bold}>Google Drive</Text>, Zalo hoặc bộ nhớ máy để phòng khi đổi
          điện thoại.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>1. Sao lưu dữ liệu</Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Xuất toàn bộ khách hàng, lịch sử nợ, cài đặt ngân hàng/QR và ảnh hóa đơn vào 1 file.
        </Text>
        <Pressable
          onPress={handleExport}
          disabled={busy}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}
        >
          <Ionicons name="cloud-upload-outline" size={20} color={colors.primaryText} />
          <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
            {busy ? 'Đang xử lý...' : 'Tạo file sao lưu & Chia sẻ'}
          </Text>
        </Pressable>
        {lastExportInfo ? (
          <Text style={[styles.successNote, { color: colors.success }]}>{lastExportInfo}</Text>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>2. Khôi phục dữ liệu</Text>
        <Text style={[styles.cardDesc, { color: colors.textMuted }]}>
          Chọn file json đã sao lưu trước đó từ Google Drive hoặc bộ nhớ máy. App sẽ kiểm tra
          tính toàn vẹn trước khi ghi dữ liệu.
        </Text>
        <Pressable
          onPress={handlePickRestore}
          disabled={busy}
          style={[
            styles.outlineBtn,
            { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
          ]}
        >
          <Ionicons name="folder-open-outline" size={20} color={colors.primary} />
          <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
            Chọn file để khôi phục
          </Text>
        </Pressable>

        {pendingBundle ? (
          <View
            style={[
              styles.previewBox,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.previewTitle, { color: colors.text }]}>
              Xem trước file sao lưu hợp lệ
            </Text>
            <Text style={[styles.previewMeta, { color: colors.textMuted }]}>
              Ngày xuất: {formatDateTimeVi(pendingBundle.exportedAt)}
            </Text>
            <View style={styles.statsRow}>
              <Text style={[styles.statBadge, { color: colors.text }]}>
                {pendingBundle.customers.length} khách
              </Text>
              <Text style={[styles.statBadge, { color: colors.text }]}>
                {pendingBundle.transactions.length} giao dịch
              </Text>
              <Text style={[styles.statBadge, { color: colors.text }]}>
                {Object.keys(pendingBundle.images).length} ảnh
              </Text>
            </View>

            <View style={styles.restoreBtns}>
              <Pressable
                onPress={() => void executeRestore('merge')}
                disabled={busy}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Ionicons name="git-merge-outline" size={18} color={colors.primaryText} />
                <Text style={[styles.primaryBtnText, { color: colors.primaryText }]}>
                  Gộp dữ liệu (An toàn)
                </Text>
              </Pressable>

              <Pressable
                onPress={confirmOverwrite}
                disabled={busy}
                style={[styles.primaryBtn, { backgroundColor: colors.debt }]}
              >
                <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
                <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
                  Ghi đè toàn bộ
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setPendingBundle(null)}
                style={styles.cancelLink}
              >
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>Hủy chọn file</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  infoCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  infoText: { flex: 1, fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardDesc: { fontSize: 13, lineHeight: 19 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
  },
  outlineBtnText: { fontSize: 14, fontWeight: '700' },
  successNote: { fontSize: 12, fontWeight: '600', lineHeight: 18 },
  previewBox: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8, marginTop: 4 },
  previewTitle: { fontSize: 14, fontWeight: '700' },
  previewMeta: { fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  statBadge: { fontSize: 13, fontWeight: '700' },
  restoreBtns: { gap: 8, marginTop: 6 },
  cancelLink: { alignItems: 'center', paddingVertical: 6 },
  cancelText: { fontSize: 13, fontWeight: '600' },
});
