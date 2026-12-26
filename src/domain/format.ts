import type { DueStatus } from './types';

export function formatVnd(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-${formatted} ₫` : `${formatted} ₫`;
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeSearchText(input: string): string {
  return stripVietnameseDiacritics(input)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePhoneForDial(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+84')) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith('84') && cleaned.length >= 10) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned.replace(/\+/g, '');
}

export function normalizePhoneForZalo(phone: string): string {
  return normalizePhoneForDial(phone);
}

export function isValidVietnamPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return true;
  const normalized = normalizePhoneForDial(trimmed);
  return /^0\d{9}$/.test(normalized);
}

export function parsePhotoFilenames(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
    } catch {
      return [];
    }
  }
  return [trimmed];
}

export function serializePhotoFilenames(filenames: string[]): string | null {
  const cleaned = filenames.map((f) => f.trim()).filter((f) => f.length > 0);
  if (cleaned.length === 0) return null;
  if (cleaned.length === 1) return cleaned[0]!;
  return JSON.stringify(cleaned);
}

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKeyToUtcDays(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(date.getTime() / 86_400_000);
}

export function formatDateVi(dateKey: string | null): string {
  if (!dateKey) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimeVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

export function computeDueStatus(
  balance: number,
  dueDate: string | null,
  todayKey: string = toLocalDateKey()
): { status: DueStatus; daysDelta: number | null } {
  if (balance <= 0) {
    return { status: 'settled', daysDelta: null };
  }
  if (!dueDate) {
    return { status: 'active', daysDelta: null };
  }
  const dueDays = parseDateKeyToUtcDays(dueDate);
  const todayDays = parseDateKeyToUtcDays(todayKey);
  if (dueDays === null || todayDays === null) {
    return { status: 'active', daysDelta: null };
  }
  const daysDelta = dueDays - todayDays;
  if (daysDelta < 0) {
    return { status: 'overdue', daysDelta };
  }
  if (daysDelta <= 3) {
    return { status: 'due_soon', daysDelta };
  }
  return { status: 'active', daysDelta };
}

export function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const rand = (Math.random() * 16) | 0;
    const value = ch === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}
