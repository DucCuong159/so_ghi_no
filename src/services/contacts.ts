import * as Contacts from 'expo-contacts/legacy';
import { Linking } from 'react-native';
import { normalizePhoneForDial, normalizePhoneForZalo } from '../domain/format';

export interface PickedContact {
  name: string;
  phone: string;
}

export async function pickPhoneContact(): Promise<PickedContact | null> {
  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Cần cấp quyền Danh bạ để chọn nhanh khách hàng.');
  }

  const contact = await Contacts.presentContactPickerAsync();
  if (!contact) return null;

  const fullName =
    contact.name?.trim() ||
    [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim();
  const phone = contact.phoneNumbers?.[0]?.number?.trim() ?? '';

  return {
    name: fullName,
    phone: normalizePhoneForDial(phone) || phone,
  };
}

export async function callPhoneNumber(phone: string): Promise<void> {
  const normalized = normalizePhoneForDial(phone);
  if (!normalized) return;
  await Linking.openURL(`tel:${normalized}`);
}

export async function openZaloChat(phone: string): Promise<void> {
  const normalized = normalizePhoneForZalo(phone);
  if (!normalized) return;
  await Linking.openURL(`https://zalo.me/${normalized}`);
}
