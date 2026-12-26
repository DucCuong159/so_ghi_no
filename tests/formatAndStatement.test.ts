import { describe, expect, it } from 'vitest';
import {
  computeDueStatus,
  formatDateVi,
  formatVnd,
  isValidVietnamPhone,
  normalizePhoneForDial,
  normalizePhoneForZalo,
  normalizeSearchText,
  parsePhotoFilenames,
  serializePhotoFilenames,
  stripVietnameseDiacritics,
  toLocalDateKey,
} from '../src/domain/format';
import { buildDebtStatementText } from '../src/domain/statement';
import type { AppSettings, Customer, Transaction } from '../src/domain/types';

describe('format helpers', () => {
  it('formats VND integers with dot thousands separators', () => {
    expect(formatVnd(0)).toBe('0 ₫');
    expect(formatVnd(15000)).toBe('15.000 ₫');
    expect(formatVnd(1500000)).toBe('1.500.000 ₫');
    expect(formatVnd(-50000)).toBe('-50.000 ₫');
  });

  it('strips Vietnamese diacritics including đ/Đ and normalizes search text', () => {
    expect(stripVietnameseDiacritics('Nguyễn Văn Đạt')).toBe('Nguyen Van Dat');
    expect(normalizeSearchText('  Cửa Hàng  Đức Anh ')).toBe('cua hang duc anh');
  });

  it('normalizes phone numbers for dial and Zalo links', () => {
    expect(normalizePhoneForDial('+84 912-345-678')).toBe('0912345678');
    expect(normalizePhoneForDial('0912 345 678')).toBe('0912345678');
    expect(normalizePhoneForDial('84912345678')).toBe('0912345678');
    expect(normalizePhoneForZalo('+84 912 345 678')).toBe('0912345678');
    expect(normalizePhoneForDial('')).toBe('');
  });

  it('validates Vietnamese 10-digit phone numbers starting with 0 (optional empty)', () => {
    expect(isValidVietnamPhone('')).toBe(true);
    expect(isValidVietnamPhone('   ')).toBe(true);
    expect(isValidVietnamPhone('0912345678')).toBe(true);
    expect(isValidVietnamPhone('+84 912-345-678')).toBe(true);
    expect(isValidVietnamPhone('091234567')).toBe(false);
    expect(isValidVietnamPhone('09123456789')).toBe(false);
    expect(isValidVietnamPhone('9123456789')).toBe(false);
    expect(isValidVietnamPhone('09898989989898')).toBe(false);
  });

  it('formats local date key and Vietnamese display date', () => {
    expect(toLocalDateKey(new Date(2026, 11, 26))).toBe('2026-12-26');
    expect(formatDateVi('2026-12-26')).toBe('26/12/2026');
    expect(formatDateVi(null)).toBe('');
  });

  it('computes due statuses accurately', () => {
    const today = '2026-12-26';
    expect(computeDueStatus(0, '2026-12-01', today)).toEqual({
      status: 'settled',
      daysDelta: null,
    });
    expect(computeDueStatus(100000, '2026-12-23', today)).toEqual({
      status: 'overdue',
      daysDelta: -3,
    });
    expect(computeDueStatus(100000, '2026-12-26', today)).toEqual({
      status: 'due_soon',
      daysDelta: 0,
    });
    expect(computeDueStatus(100000, '2026-12-29', today)).toEqual({
      status: 'due_soon',
      daysDelta: 3,
    });
    expect(computeDueStatus(100000, '2026-12-30', today)).toEqual({
      status: 'active',
      daysDelta: 4,
    });
    expect(computeDueStatus(100000, null, today)).toEqual({
      status: 'active',
      daysDelta: null,
    });
  });
});

describe('buildDebtStatementText', () => {
  const customer: Customer = {
    id: 'c1',
    name: 'Anh Minh',
    phone: '0912345678',
    note: '',
    dueDate: '2026-12-30',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  };

  const settings: AppSettings = {
    shopName: 'Tạp hóa Cô Ba',
    themeMode: 'system',
    notificationsEnabled: true,
    reminderHour: 8,
    bankBin: '970436',
    bankShortName: 'Vietcombank',
    bankAccount: '0123456789',
    bankAccountName: 'NGUYEN THI BA',
    qrMode: 'vietqr',
    staticQrFilename: null,
  };

  it('includes shop name, customer, only unpaid debt items, total, and bank info', () => {
    const transactions: Transaction[] = [
      {
        id: 't1',
        customerId: 'c1',
        type: 'debt',
        amount: 100000,
        note: 'Mì gói cũ',
        photoFilename: null,
        settledByPayoffId: 'p1',
        occurredAt: '2026-12-01T08:00:00.000Z',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-02T08:00:00.000Z',
      },
      {
        id: 't2',
        customerId: 'c1',
        type: 'debt',
        amount: 50000,
        note: 'Gạo 2kg',
        photoFilename: null,
        settledByPayoffId: null,
        occurredAt: '2026-12-20T08:00:00.000Z',
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-20T08:00:00.000Z',
      },
      {
        id: 't3',
        customerId: 'c1',
        type: 'debt',
        amount: 25000,
        note: '',
        photoFilename: null,
        settledByPayoffId: null,
        occurredAt: '2026-12-22T08:00:00.000Z',
        createdAt: '2026-12-22T08:00:00.000Z',
        updatedAt: '2026-12-22T08:00:00.000Z',
      },
    ];

    const text = buildDebtStatementText({
      customer,
      unpaidDebts: transactions.filter((t) => t.type === 'debt' && !t.settledByPayoffId),
      balance: 75000,
      settings,
    });

    expect(text).toContain('Tạp hóa Cô Ba');
    expect(text).toContain('Anh Minh');
    expect(text).toContain('75.000 ₫');
    expect(text).toContain('Gạo 2kg');
    expect(text).not.toContain('Mì gói cũ');
    expect(text).toContain('30/12/2026');
    expect(text).toContain('Vietcombank');
    expect(text).toContain('0123456789');
    expect(text).toContain('NGUYEN THI BA');
  });

  it('omits bank section when bank details are empty', () => {
    const text = buildDebtStatementText({
      customer: { ...customer, dueDate: null },
      unpaidDebts: [],
      balance: 0,
      settings: {
        ...settings,
        shopName: '',
        bankBin: '',
        bankShortName: '',
        bankAccount: '',
        bankAccountName: '',
      },
    });

    expect(text).toContain('Anh Minh');
    expect(text).toContain('0 ₫');
    expect(text).not.toContain('STK');
  });
});

describe('photo filename helpers', () => {
  it('parses null, single path, and JSON array of paths', () => {
    expect(parsePhotoFilenames(null)).toEqual([]);
    expect(parsePhotoFilenames('')).toEqual([]);
    expect(parsePhotoFilenames('receipts/a.jpg')).toEqual(['receipts/a.jpg']);
    expect(parsePhotoFilenames('["receipts/a.jpg","receipts/b.jpg"]')).toEqual([
      'receipts/a.jpg',
      'receipts/b.jpg',
    ]);
  });

  it('serializes empty, single, and multiple paths with backwards compatibility', () => {
    expect(serializePhotoFilenames([])).toBeNull();
    expect(serializePhotoFilenames(['receipts/a.jpg'])).toBe('receipts/a.jpg');
    expect(serializePhotoFilenames(['receipts/a.jpg', 'receipts/b.jpg'])).toBe(
      '["receipts/a.jpg","receipts/b.jpg"]'
    );
  });
});
