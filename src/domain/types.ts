export type TransactionType = 'debt' | 'payoff';

export type DueStatus = 'settled' | 'overdue' | 'due_soon' | 'active';

export type CustomerFilter = 'active_debt' | 'overdue' | 'due_soon' | 'settled' | 'all';

export type CustomerSort = 'balance_desc' | 'due_soon' | 'updated_desc' | 'name_asc';

export type QrMode = 'vietqr' | 'static_image';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  note: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSummary extends Customer {
  balance: number;
  unpaidCount: number;
  dueStatus: DueStatus;
  daysDelta: number | null;
  lastActivityAt: string;
}

export interface Transaction {
  id: string;
  customerId: string;
  type: TransactionType;
  amount: number;
  note: string;
  photoFilename: string | null;
  settledByPayoffId: string | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  shopName: string;
  themeMode: ThemeMode;
  notificationsEnabled: boolean;
  reminderHour: number;
  bankBin: string;
  bankShortName: string;
  bankAccount: string;
  bankAccountName: string;
  qrMode: QrMode;
  staticQrFilename: string | null;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  shopName: 'Dịch vụ Giặt Là Hải Hạ',
  themeMode: 'light',
  notificationsEnabled: true,
  reminderHour: 21,
  bankBin: '',
  bankShortName: '',
  bankAccount: '',
  bankAccountName: '',
  qrMode: 'vietqr',
  staticQrFilename: null,
};

export interface BackupDataPayload {
  settings: AppSettings;
  customers: Customer[];
  transactions: Transaction[];
}

export interface BackupBundle extends BackupDataPayload {
  schemaVersion: 1;
  exportedAt: string;
  images: Record<string, string>;
}

export class TransactionLockedError extends Error {
  constructor(message = 'Giao dịch đã tất toán nên không thể sửa hoặc xóa.') {
    super(message);
    this.name = 'TransactionLockedError';
  }
}

export class InvalidPayoffError extends Error {
  constructor(message = 'Khách hàng hiện không có dư nợ để tất toán.') {
    super(message);
    this.name = 'InvalidPayoffError';
  }
}

export class InvalidBackupError extends Error {
  constructor(message = 'File sao lưu không hợp lệ.') {
    super(message);
    this.name = 'InvalidBackupError';
  }
}
