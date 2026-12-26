import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BankPickerModal } from '../src/components/BankPickerModal';
import { QrShareModal } from '../src/components/QrShareModal';
import { DEFAULT_APP_SETTINGS, type QrMode } from '../src/domain/types';
import { deleteReceiptFile, getReceiptUri, pickStaticQrImage } from '../src/services/images';
import { syncDueDateNotifications } from '../src/services/notifications';
import { useAppDb } from '../src/theme/theme';

export default function SettingsScreen() {
  const { repo, colors, settings, updateSettings, setThemeMode } = useAppDb();

  const [shopName, setShopName] = useState(settings.shopName);
  const [bankBin, setBankBin] = useState(settings.bankBin);
  const [bankShortName, setBankShortName] = useState(settings.bankShortName);
  const [bankAccount, setBankAccount] = useState(settings.bankAccount);
  const [bankAccountName, setBankAccountName] = useState(settings.bankAccountName);
  const [qrMode, setQrMode] = useState<QrMode>(settings.qrMode);

  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const staticQrUri = getReceiptUri(settings.staticQrFilename);

  const handleSave = async () => {
    try {
      setSaving(true);
      await updateSettings({
        shopName: shopName.trim() || DEFAULT_APP_SETTINGS.shopName,
        bankBin: bankBin.trim(),
        bankShortName: bankShortName.trim(),
        bankAccount: bankAccount.trim(),
        bankAccountName: bankAccountName.trim().toUpperCase(),
        qrMode,
      });
      Alert.alert('Đã lưu', 'Cài đặt cửa hàng và thanh toán đã được cập nhật.');
    } catch (err) {
      Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickStaticQr = async () => {
    try {
      const filename = await pickStaticQrImage();
      if (!filename) return;
      const old = settings.staticQrFilename;
      await updateSettings({ staticQrFilename: filename });
      if (old && old !== filename) deleteReceiptFile(old);
      Alert.alert('Thành công', 'Đã lưu ảnh QR cố định dự phòng.');
    } catch (err) {
      Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể chọn ảnh QR.');
    }
  };

  const handleRemoveStaticQr = () => {
    Alert.alert('Xóa ảnh QR dự phòng', 'Bạn muốn gỡ ảnh QR cố định khỏi cài đặt?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          const old = settings.staticQrFilename;
          await updateSettings({
            staticQrFilename: null,
            qrMode: qrMode === 'static_image' ? 'vietqr' : qrMode,
          });
          setQrMode((m) => (m === 'static_image' ? 'vietqr' : m));
          deleteReceiptFile(old);
        },
      },
    ]);
  };

  const handleToggleNotifications = async (enabled: boolean) => {
    await updateSettings({ notificationsEnabled: enabled });
    if (repo) {
      void syncDueDateNotifications(repo);
    }
  };

  const previewSettings = {
    ...settings,
    shopName: shopName.trim() || DEFAULT_APP_SETTINGS.shopName,
    bankBin: bankBin.trim(),
    bankShortName: bankShortName.trim(),
    bankAccount: bankAccount.trim(),
    bankAccountName: bankAccountName.trim().toUpperCase(),
    qrMode,
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Thông tin cửa hàng</Text>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Tên cửa hàng</Text>
          <TextInput
            value={shopName}
            onChangeText={setShopName}
            placeholder="VD: Dịch vụ Giặt Là Hải Hạ"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          Thanh toán & Mã VietQR (Offline)
        </Text>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Ngân hàng</Text>
          <Pressable
            onPress={() => setBankPickerOpen(true)}
            style={[
              styles.pickerBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.pickerText, { color: bankBin ? colors.text : colors.textMuted }]}>
              {bankShortName || (bankBin ? `Mã ${bankBin}` : 'Chọn ngân hàng nhận tiền')}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Số tài khoản</Text>
          <TextInput
            value={bankAccount}
            onChangeText={setBankAccount}
            keyboardType="number-pad"
            placeholder="Nhập số tài khoản"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Tên chủ tài khoản</Text>
          <TextInput
            value={bankAccountName}
            onChangeText={setBankAccountName}
            autoCapitalize="characters"
            placeholder="VD: NGUYEN VAN A"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Chế độ QR mặc định</Text>
          <View style={[styles.segment, { backgroundColor: colors.surfaceAlt }]}>
            <Pressable
              onPress={() => setQrMode('vietqr')}
              style={[
                styles.segmentItem,
                qrMode === 'vietqr' && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: qrMode === 'vietqr' ? colors.primaryText : colors.textMuted },
                ]}
              >
                VietQR tự động
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setQrMode('static_image')}
              style={[
                styles.segmentItem,
                qrMode === 'static_image' && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: qrMode === 'static_image' ? colors.primaryText : colors.textMuted },
                ]}
              >
                Ảnh QR dự phòng
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.qrActionsRow}>
          <Pressable
            onPress={() => setPreviewOpen(true)}
            style={[
              styles.outlineBtn,
              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
            ]}
          >
            <Ionicons name="qr-code-outline" size={18} color={colors.primarySoftText} />
            <Text style={[styles.outlineBtnText, { color: colors.primarySoftText }]}>Quét thử ngay</Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.saveSmallBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.saveSmallText, { color: colors.primaryText }]}>
              {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <Text style={[styles.label, { color: colors.textMuted }]}>Ảnh QR cố định dự phòng</Text>
        <View style={styles.staticQrRow}>
          {staticQrUri ? (
            <Image source={{ uri: staticQrUri }} style={styles.staticQrThumb} />
          ) : null}
          <View style={styles.staticQrBtns}>
            <Pressable
              onPress={handlePickStaticQr}
              style={[
                styles.outlineBtn,
                { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
              ]}
            >
              <Ionicons name="image-outline" size={18} color={colors.text} />
              <Text style={[styles.outlineBtnText, { color: colors.text }]}>
                {staticQrUri ? 'Đổi ảnh QR' : 'Tải ảnh QR từ máy'}
              </Text>
            </Pressable>
            {staticQrUri ? (
              <Pressable onPress={handleRemoveStaticQr} style={styles.removeLink}>
                <Text style={[styles.removeLinkText, { color: colors.debt }]}>Gỡ ảnh dự phòng</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Thông báo & Giao diện</Text>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchLabel, { color: colors.text }]}>
              Nhắc hẹn trả lúc 21:00
            </Text>
            <Text style={[styles.switchDesc, { color: colors.textMuted }]}>
              Thông báo cục bộ trên máy khi đến ngày khách hẹn trả nợ
            </Text>
          </View>
          <Switch
            value={settings.notificationsEnabled}
            onValueChange={handleToggleNotifications}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={[styles.switchLabel, { color: colors.text }]}>Giao diện tối</Text>
            <Text style={[styles.switchDesc, { color: colors.textMuted }]}>
              {colors.isDark ? 'Đang bật chế độ tối' : 'Đang bật chế độ sáng'}
            </Text>
          </View>
          <Switch
            value={colors.isDark}
            onValueChange={(enabled) => void setThemeMode(enabled ? 'dark' : 'light')}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
      </View>

      <Pressable
        onPress={() => router.push('/backup')}
        style={[
          styles.linkCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.linkIcon, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="cloud-upload-outline" size={22} color={colors.primarySoftText} />
        </View>
        <View style={styles.linkTextWrap}>
          <Text style={[styles.linkTitle, { color: colors.text }]}>Sao lưu & Khôi phục dữ liệu</Text>
          <Text style={[styles.linkDesc, { color: colors.textMuted }]}>
            Xuất 1 file kèm ảnh hóa đơn để lưu lên Google Drive
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      <BankPickerModal
        visible={bankPickerOpen}
        selectedBin={bankBin}
        onSelect={(bank) => {
          setBankBin(bank.bin);
          setBankShortName(bank.shortName);
        }}
        onClose={() => setBankPickerOpen(false)}
      />

      <QrShareModal
        visible={previewOpen}
        settings={previewSettings}
        amount={10000}
        purpose="Kiem tra ma QR"
        title="Quét thử mã QR"
        onClose={() => setPreviewOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  pickerText: { fontSize: 15, fontWeight: '600' },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 4 },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  qrActionsRow: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700' },
  saveSmallBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 11,
  },
  saveSmallText: { fontSize: 14, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  staticQrRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  staticQrThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#FFFFFF' },
  staticQrBtns: { flex: 1, gap: 8 },
  removeLink: { alignSelf: 'flex-start', paddingVertical: 2 },
  removeLinkText: { fontSize: 12, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchInfo: { flex: 1, gap: 2 },
  switchLabel: { fontSize: 14, fontWeight: '600' },
  switchDesc: { fontSize: 12 },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  linkIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkTextWrap: { flex: 1, gap: 2 },
  linkTitle: { fontSize: 15, fontWeight: '700' },
  linkDesc: { fontSize: 12 },
});
