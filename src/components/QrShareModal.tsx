import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';
import { formatVnd } from '../domain/format';
import { DEFAULT_APP_SETTINGS, type AppSettings, type QrMode } from '../domain/types';
import { buildVietQrPayload } from '../domain/vietqr';
import { openZaloChat } from '../services/contacts';
import { getReceiptUri } from '../services/images';
import { useTheme } from '../theme/theme';

interface QrShareModalProps {
  visible: boolean;
  settings: AppSettings;
  amount: number;
  purpose: string;
  statementText?: string;
  customerPhone?: string;
  title?: string;
  onClose: () => void;
}

export function QrShareModal({
  visible,
  settings,
  amount,
  purpose,
  statementText,
  customerPhone,
  title = 'Nhắc nợ & Mã QR',
  onClose,
}: QrShareModalProps) {
  const { colors } = useTheme();
  const cardRef = useRef<ViewShotRef | null>(null);
  const [overrideMode, setOverrideMode] = useState<QrMode | null>(null);
  const [sharing, setSharing] = useState(false);

  const staticQrUri = getReceiptUri(settings.staticQrFilename);

  const vietQrResult = useMemo<{ payload: string | null; error: string | null }>(() => {
    if (!settings.bankBin.trim() || !settings.bankAccount.trim()) {
      return { payload: null, error: 'Chưa cài đặt Ngân hàng / STK.' };
    }
    try {
      const payload = buildVietQrPayload({
        bankBin: settings.bankBin,
        accountNumber: settings.bankAccount,
        amount: amount > 0 ? amount : undefined,
        purpose,
      });
      return { payload, error: null };
    } catch (err) {
      return {
        payload: null,
        error: err instanceof Error ? err.message : 'Không tạo được mã VietQR.',
      };
    }
  }, [settings.bankBin, settings.bankAccount, amount, purpose]);

  const activeMode: QrMode = overrideMode ?? settings.qrMode;
  const canSwitch = Boolean(vietQrResult.payload) && Boolean(staticQrUri);

  const hasStatement = Boolean(statementText?.trim());

  const handleCopyText = async () => {
    if (!statementText) return;
    await Clipboard.setStringAsync(statementText);
    Alert.alert('Đã sao chép', 'Nội dung sao kê đã được sao chép vào bộ nhớ tạm.');
  };

  const handleShareText = async () => {
    if (!statementText) return;
    await Share.share({ message: statementText });
  };

  const handleShareQrImage = async () => {
    try {
      setSharing(true);
      const uri = await cardRef.current?.capture?.();
      if (!uri) {
        Alert.alert('Lỗi', 'Không thể tạo ảnh mã QR.');
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Chia sẻ mã QR chuyển khoản',
        });
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể chia sẻ ảnh QR trên thiết bị này.');
    } finally {
      setSharing(false);
    }
  };

  const handleOpenZalo = async () => {
    if (!customerPhone) return;
    if (statementText) {
      await Clipboard.setStringAsync(statementText);
    }
    if (showVietQr || showStatic) {
      try {
        const uri = await cardRef.current?.capture?.();
        if (uri) {
          const capturedFile = new File(uri);
          const base64 = await capturedFile.base64();
          await new Promise<void>((resolve) => setTimeout(resolve, 150));
          await Clipboard.setImageAsync(base64);
          try {
            if (capturedFile.exists) capturedFile.delete();
          } catch {
            // temp capture cleanup is best-effort
          }
        }
      } catch {
        // Fallback gracefully to text-only clipboard copy if image copy fails
      }
    }
    await openZaloChat(customerPhone);
  };

  const showVietQr = activeMode === 'vietqr' && Boolean(vietQrResult.payload);
  const showStatic = activeMode === 'static_image' && Boolean(staticQrUri);

  const handleClose = () => {
    setOverrideMode(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Pressable onPress={handleClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent}>
            {canSwitch ? (
              <View style={[styles.switchRow, { backgroundColor: colors.surfaceAlt }]}>
                <Pressable
                  onPress={() => setOverrideMode('vietqr')}
                  style={[
                    styles.switchBtn,
                    activeMode === 'vietqr' && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.switchText,
                      { color: activeMode === 'vietqr' ? colors.primaryText : colors.textMuted },
                    ]}
                  >
                    VietQR tự động
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setOverrideMode('static_image')}
                  style={[
                    styles.switchBtn,
                    activeMode === 'static_image' && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.switchText,
                      {
                        color:
                          activeMode === 'static_image' ? colors.primaryText : colors.textMuted,
                      },
                    ]}
                  >
                    Ảnh QR dự phòng
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <ViewShot ref={cardRef} options={{ format: 'png', quality: 0.95 }}>
              <View style={styles.qrCard}>
                <Text style={styles.qrShop}>{settings.shopName || DEFAULT_APP_SETTINGS.shopName}</Text>
                {showVietQr && vietQrResult.payload ? (
                  <>
                    <View style={styles.qrFrame}>
                      <QRCode value={vietQrResult.payload} size={200} />
                    </View>
                    <Text style={styles.qrBank}>{settings.bankShortName || `BIN ${settings.bankBin}`}</Text>
                    <Text style={styles.qrAccount}>{settings.bankAccount}</Text>
                    {settings.bankAccountName ? (
                      <Text style={styles.qrHolder}>{settings.bankAccountName}</Text>
                    ) : null}
                    {amount > 0 ? (
                      <Text style={styles.qrAmount}>{formatVnd(amount)}</Text>
                    ) : null}
                  </>
                ) : showStatic && staticQrUri ? (
                  <>
                    <Image source={{ uri: staticQrUri }} style={styles.staticImg} resizeMode="contain" />
                    {amount > 0 ? (
                      <Text style={styles.qrAmount}>Số tiền cần trả: {formatVnd(amount)}</Text>
                    ) : null}
                  </>
                ) : (
                  <View style={styles.emptyQr}>
                    <Ionicons name="qr-code-outline" size={44} color="#64748B" />
                    <Text style={styles.emptyQrText}>
                      {vietQrResult.error ?? 'Chưa cấu hình mã QR nhận tiền trong Cài đặt.'}
                    </Text>
                  </View>
                )}
              </View>
            </ViewShot>

            {hasStatement ? (
              <View style={[styles.statementBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text style={[styles.statementText, { color: colors.text }]}>{statementText}</Text>
              </View>
            ) : null}

            <View style={styles.btnGrid}>
              {hasStatement ? (
                <>
                  <Pressable
                    onPress={handleCopyText}
                    style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  >
                    <Ionicons name="copy-outline" size={18} color={colors.text} />
                    <Text style={[styles.btnText, { color: colors.text }]}>Sao chép tin nhắn</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleShareText}
                    style={[styles.btn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                  >
                    <Ionicons name="share-social-outline" size={18} color={colors.text} />
                    <Text style={[styles.btnText, { color: colors.text }]}>Chia sẻ tin nhắn</Text>
                  </Pressable>
                </>
              ) : null}

              {(showVietQr || showStatic) ? (
                <Pressable
                  onPress={handleShareQrImage}
                  disabled={sharing}
                  style={[styles.btnPrimary, { backgroundColor: colors.primary }]}
                >
                  <Ionicons name="image-outline" size={18} color={colors.primaryText} />
                  <Text style={[styles.btnPrimaryText, { color: colors.primaryText }]}>
                    {sharing ? 'Đang tạo ảnh...' : 'Chia sẻ ảnh QR'}
                  </Text>
                </Pressable>
              ) : null}

              {customerPhone ? (
                <Pressable
                  onPress={handleOpenZalo}
                  style={[styles.btnPrimary, { backgroundColor: '#0068FF' }]}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={18} color="#FFFFFF" />
                  <Text style={[styles.btnPrimaryText, { color: '#FFFFFF' }]}>
                    {showVietQr || showStatic ? 'Copy ảnh + tin nhắn & Mở Zalo' : 'Copy & Mở Zalo'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 18, fontWeight: '700' },
  scrollContent: { gap: 14, paddingBottom: 16 },
  switchRow: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 4 },
  switchBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  qrCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    minHeight: 372,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrShop: { fontSize: 16, fontWeight: '800', color: '#0F766E' },
  qrFrame: { padding: 10, backgroundColor: '#FFFFFF', borderRadius: 12 },
  qrBank: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  qrAccount: { fontSize: 16, fontWeight: '800', color: '#0F172A', fontVariant: ['tabular-nums'] },
  qrHolder: { fontSize: 13, fontWeight: '600', color: '#475569' },
  qrAmount: { fontSize: 18, fontWeight: '800', color: '#DC2626', marginTop: 4, fontVariant: ['tabular-nums'] },
  staticImg: { width: 260, height: 290, borderRadius: 8 },
  emptyQr: { paddingVertical: 24, alignItems: 'center', gap: 8 },
  emptyQrText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  statementBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  statementText: { fontSize: 13, lineHeight: 19 },
  btnGrid: { gap: 8 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnText: { fontSize: 14, fontWeight: '700' },
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
  },
  btnPrimaryText: { fontSize: 14, fontWeight: '700' },
});
