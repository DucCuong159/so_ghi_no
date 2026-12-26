import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatDateVi,
  isValidVietnamPhone,
  normalizePhoneForDial,
  toLocalDateKey,
} from '../../src/domain/format';
import { pickPhoneContact } from '../../src/services/contacts';
import { syncDueDateNotifications } from '../../src/services/notifications';
import { useAppDb } from '../../src/theme/theme';

export default function CustomerFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const { repo, colors } = useAppDb();
  const navigation = useNavigation();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: isEditing ? 'Sửa thông tin khách' : 'Thêm khách hàng mới',
    });
  }, [navigation, isEditing]);

  useEffect(() => {
    if (!repo || !id) return;
    (async () => {
      const existing = await repo.getCustomerSummary(id);
      if (existing) {
        setName(existing.name);
        setPhone(existing.phone);
        setNote(existing.note);
        setDueDate(existing.dueDate);
      }
    })();
  }, [repo, id]);

  const handlePickContact = async () => {
    try {
      const picked = await pickPhoneContact();
      if (!picked) return;
      if (picked.name) setName(picked.name);
      if (picked.phone) setPhone(normalizePhoneForDial(picked.phone).replace(/\D/g, '').slice(0, 10));
    } catch (err) {
      Alert.alert(
        'Danh bạ',
        err instanceof Error ? err.message : 'Không thể mở danh bạ trên thiết bị.'
      );
    }
  };

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (event.type === 'set' && selected) {
      setDueDate(toLocalDateKey(selected));
    }
  };

  const handleSave = async () => {
    if (!repo) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên khách hàng.');
      return;
    }

    const normalizedPhone = phone.trim() ? normalizePhoneForDial(phone) : '';
    if (normalizedPhone && !isValidVietnamPhone(normalizedPhone)) {
      Alert.alert(
        'Số điện thoại không hợp lệ',
        'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0 (VD: 0912345678).'
      );
      return;
    }

    try {
      setSaving(true);
      if (isEditing && id) {
        await repo.updateCustomer(id, {
          name: trimmedName,
          phone: normalizedPhone,
          note,
          dueDate,
        });
        void syncDueDateNotifications(repo);
        router.back();
      } else {
        const created = await repo.createCustomer({
          name: trimmedName,
          phone: normalizedPhone,
          note,
          dueDate,
        });
        void syncDueDateNotifications(repo);
        router.replace(`/customer/${created.id}`);
      }
    } catch (err) {
      Alert.alert('Lỗi', err instanceof Error ? err.message : 'Không thể lưu khách hàng.');
    } finally {
      setSaving(false);
    }
  };

  const pickerDate = (() => {
    if (!dueDate) return new Date();
    const parts = dueDate.split('-').map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  })();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable
        onPress={handlePickContact}
        style={[
          styles.contactBtn,
          { backgroundColor: colors.primarySoft, borderColor: colors.primary },
        ]}
      >
        <Ionicons name="people-outline" size={20} color={colors.primarySoftText} />
        <Text style={[styles.contactBtnText, { color: colors.primarySoftText }]}>
          Chọn từ Danh bạ
        </Text>
      </Pressable>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Tên khách hàng</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="VD: Anh Minh đầu ngõ"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Số điện thoại (tùy chọn)</Text>
        <TextInput
          value={phone}
          onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
          keyboardType="phone-pad"
          maxLength={10}
          placeholder="VD: 0912345678"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
          ]}
        />
        <Text style={[styles.helperText, { color: colors.textMuted }]}>
          Đúng 10 chữ số, bắt đầu bằng 0
        </Text>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Ghi chú (tùy chọn)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="VD: Hay gửi chăn mùa đông, giao tận nơi..."
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            styles.textArea,
            { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Hạn hẹn trả (tùy chọn)</Text>
        <View style={styles.dateRow}>
          <Pressable
            onPress={() => setShowDatePicker(true)}
            style={[
              styles.dateBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            <Text style={[styles.dateText, { color: dueDate ? colors.text : colors.textMuted }]}>
              {dueDate ? formatDateVi(dueDate) : 'Chọn ngày hẹn trả'}
            </Text>
          </Pressable>
          {dueDate ? (
            <Pressable
              onPress={() => setDueDate(null)}
              style={[
                styles.clearDateBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {showDatePicker ? (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display="default"
          onChange={handleDateChange}
        />
      ) : null}

      <Pressable
        onPress={handleSave}
        disabled={saving}
        style={({ pressed }) => [
          styles.saveBtn,
          { backgroundColor: colors.primary, opacity: pressed || saving ? 0.75 : 1 },
        ]}
      >
        <Text style={[styles.saveBtnText, { color: colors.primaryText }]}>
          {saving ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Thêm khách hàng'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 16 },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  contactBtnText: { fontSize: 14, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  helperText: { fontSize: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  textArea: { minHeight: 82, textAlignVertical: 'top' },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dateText: { fontSize: 15 },
  clearDateBtn: {
    width: 46,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    marginTop: 8,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 16, fontWeight: '700' },
});
