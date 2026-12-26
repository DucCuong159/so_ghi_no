import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

interface ReceiptViewerModalProps {
  uris: string[];
  onClose: () => void;
}

export function ReceiptViewerModal({ uris, onClose }: ReceiptViewerModalProps) {
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);

  const safeIndex = uris.length > 0 ? Math.min(index, uris.length - 1) : 0;
  const currentUri = uris[safeIndex] ?? null;
  const hasMultiple = uris.length > 1;

  const handleClose = () => {
    setIndex(0);
    onClose();
  };

  const handleSaveToGallery = async () => {
    if (!currentUri || saving) return;
    try {
      setSaving(true);
      const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
      if (!permission.granted) {
        Alert.alert('Thiếu quyền', 'Cần cấp quyền lưu ảnh để tải hóa đơn về máy.');
        return;
      }
      await MediaLibrary.Asset.create(currentUri);
      Alert.alert('Đã lưu', 'Ảnh hóa đơn đã được lưu vào thư viện ảnh.');
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu ảnh vào thư viện trên thiết bị này.');
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (!currentUri || sharing) return;
    try {
      setSharing(true);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(currentUri, {
          mimeType: 'image/jpeg',
          dialogTitle: 'Chia sẻ ảnh hóa đơn',
        });
      } else {
        Alert.alert('Không hỗ trợ', 'Thiết bị này không hỗ trợ chia sẻ ảnh.');
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể chia sẻ ảnh trên thiết bị này.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={uris.length > 0} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={12}>
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </Pressable>

        {hasMultiple ? (
          <View style={styles.counterBadge}>
            <Text style={styles.counterText}>
              {safeIndex + 1} / {uris.length}
            </Text>
          </View>
        ) : null}

        {currentUri ? (
          <Image source={{ uri: currentUri }} style={styles.image} resizeMode="contain" />
        ) : null}

        <View style={styles.bottomControls}>
          {hasMultiple ? (
            <View style={styles.navRow}>
              <Pressable
                onPress={() => setIndex((prev) => (prev - 1 + uris.length) % uris.length)}
                style={styles.navBtn}
                hitSlop={10}
              >
                <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => setIndex((prev) => (prev + 1) % uris.length)}
                style={styles.navBtn}
                hitSlop={10}
              >
                <Ionicons name="chevron-forward" size={24} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.actionBar}>
            <Pressable
              onPress={handleSaveToGallery}
              disabled={saving || !currentUri}
              style={({ pressed }) => [
                styles.actionBtn,
                { opacity: pressed || saving ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="download-outline" size={20} color="#FFFFFF" />
              <Text style={styles.actionText}>{saving ? 'Đang lưu...' : 'Lưu về máy'}</Text>
            </Pressable>

            <Pressable
              onPress={handleShare}
              disabled={sharing || !currentUri}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionBtnPrimary,
                { opacity: pressed || sharing ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
              <Text style={styles.actionText}>{sharing ? 'Đang mở...' : 'Chia sẻ ảnh'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBadge: {
    position: 'absolute',
    top: 54,
    left: 20,
    zIndex: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  counterText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  image: { width: '94%', height: '68%' },
  bottomControls: {
    position: 'absolute',
    bottom: 36,
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 14,
  },
  navRow: {
    flexDirection: 'row',
    gap: 28,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    maxWidth: 360,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  actionBtnPrimary: {
    backgroundColor: '#0F766E',
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
