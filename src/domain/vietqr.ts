import { Banks, QRPay, VietQRStatus, type Bank } from 'vietnam-qr-pay';
import { stripVietnameseDiacritics } from './format';

export interface BankOption {
  key: string;
  code: string;
  name: string;
  shortName: string;
  bin: string;
}

export const VIETNAM_BANKS: BankOption[] = Banks.filter(
  (bank: Bank) => !bank.deprecated && bank.vietQRStatus !== VietQRStatus.NOT_SUPPORTED && /^\d{6}$/.test(bank.bin)
)
  .map((bank) => ({
    key: bank.key,
    code: bank.code,
    name: bank.name,
    shortName: bank.shortName,
    bin: bank.bin,
  }))
  .sort((a, b) => a.shortName.localeCompare(b.shortName, 'vi'));

export function findBankByBin(bin: string): BankOption | undefined {
  const trimmed = bin.trim();
  return VIETNAM_BANKS.find((bank) => bank.bin === trimmed);
}

export function sanitizeTransferNote(note: string, maxLength = 50): string {
  return stripVietnameseDiacritics(note)
    .replace(/[^a-zA-Z0-9\s\-_./]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export interface VietQrParams {
  bankBin: string;
  accountNumber: string;
  amount?: number;
  purpose?: string;
}

export function buildVietQrPayload(params: VietQrParams): string {
  const bankBin = params.bankBin.trim();
  const bankNumber = params.accountNumber.replace(/\s+/g, '').trim();

  if (!/^\d{6}$/.test(bankBin)) {
    throw new Error('Mã BIN ngân hàng phải gồm đúng 6 chữ số.');
  }
  if (!bankNumber) {
    throw new Error('Số tài khoản ngân hàng không được để trống.');
  }

  const amountValue =
    typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0
      ? String(Math.round(params.amount))
      : undefined;
  const purpose = params.purpose ? sanitizeTransferNote(params.purpose) : undefined;

  const qrPay = QRPay.initVietQR({
    bankBin,
    bankNumber,
    amount: amountValue,
    purpose: purpose || undefined,
  });

  return qrPay.build();
}
