import { QRPay } from 'vietnam-qr-pay';
import { describe, expect, it } from 'vitest';
import {
  VIETNAM_BANKS,
  buildVietQrPayload,
  findBankByBin,
  sanitizeTransferNote,
} from '../src/domain/vietqr';

describe('vietqr domain helper', () => {
  it('exposes a non-empty Vietnamese bank list including major banks', () => {
    expect(VIETNAM_BANKS.length).toBeGreaterThan(20);
    const shortNames = VIETNAM_BANKS.map((b) => b.shortName.toLowerCase());
    expect(shortNames.some((n) => n.includes('vietcombank'))).toBe(true);
    expect(shortNames.some((n) => n.includes('mb bank') || n.includes('mbbank') || n === 'mb')).toBe(true);
    expect(shortNames.some((n) => n.includes('techcombank'))).toBe(true);
    expect(shortNames.some((n) => n.includes('bidv'))).toBe(true);
    expect(new Set(VIETNAM_BANKS.map((b) => b.key)).size).toBe(VIETNAM_BANKS.length);
  });

  it('finds bank by 6-digit BIN', () => {
    const vcb = findBankByBin('970436');
    expect(vcb).toBeDefined();
    expect(vcb?.bin).toBe('970436');
    expect(findBankByBin('000000')).toBeUndefined();
  });

  it('sanitizes Vietnamese transfer notes into safe ASCII uppercase/clean text', () => {
    expect(sanitizeTransferNote('Trả nợ cửa hàng - Anh Đạt!')).toBe('Tra no cua hang - Anh Dat');
    const longNote = 'A'.repeat(100);
    expect(sanitizeTransferNote(longNote).length).toBeLessThanOrEqual(50);
  });

  it('builds a valid dynamic VietQR payload with exact amount and sanitized purpose', () => {
    const payload = buildVietQrPayload({
      bankBin: '970436',
      accountNumber: '0123456789',
      amount: 250000,
      purpose: 'Trả nợ Anh Đạt',
    });

    const parsed = new QRPay(payload);
    expect(parsed.isValid).toBe(true);
    expect(parsed.initMethod).toBe('12');
    expect(parsed.amount).toBe('250000');
    expect(parsed.consumer.bankBin).toBe('970436');
    expect(parsed.consumer.bankNumber).toBe('0123456789');
    expect(parsed.additionalData.purpose).toBe('Tra no Anh Dat');
  });

  it('builds a valid static VietQR payload when amount is omitted or zero', () => {
    const payload = buildVietQrPayload({
      bankBin: '970422',
      accountNumber: '0987654321',
    });

    const parsed = new QRPay(payload);
    expect(parsed.isValid).toBe(true);
    expect(parsed.initMethod).toBe('11');
    expect(parsed.amount).toBeUndefined();
  });

  it('rejects invalid BIN or empty account number', () => {
    expect(() =>
      buildVietQrPayload({ bankBin: '123', accountNumber: '0123456789', amount: 10000 })
    ).toThrow(/BIN/i);
    expect(() =>
      buildVietQrPayload({ bankBin: '970436', accountNumber: '   ', amount: 10000 })
    ).toThrow(/tài khoản/i);
  });
});
